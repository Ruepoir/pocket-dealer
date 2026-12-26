-- Emerald Table bank. Run once in the Supabase SQL editor.
-- Devices never touch the tables: row level security is on with no policies,
-- and everything goes through the functions below.

create extension if not exists pgcrypto with schema extensions;

create table houses (id serial primary key, code text not null unique);
create table people (
  id uuid primary key default gen_random_uuid(),
  house int not null references houses,
  name text not null,
  role text not null check (role in ('dealer', 'player')),
  pin_hash text not null,
  balance int check (balance >= 0),
  fails int not null default 0,
  locked_until timestamptz
);
create unique index people_name on people (house, lower(name));
create table sessions (token uuid primary key default gen_random_uuid(), person uuid not null references people on delete cascade);
create table tickets (id uuid primary key default gen_random_uuid(), person uuid not null references people on delete cascade, expires timestamptz not null);
create table lobbies (id uuid primary key default gen_random_uuid(), house int not null references houses, owner uuid not null references people, opened timestamptz not null default now());
-- One seat per person, so the same chips can never be on two tables.
create table seats (person uuid primary key references people on delete cascade, lobby uuid not null references lobbies on delete cascade, stack int not null check (stack >= 0));
create table hands (lobby uuid references lobbies on delete cascade, hand int, primary key (lobby, hand));
-- Top ups and penalties already applied, so a repeated request changes nothing.
create table adjustments (ref uuid primary key);
create table ledger (id bigserial primary key, person uuid not null references people on delete cascade, delta int not null, reason text not null, at timestamptz not null default now());

alter table houses enable row level security;
alter table people enable row level security;
alter table sessions enable row level security;
alter table tickets enable row level security;
alter table lobbies enable row level security;
alter table seats enable row level security;
alter table hands enable row level security;
alter table ledger enable row level security;
alter table adjustments enable row level security;

create function _err(code text) returns jsonb language sql immutable as $$ select jsonb_build_object('error', code) $$;
create function _who(p_token uuid) returns people language sql stable security definer set search_path = public as $$
  select p.* from people p join sessions s on s.person = p.id where s.token = p_token $$;

-- Run by the account holder in the SQL editor, never by the app.
create function setup_house(p_code text, p_dealer text, p_pin text) returns void language plpgsql security definer set search_path = public, extensions as $$
declare h int;
begin
  if p_pin !~ '^[0-9]{4}$' then raise exception 'The PIN must be 4 digits'; end if;
  if length(trim(p_code)) not between 1 and 12 then raise exception 'The house code must be 1 to 12 characters'; end if;
  if length(trim(p_dealer)) not between 1 and 16 then raise exception 'The dealer name must be 1 to 16 characters'; end if;
  insert into houses (code) values (upper(trim(p_code))) returning id into h;
  insert into people (house, name, role, pin_hash) values (h, trim(p_dealer), 'dealer', crypt(p_pin, gen_salt('bf')));
end $$;

create function join_house(p_code text, p_name text, p_pin text) returns jsonb language plpgsql security definer set search_path = public, extensions as $$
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
  end if;
  insert into sessions (person) values (p.id) returning token into t;
  return jsonb_build_object('token', t, 'name', p.name, 'role', p.role);
end $$;

create function me(p_token uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare p people := _who(p_token);
begin
  if p.id is null then return _err('not_signed_in'); end if;
  return jsonb_build_object('name', p.name, 'role', p.role, 'balance', p.balance,
    'available', p.balance - coalesce((select stack from seats where person = p.id), 0));
end $$;

create function history(p_token uuid, p_limit int default 30) returns jsonb language plpgsql security definer set search_path = public as $$
declare p people := _who(p_token);
begin
  if p.id is null then return _err('not_signed_in'); end if;
  return jsonb_build_object('rows', coalesce((select jsonb_agg(to_jsonb(r)) from (
    select q.name, l.delta, l.reason, l.at from ledger l join people q on q.id = l.person
    where q.house = p.house and (q.id = p.id or l.reason in ('Top up', 'Penalty'))
    order by l.id desc limit least(greatest(p_limit, 1), 100)) r), '[]'::jsonb));
end $$;

create function leaderboard(p_token uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare p people := _who(p_token);
begin
  if p.id is null then return _err('not_signed_in'); end if;
  return jsonb_build_object('rows', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'balance', balance) order by balance desc, name)
    from people where house = p.house and role = 'player'), '[]'::jsonb));
end $$;

create function reset_pin(p_token uuid, p_person uuid, p_pin text) returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare d people := _who(p_token);
begin
  if d.id is null then return _err('not_signed_in'); end if;
  if d.role <> 'dealer' then return _err('not_dealer'); end if;
  if coalesce(p_pin, '') !~ '^[0-9]{4}$' then return _err('bad_pin'); end if;
  update people set pin_hash = crypt(p_pin, gen_salt('bf')), fails = 0, locked_until = null where id = p_person and house = d.house and role = 'player';
  if not found then return jsonb_build_object('ok', false); end if;
  delete from sessions where person = p_person; -- whoever knew the old PIN is signed out
  return jsonb_build_object('ok', true);
