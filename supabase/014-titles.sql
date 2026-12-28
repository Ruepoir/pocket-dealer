-- Titles: earned by playing, never bought. The top of each ladder gives an unobtainable look. Run after 013.
create table titles (id text primary key, ladder text not null, need int not null default 1, reward text);
create table earned (person uuid not null references people on delete cascade, title text not null references titles,
  seen boolean not null default false, at timestamptz not null default now(), primary key (person, title));
create table tallies (person uuid not null references people on delete cascade, ladder text not null, n int not null default 0, primary key (person, ladder));
-- Who has played at each table, for the titles that are about how a visit ended.
create table visits (lobby uuid not null, person uuid not null references people on delete cascade, entered int not null,
  stack int not null default 0, won_poker boolean not null default false, primary key (lobby, person));
alter table people add column title text references titles;
alter table titles enable row level security; alter table earned enable row level security;
alter table tallies enable row level security; alter table visits enable row level security;
revoke all on titles, earned, tallies, visits from anon, authenticated;

insert into items (id, kind, rarity, price, name, rank) values
  ('plate-shop', 'plate', 'Unobtainable', 0, 'Gilded patron', 90), ('chips-poker', 'chips', 'Unobtainable', 0, 'Master''s chips', 90),
  ('plate-bj', 'plate', 'Unobtainable', 0, 'Natural twenty-one', 91), ('ball-wheel', 'ball', 'Unobtainable', 0, 'Wheel of fortune', 90),
  ('horse-derby', 'horse', 'Unobtainable', 0, 'Derby champion', 90), ('chess-grand', 'chess', 'Unobtainable', 0, 'Grandmaster set', 90),
  ('fleet-admiral', 'fleet', 'Unobtainable', 0, 'Admiral''s fleet', 90);

insert into titles (id, ladder, need, reward) values
  ('shop-1', 'shop', 1, null), ('shop-2', 'shop', 5, null), ('shop-3', 'shop', 0, 'plate-shop'),
  ('poker-1', 'poker', 5, null), ('poker-2', 'poker', 25, null), ('poker-3', 'poker', 100, 'chips-poker'),
  ('blackjack-1', 'blackjack', 5, null), ('blackjack-2', 'blackjack', 25, null), ('blackjack-3', 'blackjack', 100, 'plate-bj'),
  ('roulette-1', 'roulette', 5, null), ('roulette-2', 'roulette', 25, null), ('roulette-3', 'roulette', 100, 'ball-wheel'),
  ('horses-1', 'horses', 3, null), ('horses-2', 'horses', 10, null), ('horses-3', 'horses', 30, 'horse-derby'),
  ('chess-1', 'chess', 1, null), ('chess-2', 'chess', 10, null), ('chess-3', 'chess', 30, 'chess-grand'),
  ('battleships-1', 'battleships', 1, null), ('battleships-2', 'battleships', 10, null), ('battleships-3', 'battleships', 30, 'fleet-admiral'),
  ('squeezer', 'unique', 1, null), ('high-roller', 'unique', 1, null), ('cash-cow', 'unique', 1, null);

-- An unobtainable look can only arrive with its title, never through a purchase.
create function _guard_owned() returns trigger language plpgsql set search_path = public as $$
begin
  if (select price from items where id = new.item) = 0 and coalesce(current_setting('emerald.grant', true), '') <> 'on' then
    raise exception 'That cannot be bought';
  end if;
  return new;
end $$;
create trigger guard_owned before insert on owned for each row execute function _guard_owned();

create function _award(who uuid, what text) returns void language plpgsql security definer set search_path = public as $$
declare r text;
begin
  if not exists (select 1 from people where id = who and role = 'player') then return; end if;
  insert into earned (person, title) values (who, what) on conflict do nothing;
  if not found then return; end if;
  select reward into r from titles where id = what;
  if r is not null then
    perform set_config('emerald.grant', 'on', true);
    insert into owned (person, item) values (who, r) on conflict do nothing;
    perform set_config('emerald.grant', '', true);
  end if;
