-- Daily streak, Monday top-up, solo games with a daily cap, and settling every table game. Run after 002.
alter table people add column won_day date, add column won int not null default 0,
  add column streak int not null default 0, add column best_streak int not null default 0, add column streak_day date, add column topup_week date;
-- One solo round: the stake is taken when it starts and whatever comes back is paid when it ends.
create table rounds (id uuid primary key, person uuid not null references people on delete cascade,
  game text not null, stake int not null, payout int, at timestamptz not null default now());
alter table rounds enable row level security;
revoke all on rounds from anon, authenticated;

create function _today() returns date language sql stable set search_path = public as $$ select (now() at time zone 'Europe/London')::date $$;
create function _cap(d date) returns int language sql immutable set search_path = public as $$ select case when extract(isodow from d) >= 6 then 200 else 100 end $$;
create function _title(g text) returns text language sql immutable set search_path = public as $$
  select case g when 'poker' then 'Poker' when 'blackjack' then 'Blackjack' when 'roulette' then 'Roulette' when 'higher' then 'Higher or Lower'
    when 'horses' then 'Horse racing' when 'chess' then 'Chess' when 'battleships' then 'Battleships' else 'Game' end $$;

-- The cosmetics shop. Prices live here, so a phone cannot name its own.
create table items (id text primary key, kind text not null, rarity text not null, price int not null, name text not null, rank int not null);
create table owned (person uuid not null references people on delete cascade, item text not null references items,
  worn boolean not null default false, at timestamptz not null default now(), primary key (person, item));
alter table items enable row level security; alter table owned enable row level security;
revoke all on items, owned from anon, authenticated;
insert into items (id, kind, rarity, price, name, rank)
select k.kind || '-' || lower(r.rarity), k.kind, r.rarity, r.price, k.names[r.rank], r.rank
from (values (1,'Common',500), (2,'Uncommon',1500), (3,'Rare',4000), (4,'Epic',10000), (5,'Legendary',25000), (6,'Mythic',60000)) as r(rank, rarity, price),
  (values ('chips', array['Seaside chips','Candy chips','Neon chips','Obsidian chips','Solid gold chips','Galaxy chips']),
          ('fleet', array['Wooden fleet','Arctic fleet','Pirate fleet','Submarine wolfpack','Golden armada','Ghost fleet']),
          ('plate', array['Slate nameplate','Copper nameplate','Emerald nameplate','Flame nameplate','Crown nameplate','Dragon nameplate'])) as k(kind, names);

create function _wearing(who uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(i.kind, i.id), '{}'::jsonb) from owned o join items i on i.id = o.item where o.person = who and o.worn $$;

