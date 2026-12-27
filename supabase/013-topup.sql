-- Top-up chips are kept apart: they can be bet like any others, but not spent in the shop or sent. Run after 012.
-- people.balance is still everything held; people.topped is the part of it that came from the Monday top-up.
alter table people add column topped int not null default 0;
alter table rounds add column topped int not null default 0;
alter table challenges add column from_topped int not null default 0, add column to_topped int not null default 0;

-- Whatever takes chips away takes top-up chips first, so winnings are never the first to go.
create function _topped_first() returns trigger language plpgsql set search_path = public as $$
begin
  if new.balance < old.balance and new.topped = old.topped then
    new.topped := greatest(0, old.topped - (old.balance - new.balance));
  end if;
  new.topped := greatest(0, least(new.topped, coalesce(new.balance, 0)));
  return new;
end $$;
create trigger topped_first before update on people for each row execute function _topped_first();
revoke execute on function _topped_first() from public, anon, authenticated;


create or replace function shop(p_token uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare p people := _who(p_token); top boolean;
begin
  if p.id is null or p.role <> 'player' then return _err('not_signed_in'); end if;
  top := _champion(p.id);
  return jsonb_build_object('balance', greatest(p.balance - p.topped - coalesce((select stack from seats where person = p.id), 0), 0), 'topped', p.topped,
    'items', (select jsonb_agg(jsonb_build_object('id', i.id, 'kind', i.kind, 'name', i.name, 'rarity', i.rarity, 'price', i.price,
      'pence', _pence(i.price), 'owned', o.item is not null, 'worn', coalesce(o.worn, false)) order by i.rank, i.kind)
      from items i left join owned o on o.item = i.id and o.person = p.id),
    'crowns', (select jsonb_agg(jsonb_build_object('id', c.kind || '-crown', 'kind', c.kind, 'name', c.name, 'rarity', 'Champion', 'owned', top,
      'worn', top and not exists (select 1 from crown_off f where f.person = p.id and f.kind = c.kind))) from _crowns() c));
end $$;

create or replace function buy(p_token uuid, p_item text) returns jsonb language plpgsql security definer set search_path = public as $$
declare p people := _who(p_token); i items; held int;
begin
  if p.id is null or p.role <> 'player' then return _err('not_signed_in'); end if;
  select * into p from people where id = p.id for update;
  select * into i from items where id = p_item;
  if i.id is null then return _err('not_owned'); end if;
  if not exists (select 1 from owned where person = p.id and item = i.id) then
    held := coalesce((select stack from seats where person = p.id), 0);
    if i.price > p.balance - held then return _err('short'); end if;
    if i.price > p.balance - held - p.topped then return _err('topup_only'); end if;
    insert into owned (person, item) values (p.id, i.id);
    update people set balance = balance - i.price where id = p.id returning balance into p.balance;
    update people set topped = p.topped where id = p.id;
    insert into ledger (person, delta, reason) values (p.id, -i.price, 'Bought ' || i.name);
  end if;
  return jsonb_build_object('balance', greatest(p.balance - p.topped, 0));
end $$;

create or replace function daily(p_token uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare p people := _who(p_token); today date := _today(); week date; topup int := 0; bonus int := 0; held int;
begin
  if p.id is null or p.role <> 'player' then return _err('not_signed_in'); end if;
  select * into p from people where id = p.id for update;
  week := date_trunc('week', today)::date;
  if p.topup_week is distinct from week then
    if p.balance < 50 then
      topup := 500 - p.balance;
    end if;
  end if;
  if p.streak_day is distinct from today then
    p.streak := case when p.streak_day = today - 1 then p.streak + 1 else 1 end;
    if p.streak % 7 = 0 then bonus := 100; end if;
  end if;
  update people set balance = balance + topup + bonus, topped = topped + topup, streak = p.streak, best_streak = greatest(best_streak, p.streak), streak_day = today, topup_week = week
    where id = p.id returning balance, best_streak, topped into p.balance, p.best_streak, p.topped;
  if topup > 0 then insert into ledger (person, delta, reason) values (p.id, topup, 'Weekly top-up'); end if;
  if bonus > 0 then insert into ledger (person, delta, reason) values (p.id, bonus, 'Daily streak'); end if;
  held := coalesce((select stack from seats where person = p.id), 0);
  return jsonb_build_object('balance', p.balance, 'available', p.balance - held, 'streak', p.streak, 'best', p.best_streak, 'topup', topup, 'topped', p.topped, 'bonus', bonus, 'wearing', _wearing(p.id),
    'won', case when p.won_day = today then p.won else 0 end, 'cap', _cap(today));
end $$;

create or replace function solo_start(p_token uuid, p_game text, p_stake int, p_round uuid, p_ref uuid) returns jsonb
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
  update rounds set topped = topped + least(p.topped, p_stake) where id = p_round;
  update people set balance = balance - p_stake where id = p.id;
  return jsonb_build_object('ok', true, 'balance', p.balance - p_stake, 'won', won, 'cap', _cap(today));
end $$;

create or replace function solo_pay(p_token uuid, p_round uuid, p_payout int) returns jsonb language plpgsql security definer set search_path = public as $$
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
  update people set balance = balance + pay, topped = topped + r.topped - least(greatest(r.stake - pay, 0), r.topped), won_day = today, won = gain_total where id = p.id returning balance into p.balance;
  if pay <> r.stake then insert into ledger (person, delta, reason) values (p.id, pay - r.stake, _title(r.game) || ' (solo)'); end if;
  return jsonb_build_object('payout', pay, 'balance', p.balance, 'won', gain_total, 'cap', _cap(today), 'trimmed', pay < p_payout);
end $$;

create or replace function _close(c challenges, p_winner uuid, p_status text) returns void language plpgsql security definer set search_path = public as $$
declare who uuid;
begin
  update challenges set status = p_status, winner = p_winner where id = c.id and status = 'accepted';
  if not found then return; end if;
  if c.stake = 0 then return; end if;
  foreach who in array case when p_winner is null then array[c.from_p, c.to_p] else array[p_winner] end loop
    update people set balance = balance + c.stake * (case when p_winner is null then 1 else 2 end),
      topped = topped + case when who = c.from_p then c.from_topped else c.to_topped end where id = who;
    insert into ledger (person, delta, reason) values (who, c.stake * (case when p_winner is null then 1 else 2 end),
      _title(c.game) || case when p_winner is null then ' challenge (returned)' else ' challenge (won)' end);
  end loop;
end $$;

create or replace function challenge_respond(p_token uuid, p_id uuid, p_accept boolean) returns jsonb language plpgsql security definer set search_path = public as $$
declare p people := _who(p_token); c challenges; who uuid;
begin
  if p.id is null then return _err('not_signed_in'); end if;
  select * into c from challenges where id = p_id and to_p = p.id and status = 'waiting' for update;
  if c.id is null then return _err('gone'); end if;
  if not p_accept then update challenges set status = 'declined' where id = c.id; return jsonb_build_object('ok', true); end if;
  perform 1 from people where id in (c.from_p, c.to_p) order by id for update;
  if exists (select 1 from challenges where status = 'accepted' and (c.to_p in (from_p, to_p) or c.from_p in (from_p, to_p))) then return _err('busy'); end if;
  if c.stake > _free(c.from_p) or c.stake > _free(c.to_p) then return _err('short'); end if;
  if c.stake > 0 then
    update challenges set from_topped = least((select topped from people where id = c.from_p), c.stake),
      to_topped = least((select topped from people where id = c.to_p), c.stake) where id = c.id;
    foreach who in array array[c.from_p, c.to_p] loop
      update people set balance = balance - c.stake where id = who;
      insert into ledger (person, delta, reason) values (who, -c.stake, _title(c.game) || ' challenge');
    end loop;
  end if;
  update challenges set status = 'accepted', accepted = now() where id = c.id;
  return jsonb_build_object('ok', true, 'game', c.game);
end $$;

create or replace function send_chips(p_token uuid, p_to uuid, p_amount int, p_ref uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare p people := _who(p_token); t people; held int;
begin
  if p.id is null or p.role <> 'player' then return _err('not_signed_in'); end if;
  if p_amount is null or p_amount <= 0 or p_amount > 1000000 then return _err('bad_amount'); end if;
  -- Both rows are locked in one order, so two people sending to each other can't deadlock.
  perform 1 from people where id in (p.id, p_to) order by id for update;
  select * into p from people where id = p.id;
  select * into t from people where id = p_to and house = p.house and role = 'player' and id <> p.id and not suspended;
  if t.id is null or p.suspended then return _err('no_player'); end if;
  held := coalesce((select stack from seats where person = p.id), 0);
  if not exists (select 1 from adjustments where ref = p_ref) then
    if p.balance - held - p_amount < 500 then return _err('keep_500'); end if;
    if p_amount > p.balance - held - p.topped then return _err('topup_only'); end if;
    insert into adjustments values (p_ref);
    update people set balance = balance - p_amount where id = p.id returning balance into p.balance;
    update people set topped = p.topped where id = p.id;
    update people set balance = balance + p_amount where id = t.id;
    insert into ledger (person, delta, reason) values (p.id, -p_amount, 'Sent to ' || t.name), (t.id, p_amount, 'From ' || p.name);
  end if;
  return jsonb_build_object('balance', p.balance - held);
end $$;