end $$;

-- Wins are read from the history, so every game counts the same way however it was paid.
create function _ladder(reason text) returns text language sql immutable set search_path = public as $$
  select case reason when 'Poker' then 'poker' when 'Poker (solo)' then 'poker'
    when 'Blackjack' then 'blackjack' when 'Blackjack (solo)' then 'blackjack'
    when 'Roulette' then 'roulette' when 'Roulette (solo)' then 'roulette' when 'Horse racing' then 'horses'
    when 'Chess' then 'chess' when 'Chess challenge (won)' then 'chess'
    when 'Battleships' then 'battleships' when 'Battleships challenge (won)' then 'battleships' end $$;

create function _count_wins(who uuid, l text, more int) returns void language plpgsql security definer set search_path = public as $$
declare total int; t record;
begin
  insert into tallies (person, ladder, n) values (who, l, more)
    on conflict (person, ladder) do update set n = tallies.n + more returning n into total;
  for t in select id from titles where ladder = l and need <= total order by need loop perform _award(who, t.id); end loop;
end $$;

create function _on_ledger() returns trigger language plpgsql security definer set search_path = public as $$
declare l text := _ladder(new.reason);
begin
  if new.delta > 0 and l is not null then
    perform _count_wins(new.person, l, 1);
    if new.reason = 'Poker' then update visits v set won_poker = true from seats s where s.person = new.person and v.person = s.person and v.lobby = s.lobby; end if;
  end if;
  return new;
end $$;
create trigger on_ledger after insert on ledger for each row execute function _on_ledger();

create function _shop_titles(who uuid) returns void language plpgsql security definer set search_path = public as $$
declare bought int;
begin
  select count(*) into bought from owned o join items i on i.id = o.item where o.person = who and i.price > 0;
  if bought >= 1 then perform _award(who, 'shop-1'); end if;
  if bought >= 5 then perform _award(who, 'shop-2'); end if;
  if exists (select 1 from items i left join owned o on o.item = i.id and o.person = who where i.price > 0
             group by i.kind having count(*) = count(o.item)) then perform _award(who, 'shop-3'); end if;
end $$;
create function _on_owned() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select price from items where id = new.item) > 0 then perform _shop_titles(new.person); end if;
  return new;
end $$;
create trigger on_owned after insert on owned for each row execute function _on_owned();

create function _on_seat() returns trigger language plpgsql security definer set search_path = public as $$
declare v visits; have int;
begin
  if tg_op = 'DELETE' then
    select balance into have from people where id = old.person;
    select * into v from visits where lobby = old.lobby and person = old.person;
    if have is null or v.person is null then return old; end if;
    update visits set stack = old.stack where lobby = old.lobby and person = old.person;
    if v.entered > 2000 and have = 0 then perform _award(old.person, 'cash-cow'); end if;
    if v.won_poker and old.stack > 0 and exists (select 1 from visits where lobby = old.lobby and person <> old.person)
       and not exists (select 1 from visits where lobby = old.lobby and person <> old.person and stack > 0) then
      perform _award(old.person, 'squeezer');
    end if;
    return old;
  end if;
  insert into visits (lobby, person, entered, stack) values (new.lobby, new.person, (select balance from people where id = new.person), new.stack)
    on conflict (lobby, person) do update set stack = excluded.stack,
      -- Coming back after leaving starts a new visit; a reconnect keeps the old one.
      entered = case when tg_op = 'INSERT' then excluded.entered else visits.entered end,
      won_poker = case when tg_op = 'INSERT' then false else visits.won_poker end;
  return new;
end $$;
create trigger on_seat_set after insert or update on seats for each row execute function _on_seat();
create trigger on_seat_gone after delete on seats for each row execute function _on_seat();

