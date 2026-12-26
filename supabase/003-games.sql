-- Daily streak, Monday top-up, solo games with a daily cap, and settling every table game. Run after 002.
alter table people add column won_day date, add column won int not null default 0,
  add column streak int not null default 0, add column streak_day date, add column topup_week date;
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

-- Called when a player opens the app: streak bonus (from the second day in a row) and the weekly top-up.
create function daily(p_token uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare p people := _who(p_token); today date := _today(); week date; bonus int := 0; topup int := 0; held int;
begin
  if p.id is null or p.role <> 'player' then return _err('not_signed_in'); end if;
  select * into p from people where id = p.id for update;
  week := date_trunc('week', today)::date;
  if p.topup_week is distinct from week then
    if p.balance < 50 then topup := 500 - p.balance; end if;
  end if;
  if p.streak_day is distinct from today then
    p.streak := case when p.streak_day = today - 1 then p.streak + 1 else 1 end;
    if p.streak > 1 then bonus := 10 * least(p.streak, 7); end if;
  end if;
  update people set balance = balance + topup + bonus, streak = p.streak, streak_day = today, topup_week = week
    where id = p.id returning balance into p.balance;
  if topup > 0 then insert into ledger (person, delta, reason) values (p.id, topup, 'Weekly top-up'); end if;
  if bonus > 0 then insert into ledger (person, delta, reason) values (p.id, bonus, 'Daily streak'); end if;
  held := coalesce((select stack from seats where person = p.id), 0);
  return jsonb_build_object('balance', p.balance, 'available', p.balance - held, 'streak', p.streak, 'bonus', bonus, 'topup', topup,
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

revoke execute on function _today(), _cap(date), _title(text), daily(uuid), solo_start(uuid, text, int, uuid, uuid), solo_pay(uuid, uuid, int),
  settle(uuid, uuid, int, jsonb, text) from public, anon, authenticated;
grant execute on function daily(uuid), solo_start(uuid, text, int, uuid, uuid), solo_pay(uuid, uuid, int), settle(uuid, uuid, int, jsonb, text)
  to anon, authenticated;
