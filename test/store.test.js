const test = require('node:test'), assert = require('node:assert/strict');
const { openDb } = require('./pg.js');

async function setup() {
  const db = await openDb();
  await db.sql("select setup_house('family-code', 'Robin', '9999')");
  const join = async (name, pin) => (await db.rpc('join_house', { p_code: 'family-code', p_name: name, p_pin: pin })).token;
  const uma = await join('Uma', '1111'), robin = await join('Robin', '9999');
  return { db, uma, robin, shop: () => db.rpc('shop', { p_token: uma }) };
}
test('each look has a money price of its chip price less a fifth, at 1000 chips a pound', async () => {
  const { shop } = await setup();
  const items = (await shop()).items;
  for (const [price, pence] of [[500, 40], [1500, 120], [4000, 320], [10000, 800], [25000, 2000], [60000, 4800], [75000, 6000]])
    assert.ok(items.filter(i => i.price === price).every(i => i.pence === pence) && items.some(i => i.price === price), price + ' chips is ' + pence + 'p');
});
test('one exclusive Legendary of every kind, dearer than the Mythics and listed last', async () => {
  const { shop } = await setup();
  const items = (await shop()).items.filter(i => i.price > 0), top = items.filter(i => i.id.endsWith('-exclusive'));
  assert.deepEqual(top.map(i => i.kind).sort(), ['ball', 'chess', 'chips', 'fleet', 'horse', 'plate']);
  assert.ok(top.every(i => i.rarity === 'Legendary' && i.price === 75000));
  assert.deepEqual(items.slice(-6).map(i => i.id).sort(), top.map(i => i.id).sort());
});
