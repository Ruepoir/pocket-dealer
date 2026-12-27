-- Card payments are gone: what is bought with money goes on a family tab that the dealer marks as paid. Run after 009.
drop function order_new(uuid, text);
drop function order_paid(uuid);
drop table orders;

create table debts (id uuid primary key, person uuid not null references people on delete cascade,
  name text not null, pence int not null, at timestamptz not null default now(), paid_at timestamptz);
alter table debts enable row level security;
revoke all on debts from anon, authenticated;
alter table people add column tab_reminded date;

create function _owes(who uuid) returns int language sql stable security definer set search_path = public as $$
  select coalesce(sum(pence), 0)::int from debts where person = who and paid_at is null $$;

-- The price is decided here, never by the phone. p_id makes a repeat harmless.
create function tab_buy(p_token uuid, p_ref text, p_id uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare p people := _who(p_token); i items; d debts; v_name text; v_pence int; v_chips int := 0;
begin
  if p.id is null or p.role <> 'player' then return _err('not_signed_in'); end if;
  select * into p from people where id = p.id for update;
  select * into d from debts where id = p_id;
  if d.id is not null then
    return jsonb_build_object('name', d.name, 'pence', d.pence, 'owe', _owes(p.id));
  end if;
  v_pence := case p_ref when 'pack-1' then 100 when 'pack-5' then 500 when 'pack-10' then 1000 end;
  if v_pence is not null then
    v_name := case p_ref when 'pack-1' then '1,000 chips' when 'pack-5' then '6,000 chips' else '15,000 chips' end;
    v_chips := case p_ref when 'pack-1' then 1000 when 'pack-5' then 6000 else 15000 end;
    update people set balance = balance + v_chips where id = p.id;
    insert into ledger (person, delta, reason) values (p.id, v_chips, 'On the tab: ' || v_name);
  else
    select * into i from items where id = p_ref;
    if i.id is null then return _err('not_owned'); end if;
    if exists (select 1 from owned where person = p.id and item = i.id) then return _err('owned'); end if;
    v_name := i.name; v_pence := _pence(i.price);
    insert into owned (person, item) values (p.id, i.id);
  end if;
  insert into debts (id, person, name, pence) values (p_id, p.id, v_name, v_pence);
  return jsonb_build_object('name', v_name, 'pence', v_pence, 'owe', _owes(p.id));
end $$;

create function tab(p_token uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare p people := _who(p_token);
begin
  if p.id is null then return _err('not_signed_in'); end if;
  return jsonb_build_object('pence', _owes(p.id));
end $$;

-- p_pence is the figure the dealer was looking at, so something added since is never wiped unseen.
create function tab_paid(p_token uuid, p_person uuid, p_pence int) returns jsonb language plpgsql security definer set search_path = public as $$
declare d people := _who(p_token); p people;
begin
  if d.id is null then return _err('not_signed_in'); end if;
  if d.role <> 'dealer' then return _err('not_dealer'); end if;
  select * into p from people where id = p_person and house = d.house and role = 'player' for update;
  if p.id is null or p_pence is distinct from _owes(p.id) then return _err('changed'); end if;
  update debts set paid_at = now() where person = p.id and paid_at is null;
  return jsonb_build_object('ok', true);
end $$;

-- Who is due a weekly reminder: something a week old and unpaid, a phone to tell, and not told in the last 7 days.
create function tab_due() returns jsonb language plpgsql security definer set search_path = public as $$
declare today date := _today(); out jsonb;
begin
  with due as (
    update people p set tab_reminded = today
    where (p.tab_reminded is null or p.tab_reminded <= today - 7) and not p.suspended
      and exists (select 1 from debts x where x.person = p.id and x.paid_at is null and x.at < now() - interval '7 days')
      and exists (select 1 from push_subs s where s.person = p.id)
    returning p.id)
  select coalesce(jsonb_agg(jsonb_build_object('person', id, 'pence', _owes(id))), '[]'::jsonb) into out from due;
  return out;
end $$;

create or replace function leaderboard(p_token uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare p people := _who(p_token);
begin
  if p.id is null then return _err('not_signed_in'); end if;
  return jsonb_build_object('rows', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'balance', balance,
      'online', coalesce(last_seen > now() - interval '45 seconds', false), 'wearing', _wearing(id))
      || case when p.role = 'dealer' then jsonb_build_object('suspended', suspended, 'owes', _owes(id)) else '{}'::jsonb end order by balance desc, name)
    from people where house = p.house and role = 'player'), '[]'::jsonb));
end $$;

revoke execute on function _owes(uuid), tab_buy(uuid, text, uuid), tab(uuid), tab_paid(uuid, uuid, int), tab_due() from public, anon, authenticated;
grant execute on function tab_buy(uuid, text, uuid), tab(uuid), tab_paid(uuid, uuid, int) to anon, authenticated;
grant execute on function tab_due() to service_role;