create function shop(p_token uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare p people := _who(p_token);
begin
  if p.id is null or p.role <> 'player' then return _err('not_signed_in'); end if;
  return jsonb_build_object('balance', p.balance - coalesce((select stack from seats where person = p.id), 0),
    'items', (select jsonb_agg(jsonb_build_object('id', i.id, 'kind', i.kind, 'name', i.name, 'rarity', i.rarity, 'price', i.price,
      'owned', o.item is not null, 'worn', coalesce(o.worn, false)) order by i.rank, i.kind)
      from items i left join owned o on o.item = i.id and o.person = p.id));
end $$;

create function buy(p_token uuid, p_item text) returns jsonb language plpgsql security definer set search_path = public as $$
declare p people := _who(p_token); i items; held int;
begin
  if p.id is null or p.role <> 'player' then return _err('not_signed_in'); end if;
  select * into p from people where id = p.id for update;
  select * into i from items where id = p_item;
  if i.id is null then return _err('not_owned'); end if;
  if not exists (select 1 from owned where person = p.id and item = i.id) then
    held := coalesce((select stack from seats where person = p.id), 0);
    if i.price > p.balance - held then return _err('short'); end if;
    insert into owned (person, item) values (p.id, i.id);
    update people set balance = balance - i.price where id = p.id returning balance into p.balance;
    insert into ledger (person, delta, reason) values (p.id, -i.price, 'Bought ' || i.name);
  end if;
  return jsonb_build_object('balance', p.balance);
end $$;

create function equip(p_token uuid, p_item text, p_on boolean) returns jsonb language plpgsql security definer set search_path = public as $$
declare p people := _who(p_token); i items;
begin
  if p.id is null or p.role <> 'player' then return _err('not_signed_in'); end if;
  select i2.* into i from owned o join items i2 on i2.id = o.item where o.person = p.id and o.item = p_item;
  if i.id is null then return _err('not_owned'); end if;
  update owned o set worn = false from items x where o.person = p.id and x.id = o.item and x.kind = i.kind;
  update owned set worn = p_on where person = p.id and item = p_item;
  return jsonb_build_object('wearing', _wearing(p.id));
end $$;

-- Called when a player opens the app: counts the streak, pays 100 on every seventh day in a row, and does the weekly top-up.
create function daily(p_token uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare p people := _who(p_token); today date := _today(); week date; topup int := 0; bonus int := 0; held int;
begin
  if p.id is null or p.role <> 'player' then return _err('not_signed_in'); end if;
  select * into p from people where id = p.id for update;
  week := date_trunc('week', today)::date;
  if p.topup_week is distinct from week then
    if p.balance < 50 and not exists (select 1 from owned where person = p.id and at > now() - interval '7 days') then
      topup := 500 - p.balance;
    end if;
  end if;
  if p.streak_day is distinct from today then
    p.streak := case when p.streak_day = today - 1 then p.streak + 1 else 1 end;
    if p.streak % 7 = 0 then bonus := 100; end if;
  end if;
  update people set balance = balance + topup + bonus, streak = p.streak, best_streak = greatest(best_streak, p.streak), streak_day = today, topup_week = week
    where id = p.id returning balance, best_streak into p.balance, p.best_streak;
  if topup > 0 then insert into ledger (person, delta, reason) values (p.id, topup, 'Weekly top-up'); end if;
  if bonus > 0 then insert into ledger (person, delta, reason) values (p.id, bonus, 'Daily streak'); end if;
  held := coalesce((select stack from seats where person = p.id), 0);
  return jsonb_build_object('balance', p.balance, 'available', p.balance - held, 'streak', p.streak, 'best', p.best_streak, 'topup', topup, 'bonus', bonus, 'wearing', _wearing(p.id),
    'won', case when p.won_day = today then p.won else 0 end, 'cap', _cap(today));
end $$;

-- Take a stake for a solo round (or add to it, for doubling and splitting in blackjack). p_ref makes a repeat harmless.
create function solo_start(p_token uuid, p_game text, p_stake int, p_round uuid, p_ref uuid) returns jsonb
  language plpgsql security definer set search_path = public as $$
declare p people := _who(p_token); r rounds; o rounds; today date := _today(); won int; held int; top int;
begin
  if p.id is null or p.role <> 'player' then return _err('not_signed_in'); end if;
  select * into p from people where id = p.id for update;
  won := case when p.won_day = today then p.won else 0 end;
  if exists (select 1 from adjustments where ref = p_ref) then
    return jsonb_build_object('ok', true, 'balance', p.balance, 'won', won, 'cap', _cap(today));
  end if;
  top := case p_game when 'poker' then 200 when 'blackjack' then 25 when 'roulette' then 25 when 'higher' then 25 end;
  if top is null or p_stake is null or p_stake < 1 or p_stake > top then return _err('over_limit'); end if;
  held := coalesce((select stack from seats where person = p.id), 0);
  if p_stake > p.balance - held then return _err('short'); end if;
  select * into r from rounds where id = p_round;
  if r.id is null then
    if won >= _cap(today) then return _err('cap_reached'); end if;
    -- A round left unfinished is lost, and shows in the history.
    for o in select * from rounds where person = p.id and payout is null loop
      insert into ledger (person, delta, reason) values (p.id, -o.stake, _title(o.game) || ' (left)');
      update rounds set payout = 0 where id = o.id;
    end loop;
    insert into rounds (id, person, game, stake) values (p_round, p.id, p_game, p_stake);
  else
    if r.person <> p.id or r.payout is not null then return _err('bad_round'); end if;
    if r.game <> 'blackjack' or p_game <> 'blackjack' or r.stake + p_stake > 200 then return _err('over_limit'); end if;
    update rounds set stake = stake + p_stake where id = r.id;
  end if;
  insert into adjustments values (p_ref);
  update people set balance = balance - p_stake where id = p.id;
  return jsonb_build_object('ok', true, 'balance', p.balance - p_stake, 'won', won, 'cap', _cap(today));
end $$;

create function solo_pay(p_token uuid, p_round uuid, p_payout int) returns jsonb language plpgsql security definer set search_path = public as $$
declare p people := _who(p_token); r rounds; today date := _today(); gain_total int; gain int; pay int; most numeric;
begin
  if p.id is null or p.role <> 'player' then return _err('not_signed_in'); end if;
  select * into p from people where id = p.id for update;
  gain_total := case when p.won_day = today then p.won else 0 end;
  select * into r from rounds where id = p_round and person = p.id;
  if r.id is null then return _err('bad_round'); end if;
  if r.payout is not null then
    return jsonb_build_object('payout', r.payout, 'balance', p.balance, 'won', gain_total, 'cap', _cap(today), 'trimmed', false);
  end if;
  most := case r.game when 'poker' then 10 when 'roulette' then 36 when 'higher' then 13 else 2.5 end;
  if p_payout is null or p_payout < 0 or p_payout > r.stake * most then return _err('over_limit'); end if;
  gain := p_payout - r.stake;
  pay := p_payout;
  if gain > 0 then
    gain := least(gain, greatest(_cap(today) - gain_total, 0));
    pay := r.stake + gain;
    gain_total := gain_total + gain;
  end if;
  update rounds set payout = pay where id = r.id;
  update people set balance = balance + pay, won_day = today, won = gain_total where id = p.id returning balance into p.balance;
  if pay <> r.stake then insert into ledger (person, delta, reason) values (p.id, pay - r.stake, _title(r.game) || ' (solo)'); end if;
  return jsonb_build_object('payout', pay, 'balance', p.balance, 'won', gain_total, 'cap', _cap(today), 'trimmed', pay < p_payout);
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
  return jsonb_build_object('person', p.id, 'name', p.name, 'stack', s, 'balance', p.balance, 'plate', _wearing(p.id)->>'plate');
end $$;

drop function settle(uuid, uuid, int, jsonb);
create function settle(p_token uuid, p_table uuid, p_hand int, p_deltas jsonb, p_game text default 'poker') returns jsonb language plpgsql security definer set search_path = public as $$
declare d people := _who(p_token); r record;
begin
  if d.id is null then return _err('not_signed_in'); end if;
  if d.role <> 'dealer' then return _err('not_dealer'); end if;
  perform 1 from lobbies where id = p_table and owner = d.id for update;
  if not found then return _err('not_dealer'); end if;
  if not exists (select 1 from hands where lobby = p_table and hand = p_hand) then
    -- Against the house (blackjack, roulette) chips may be won or lost; between players they must add up.
    if (select (coalesce(sum(delta), 0) <> 0 and p_game not in ('blackjack', 'roulette')) or count(*) <> count(distinct person)
        from jsonb_to_recordset(p_deltas) as x(person uuid, delta int)) then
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
      if r.delta <> 0 then insert into ledger (person, delta, reason) values (r.person, r.delta, _title(p_game)); end if;
    end loop;
    insert into hands values (p_table, p_hand);
  end if;
  return jsonb_build_object('stacks', coalesce((select jsonb_object_agg(s.person, s.stack) from seats s
    where s.lobby = p_table and s.person in (select person from jsonb_to_recordset(p_deltas) as x(person uuid))), '{}'::jsonb),
    'suspended', _suspended_at(p_table));
end $$;

revoke execute on function _wearing(uuid), shop(uuid), buy(uuid, text), equip(uuid, text, boolean), _today(), _cap(date), _title(text), daily(uuid), solo_start(uuid, text, int, uuid, uuid), solo_pay(uuid, uuid, int),
  settle(uuid, uuid, int, jsonb, text) from public, anon, authenticated;
grant execute on function shop(uuid), buy(uuid, text), equip(uuid, text, boolean), daily(uuid), solo_start(uuid, text, int, uuid, uuid), solo_pay(uuid, uuid, int), settle(uuid, uuid, int, jsonb, text)
  to anon, authenticated;
