-- Poker against AI counts as solo play. Run after 003.
create or replace function _title(g text) returns text language sql immutable set search_path = public as $$
  select case g when 'poker' then 'Poker' when 'poker_ai' then 'Poker (solo)' when 'blackjack' then 'Blackjack' when 'roulette' then 'Roulette' when 'higher' then 'Higher or Lower'
    when 'horses' then 'Horse racing' when 'chess' then 'Chess' when 'battleships' then 'Battleships' else 'Game' end $$;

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
  return jsonb_build_object('person', p.id, 'name', p.name, 'stack', s, 'balance', p.balance, 'plate', _wearing(p.id)->>'plate',
    'capped', p.won_day is not distinct from _today() and p.won >= _cap(_today()));
end $$;

create or replace function settle(p_token uuid, p_table uuid, p_hand int, p_deltas jsonb, p_game text default 'poker') returns jsonb language plpgsql security definer set search_path = public as $$
declare d people := _who(p_token); r record; today date := _today(); p people; gained int; amount int;
begin
  if d.id is null then return _err('not_signed_in'); end if;
  if d.role <> 'dealer' then return _err('not_dealer'); end if;
  perform 1 from lobbies where id = p_table and owner = d.id for update;
  if not found then return _err('not_dealer'); end if;
  if not exists (select 1 from hands where lobby = p_table and hand = p_hand) then
    -- Against the house (blackjack, roulette) chips may be won or lost; between players they must add up.
    if (select (coalesce(sum(delta), 0) <> 0 and p_game not in ('blackjack', 'roulette', 'poker_ai')) or count(*) <> count(distinct person)
        from jsonb_to_recordset(p_deltas) as x(person uuid, delta int)) then
      return _refuse('unbalanced', p_table);
    end if;
    for r in select x.delta, s.stack from jsonb_to_recordset(p_deltas) as x(person uuid, delta int)
             left join seats s on s.person = x.person and s.lobby = p_table loop
      if r.stack is null then return _refuse('not_seated', p_table); end if;
      if r.stack + r.delta < 0 then return _refuse('short', p_table); end if;
    end loop;
    for r in select * from jsonb_to_recordset(p_deltas) as x(person uuid, delta int) loop
      amount := r.delta;
      if p_game = 'poker_ai' then
        -- Against AI it is solo play: winnings share the daily cap, and after it the chips are only for practice.
        select * into p from people where id = r.person for update;
        gained := case when p.won_day = today then p.won else 0 end;
        if gained >= _cap(today) then amount := 0;
        elsif amount > 0 then
          amount := least(amount, _cap(today) - gained);
          update people set won_day = today, won = gained + amount where id = r.person;
        end if;
      end if;
      update seats set stack = stack + amount where person = r.person and lobby = p_table;
      update people set balance = balance + amount where id = r.person;
      if amount <> 0 then insert into ledger (person, delta, reason) values (r.person, amount, _title(p_game)); end if;
    end loop;
    insert into hands values (p_table, p_hand);
  end if;
  return jsonb_build_object('stacks', coalesce((select jsonb_object_agg(s.person, s.stack) from seats s
    where s.lobby = p_table and s.person in (select person from jsonb_to_recordset(p_deltas) as x(person uuid))), '{}'::jsonb),
    'suspended', _suspended_at(p_table),
    'capped', coalesce((select jsonb_agg(q.id) from people q where p_game = 'poker_ai' and q.won_day = today and q.won >= _cap(today)
      and q.id in (select person from jsonb_to_recordset(p_deltas) as x(person uuid))), '[]'::jsonb));
end $$;
