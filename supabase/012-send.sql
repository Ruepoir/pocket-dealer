-- Players sending chips to each other. Run after 011.
-- The sender always keeps 500, the weekly top-up figure, so passing chips around can't create a top-up.
create function send_chips(p_token uuid, p_to uuid, p_amount int, p_ref uuid) returns jsonb language plpgsql security definer set search_path = public as $$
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
    insert into adjustments values (p_ref);
    update people set balance = balance - p_amount where id = p.id returning balance into p.balance;
    update people set balance = balance + p_amount where id = t.id;
    insert into ledger (person, delta, reason) values (p.id, -p_amount, 'Sent to ' || t.name), (t.id, p_amount, 'From ' || p.name);
  end if;
  return jsonb_build_object('balance', p.balance - held);
end $$;

revoke execute on function send_chips(uuid, uuid, int, uuid) from public, anon, authenticated;
grant execute on function send_chips(uuid, uuid, int, uuid) to anon, authenticated;
