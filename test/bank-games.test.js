const test = require('node:test');
const assert = require('node:assert');
const { openDb } = require('./pg.js');
const { randomUUID: uuid } = require('crypto');

async function family() {
  const db = await openDb();
  await db.sql("select setup_house('EMERAD', 'Robin', '9999')");
  const join = async (name, pin) => (await db.rpc('join_house', { p_code: 'EMERAD', p_name: name, p_pin: pin })).token;
  const dealer = await join('Robin', '9999'), asha = await join('Asha', '1111'), ben = await join('Ben', '2222');
  const start = (stake, game = 'blackjack', round = uuid(), ref = uuid(), who = asha) =>
    db.rpc('solo_start', { p_token: who, p_game: game, p_stake: stake, p_round: round, p_ref: ref }).then(r => Object.assign(r, { round }));
  const pay = (round, payout, who = asha) => db.rpc('solo_pay', { p_token: who, p_round: round, p_payout: payout });
  const daily = (who = asha) => db.rpc('daily', { p_token: who });
  const bal = async (who = asha) => (await db.rpc('me', { p_token: who })).balance;
  const cap = async () => (await db.sql("select _cap(_today()) c"))[0].c;
  return { db, dealer, asha, ben, start, pay, daily, bal, cap };
}

test('a streak counts days in a row, pays no chips and remembers the best', async () => {
  const f = await family(), back = days => f.db.sql(`update people set streak_day = streak_day - ${days} where name = 'Asha'`);
  assert.equal((await f.daily()).streak, 1);
  await back(1);
  assert.equal((await f.daily()).streak, 2);
  assert.equal((await f.daily()).streak, 2, 'once a day');
  await back(2);
  const r = await f.daily();
  assert.deepEqual([r.streak, r.best, r.balance], [1, 2, 1000]);
});
test('every seventh day in a row pays 100', async () => {
  const f = await family(), next = async () => { await f.db.sql("update people set streak_day = streak_day - 1 where name = 'Asha'"); return f.daily(); };
  await f.daily();
  for (let day = 2; day <= 6; day++) assert.equal((await next()).bonus, 0);
  assert.deepEqual([(await next()).bonus, await f.bal()], [100, 1100]);
  assert.equal((await f.daily()).bonus, 0);
});
test('the shop sells each thing once, only for chips held, and remembers what is on', async () => {
  const f = await family(), shop = () => f.db.rpc('shop', { p_token: f.asha }),
    buy = item => f.db.rpc('buy', { p_token: f.asha, p_item: item }), equip = (item, on) => f.db.rpc('equip', { p_token: f.asha, p_item: item, p_on: on });
  const items = (await shop()).items;
  assert.equal(items.length, 114);
  const counts = {};
  for (const i of items) counts[i.kind + ' ' + i.rarity] = (counts[i.kind + ' ' + i.rarity] || 0) + 1;
  assert.deepEqual([...new Set(items.map(i => i.kind))].sort(), ['ball', 'chess', 'chips', 'fleet', 'horse', 'plate']);
  assert.ok(Object.keys(counts).length === 36 && Object.entries(counts).every(([k, n]) => n === (k.endsWith(' Legendary') ? 4 : 3)), 'three of each kind at each rarity, and an exclusive');
  assert.deepEqual([...new Set(items.map(i => i.rarity))], ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary', 'Mythic']);
  assert.ok(items.reduce((n, i) => n + i.price, 0) > 200000);
  assert.equal((await buy('plate-mythic')).error, 'short');
  assert.equal((await equip('plate-common', true)).error, 'not_owned');
  assert.equal((await buy('plate-common')).balance, 500);
  assert.equal((await buy('plate-common')).balance, 500, 'not charged twice');
  await equip('plate-common', true);
  assert.equal((await f.daily()).wearing.plate, 'plate-common');
  const table = (await f.db.rpc('open_table', { p_token: f.dealer, p_table: null })).table;
  const seat = await f.db.rpc('sit', { p_token: f.dealer, p_table: table, p_ticket: (await f.db.rpc('ticket', { p_token: f.asha })).ticket });
  assert.equal(seat.plate, 'plate-common');
  assert.deepEqual(seat.wearing, { plate: 'plate-common' }, 'the table is told what a player has on');
  await equip('plate-common', false);
  assert.equal((await f.daily()).wearing.plate, undefined);
});
test('spending in the shop does not earn a top-up that week', async () => {
  const f = await family();
  await f.db.sql("update people set balance = 520 where name = 'Asha'");
  await f.db.rpc('buy', { p_token: f.asha, p_item: 'chips-common' });
  assert.equal((await f.daily()).topup, 0);
});
test('under 50 is raised to 500 once a week', async () => {
  const f = await family(), set = n => f.db.sql(`update people set balance = ${n} where name = 'Asha'`);
  await set(49);
  const r = await f.daily();
  assert.deepEqual([r.topup, r.balance], [451, 500]);
  await set(0);
  assert.equal((await f.daily()).topup, 0);
  await f.db.sql("update people set topup_week = topup_week - 7 where name = 'Asha'");
  assert.equal((await f.daily()).balance, 500);
});
test('the cap is 100 in the week and 200 at weekends', async () => {
  const f = await family();
  const caps = (await f.db.sql("select _cap(d::date) c from generate_series('2026-12-25'::date, '2026-12-28', '1 day') d")).map(r => r.c);
  assert.deepEqual(caps, [100, 200, 200, 100]);
});
test('a solo stake is taken at once and paid back once', async () => {
  const f = await family(), r = await f.start(25);
  assert.equal(await f.bal(), 975);
  assert.equal((await f.pay(r.round, 50)).balance, 1025);
  assert.equal((await f.pay(r.round, 50)).balance, 1025);
});
test('winnings stop at the cap, losses give no room back', async () => {
  const f = await family(), cap = await f.cap();
  for (let i = 0; i < 4; i++) await f.pay((await f.start(25)).round, 0);
  let paid;
  for (let i = 0; i * 25 < cap; i++) paid = await f.pay((await f.start(20, 'roulette')).round, 45);
  assert.equal(paid.won, cap);
  assert.equal(await f.bal(), 900 + cap);
  assert.equal((await f.start(5)).error, 'cap_reached');
  await f.db.sql("update people set won_day = won_day - 1");
  assert.ok((await f.start(5)).ok);
});
test('solo stakes have limits, and a round can only be doubled in blackjack', async () => {
  const f = await family();
  assert.equal((await f.start(26)).error, 'over_limit');
  assert.equal((await f.start(0)).error, 'over_limit');
  assert.equal((await f.start(201, 'poker')).error, 'over_limit');
  assert.ok((await f.start(200, 'poker')).ok);
  const r = await f.start(25), ref = uuid();
  await f.start(25, 'blackjack', r.round, ref); await f.start(25, 'blackjack', r.round, ref);
  assert.equal((await f.db.sql(`select stake from rounds where id = '${r.round}'`))[0].stake, 50);
  const s = await f.start(5, 'roulette');
  assert.equal((await f.start(5, 'roulette', s.round)).error, 'over_limit');
  assert.equal((await f.pay((await f.start(10)).round, 26)).error, 'over_limit');
});
test('chips on a table cannot be staked alone, and rounds are private', async () => {
  const f = await family();
  const table = (await f.db.rpc('open_table', { p_token: f.dealer, p_table: null })).table;
  await f.db.rpc('sit', { p_token: f.dealer, p_table: table, p_ticket: (await f.db.rpc('ticket', { p_token: f.asha })).ticket });
  assert.equal((await f.start(5)).error, 'short');
  const r = await f.start(5, 'higher', uuid(), uuid(), f.ben);
  assert.equal((await f.pay(r.round, 5)).error, 'bad_round');
});
test('house games may create chips at a table, others must balance', async () => {
  const f = await family();
  const table = (await f.db.rpc('open_table', { p_token: f.dealer, p_table: null })).table;
  const a = (await f.db.rpc('sit', { p_token: f.dealer, p_table: table, p_ticket: (await f.db.rpc('ticket', { p_token: f.asha })).ticket })).person;
  const settle = (hand, game, delta) => f.db.rpc('settle', { p_token: f.dealer, p_table: table, p_hand: hand, p_deltas: [{ person: a, delta }], p_game: game });
  assert.equal((await settle(1, 'chess', 50)).error, 'unbalanced');
  assert.equal((await settle(2, 'roulette', 50)).stacks[a], 1050);
  assert.equal((await f.db.sql("select reason from ledger order by id desc limit 1"))[0].reason, 'Roulette');
});

test('poker against AI counts as solo: wins stop at the cap, then nothing moves', async () => {
  const f = await family(), cap = await f.cap();
  const table = (await f.db.rpc('open_table', { p_token: f.dealer, p_table: null })).table;
  const sit = async () => f.db.rpc('sit', { p_token: f.dealer, p_table: table, p_ticket: (await f.db.rpc('ticket', { p_token: f.asha })).ticket });
  const seat = await sit(), a = seat.person;
  assert.equal(seat.capped, false);
  const hand = (n, delta) => f.db.rpc('settle', { p_token: f.dealer, p_table: table, p_hand: n, p_deltas: [{ person: a, delta }], p_game: 'poker_ai' });
  assert.equal((await hand(1, -30)).stacks[a], 970);
  let r = await hand(2, cap - 10);
  assert.deepEqual([r.stacks[a], r.capped], [960 + cap, []]);
  r = await hand(3, 50);
  assert.deepEqual([r.stacks[a], r.capped], [970 + cap, [a]], 'trimmed to the cap');
  r = await hand(4, -40);
  assert.deepEqual([r.stacks[a], await f.bal()], [970 + cap, 970 + cap], 'practice from here');
  assert.equal((await sit()).capped, true);
  await f.db.sql('delete from seats');
  assert.equal((await f.start(5)).error, 'cap_reached', 'the same daily cap as the other solo games');
  assert.equal((await f.db.sql("select reason from ledger order by id desc limit 1"))[0].reason, 'Poker (solo)');
});
