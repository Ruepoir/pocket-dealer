const test = require('node:test'), assert = require('node:assert/strict');
const load = () => import('../supabase/functions/pay/core.mjs');

/* A stand-in for Stripe and for the database. */
function world(key = 'sk_test_abc') {
  const sent = [], paid = new Set(), orders = [];
  const deps = {
    key,
    orderNew: async (token, ref) => token !== 'good' ? { error: 'not_signed_in' } : { id: 'o' + (orders.push({ id: 'o' + (orders.length + 1), ref }) ), name: '6,000 chips', pence: 500 },
    setSession: async (id, session) => { orders.find(o => o.id === id).session = session; },
    waiting: async token => token !== 'good' ? null : orders.filter(o => o.session && !o.done),
    markPaid: async id => { orders.find(o => o.id === id).done = true; return { name: '6,000 chips' }; },
    fetch: async (url, o = {}) => {
      sent.push({ url, body: new URLSearchParams(o.body || ''), auth: o.headers.authorization });
      const id = o.method === 'POST' ? 'cs_1' : url.split('/').pop();
      return { ok: true, json: async () => ({ id, url: 'https://checkout.stripe.com/pay/' + id, payment_status: paid.has(id) ? 'paid' : 'unpaid' }) };
    },
  };
  return { deps, sent, paid, orders };
}
test('without a key, payments say they are off and no order is made', async () => {
  const { handle } = await load(), w = world('');
  assert.deepEqual(await handle({ action: 'status' }, w.deps), { ready: false, test: false });
  assert.deepEqual(await handle({ action: 'checkout', token: 'good', ref: 'pack-5' }, w.deps), { error: 'not_ready' });
  assert.equal(w.orders.length, 0);
});
test('a checkout is priced by the database and sent to Stripe in pounds, returning to our own app', async () => {
  const { handle } = await load(), w = world();
  assert.deepEqual(await handle({ action: 'status' }, w.deps), { ready: true, test: true });
  const got = await handle({ action: 'checkout', token: 'good', ref: 'pack-5', pence: 1, url: 'https://evil.example' }, w.deps);
  assert.equal(got.url, 'https://checkout.stripe.com/pay/cs_1');
  const form = w.sent[0].body;
  assert.equal(form.get('line_items[0][price_data][unit_amount]'), '500');
  assert.equal(form.get('line_items[0][price_data][currency]'), 'gbp');
  assert.ok(form.get('success_url').startsWith('https://ruepoir.github.io/pocket-dealer/'));
  assert.equal(w.sent[0].auth, 'Bearer sk_test_abc');
  assert.equal((await handle({ action: 'checkout', token: 'bad', ref: 'pack-5' }, w.deps)).error, 'not_signed_in');
});
test('only what Stripe says is paid gets delivered, and only once', async () => {
  const { handle } = await load(), w = world();
  await handle({ action: 'checkout', token: 'good', ref: 'pack-5' }, w.deps);
  assert.deepEqual(await handle({ action: 'collect', token: 'good' }, w.deps), { delivered: [] });
  w.paid.add('cs_1');
  assert.deepEqual(await handle({ action: 'collect', token: 'good' }, w.deps), { delivered: ['6,000 chips'] });
  assert.deepEqual(await handle({ action: 'collect', token: 'good' }, w.deps), { delivered: [] });
});
