-- Paying with money (Apple Pay or card, through Stripe), and the exclusive looks. Run after 008.
-- Money price: 1000 chips to the pound, less 20% for looks. Chip packs are the other way of spending money.
create or replace function _pence(chips int) returns int language sql immutable set search_path = public as $$ select chips * 8 / 100 $$;

insert into items (id, kind, rarity, price, name, rank) values
  ('chips-exclusive', 'chips', 'Legendary', 75000, 'Emerald Sovereign chips', 7),
  ('fleet-exclusive', 'fleet', 'Legendary', 75000, 'Sovereign dreadnoughts', 7),
  ('plate-exclusive', 'plate', 'Legendary', 75000, 'Sovereign nameplate', 7),
  ('horse-exclusive', 'horse', 'Legendary', 75000, 'Emerald phoenix', 7),
  ('ball-exclusive', 'ball', 'Legendary', 75000, 'Heart of the Emerald', 7),
  ('chess-exclusive', 'chess', 'Legendary', 75000, 'Sovereign chess set', 7)
on conflict (id) do nothing;

create table orders (id uuid primary key default gen_random_uuid(), person uuid not null references people on delete cascade,
  ref text not null, name text not null, pence int not null, session text, status text not null default 'new', at timestamptz not null default now());
alter table orders enable row level security;
revoke all on orders from anon, authenticated;
grant select, update on orders to service_role;
grant select on sessions, people to service_role;

create or replace function shop(p_token uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare p people := _who(p_token);
begin
  if p.id is null or p.role <> 'player' then return _err('not_signed_in'); end if;
  return jsonb_build_object('balance', p.balance - coalesce((select stack from seats where person = p.id), 0),
    'items', (select jsonb_agg(jsonb_build_object('id', i.id, 'kind', i.kind, 'name', i.name, 'rarity', i.rarity, 'price', i.price,
      'pence', _pence(i.price), 'owned', o.item is not null, 'worn', coalesce(o.worn, false)) order by i.rank, i.kind)
      from items i left join owned o on o.item = i.id and o.person = p.id));
end $$;

-- What is for sale and what it costs is decided here, never by the phone.
create or replace function order_new(p_token uuid, p_ref text) returns jsonb language plpgsql security definer set search_path = public as $$
declare p people := _who(p_token); i items; o orders; v_name text; v_pence int;
begin
  if p.id is null or p.role <> 'player' then return _err('not_signed_in'); end if;
  v_pence := case p_ref when 'pack-1' then 100 when 'pack-5' then 500 when 'pack-10' then 1000 end;
  if v_pence is not null then
    v_name := case p_ref when 'pack-1' then '1,000 chips' when 'pack-5' then '6,000 chips' else '15,000 chips' end;
  else
    select * into i from items where id = p_ref;
    if i.id is null then return _err('not_owned'); end if;
    if exists (select 1 from owned where person = p.id and item = i.id) then return _err('owned'); end if;
    v_name := i.name; v_pence := _pence(i.price);
  end if;
  insert into orders (person, ref, name, pence) values (p.id, p_ref, v_name, v_pence) returning * into o;
  return jsonb_build_object('id', o.id, 'name', o.name, 'pence', o.pence);
end $$;

-- Only the payment server may call this, after Stripe itself has said the money arrived.
create or replace function order_paid(p_order uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare o orders; i items; v_chips int := 0;
begin
  update orders set status = 'paid' where id = p_order and status = 'new' returning * into o;
  if o.id is null then return '{}'::jsonb; end if;
  select * into i from items where id = o.ref;
  if i.id is null then
    v_chips := case o.ref when 'pack-1' then 1000 when 'pack-5' then 6000 else 15000 end;
  elsif exists (select 1 from owned where person = o.person and item = i.id) then
    v_chips := i.price; -- paid for twice: the second payment becomes chips
  else
    insert into owned (person, item) values (o.person, i.id);
  end if;
  if v_chips > 0 then
    update people set balance = balance + v_chips where id = o.person;
    insert into ledger (person, delta, reason) values (o.person, v_chips, 'Bought with money: ' || o.name);
  end if;
  return jsonb_build_object('name', o.name);
end $$;
revoke execute on function order_paid(uuid) from public, anon, authenticated;
grant execute on function order_paid(uuid) to service_role;
