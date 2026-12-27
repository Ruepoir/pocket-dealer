const test = require('node:test'), assert = require('node:assert/strict');
const { openDb } = require('./pg.js');
const KINDS = ['ball', 'chess', 'chips', 'fleet', 'horse', 'plate'];

async function setup() {
  const db = await openDb();
  await db.sql("select setup_house('family-code', 'Robin', '9999')");
  const join = async (name, pin) => (await db.rpc('join_house', { p_code: 'family-code', p_name: name, p_pin: pin })).token;
  const robin = await join('Robin', '9999'), uma = await join('Uma', '1111'), theo = await join('Theo', '2222');
  const shop = who => db.rpc('shop', { p_token: who });
  const equip = (who, item, on) => db.rpc('equip', { p_token: who, p_item: item, p_on: on });
  const rich = (name, chips) => db.sql(`update people set balance = ${Number(chips)} where name = '${name}'`);
  const worn = async name => (await db.rpc('leaderboard', { p_token: uma })).rows.find(r => r.name === name).wearing;
  return { db, robin, uma, theo, shop, equip, rich, worn };
}

test('one crown look of every kind, locked while nobody leads alone', async () => {
  const f = await setup();
  const crowns = (await f.shop(f.uma)).crowns;
  assert.deepEqual(crowns.map(c => c.kind).sort(), KINDS);
  assert.ok(crowns.every(c => c.id === c.kind + '-crown' && c.rarity === 'Champion' && !c.owned && !c.worn));
  assert.deepEqual(await f.worn('Uma'), {}, 'level at the top is no leader');
});
test('the player with the most chips wears all of them at once, and nobody else can', async () => {
  const f = await setup();
  await f.rich('Uma', 5000);
  assert.deepEqual(await f.worn('Uma'), Object.fromEntries(KINDS.map(k => [k, k + '-crown'])));
  assert.ok((await f.shop(f.uma)).crowns.every(c => c.owned && c.worn));
  assert.ok((await f.shop(f.theo)).crowns.every(c => !c.owned && !c.worn));
  assert.equal((await f.equip(f.theo, 'plate-crown', true)).error, 'not_owned');
});
test('a crown look cannot be bought, with chips or money', async () => {
  const f = await setup();
  await f.rich('Uma', 5000);
  assert.equal((await f.db.rpc('buy', { p_token: f.theo, p_item: 'plate-crown' })).error, 'not_owned');
  assert.equal((await f.db.rpc('tab_buy', { p_token: f.theo, p_ref: 'plate-crown', p_id: require('crypto').randomUUID() })).error, 'not_owned');
});
test('the leader can take a crown look off, wear a bought one instead, and put the crown back', async () => {
  const f = await setup();
  await f.rich('Uma', 5000);
  await f.equip(f.uma, 'ball-crown', false);
  assert.equal((await f.worn('Uma')).ball, undefined);
  assert.equal((await f.worn('Uma')).plate, 'plate-crown');
  await f.db.rpc('buy', { p_token: f.uma, p_item: 'plate-common' });
  assert.equal((await f.equip(f.uma, 'plate-common', true)).wearing.plate, 'plate-common');
  assert.equal((await f.equip(f.uma, 'plate-crown', true)).wearing.plate, 'plate-crown');
});
test('losing the lead locks them and brings back what was worn before', async () => {
  const f = await setup();
  await f.db.rpc('buy', { p_token: f.uma, p_item: 'plate-common' });
  await f.equip(f.uma, 'plate-common', true);
  await f.rich('Uma', 5000);
  assert.equal((await f.worn('Uma')).plate, 'plate-crown');
  await f.rich('Theo', 9000);
  assert.deepEqual(await f.worn('Uma'), { plate: 'plate-common' });
  assert.equal((await f.worn('Theo')).plate, 'plate-crown');
});
test('the two old crown looks have new names, so only the champion wears a crown', async () => {
  const f = await setup();
  const name = async id => (await f.shop(f.uma)).items.find(i => i.id === id).name;
  assert.equal(await name('plate-legendary'), 'Peacock nameplate');
  assert.equal(await name('ball-legendary2'), 'Amber fossil');
});
