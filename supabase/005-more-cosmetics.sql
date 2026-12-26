-- More cosmetics, and three new kinds: horses, roulette balls and chess sets. Run after 004.
insert into items (id, kind, rarity, price, name, rank) values
  ('chips-common2', 'chips', 'Common', 500, 'Bottle cap chips', 1),
  ('chips-uncommon2', 'chips', 'Uncommon', 1500, 'Button chips', 2),
  ('chips-rare2', 'chips', 'Rare', 4000, 'Vinyl record chips', 3),
  ('chips-epic2', 'chips', 'Epic', 10000, 'Cog chips', 4),
  ('chips-legendary2', 'chips', 'Legendary', 25000, 'Ancient coins', 5),
  ('chips-mythic2', 'chips', 'Mythic', 60000, 'Runestone chips', 6),
  ('fleet-common2', 'fleet', 'Common', 500, 'Paper boats', 1),
  ('fleet-uncommon2', 'fleet', 'Uncommon', 1500, 'Rubber duck parade', 2),
  ('fleet-rare2', 'fleet', 'Rare', 4000, 'Viking longships', 3),
  ('fleet-epic2', 'fleet', 'Epic', 10000, 'Shark pack', 4),
  ('fleet-legendary2', 'fleet', 'Legendary', 25000, 'Star cruisers', 5),
  ('fleet-mythic2', 'fleet', 'Mythic', 60000, 'Sea serpents', 6),
  ('plate-common2', 'plate', 'Common', 500, 'Notepaper nameplate', 1),
  ('plate-uncommon2', 'plate', 'Uncommon', 1500, 'Candy cane nameplate', 2),
  ('plate-rare2', 'plate', 'Rare', 4000, 'Circuit nameplate', 3),
  ('plate-epic2', 'plate', 'Epic', 10000, 'Frost nameplate', 4),
  ('plate-legendary2', 'plate', 'Legendary', 25000, 'Royal scroll nameplate', 5),
  ('plate-mythic2', 'plate', 'Mythic', 60000, 'Galaxy nameplate', 6),
  ('horse-common', 'horse', 'Common', 500, 'Dapple grey', 1),
  ('horse-common2', 'horse', 'Common', 500, 'Pinto', 1),
  ('horse-uncommon', 'horse', 'Uncommon', 1500, 'Zebra', 2),
  ('horse-uncommon2', 'horse', 'Uncommon', 1500, 'Reindeer', 2),
  ('horse-rare', 'horse', 'Rare', 4000, 'Unicorn', 3),
  ('horse-rare2', 'horse', 'Rare', 4000, 'Clockwork horse', 3),
  ('horse-epic', 'horse', 'Epic', 10000, 'Bone steed', 4),
  ('horse-epic2', 'horse', 'Epic', 10000, 'Flame stallion', 4),
  ('horse-legendary', 'horse', 'Legendary', 25000, 'Pegasus', 5),
  ('horse-legendary2', 'horse', 'Legendary', 25000, 'Armoured warhorse', 5),
  ('horse-mythic', 'horse', 'Mythic', 60000, 'Dragon mount', 6),
  ('horse-mythic2', 'horse', 'Mythic', 60000, 'Starlight steed', 6),
  ('ball-common', 'ball', 'Common', 500, 'Glass marble', 1),
  ('ball-common2', 'ball', 'Common', 500, 'Wooden bead', 1),
  ('ball-uncommon', 'ball', 'Uncommon', 1500, 'Tennis ball', 2),
  ('ball-uncommon2', 'ball', 'Uncommon', 1500, 'Eight ball', 2),
  ('ball-rare', 'ball', 'Rare', 4000, 'Emerald gem', 3),
  ('ball-rare2', 'ball', 'Rare', 4000, 'Watching eye', 3),
  ('ball-epic', 'ball', 'Epic', 10000, 'Fireball', 4),
  ('ball-epic2', 'ball', 'Epic', 10000, 'Ringed planet', 4),
  ('ball-legendary', 'ball', 'Legendary', 25000, 'Disco ball', 5),
  ('ball-legendary2', 'ball', 'Legendary', 25000, 'Crown jewel', 5),
  ('ball-mythic', 'ball', 'Mythic', 60000, 'Black hole', 6),
  ('ball-mythic2', 'ball', 'Mythic', 60000, 'Dragon eye', 6),
  ('chess-common', 'chess', 'Common', 500, 'Turned wood chess set', 1),
  ('chess-common2', 'chess', 'Common', 500, 'Stone block chess set', 1),
  ('chess-uncommon', 'chess', 'Uncommon', 1500, 'Modern chess set', 2),
  ('chess-uncommon2', 'chess', 'Uncommon', 1500, 'Pixel chess set', 2),
  ('chess-rare', 'chess', 'Rare', 4000, 'Neon chess set', 3),
  ('chess-rare2', 'chess', 'Rare', 4000, 'Origami chess set', 3),
  ('chess-epic', 'chess', 'Epic', 10000, 'Clockwork chess set', 4),
  ('chess-epic2', 'chess', 'Epic', 10000, 'Deep sea chess set', 4),
  ('chess-legendary', 'chess', 'Legendary', 25000, 'Royal jewel chess set', 5),
  ('chess-legendary2', 'chess', 'Legendary', 25000, 'Crystal chess set', 5),
  ('chess-mythic', 'chess', 'Mythic', 60000, 'Dragon court chess set', 6),
  ('chess-mythic2', 'chess', 'Mythic', 60000, 'Celestial chess set', 6);

-- The table is told everything a player has on, so others can see their horse and chess set.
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
  return jsonb_build_object('person', p.id, 'name', p.name, 'stack', s, 'balance', p.balance, 'plate', _wearing(p.id)->>'plate', 'wearing', _wearing(p.id),
    'capped', p.won_day is not distinct from _today() and p.won >= _cap(_today()));
end $$;
