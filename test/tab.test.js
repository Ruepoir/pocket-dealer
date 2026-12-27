const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('crypto');
const { openDb } = require('./pg.js');

async function setup() {
  const db = await openDb();
  await db.sql("select setup_house('family-code', 'Robin', '9999')");
  const join = async (name, pin) => (await db.rpc('join_house', { p_code: 'family-code', p_name: name, p_pin: pin })).token;
  const robin = await join('Robin', '9999'), uma = await join('Uma', '1111');
  const buy = (ref, id = crypto.randomUUID(), who = uma) => db.rpc('tab_buy', { p_token: who, p_ref: ref, p_id: id });
  const owe = async (who = uma) => (await db.rpc('tab', { p_token: who })).pence;
  const shop = () => db.rpc('shop', { p_token: uma });
  const row = async () => (await db.rpc('leaderboard', { p_token: robin })).rows.find(r => r.name === 'Uma');
  const paid = (pence, who = robin) => row().then(r => db.rpc('tab_paid', { p_token: who, p_person: r.id, p_pence: pence }));
  const asService = text => db.db.transaction(async tx => { await tx.exec('set local role service_role'); return (await tx.query(text)).rows[0].r; });
  return { db, robin, uma, buy, owe, shop, row, paid, asService };
}

test('chips bought on the tab arrive at once and are owed, and a repeat counts once', async () => {
  const f = await setup();
  const before = (await f.shop()).balance, id = crypto.randomUUID();
  assert.equal((await f.buy('pack-5', id)).pence, 500);
  assert.equal((await f.buy('pack-5', id)).pence, 500);
  assert.equal((await f.shop()).balance, before + 6000);
  await f.buy('pack-1');
  assert.equal(await f.owe(), 600);
});
test('a look bought on the tab is owned at its money price, and cannot be bought twice', async () => {
  const f = await setup();
  await f.buy('ball-exclusive');
  assert.ok((await f.shop()).items.find(i => i.id === 'ball-exclusive').owned);
  assert.equal(await f.owe(), 6000);
  assert.equal((await f.buy('ball-exclusive')).error, 'owned');
  assert.equal((await f.buy('nothing')).error, 'not_owned');
  assert.equal((await f.buy('pack-1', crypto.randomUUID(), f.robin)).error, 'not_signed_in');
});
test('only the dealer sees what someone owes and marks it paid, and only the amount they saw', async () => {
  const f = await setup();
  await f.buy('pack-1');
  assert.equal((await f.row()).owes, 100);
  assert.equal((await f.db.rpc('leaderboard', { p_token: f.uma })).rows[0].owes, undefined);
  assert.equal((await f.paid(100, f.uma)).error, 'not_dealer');
  assert.equal((await f.paid(50)).error, 'changed');
  assert.equal((await f.paid(100)).ok, true);
  assert.equal(await f.owe(), 0);
});
test('a debt a week old is chased once a week, only for phones that take notifications', async () => {
  const f = await setup();
  await f.buy('pack-1');
  const due = () => f.asService('select tab_due() as r');
  await f.db.sql("update debts set at = now() - interval '8 days'");
  assert.deepEqual(await due(), [], 'no notifications switched on');
  await f.db.sql("insert into push_subs select 'https://web.push.apple.com/x', id, 'k', 'a', false, true from people where name = 'Uma'");
  assert.deepEqual((await due()).map(d => d.pence), [100]);
  assert.deepEqual(await due(), [], 'not again this week');
  await f.db.sql('update people set tab_reminded = tab_reminded - 7');
  assert.equal((await due()).length, 1);
  await f.paid(100);
  await f.db.sql('update people set tab_reminded = null');
  assert.deepEqual(await due(), []);
});
test('nothing of the card payments is left in the bank', async () => {
  const f = await setup();
  const left = await f.db.sql("select to_regclass('public.orders') as t, to_regprocedure('public.order_new(uuid,text)') as a, to_regprocedure('public.order_paid(uuid)') as b");
  assert.deepEqual(left[0], { t: null, a: null, b: null });
});
