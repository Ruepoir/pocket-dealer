-- Who is online, challenges between phones, and notifications. Run after 005.
alter table people add column last_seen timestamptz, add column reminded_day date;

-- A match between two phones. Both stakes are held from acceptance until it is settled.
create table challenges (id uuid primary key default gen_random_uuid(), from_p uuid not null references people on delete cascade,
  to_p uuid not null references people on delete cascade, game text not null, stake int not null check (stake >= 0),
  status text not null default 'waiting', created timestamptz not null default now(), accepted timestamptz,
  from_said text, to_said text, winner uuid, notified boolean not null default false);
create table push_subs (endpoint text primary key, person uuid not null references people on delete cascade, p256dh text not null, auth text not null,
  challenges boolean not null, reminders boolean not null);
-- Keys the notification sender makes for itself. Nothing but the server can read them.
create table app_keys (name text primary key, value text not null);
alter table challenges enable row level security; alter table push_subs enable row level security; alter table app_keys enable row level security;
revoke all on challenges, push_subs, app_keys from anon, authenticated;

create function _free(who uuid) returns int language sql stable security definer set search_path = public as $$
  select p.balance - coalesce((select stack from seats where person = p.id), 0) from people p where p.id = who $$;

-- Ends a match once: the winner takes both stakes, or (no winner) each gets their own back.
create function _close(c challenges, p_winner uuid, p_status text) returns void language plpgsql security definer set search_path = public as $$
declare who uuid;
begin
  update challenges set status = p_status, winner = p_winner where id = c.id and status = 'accepted';
  if not found then return; end if;
  if c.stake = 0 then return; end if;
  foreach who in array case when p_winner is null then array[c.from_p, c.to_p] else array[p_winner] end loop
    update people set balance = balance + c.stake * (case when p_winner is null then 1 else 2 end) where id = who;
    insert into ledger (person, delta, reason) values (who, c.stake * (case when p_winner is null then 1 else 2 end),
      _title(c.game) || case when p_winner is null then ' challenge (returned)' else ' challenge (won)' end);
  end loop;
end $$;