-- A challenge with over 2000 at stake that leaves nothing behind is a Cash Cow too.
create function _on_challenge() returns trigger language plpgsql security definer set search_path = public as $$
declare loser uuid;
begin
  if new.status = 'done' and old.status = 'accepted' and new.winner is not null and new.stake > 2000 then
    loser := case when new.winner = new.from_p then new.to_p else new.from_p end;
    if (select balance from people where id = loser) = 0 then perform _award(loser, 'cash-cow'); end if;
  end if;
  return new;
end $$;
create trigger on_challenge after update on challenges for each row execute function _on_challenge();

create or replace function _wearing(who uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_object_agg(i.kind, i.id) from owned o join items i on i.id = o.item where o.person = who and o.worn), '{}'::jsonb)
    || case when _champion(who) then coalesce((select jsonb_object_agg(c.kind, c.kind || '-crown') from _crowns() c
         where not exists (select 1 from crown_off f where f.person = who and f.kind = c.kind)), '{}'::jsonb) else '{}'::jsonb end
    || coalesce((select jsonb_build_object('title', title) from people where id = who and title is not null), '{}'::jsonb) $$;

create function titles(p_token uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare p people := _who(p_token); fresh jsonb;
begin
  if p.id is null or p.role <> 'player' then return _err('not_signed_in'); end if;
  with told as (update earned set seen = true where person = p.id and not seen returning title)
    select coalesce(jsonb_agg(title order by title), '[]'::jsonb) into fresh from told;
  return jsonb_build_object('fresh', fresh, 'worn', p.title,
    'earned', coalesce((select jsonb_agg(title order by at, title) from earned where person = p.id), '[]'::jsonb),
    'counts', coalesce((select jsonb_object_agg(ladder, n) from tallies where person = p.id), '{}'::jsonb)
      || jsonb_build_object('shop', (select count(*) from owned o join items i on i.id = o.item where o.person = p.id and i.price > 0)));
end $$;

create function wear_title(p_token uuid, p_title text) returns jsonb language plpgsql security definer set search_path = public as $$
declare p people := _who(p_token);
begin
  if p.id is null or p.role <> 'player' then return _err('not_signed_in'); end if;
  if p_title is not null and not exists (select 1 from earned where person = p.id and title = p_title) then return _err('not_owned'); end if;
  update people set title = p_title where id = p.id;
  return jsonb_build_object('ok', true);
end $$;

-- What only the table can see: a bet of over 1000 on one roulette number.
create function feat(p_token uuid, p_table uuid, p_person uuid, p_feat text) returns jsonb language plpgsql security definer set search_path = public as $$
declare d people := _who(p_token);
begin
  if d.id is null then return _err('not_signed_in'); end if;
  if d.role <> 'dealer' or not exists (select 1 from lobbies where id = p_table and owner = d.id) then return _err('not_dealer'); end if;
  if p_feat <> 'high-roller' or not exists (select 1 from seats where person = p_person and lobby = p_table) then return _err('not_seated'); end if;
  perform _award(p_person, p_feat);
  return jsonb_build_object('ok', true);
end $$;

revoke execute on function _guard_owned(), _award(uuid, text), _ladder(text), _count_wins(uuid, text, int), _on_ledger(), _shop_titles(uuid), _on_owned(),
  _on_seat(), _on_challenge(), _wearing(uuid), titles(uuid), wear_title(uuid, text), feat(uuid, uuid, uuid, text) from public, anon, authenticated;
grant execute on function titles(uuid), wear_title(uuid, text), feat(uuid, uuid, uuid, text) to anon, authenticated;

-- What people have already done counts.
insert into tallies (person, ladder, n)
  select person, _ladder(reason), count(*) from ledger where delta > 0 and _ladder(reason) is not null group by person, _ladder(reason);
select _award(t.person, i.id) from tallies t join titles i on i.ladder = t.ladder and i.need <= t.n;
select _shop_titles(id) from people where role = 'player';
