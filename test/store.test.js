const test = require('node:test'), assert = require('node:assert/strict');
const { openDb } = require('./pg.js');

async function setup() {
  const db = await openDb();
  await db.sql("select setup_house('family-code', 'Robin', '9999')");
  const join = async (name, pin) => (await db.rpc('join_house', { p_code: 'family-code', p_name: name, p_pin: pin })).token;
  const uma = await join('Uma', '1111'), robin = await join('Robin', '9999');
  return { db, uma, robin, shop: () => db.rpc('shop', { p_token: uma }) };
}
const asService = (db, text) => db.db.transaction(async tx => { await tx.exec('set local role service_role'); return (await tx.query(text)).rows[0].r; });

test('each look has a money price of its chip price less a fifth, at 1000 chips a pound', async () => {
  const { shop } = await setup();
  const items = (await shop()).items;
  for (const [price, pence] of [[500, 40], [1500, 120], [4000, 320], [10000, 800], [25000, 2000], [60000, 4800], [75000, 6000]])
    assert.ok(items.filter(i => i.price === price).every(i => i.pence === pence) && items.some(i => i.price === price), price + ' chips is ' + pence + 'p');
});
test('one exclusive Legendary of every kind, dearer than the Mythics and listed last', async () => {
  const { shop } = await setup();
  const items = (await shop()).items, top = items.filter(i => i.id.endsWith('-exclusive'));
  assert.deepEqual(top.map(i => i.kind).sort(), ['ball', 'chess', 'chips', 'fleet', 'horse', 'plate']);
  assert.ok(top.every(i => i.rarity === 'Legendary' && i.price === 75000));
  assert.deepEqual(items.slice(-6).map(i => i.id).sort(), top.map(i => i.id).sort());
});
test('a paid order delivers once, and only the server can say it was paid', async () => {
  const { db, uma, robin, shop } = await setup();
  const order = await db.rpc('order_new', { p_token: uma, p_ref: 'pack-5' });
  assert.equal(order.pence, 500);
  await assert.rejects(db.rpc('order_paid', { p_order: order.id }), /permission denied/);
  const before = (await shop()).balance;
  assert.equal((await asService(db, `select order_paid('${order.id}') as r`)).name, '6,000 chips');
  assert.equal((await asService(db, `select order_paid('${order.id}') as r`)).name, undefined, 'a second time does nothing');
  assert.equal((await shop()).balance, before + 6000);
  assert.equal((await db.rpc('order_new', { p_token: robin, p_ref: 'pack-1' })).error, 'not_signed_in');
  assert.equal((await db.rpc('order_new', { p_token: uma, p_ref: 'nothing' })).error, 'not_owned');
});
test('a look bought with money is owned, and paying twice for it turns the second into chips', async () => {
  const { db, uma, shop } = await setup();
  const first = await db.rpc('order_new', { p_token: uma, p_ref: 'ball-exclusive' }), second = await db.rpc('order_new', { p_token: uma, p_ref: 'ball-exclusive' });
  assert.equal(first.pence, 6000);
  const before = (await shop()).balance;
  await asService(db, `select order_paid('${first.id}') as r`);
  assert.ok((await shop()).items.find(i => i.id === 'ball-exclusive').owned);
  assert.equal((await shop()).balance, before);
  await asService(db, `select order_paid('${second.id}') as r`);
  assert.equal((await shop()).balance, before + 75000);
  assert.equal((await db.rpc('order_new', { p_token: uma, p_ref: 'ball-exclusive' })).error, 'owned');
});