end $$;

-- Resume a table, or open a new one. A new one frees the chips this dealer's old tables held.
create function open_table(p_token uuid, p_table uuid default null) returns jsonb language plpgsql security definer set search_path = public as $$
declare d people := _who(p_token); t uuid;
begin
  if d.id is null then return _err('not_signed_in'); end if;
  if d.role <> 'dealer' then return _err('not_dealer'); end if;
  select id into t from lobbies where id = p_table and owner = d.id;
  if t is null then
    delete from seats where lobby in (select id from lobbies where owner = d.id);
    insert into lobbies (house, owner) values (d.house, d.id) returning id into t;
  end if;
  return jsonb_build_object('table', t);
end $$;

create function ticket(p_token uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare p people := _who(p_token); t uuid;
begin
  if p.id is null or p.role <> 'player' then return _err('not_signed_in'); end if;
  delete from tickets where person = p.id or expires < now();
  insert into tickets (person, expires) values (p.id, now() + interval '5 minutes') returning id into t;
  return jsonb_build_object('ticket', t);
end $$;

create function sit(p_token uuid, p_table uuid, p_ticket uuid, p_top boolean default false) returns jsonb language plpgsql security definer set search_path = public as $$
declare d people := _who(p_token); p people; s int;
begin
  if d.id is null then return _err('not_signed_in'); end if;
  if d.role <> 'dealer' or not exists (select 1 from lobbies where id = p_table and owner = d.id) then return _err('not_dealer'); end if;
  delete from tickets t using people q where t.id = p_ticket and t.person = q.id and q.house = d.house and t.expires > now() returning q.id into p.id;
  if p.id is null then return _err('bad_ticket'); end if;
  select * into p from people where id = p.id for update;
  if p.balance <= 0 then return _err('no_chips'); end if;
  select stack into s from seats where person = p.id and lobby = p_table;
  if s is null then s := least(p.balance, 1000);
  elsif p_top then s := greatest(s, least(p.balance, 1000));
  end if;
  insert into seats (person, lobby, stack) values (p.id, p_table, s)
    on conflict (person) do update set lobby = excluded.lobby, stack = excluded.stack;
  return jsonb_build_object('person', p.id, 'name', p.name, 'stack', s, 'balance', p.balance);
end $$;

create function leave_table(p_token uuid, p_table uuid, p_person uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare d people := _who(p_token);
begin
  if d.id is null then return _err('not_signed_in'); end if;
  if d.role <> 'dealer' or not exists (select 1 from lobbies where id = p_table and owner = d.id) then return _err('not_dealer'); end if;
  delete from seats where lobby = p_table and person = p_person;
  return jsonb_build_object('ok', true);
end $$;

-- What every seat at a table holds, sent back with a refused hand so the table can put itself right.
create function _refuse(code text, p_table uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('error', code, 'stacks', coalesce((select jsonb_object_agg(person, stack) from seats where lobby = p_table), '{}'::jsonb)) $$;

-- One finished hand. Sending the same hand number again changes nothing.
create function settle(p_token uuid, p_table uuid, p_hand int, p_deltas jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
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
    where s.lobby = p_table and s.person in (select person from jsonb_to_recordset(p_deltas) as x(person uuid))), '{}'::jsonb));
end $$;

-- Dealer top up (positive) or penalty (negative). A penalty stops at zero.
create function adjust(p_token uuid, p_person uuid, p_amount int, p_ref uuid default null) returns jsonb language plpgsql security definer set search_path = public as $$
declare d people := _who(p_token); p people; s int; a int;
begin
  if d.id is null then return _err('not_signed_in'); end if;
  if d.role <> 'dealer' then return _err('not_dealer'); end if;
  select * into p from people where id = p_person and house = d.house and role = 'player' for update;
  if p.id is null then return _err('not_seated'); end if;
  select stack into s from seats where person = p.id;
  if exists (select 1 from adjustments where ref = p_ref) then
    return jsonb_build_object('applied', 0, 'balance', p.balance, 'stack', s);
  end if;
  if p_ref is not null then insert into adjustments values (p_ref); end if;
  a := greatest(p_amount, -coalesce(s, p.balance));
  update people set balance = balance + a where id = p.id;
  update seats set stack = stack + a where person = p.id;
  if a <> 0 then insert into ledger (person, delta, reason) values (p.id, a, case when a > 0 then 'Top up' else 'Penalty' end); end if;
  return jsonb_build_object('applied', a, 'balance', p.balance + a, 'stack', s + a);
end $$;

-- Lock everything down, then open only what the app needs.
revoke all on all tables in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function join_house(text, text, text), me(uuid), history(uuid, int), leaderboard(uuid),
  reset_pin(uuid, uuid, text), open_table(uuid, uuid), ticket(uuid), sit(uuid, uuid, uuid, boolean),
  leave_table(uuid, uuid, uuid), settle(uuid, uuid, int, jsonb), adjust(uuid, uuid, int, uuid) to anon, authenticated;
