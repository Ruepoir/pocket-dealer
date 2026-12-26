const test = require('node:test');
const assert = require('node:assert');
const { openDb } = require('./pg.js');

async function family() {
  const db = await openDb();
  await db.sql("select setup_house('EMERAD', 'Robin', '9999')");
  const join = async (name, pin) => (await db.rpc('join_house', { p_code: 'EMERAD', p_name: name, p_pin: pin })).token;
  const dealer = await join('Robin', '9999'), asha = await join('Asha', '1111'), ben = await join('Ben', '2222');
  const pulse = who => db.rpc('pulse', { p_token: who });
  const ids = { asha: (await pulse(asha)).me, ben: (await pulse(ben)).me };
  const bal = async who => (await db.rpc('me', { p_token: who })).balance;
  const send = (stake = 100, from = asha, to = ids.ben, game = 'chess') => db.rpc('challenge', { p_token: from, p_to: to, p_game: game, p_stake: stake });
  const respond = (id, yes, who = ben) => db.rpc('challenge_respond', { p_token: who, p_id: id, p_accept: yes });
  const report = (id, winner, who) => db.rpc('challenge_report', { p_token: who, p_id: id, p_winner: winner });
  const playing = async (stake = 100) => { const { id } = await send(stake); await respond(id, true); return id; };
  return { db, dealer, asha, ben, ids, pulse, bal, send, respond, report, playing };
}

test('the leaderboard says who is online and what everyone is wearing', async () => {
  const f = await family();
  await f.db.rpc('buy', { p_token: f.ben, p_item: 'plate-common' });
  await f.db.rpc('equip', { p_token: f.ben, p_item: 'plate-common', p_on: true });
  await f.db.sql("update people set last_seen = now() - interval '5 minutes' where name = 'Ben'");
  const rows = (await f.db.rpc('leaderboard', { p_token: f.asha })).rows, row = n => rows.find(r => r.name === n);
  assert.deepEqual([row('Asha').online, row('Ben').online], [true, false]);
  assert.equal(row('Ben').wearing.plate, 'plate-common');
});
test('a challenge waits until accepted, then holds both stakes', async () => {
  const f = await family(), { id } = await f.send(100);
  const got = (await f.pulse(f.ben)).incoming;
  assert.deepEqual([got.id, got.from, got.game, got.stake], [id, 'Asha', 'chess', 100]);
  assert.equal((await f.pulse(f.asha)).outgoing.status, 'waiting');
  assert.equal(await f.bal(f.asha), 1000);
  await f.respond(id, true);
  assert.deepEqual([await f.bal(f.asha), await f.bal(f.ben)], [900, 900]);
  assert.equal((await f.pulse(f.asha)).match.id, id);
});
test('only chess and Battleships, one at a time, and only chips both can spare', async () => {
  const f = await family();
  assert.equal((await f.send(10, f.asha, f.ids.ben, 'poker')).error, 'bad_challenge');
  assert.equal((await f.send(5000)).error, 'short');
  assert.equal((await f.send(10, f.asha, f.ids.asha)).error, 'bad_challenge');
  await f.send(10);
  assert.equal((await f.send(10)).error, 'busy');
});
test('cancelled or declined challenges move nothing', async () => {
  const f = await family(), a = await f.send();
  await f.db.rpc('challenge_cancel', { p_token: f.asha, p_id: a.id });
  assert.equal((await f.respond(a.id, true)).error, 'gone');
  const b = await f.send();
  await f.respond(b.id, false);
  assert.equal((await f.pulse(f.asha)).outgoing.status, 'declined');
  assert.deepEqual([await f.bal(f.asha), await f.bal(f.ben)], [1000, 1000]);
});
test('a loser saying so pays the winner at once, and only once', async () => {
  const f = await family(), id = await f.playing();
  await f.report(id, f.ids.asha, f.ben);
  await f.report(id, f.ids.asha, f.ben);
  await f.report(id, f.ids.asha, f.asha);
  assert.deepEqual([await f.bal(f.asha), await f.bal(f.ben)], [1100, 900]);
});
test('a winner cannot pay themselves, and disagreement returns the stakes', async () => {
  const f = await family(), id = await f.playing();
  await f.report(id, f.ids.asha, f.asha);
  assert.equal(await f.bal(f.asha), 900);
  await f.report(id, f.ids.ben, f.ben);
  assert.deepEqual([await f.bal(f.asha), await f.bal(f.ben)], [1000, 1000]);
});
test('a draw both report returns the stakes, and an abandoned match does after a day', async () => {
  const f = await family(), id = await f.playing();
  await f.report(id, null, f.asha); await f.report(id, null, f.ben);
  assert.equal(await f.bal(f.asha), 1000);
  await f.playing();
  await f.db.sql("update challenges set accepted = now() - interval '25 hours' where status = 'accepted'");
  await f.pulse(f.ben);
  assert.deepEqual([await f.bal(f.asha), await f.bal(f.ben)], [1000, 1000]);
});
test('only the challenger can check who is joining', async () => {
  const f = await family(), id = await f.playing();
  const ticket = async who => (await f.db.rpc('ticket', { p_token: who })).ticket;
  const check = async (who, t) => f.db.rpc('challenge_join', { p_token: who, p_id: id, p_ticket: t });
  assert.equal((await check(f.asha, await ticket(f.asha))).error, 'bad_ticket');
  assert.equal((await check(f.ben, await ticket(f.ben))).error, 'gone');
  assert.equal((await check(f.asha, await ticket(f.ben))).name, 'Ben');
});
test('notifications go only to real push services, and can be turned off', async () => {
  const f = await family(), save = (url, c = true, r = true) => f.db.rpc('push_save', { p_token: f.asha, p_endpoint: url, p_key: 'k', p_auth: 'a', p_challenges: c, p_reminders: r });
  assert.equal((await save('https://evil.example/x')).error, 'bad_push');
  assert.equal((await save('https://web.push.apple.com/abc')).ok, true);
  assert.equal((await save('https://web.push.apple.com/abc', false, false)).ok, true);
  assert.equal((await f.db.sql('select count(*)::int n from push_subs'))[0].n, 0);
});
test('the notification sender can reach what it needs and no more', async () => {
  const f = await family();
  const may = async (table, what) => (await f.db.sql(`select has_table_privilege('service_role', '${table}', '${what}') as ok`))[0].ok;
  for (const [table, what] of [['app_keys', 'select'], ['app_keys', 'insert'], ['sessions', 'select'], ['challenges', 'select'], ['challenges', 'update'],
    ['people', 'select'], ['people', 'update'], ['push_subs', 'select'], ['push_subs', 'delete']]) assert.ok(await may(table, what) || (table === 'people' && what === 'update' &&
    (await f.db.sql("select has_column_privilege('service_role', 'people', 'reminded_day', 'update') as ok"))[0].ok), table + ' ' + what);
  assert.equal(await may('people', 'delete'), false);
  assert.equal(await may('ledger', 'select'), false);
});
