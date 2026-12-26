const test = require('node:test');
const assert = require('node:assert');
const { openDb } = require('./pg.js');

async function family() {
  const db = await openDb();
  await db.sql("select setup_house('EMERAD', 'Robin', '9999')");
  const join = (name, pin, code = 'EMERAD') => db.rpc('join_house', { p_code: code, p_name: name, p_pin: pin });
  const dealer = (await join('Robin', '9999')).token, asha = (await join('Asha', '1111')).token, ben = (await join('Ben', '2222')).token;
  const table = (await db.rpc('open_table', { p_token: dealer, p_table: null })).table;
  const ticket = async who => (await db.rpc('ticket', { p_token: who })).ticket;
  const sitWith = t => db.rpc('sit', { p_token: dealer, p_table: table, p_ticket: t });
  const sit = async who => sitWith(await ticket(who));
  const me = who => db.rpc('me', { p_token: who });
  const bal = async who => (await me(who)).balance;
  const settle = (hand, deltas) => db.rpc('settle', { p_token: dealer, p_table: table, p_hand: hand, p_deltas: deltas });
  const adjust = (person, amount) => db.rpc('adjust', { p_token: dealer, p_person: person, p_amount: amount });
  const both = async () => [(await sit(asha)).person, (await sit(ben)).person];
  return { db, join, dealer, asha, ben, table, ticket, sit, sitWith, me, bal, settle, adjust, both };
}