-- The app calls this every few seconds while it is open: it marks the player online and says what is waiting for them.
create function pulse(p_token uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare p people := _who(p_token); c challenges; inc jsonb; outg jsonb; mat jsonb;
begin
  if p.id is null or p.role <> 'player' then return _err('not_signed_in'); end if;
  update people set last_seen = now() where id = p.id;
  for c in select * from challenges where status = 'accepted' and accepted < now() - interval '24 hours' and p.id in (from_p, to_p) for update loop
    perform _close(c, null, 'void');
  end loop;
  -- A challenger who has been gone ten minutes is no longer waiting.
  update challenges x set status = 'cancelled' from people q where x.status = 'waiting' and q.id = x.from_p and q.last_seen < now() - interval '10 minutes';
  select jsonb_build_object('id', x.id, 'from', q.name, 'game', x.game, 'stake', x.stake) into inc
    from challenges x join people q on q.id = x.from_p where x.to_p = p.id and x.status = 'waiting' order by x.created limit 1;
  select jsonb_build_object('id', x.id, 'to', q.name, 'game', x.game, 'stake', x.stake, 'status', x.status) into outg
    from challenges x join people q on q.id = x.to_p where x.from_p = p.id and x.created > now() - interval '1 day' order by x.created desc limit 1;
  select jsonb_build_object('id', x.id, 'game', x.game, 'stake', x.stake, 'host', x.from_p = p.id,
      'with', (select name from people where id = case when x.from_p = p.id then x.to_p else x.from_p end)) into mat
    from challenges x where x.status = 'accepted' and p.id in (x.from_p, x.to_p) order by x.accepted desc limit 1;
  return jsonb_build_object('me', p.id, 'incoming', inc, 'outgoing', outg, 'match', mat);
end $$;

create function challenge(p_token uuid, p_to uuid, p_game text, p_stake int) returns jsonb language plpgsql security definer set search_path = public as $$
declare p people := _who(p_token); q people; n uuid;
begin
  if p.id is null or p.role <> 'player' then return _err('not_signed_in'); end if;
  select * into p from people where id = p.id for update;
  select * into q from people where id = p_to and house = p.house and role = 'player' and not suspended;
  if q.id is null or q.id = p.id or p_game not in ('chess', 'battleships') or p_stake is null or p_stake < 0 then return _err('bad_challenge'); end if;
  if exists (select 1 from challenges where status = 'waiting' and from_p = p.id or status = 'accepted' and p.id in (from_p, to_p)) then return _err('busy'); end if;
  if p_stake > _free(p.id) or p_stake > _free(q.id) then return _err('short'); end if;
  insert into challenges (from_p, to_p, game, stake) values (p.id, q.id, p_game, p_stake) returning id into n;
  return jsonb_build_object('id', n);
end $$;

create function challenge_cancel(p_token uuid, p_id uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare p people := _who(p_token);
begin
  if p.id is null then return _err('not_signed_in'); end if;
  update challenges set status = 'cancelled' where id = p_id and from_p = p.id and status = 'waiting';
  return jsonb_build_object('ok', found);
end $$;

create function challenge_respond(p_token uuid, p_id uuid, p_accept boolean) returns jsonb language plpgsql security definer set search_path = public as $$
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
    foreach who in array array[c.from_p, c.to_p] loop
      update people set balance = balance - c.stake where id = who;
      insert into ledger (person, delta, reason) values (who, -c.stake, _title(c.game) || ' challenge');
    end loop;
  end if;
  update challenges set status = 'accepted', accepted = now() where id = c.id;
  return jsonb_build_object('ok', true, 'game', c.game);
end $$;

-- Each phone says who won (null for a draw). A loser saying so is believed at once; otherwise both must agree.
create function challenge_report(p_token uuid, p_id uuid, p_winner uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare p people := _who(p_token); c challenges; said text := coalesce(p_winner::text, 'draw'); other uuid;
begin
  if p.id is null then return _err('not_signed_in'); end if;
  select * into c from challenges where id = p_id and p.id in (from_p, to_p) for update;
  if c.id is null or (p_winner is not null and p_winner not in (c.from_p, c.to_p)) then return _err('gone'); end if;
  if c.status <> 'accepted' then return jsonb_build_object('status', c.status); end if;
  other := case when p.id = c.from_p then c.to_p else c.from_p end;
  if p.id = c.from_p then update challenges set from_said = said where id = c.id returning * into c;
  else update challenges set to_said = said where id = c.id returning * into c; end if;
  if p_winner = other then perform _close(c, other, 'done');
  elsif c.from_said is not null and c.to_said is not null then
    if c.from_said = c.to_said then perform _close(c, p_winner, 'done'); else perform _close(c, null, 'void'); end if;
  end if;
  return jsonb_build_object('status', (select status from challenges where id = c.id));
end $$;

-- The challenger's phone runs the game. It swaps the other phone's one-use pass for who they are.
create function challenge_join(p_token uuid, p_id uuid, p_ticket uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare p people := _who(p_token); c challenges; q people;
begin
  if p.id is null then return _err('not_signed_in'); end if;
  select * into c from challenges where id = p_id and from_p = p.id and status in ('accepted', 'done', 'void');
  if c.id is null then return _err('gone'); end if;
  delete from tickets t using people x where t.id = p_ticket and t.person = x.id and x.id = c.to_p and t.expires > now() returning x.id into q.id;
  if q.id is null then return _err('bad_ticket'); end if;
  select * into q from people where id = q.id;
  return jsonb_build_object('person', q.id, 'name', q.name, 'wearing', _wearing(q.id));
end $$;

-- What a phone needs to set up its match.
create function challenge_get(p_token uuid, p_id uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare p people := _who(p_token); c challenges; q people;
begin
  if p.id is null then return _err('not_signed_in'); end if;
  select * into c from challenges where id = p_id and p.id in (from_p, to_p) and status in ('accepted', 'done', 'void');
  if c.id is null then return _err('gone'); end if;
  select * into q from people where id = case when p.id = c.from_p then c.to_p else c.from_p end;
  return jsonb_build_object('game', c.game, 'stake', c.stake, 'status', c.status, 'host', p.id = c.from_p,
    'me', jsonb_build_object('person', p.id, 'name', p.name, 'wearing', _wearing(p.id)),
    'them', jsonb_build_object('person', q.id, 'name', q.name, 'wearing', _wearing(q.id)));
end $$;

create or replace function leaderboard(p_token uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare p people := _who(p_token);
begin
  if p.id is null then return _err('not_signed_in'); end if;
  return jsonb_build_object('rows', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'balance', balance,
      'online', coalesce(last_seen > now() - interval '45 seconds', false), 'wearing', _wearing(id))
      || case when p.role = 'dealer' then jsonb_build_object('suspended', suspended) else '{}'::jsonb end order by balance desc, name)
    from people where house = p.house and role = 'player'), '[]'::jsonb));
end $$;

create function push_save(p_token uuid, p_endpoint text, p_key text, p_auth text, p_challenges boolean, p_reminders boolean) returns jsonb
  language plpgsql security definer set search_path = public as $$
declare p people := _who(p_token);
begin
  if p.id is null or p.role <> 'player' then return _err('not_signed_in'); end if;
  -- The server posts to this address, so only the phone makers' own push services are accepted.
  if coalesce(p_endpoint, '') !~ '^https://([a-z0-9-]+\.)*(push\.apple\.com|googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)/' or length(p_endpoint) > 1000 then
    return _err('bad_push');
  end if;
  if not (p_challenges or p_reminders) then delete from push_subs where endpoint = p_endpoint;
  else
    insert into push_subs values (p_endpoint, p.id, p_key, p_auth, p_challenges, p_reminders)
      on conflict (endpoint) do update set person = excluded.person, p256dh = excluded.p256dh, auth = excluded.auth,
        challenges = excluded.challenges, reminders = excluded.reminders;
  end if;
  return jsonb_build_object('ok', true);
end $$;

revoke execute on function _free(uuid), _close(challenges, uuid, text), pulse(uuid), challenge(uuid, uuid, text, int), challenge_cancel(uuid, uuid),
  challenge_respond(uuid, uuid, boolean), challenge_report(uuid, uuid, uuid), challenge_join(uuid, uuid, uuid), challenge_get(uuid, uuid),
  push_save(uuid, text, text, text, boolean, boolean) from public, anon, authenticated;
grant execute on function pulse(uuid), challenge(uuid, uuid, text, int), challenge_cancel(uuid, uuid), challenge_respond(uuid, uuid, boolean),
  challenge_report(uuid, uuid, uuid), challenge_join(uuid, uuid, uuid), challenge_get(uuid, uuid), push_save(uuid, text, text, text, boolean, boolean)
  to anon, authenticated;

-- The notification sender runs as service_role, which gets only what it uses.
grant select, insert on app_keys to service_role;
grant select on sessions, people to service_role;
grant update (reminded_day) on people to service_role;
grant select, update on challenges to service_role;
grant select, delete on push_subs to service_role;
