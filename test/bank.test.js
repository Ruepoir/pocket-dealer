const test = require('node:test');
const assert = require('node:assert');
const { makeBank, bankMessage } = require('../bank.js');
const { startFakeBank } = require('./fakebank.js');

const reply = (status, body) => ({ ok: status === 200, status, json: async () => body });

test('posts to the function with only the apikey header', async () => {
  let seen;
  const bank = makeBank({ url: 'https://x.supabase.co/', key: 'sb_publishable_1', fetch: async (url, o) => { seen = { url, o }; return reply(200, { name: 'Asha' }); } });
  assert.deepEqual(await bank.call('me', { p_token: 't' }), { name: 'Asha' });
  assert.equal(seen.url, 'https://x.supabase.co/rest/v1/rpc/me');
  assert.equal(seen.o.headers.apikey, 'sb_publishable_1');
  assert.ok(!Object.keys(seen.o.headers).some(h => h.toLowerCase() === 'authorization'));
  assert.deepEqual(JSON.parse(seen.o.body), { p_token: 't' });
});
test('turns a returned error into a rejection', async () => {
  const bank = makeBank({ url: 'u', key: 'k', fetch: async () => reply(200, { error: 'bad_pin' }) });
  await assert.rejects(bank.call('join_house'), e => e.code === 'bad_pin');
});
test('a network failure or server error is offline', async () => {
  const down = makeBank({ url: 'u', key: 'k', fetch: async () => { throw new TypeError('no network'); } });
  await assert.rejects(down.call('me'), e => e.code === 'offline');
  const broken = makeBank({ url: 'u', key: 'k', fetch: async () => reply(500, {}) });
  await assert.rejects(broken.call('me'), e => e.code === 'offline');
  assert.equal(bankMessage('offline'), "The bank can't be reached. No chips have moved.");
});
test('not configured', () => assert.equal(makeBank({ url: '', key: '' }).ready, false));
test('the fake bank works end to end, can go down and can lose a reply', async () => {
  const fake = await startFakeBank(0);
  try {
    await fake.db.sql("select setup_house('EMERAD', 'Robin', '9999')");
    const bank = makeBank({ url: fake.url, key: 'k' });
    const join = () => bank.call('join_house', { p_code: 'EMERAD', p_name: 'Asha', p_pin: '1111' });
    assert.ok((await join()).token);
    fake.down(true);
    await assert.rejects(join(), e => e.code === 'offline');
    fake.down(false);
    fake.loseNextReply();
    await assert.rejects(bank.call('join_house', { p_code: 'EMERAD', p_name: 'Ben', p_pin: '2222' }), e => e.code === 'offline');
    assert.equal((await fake.db.sql("select count(*)::int as n from people where name = 'Ben'"))[0].n, 1);
  } finally { fake.close(); }
});
test('a refusal keeps what came with it', async () => {
  const bank = makeBank({ url: 'u', key: 'k', fetch: async () => reply(200, { error: 'not_seated', stacks: { a: 5 } }) });
  await assert.rejects(bank.call('settle'), e => e.data.stacks.a === 5);
});