test('a new player starts with 1000 and the dealer has no balance', async () => {
  const f = await family();
  assert.deepEqual(await f.me(f.asha), { name: 'Asha', role: 'player', balance: 1000, available: 1000 });
  assert.equal((await f.me(f.dealer)).balance, null);
});
test('sitting reserves chips, and a ticket works once', async () => {
  const f = await family(), t = await f.ticket(f.asha);
  assert.equal((await f.sitWith(t)).stack, 1000);
  assert.deepEqual([(await f.me(f.asha)).balance, (await f.me(f.asha)).available], [1000, 0]);
  assert.equal((await f.sitWith(t)).error, 'bad_ticket');
});
test('settle moves chips and is safe to repeat', async () => {
  const f = await family(), [a, b] = await f.both();
  const hand = [{ person: a, delta: 50 }, { person: b, delta: -50 }];
  assert.deepEqual((await f.settle(1, hand)).stacks, { [a]: 1050, [b]: 950 });
  await f.settle(1, hand);
  assert.deepEqual([await f.bal(f.asha), await f.bal(f.ben)], [1050, 950]);
});
test('settle refuses chips from nowhere, overdrawn stacks and strangers', async () => {
  const f = await family(), [a, b] = await f.both();
  assert.equal((await f.settle(1, [{ person: a, delta: 10 }])).error, 'unbalanced');
  assert.equal((await f.settle(2, [{ person: a, delta: 2000 }, { person: b, delta: -2000 }])).error, 'short');
  await f.db.rpc('leave_table', { p_token: f.dealer, p_table: f.table, p_person: b });
  assert.equal((await f.settle(3, [{ person: a, delta: 10 }, { person: b, delta: -10 }])).error, 'not_seated');
  assert.equal(await f.bal(f.asha), 1000);
});
test('a new table releases seats without moving chips; resuming keeps them', async () => {
  const f = await family(); await f.both();
  assert.equal((await f.db.rpc('open_table', { p_token: f.dealer, p_table: f.table })).table, f.table);
  assert.equal((await f.me(f.asha)).available, 0);
  const next = (await f.db.rpc('open_table', { p_token: f.dealer, p_table: null })).table;
  assert.notEqual(next, f.table);
  assert.deepEqual([(await f.me(f.asha)).balance, (await f.me(f.asha)).available], [1000, 1000]);
});
test('one person holds one seat, and only a top-up request raises it', async () => {
  const f = await family(), [a, b] = await f.both();
  await f.settle(1, [{ person: a, delta: -600 }, { person: b, delta: 600 }]);
  assert.equal((await f.sit(f.asha)).stack, 400);
  assert.equal((await f.db.sql('select * from seats')).length, 2);
  await f.adjust(a, 100);
  assert.equal((await f.db.rpc('sit', { p_token: f.dealer, p_table: f.table, p_ticket: await f.ticket(f.ben), p_top: true })).stack, 1600);
});
test('nobody can sit without chips', async () => {
  const f = await family(), a = (await f.sit(f.asha)).person;
  await f.db.rpc('leave_table', { p_token: f.dealer, p_table: f.table, p_person: a });
  await f.adjust(a, -1000);
  assert.equal((await f.sit(f.asha)).error, 'no_chips');
});
test('five wrong PINs lock the name, and the dealer can reset it', async () => {
  const f = await family();
  for (let i = 0; i < 5; i++) assert.equal((await f.join('Asha', '0000')).error, 'bad_pin');
  assert.equal((await f.join('asha', '1111')).error, 'locked');
  const a = (await f.db.sql("select id from people where name = 'Asha'"))[0].id;
  await f.db.rpc('reset_pin', { p_token: f.dealer, p_person: a, p_pin: '5555' });
  assert.ok((await f.join('Asha', '5555')).token);
});
test('house code and PIN shape are checked', async () => {
  const f = await family();
  assert.equal((await f.join('Cy', '1234', 'WRONG1')).error, 'bad_code');
  assert.equal((await f.join('Cy', '12a4')).error, 'bad_pin');
  assert.equal((await f.join('   ', '1234')).error, 'bad_name');
});
test('a penalty stops at zero', async () => {
  const f = await family(), a = (await f.sit(f.asha)).person;
  const r = await f.adjust(a, -5000);
  assert.deepEqual([r.applied, r.balance, r.stack], [-1000, 0, 0]);
});
test('everyone sees top ups and penalties, but only their own hands', async () => {
  const f = await family(), [a] = await f.both();
  await f.adjust(a, 25);
  const rows = (await f.db.rpc('history', { p_token: f.ben, p_limit: 20 })).rows;
  assert.ok(rows.some(r => r.name === 'Asha' && r.reason === 'Top up' && r.delta === 25));
  assert.ok(!rows.some(r => r.name === 'Asha' && r.reason === 'Joined'));
});
test('the leaderboard lists players, richest first', async () => {
  const f = await family(), [a, b] = await f.both();
  await f.settle(1, [{ person: b, delta: 10 }, { person: a, delta: -10 }]);
  assert.deepEqual((await f.db.rpc('leaderboard', { p_token: f.asha })).rows.map(r => [r.name, r.balance]), [['Ben', 1010], ['Asha', 990]]);
});
test('players cannot use dealer functions, and tokens are checked', async () => {
  const f = await family(), a = (await f.sit(f.asha)).person;
  assert.equal((await f.db.rpc('adjust', { p_token: f.asha, p_person: a, p_amount: 100 })).error, 'not_dealer');
  assert.equal((await f.db.rpc('me', { p_token: '00000000-0000-0000-0000-000000000000' })).error, 'not_signed_in');
});
test('the public key cannot read tables, set up a house or use helpers', async () => {
  const f = await family();
  const asAnon = q => f.db.db.transaction(async tx => { await tx.exec('set local role anon'); return (await tx.query(q)).rows; });
  await assert.rejects(asAnon('select * from people'), /permission denied/);
  await assert.rejects(asAnon("select setup_house('HACKED', 'X', '1234')"), /permission denied/);
  await assert.rejects(asAnon("select _who(gen_random_uuid())"), /permission denied/);
});
test('a repeated top up with the same reference counts once', async () => {
  const f = await family(), a = (await f.sit(f.asha)).person;
  const send = () => f.db.rpc('adjust', { p_token: f.dealer, p_person: a, p_amount: 100, p_ref: '11111111-1111-1111-1111-111111111111' });
  await send();
  const again = await send();
  assert.deepEqual([again.balance, again.stack, await f.bal(f.asha)], [1100, 1100, 1100]);
});
test('a refused hand says what every seat holds', async () => {
  const f = await family(), [a, b] = await f.both();
  await f.db.rpc('leave_table', { p_token: f.dealer, p_table: f.table, p_person: b });
  const r = await f.settle(1, [{ person: a, delta: 10 }, { person: b, delta: -10 }]);
  assert.deepEqual([r.error, r.stacks], ['not_seated', { [a]: 1000 }]);
});
test('a new PIN signs that player out everywhere', async () => {
  const f = await family(), a = (await f.sit(f.asha)).person;
  await f.db.rpc('reset_pin', { p_token: f.dealer, p_person: a, p_pin: '5555' });
  assert.equal((await f.me(f.asha)).error, 'not_signed_in');
  assert.equal((await f.me(f.ben)).name, 'Ben');
});
test('setup refuses a code or name the app cannot type', async () => {
  const db = await openDb();
  await assert.rejects(db.sql("select setup_house('THIRTEENCHARS', 'Robin', '9999')"), /12/);
  await assert.rejects(db.sql("select setup_house('EMERAD', 'A name far too long to type', '9999')"), /16/);
});
const suspend = (f, person, on = true, token = f.dealer) => f.db.rpc('suspend', { p_token: token, p_person: person, p_on: on });
const idOf = async (f, name) => (await f.db.sql(`select id from people where name = '${name}'`))[0].id;
test('suspending signs a player out and keeps them out until lifted', async () => {
  const f = await family(), a = await idOf(f, 'Asha');
  assert.deepEqual(await suspend(f, a), { ok: true });
  assert.equal((await f.me(f.asha)).error, 'not_signed_in');
  assert.equal((await f.join('Asha', '1111')).error, 'suspended');
  assert.equal((await f.join('Asha', '0000')).error, 'bad_pin', 'a wrong PIN learns nothing');
  await suspend(f, a, false);
  assert.ok((await f.join('Asha', '1111')).token);
  assert.equal(await f.bal(f.ben), 1000);
});
test('the hand in progress still counts, then the table is told who to remove', async () => {
  const f = await family(), t = await f.ticket(f.asha), [a, b] = await f.both();
  await suspend(f, a);
  const r = await f.settle(1, [{ person: a, delta: -10 }, { person: b, delta: 10 }]);
  assert.deepEqual([r.stacks[a], r.stacks[b], r.suspended], [990, 1010, [a]]);
  assert.deepEqual((await f.db.rpc('open_table', { p_token: f.dealer, p_table: f.table })).suspended, [a]);
  assert.equal((await f.sitWith(t)).error, 'bad_ticket');
});
test('only the dealer suspends, and only players', async () => {
  const f = await family(), a = await idOf(f, 'Asha');
  assert.equal((await suspend(f, a, true, f.ben)).error, 'not_dealer');
  assert.deepEqual(await suspend(f, await idOf(f, 'Robin')), { ok: false });
  assert.equal((await f.me(f.dealer)).role, 'dealer');
});
test('only the dealer sees who is suspended', async () => {
  const f = await family(), a = await idOf(f, 'Asha');
  await suspend(f, a);
  const see = async t => (await f.db.rpc('leaderboard', { p_token: t })).rows.find(r => r.name === 'Asha');
  assert.equal((await see(f.dealer)).suspended, true);
  assert.equal((await see(f.ben)).suspended, undefined);
});
