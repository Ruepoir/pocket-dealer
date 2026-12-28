const test = require('node:test'), assert = require('node:assert');
const { openDb } = require('./pg.js');

async function house() {
  const t = await openDb();
  await t.sql("select setup_house('HOUSE', 'Boss', '2222')");
  const join = async (name, pin = '1111') => (await t.rpc('join_house', { p_code: 'HOUSE', p_name: name, p_pin: pin })).token;
  const id = async name => (await t.sql(`select id from people where name = '${name}'`))[0].id;
  const set = (name, what) => t.sql(`update people set ${what} where name = '${name}'`);
  const earned = async token => (await t.rpc('titles', { p_token: token })).earned;
  const ledger = async (name, delta, reason, times = 1) => { const who = await id(name); for (let i = 0; i < times; i++) await t.sql(`insert into ledger (person, delta, reason) values ('${who}', ${delta}, '${reason}')`); };
  return { t, join, id, set, earned, ledger };
}
async function table(h) {
  const boss = await h.join('Boss', '2222');
  const lobby = (await h.t.rpc('open_table', { p_token: boss, p_table: null })).table;
  const sit = async token => { const { ticket } = await h.t.rpc('ticket', { p_token: token }); return h.t.rpc('sit', { p_token: boss, p_table: lobby, p_ticket: ticket }); };
  let hand = 0;
  const settle = deltas => h.t.rpc('settle', { p_token: boss, p_table: lobby, p_hand: ++hand, p_deltas: deltas, p_game: 'poker' });
  const leave = person => h.t.rpc('leave_table', { p_token: boss, p_table: lobby, p_person: person });
  return { boss, lobby, sit, settle, leave };
}

test('winning five poker hands earns Poker Beginner, a hundred earns Poker Master and its chips', async () => {
  const h = await house(), ann = await h.join('Ann');
  await h.ledger('Ann', 10, 'Poker', 4);
  assert.deepEqual(await h.earned(ann), []);
  await h.ledger('Ann', 10, 'Poker (solo)');
  assert.deepEqual(await h.earned(ann), ['poker-1']);
  await h.ledger('Ann', -10, 'Poker', 3);
  await h.ledger('Ann', 10, 'Poker', 95);
  assert.deepEqual((await h.earned(ann)).sort(), ['poker-1', 'poker-2', 'poker-3']);
  const owned = await h.t.sql(`select item from owned where person = '${await h.id('Ann')}'`);
  assert.deepEqual(owned.map(r => r.item), ['chips-poker']);
});
test('a new title is announced once, and can be worn', async () => {
  const h = await house(), ann = await h.join('Ann');
  await h.ledger('Ann', 10, 'Chess challenge (won)');
  assert.deepEqual((await h.t.rpc('titles', { p_token: ann })).fresh, ['chess-1']);
  assert.deepEqual((await h.t.rpc('titles', { p_token: ann })).fresh, []);
  assert.equal((await h.t.rpc('wear_title', { p_token: ann, p_title: 'chess-3' })).error, 'not_owned');
  await h.t.rpc('wear_title', { p_token: ann, p_title: 'chess-1' });
  assert.equal((await h.t.rpc('daily', { p_token: ann })).wearing.title, 'chess-1');
  await h.t.rpc('wear_title', { p_token: ann, p_title: null });
  assert.equal((await h.t.rpc('daily', { p_token: ann })).wearing.title, undefined);
});
test('shop titles: one item, then a whole category; unobtainables cannot be bought', async () => {
  const h = await house(), ann = await h.join('Ann');
  await h.set('Ann', 'balance = 10000000');
  await h.t.rpc('buy', { p_token: ann, p_item: 'ball-common' });
  assert.deepEqual(await h.earned(ann), ['shop-1']);
  const balls = await h.t.sql(`select id from items where kind = 'ball' and price > 0 and id <> 'ball-common'`);
  for (const b of balls) await h.t.rpc('buy', { p_token: ann, p_item: b.id });
  assert.deepEqual((await h.earned(ann)).sort(), ['shop-1', 'shop-2', 'shop-3']);
  await assert.rejects(h.t.rpc('buy', { p_token: ann, p_item: 'chess-grand' }));
  const shop = await h.t.rpc('shop', { p_token: ann });
  assert.equal(shop.items.find(i => i.id === 'plate-shop').owned, true);
});
test('walking in with over 2000 and out with nothing is a Cash Cow', async () => {
  const h = await house(), ann = await h.join('Ann'), bo = await h.join('Bo');
  await h.set('Ann', 'balance = 2500');
  const g = await table(h);
  await g.sit(ann); await g.sit(bo);
  const [a, b] = [await h.id('Ann'), await h.id('Bo')];
  await g.settle([{ person: a, delta: -1000 }, { person: b, delta: 1000 }]);
  await h.set('Ann', 'balance = 0');
  await g.leave(a);
  assert.ok((await h.earned(ann)).includes('cash-cow'));
});
test('leaving after emptying everyone else is a Squeezer', async () => {
  const h = await house(), ann = await h.join('Ann'), bo = await h.join('Bo'), cy = await h.join('Cy');
  await h.set('Bo', 'balance = 100'); await h.set('Cy', 'balance = 100');
  const g = await table(h);
  await g.sit(ann); await g.sit(bo); await g.sit(cy);
  const [a, b, c] = [await h.id('Ann'), await h.id('Bo'), await h.id('Cy')];
  await g.settle([{ person: a, delta: 100 }, { person: b, delta: -100 }]);
  await g.leave(b);
  await g.settle([{ person: a, delta: 100 }, { person: c, delta: -100 }]);
  await g.leave(a);
  assert.ok((await h.earned(ann)).includes('squeezer'));
  assert.ok(!(await h.earned(bo)).includes('squeezer'));
});
test('only the dealer of the table can report a High Roller', async () => {
  const h = await house(), ann = await h.join('Ann');
  const g = await table(h);
  await g.sit(ann);
  const a = await h.id('Ann');
  assert.equal((await h.t.rpc('feat', { p_token: ann, p_table: g.lobby, p_person: a, p_feat: 'high-roller' })).error, 'not_dealer');
  await h.t.rpc('feat', { p_token: g.boss, p_table: g.lobby, p_person: a, p_feat: 'high-roller' });
  assert.deepEqual(await h.earned(ann), ['high-roller']);
});
