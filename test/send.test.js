const test = require('node:test'), assert = require('node:assert/strict');
const { openDb } = require('./pg.js');
const id = () => require('crypto').randomUUID();

async function setup() {
  const db = await openDb();
  await db.sql("select setup_house('family-code', 'Robin', '9999')");
  const join = async (name, pin) => (await db.rpc('join_house', { p_code: 'family-code', p_name: name, p_pin: pin })).token;
  const robin = await join('Robin', '9999'), bea = await join('Bea', '1111'), theo = await join('Theo', '2222');
  const pid = async name => (await db.sql(`select id from people where name = '${name}'`))[0].id;
  const has = async name => (await db.sql(`select balance from people where name = '${name}'`))[0].balance;
  const set = (name, n) => db.sql(`update people set balance = ${Number(n)} where name = '${name}'`);
  const send = (who, to, amount, ref = id()) => db.rpc('send_chips', { p_token: who, p_to: to, p_amount: amount, p_ref: ref });
  return { db, robin, bea, theo, pid, has, set, send };
}

test('a player sends chips to another, and both see it in their history', async () => {
  const f = await setup();
  await f.set('Bea', 2000); await f.set('Theo', 100);
  assert.equal((await f.send(f.bea, await f.pid('Theo'), 300)).balance, 1700);
  assert.equal(await f.has('Bea'), 1700);
  assert.equal(await f.has('Theo'), 400);
  const reasons = await f.db.sql('select delta, reason from ledger order by id desc limit 2');
  assert.deepEqual(reasons.map(r => r.delta + ' ' + r.reason).sort(), ['-300 Sent to Theo', '300 From Bea']);
});
test('a repeated request sends only once', async () => {
  const f = await setup();
  await f.set('Bea', 2000);
  const theo = await f.pid('Theo'), before = await f.has('Theo'), ref = id();
  await f.send(f.bea, theo, 100, ref); await f.send(f.bea, theo, 100, ref);
  assert.equal(await f.has('Theo'), before + 100);
});
test('the sender keeps at least 500, so sending can never earn a free top-up', async () => {
  const f = await setup();
  await f.set('Bea', 800);
  const theo = await f.pid('Theo');
  assert.equal((await f.send(f.bea, theo, 301)).error, 'keep_500');
  assert.equal((await f.send(f.bea, theo, 300)).balance, 500);
  assert.equal(await f.has('Bea'), 500);
});
test('no sending nothing, to yourself, to the dealer, as the dealer, or with a suspended account', async () => {
  const f = await setup();
  await f.set('Bea', 2000);
  const theo = await f.pid('Theo'), bea = await f.pid('Bea'), robin = await f.pid('Robin');
  for (const n of [0, -50]) assert.equal((await f.send(f.bea, theo, n)).error, 'bad_amount');
  assert.equal((await f.send(f.bea, bea, 10)).error, 'no_player');
  assert.equal((await f.send(f.bea, robin, 10)).error, 'no_player');
  assert.equal((await f.send(f.robin, theo, 10)).error, 'not_signed_in');
  await f.db.sql("update people set suspended = true where name = 'Theo'");
  assert.equal((await f.send(f.bea, theo, 10)).error, 'no_player');
  assert.equal(await f.has('Bea'), 2000);
});
