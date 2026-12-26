-- Suspending accounts. Run after schema.sql.
alter table people add column suspended boolean not null default false;

-- A suspended player's sign-ins stop working.
create or replace function _who(p_token uuid) returns people language sql stable security definer set search_path = public as $$
  select p.* from people p join sessions s on s.person = p.id where s.token = p_token and not p.suspended $$;

-- Who at a table has been suspended, so the table can remove them.
create function _suspended_at(p_table uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(s.person), '[]'::jsonb) from seats s join people p on p.id = s.person where s.lobby = p_table and p.suspended $$;

create or replace function join_house(p_code text, p_name text, p_pin text) returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare h int; p people; n text := trim(coalesce(p_name, '')); t uuid;
begin
  select id into h from houses where code = upper(trim(p_code));
  if h is null then return _err('bad_code'); end if;
  if length(n) not between 1 and 16 then return _err('bad_name'); end if;
  if coalesce(p_pin, '') !~ '^[0-9]{4}$' then return _err('bad_pin'); end if;
  select * into p from people where house = h and lower(name) = lower(n) for update;
  if p.id is null then
    insert into people (house, name, role, pin_hash, balance) values (h, n, 'player', crypt(p_pin, gen_salt('bf')), 1000) returning * into p;
    insert into ledger (person, delta, reason) values (p.id, 1000, 'Joined');
  else
    if p.locked_until > now() then return _err('locked'); end if;
    if crypt(p_pin, p.pin_hash) <> p.pin_hash then
      update people set fails = case when fails >= 4 then 0 else fails + 1 end,
        locked_until = case when fails >= 4 then now() + interval '15 minutes' end where id = p.id;
      return _err('bad_pin');
    end if;
    update people set fails = 0, locked_until = null where id = p.id;
    if p.suspended then return _err('suspended'); end if;
  end if;
  insert into sessions (person) values (p.id) returning token into t;
  return jsonb_build_object('token', t, 'name', p.name, 'role', p.role);
end $$;

create or replace function open_table(p_token uuid, p_table uuid default null) returns jsonb language plpgsql security definer set search_path = public as $$
declare d people := _who(p_token); t uuid;
begin
  if d.id is null then return _err('not_signed_in'); end if;
  if d.role <> 'dealer' then return _err('not_dealer'); end if;
  select id into t from lobbies where id = p_table and owner = d.id;
  if t is null then
    delete from seats where lobby in (select id from lobbies where owner = d.id);
    insert into lobbies (house, owner) values (d.house, d.id) returning id into t;
  end if;
  return jsonb_build_object('table', t, 'suspended', _suspended_at(t));
end $$;

create or replace function sit(p_token uuid, p_table uuid, p_ticket uuid, p_top boolean default false) returns jsonb language plpgsql security definer set search_path = public as $$
declare d people := _who(p_token); p people; s int;
begin
  if d.id is null then return _err('not_signed_in'); end if;
  if d.role <> 'dealer' or not exists (select 1 from lobbies where id = p_table and owner = d.id) then return _err('not_dealer'); end if;
  delete from tickets t using people q where t.id = p_ticket and t.person = q.id and q.house = d.house and t.expires > now() returning q.id into p.id;
  if p.id is null then return _err('bad_ticket'); end if;
  select * into p from people where id = p.id for update;
  if p.suspended then return _err('suspended'); end if;
  if p.balance <= 0 then return _err('no_chips'); end if;
  select stack into s from seats where person = p.id and lobby = p_table;
  if s is null then s := least(p.balance, 1000);
  elsif p_top then s := greatest(s, least(p.balance, 1000));
  end if;
  insert into seats (person, lobby, stack) values (p.id, p_table, s)
    on conflict (person) do update set lobby = excluded.lobby, stack = excluded.stack;
  return jsonb_build_object('person', p.id, 'name', p.name, 'stack', s, 'balance', p.balance);
end $$;

create or replace function settle(p_token uuid, p_table uuid, p_hand int, p_deltas jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare d people := _who(p_token); r record;
begin
  if d.id is null then return _err('not_signed_in'); end if;
  if d.role <> 'dealer' then return _err('not_dealer'); end if;
  perform 1 from lobbies where id = p_table and owner = d.id for update;
  if not found then return _err('not_dealer'); end if;
  if not exists (select 1 from hands where lobby = p_table and hand = p_hand) then
    if (select coalesce(sum(delta), 0) <> 0 or count(*) <> count(distinct person) from jsonb_to_recordset(p_deltas) as x(person uuid, delta int)) then
      return _refuse('unbalanced', p_table);
    end if;
    for r in select x.delta, s.stack from jsonb_to_recordset(p_deltas) as x(person uuid, delta int)
             left join seats s on s.person = x.person and s.lobby = p_table loop
      if r.stack is null then return _refuse('not_seated', p_table); end if;
      if r.stack + r.delta < 0 then return _refuse('short', p_table); end if;
    end loop;
    for r in select * from jsonb_to_recordset(p_deltas) as x(person uuid, delta int) loop
      update seats set stack = stack + r.delta where person = r.person and lobby = p_table;
      update people set balance = balance + r.delta where id = r.person;
      if r.delta <> 0 then insert into ledger (person, delta, reason) values (r.person, r.delta, 'Poker'); end if;
    end loop;
    insert into hands values (p_table, p_hand);
  end if;
  return jsonb_build_object('stacks', coalesce((select jsonb_object_agg(s.person, s.stack) from seats s
    where s.lobby = p_table and s.person in (select person from jsonb_to_recordset(p_deltas) as x(person uuid))), '{}'::jsonb),
    'suspended', _suspended_at(p_table));
end $$;

create or replace function leaderboard(p_token uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare p people := _who(p_token);
begin
  if p.id is null then return _err('not_signed_in'); end if;
  return jsonb_build_object('rows', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'balance', balance)
      || case when p.role = 'dealer' then jsonb_build_object('suspended', suspended) else '{}'::jsonb end order by balance desc, name)
    from people where house = p.house and role = 'player'), '[]'::jsonb));
end $$;

-- The seat is kept, so a hand already being played still counts.
create function suspend(p_token uuid, p_person uuid, p_on boolean) returns jsonb language plpgsql security definer set search_path = public as $$
declare d people := _who(p_token);
begin
  if d.id is null then return _err('not_signed_in'); end if;
  if d.role <> 'dealer' then return _err('not_dealer'); end if;
  update people set suspended = p_on where id = p_person and house = d.house and role = 'player';
  if not found then return jsonb_build_object('ok', false); end if;
  if p_on then
    delete from sessions where person = p_person;
    delete from tickets where person = p_person;
  end if;
  return jsonb_build_object('ok', true);
end $$;

revoke execute on function _suspended_at(uuid), suspend(uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function suspend(uuid, uuid, boolean) to anon, authenticated;
