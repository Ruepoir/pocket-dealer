-- Crown looks for whoever is alone at the top of the leaderboard. Run after 010.
-- They are not items: nothing can buy them, and they are worn unless the champion takes them off.
update items set name = 'Peacock nameplate' where id = 'plate-legendary';
update items set name = 'Amber fossil' where id = 'ball-legendary2';

create table crown_off (person uuid not null references people on delete cascade, kind text not null, primary key (person, kind));
alter table crown_off enable row level security;
revoke all on crown_off from anon, authenticated;

create function _crowns() returns table (kind text, name text) language sql immutable set search_path = public as $$
  values ('chips', 'Crown chips'), ('fleet', 'Crown armada'), ('plate', 'Crown nameplate'),
    ('horse', 'Coronation steed'), ('ball', 'Sovereign orb'), ('chess', 'Crown chess set') $$;

-- More chips than every other player in the house. Level at the top is nobody.
create function _champion(who uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from people p where p.id = who and p.role = 'player' and not p.suspended and p.balance > 0
    and not exists (select 1 from people q where q.house = p.house and q.role = 'player' and q.id <> p.id and not q.suspended and q.balance >= p.balance)) $$;

-- A crown look covers whatever else is worn, so losing the lead brings the old look straight back.
create or replace function _wearing(who uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_object_agg(i.kind, i.id) from owned o join items i on i.id = o.item where o.person = who and o.worn), '{}'::jsonb)
    || case when _champion(who) then coalesce((select jsonb_object_agg(c.kind, c.kind || '-crown') from _crowns() c
         where not exists (select 1 from crown_off f where f.person = who and f.kind = c.kind)), '{}'::jsonb) else '{}'::jsonb end $$;

create or replace function shop(p_token uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare p people := _who(p_token); top boolean;
begin
  if p.id is null or p.role <> 'player' then return _err('not_signed_in'); end if;
  top := _champion(p.id);
  return jsonb_build_object('balance', p.balance - coalesce((select stack from seats where person = p.id), 0),
    'items', (select jsonb_agg(jsonb_build_object('id', i.id, 'kind', i.kind, 'name', i.name, 'rarity', i.rarity, 'price', i.price,
      'pence', _pence(i.price), 'owned', o.item is not null, 'worn', coalesce(o.worn, false)) order by i.rank, i.kind)
      from items i left join owned o on o.item = i.id and o.person = p.id),
    'crowns', (select jsonb_agg(jsonb_build_object('id', c.kind || '-crown', 'kind', c.kind, 'name', c.name, 'rarity', 'Champion', 'owned', top,
      'worn', top and not exists (select 1 from crown_off f where f.person = p.id and f.kind = c.kind))) from _crowns() c));
end $$;

create or replace function equip(p_token uuid, p_item text, p_on boolean) returns jsonb language plpgsql security definer set search_path = public as $$
declare p people := _who(p_token); i items; v_kind text;
begin
  if p.id is null or p.role <> 'player' then return _err('not_signed_in'); end if;
  select c.kind into v_kind from _crowns() c where c.kind || '-crown' = p_item;
  if v_kind is not null then
    if not _champion(p.id) then return _err('not_owned'); end if;
    if p_on then delete from crown_off where person = p.id and kind = v_kind;
    else insert into crown_off values (p.id, v_kind) on conflict do nothing; end if;
  else
    select i2.* into i from owned o join items i2 on i2.id = o.item where o.person = p.id and o.item = p_item;
    if i.id is null then return _err('not_owned'); end if;
    update owned o set worn = false from items x where o.person = p.id and x.id = o.item and x.kind = i.kind;
    update owned set worn = p_on where person = p.id and item = p_item;
    -- Choosing another look while champion puts the crown one away.
    if p_on and _champion(p.id) then insert into crown_off values (p.id, i.kind) on conflict do nothing; end if;
  end if;
  return jsonb_build_object('wearing', _wearing(p.id));
end $$;

revoke execute on function _crowns(), _champion(uuid) from public, anon, authenticated;
