// What the payment server does, kept apart from where it runs so it can be tested.
const APP = 'https://ruepoir.github.io/pocket-dealer/';
const STRIPE = 'https://api.stripe.com/v1/checkout/sessions';

export async function handle(body, deps) {
  const { key, fetch } = deps;
  if (body.action === 'status') return { ready: !!key, test: !!key && key.startsWith('sk_test_') };
  if (!key) return { error: 'not_ready' };
  const headers = { authorization: 'Bearer ' + key, 'content-type': 'application/x-www-form-urlencoded' };

  if (body.action === 'checkout') {
    const order = await deps.orderNew(String(body.token), String(body.ref));
    if (order.error) return order;
    const form = new URLSearchParams({
      mode: 'payment', client_reference_id: order.id, success_url: APP + 'index.html?paid=1', cancel_url: APP + 'index.html?paid=0',
      'line_items[0][quantity]': '1', 'line_items[0][price_data][currency]': 'gbp',
      'line_items[0][price_data][unit_amount]': String(order.pence), 'line_items[0][price_data][product_data][name]': order.name,
    });
    const res = await fetch(STRIPE, { method: 'POST', headers, body: form.toString() });
    const session = await res.json();
    if (!res.ok) return { error: 'stripe' };
    await deps.setSession(order.id, session.id);
    return { url: session.url };
  }

  if (body.action === 'collect') {
    const orders = await deps.waiting(String(body.token));
    if (!orders) return { error: 'not_signed_in' };
    const delivered = [];
    for (const order of orders) {
      const res = await fetch(STRIPE + '/' + encodeURIComponent(order.session), { headers });
      if (!res.ok || (await res.json()).payment_status !== 'paid') continue;
      const got = await deps.markPaid(order.id);
      if (got && got.name) delivered.push(got.name);
    }
    return { delivered };
  }
  return { error: 'bad_request' };
}
