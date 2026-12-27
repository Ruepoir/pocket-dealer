const test = require('node:test'), assert = require('node:assert/strict');
const { openDb } = require('./pg.js');
const id = () => require('crypto').randomUUID();

/* Asha holds `earned` chips of her own and `topped` top-up chips. */
async function family(earned = 0, topped = 500) {
  const db = await openDb();
  await db.sql("select setup_house('EMERAD', 'Robin', '9999')");
  const join = async (name, pin) => (await db.rpc('join_house', { p_code: 'EMERAD', p_name: name, p_pin: pin })).token;
  const dealer = await join('Robin', '9999'), asha = await join('Asha', '1111'), ben = await join('Ben', '2222');
  const set = (name, e, t) => db.sql(`update people set balance = ${e + t}, topped = ${t} where name = '${name}'`);
  await set('Asha', earned, topped);
  const held = async (name = 'Asha') => { const [r] = await db.sql(`select balance - topped as earned, topped from people where name = '${name}'`); return [r.earned, r.topped]; };
  const call = (fn, args, who = asha) => db.rpc(fn, Object.assign({ p_token: who }, args));
  const solo = async (stake, payout, game = 'blackjack') => {
    const round = id();
    await call('solo_start', { p_game: game, p_stake: stake, p_round: round, p_ref: id() });
    return call('solo_pay', { p_round: round, p_payout: payout });
  };
  const pid = async name => (await db.sql(`select id from people where name = '${name}'`))[0].id;
  return { db, dealer, asha, ben, set, held, call, solo, pid };
}

test('the weekly top-up is kept apart, and spending in the shop does not stop it', async () => {
  const f = await family(520, 0);
  await f.call('buy', { p_item: 'chips-common' });
  const r = await f.call('daily');
  assert.deepEqual([r.topup, r.balance, r.topped], [480, 500, 480]);
  assert.deepEqual(await f.held(), [20, 480]);
});
test('the shop takes earned chips only', async () => {
  const f = await family(100, 500);
  assert.equal((await f.call('buy', { p_item: 'chips-common' })).error, 'topup_only');
  assert.deepEqual([(await f.call('shop')).balance, (await f.call('shop')).topped], [100, 500]);
  await f.set('Asha', 600, 500);
  assert.equal((await f.call('buy', { p_item: 'chips-common' })).balance, 100);
  assert.deepEqual(await f.held(), [100, 500]);
});
test('a bet uses both piles as one, and a loss comes out of top-up chips first', async () => {
  const f = await family(10, 15);
  await f.solo(25, 0);
  assert.deepEqual(await f.held(), [0, 0]);
  const g = await family(300, 500);
  await g.solo(25, 0);
  assert.deepEqual(await g.held(), [300, 475]);
});
test('winnings are earned chips; a returned stake stays what it was', async () => {
  const f = await family(0, 500);
  await f.solo(25, 25);
  assert.deepEqual(await f.held(), [0, 500], 'a push changes nothing');
  await f.solo(25, 50);
  assert.deepEqual(await f.held(), [25, 500]);
  await f.solo(20, 5, 'roulette');
  assert.deepEqual(await f.held(), [25, 485], 'only what was lost goes');
});
test('at a table, losses take top-up chips first and winnings are earned', async () => {
  const f = await family(100, 500);
  const table = (await f.call('open_table', { p_table: null }, f.dealer)).table;
  for (const who of [f.asha, f.ben]) await f.call('sit', { p_table: table, p_ticket: (await f.call('ticket', {}, who)).ticket }, f.dealer);
  const asha = await f.pid('Asha'), ben = await f.pid('Ben');
  const settle = (hand, n) => f.call('settle', { p_table: table, p_hand: hand, p_deltas: [{ person: asha, delta: n }, { person: ben, delta: -n }] }, f.dealer);
  await settle(1, -200);
  assert.deepEqual(await f.held(), [100, 300]);
  await settle(2, 50);
  assert.deepEqual(await f.held(), [150, 300]);
});
test('a challenge gives top-up stakes back as top-up, and the other stake as earned', async () => {
  const f = await family(0, 500), ben = await f.pid('Ben');
  const play = async () => {
    const { id: c } = await f.call('challenge', { p_to: ben, p_game: 'chess', p_stake: 100 });
    await f.call('challenge_respond', { p_id: c, p_accept: true }, f.ben);
    return c;
  };
  let c = await play();
  assert.deepEqual(await f.held(), [0, 400]);
  await f.call('challenge_report', { p_id: c, p_winner: null });
  await f.call('challenge_report', { p_id: c, p_winner: null }, f.ben);
  assert.deepEqual(await f.held(), [0, 500], 'a draw');
  c = await play();
  await f.call('challenge_report', { p_id: c, p_winner: await f.pid('Asha') }, f.ben);
  assert.deepEqual(await f.held(), [100, 500], 'a win');
});
test('top-up chips cannot be sent to anyone', async () => {
  const f = await family(100, 900), ben = await f.pid('Ben');
  assert.equal((await f.call('send_chips', { p_to: ben, p_amount: 101, p_ref: id() })).error, 'topup_only');
  await f.call('send_chips', { p_to: ben, p_amount: 100, p_ref: id() });
  assert.deepEqual(await f.held(), [0, 900]);
});
