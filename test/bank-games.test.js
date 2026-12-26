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

test('the first day pays nothing, each day in a row pays more, a missed day restarts', async () => {
  const f = await family(), back = days => f.db.sql(`update people set streak_day = streak_day - ${days} where name = 'Asha'`);
  assert.deepEqual([(await f.daily()).streak, await f.bal()], [1, 1000]);
  await back(1);
  let r = await f.daily();
  assert.deepEqual([r.streak, r.bonus, r.balance], [2, 20, 1020]);
  assert.equal((await f.daily()).bonus, 0, 'once a day');
  await f.db.sql("update people set streak = 20 where name = 'Asha'"); await back(1);
  assert.equal((await f.daily()).bonus, 70, 'at most 70');
  await back(2);
  r = await f.daily();
  assert.deepEqual([r.streak, r.bonus], [1, 0]);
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
