/* The bank on this machine: the real schema in PGlite behind the same address shape as Supabase. */
const http = require('http');
const { openDb } = require('./pg.js');

async function startFakeBank(port) {
  const db = await openDb();
  let isDown = false, lose = false;
  /* Stripe, pretended: a checkout is paid once its id is put in `paid`. */
  const pay = { key: '', paid: new Set(), last: null };
  let sessions = 0;
  const text = v => String(v).replace(/'/g, "''");
  const payDeps = {
    get key() { return pay.key; },
    orderNew: (token, ref) => db.rpc('order_new', { p_token: token, p_ref: ref }),
    setSession: (id, session) => db.sql(`update orders set session = '${text(session)}' where id = '${text(id)}'`),
    waiting: token => db.sql(`select o.id, o.session from orders o join sessions s on s.person = o.person where s.token = '${text(token)}' and o.status = 'new' and o.session is not null`),
    markPaid: async id => (await db.sql(`select order_paid('${text(id)}') as r`))[0].r,
    fetch: async (url, o = {}) => {
      const id = o.method === 'POST' ? (pay.last = 'cs_' + ++sessions) : url.split('/').pop();
      return { ok: true, json: async () => ({ id, url: 'https://checkout.stripe.com/pay/' + id, payment_status: pay.paid.has(id) ? 'paid' : 'unpaid' }) };
    },
  };
  const server = http.createServer(async (req, res) => {
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'apikey, content-type', 'access-control-allow-methods': 'POST' };
    if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
    if (isDown) return req.socket.destroy();
    let body = '';
    for await (const chunk of req) body += chunk;
    const m = /^\/rest\/v1\/rpc\/([a-z_]+)$/.exec(req.url);
    let status = 200, out;
    if (req.url === '/functions/v1/pay') {
      const { handle } = await import('../supabase/functions/pay/core.mjs');
      out = await handle(JSON.parse(body || '{}'), payDeps);
      res.writeHead(200, Object.assign({ 'content-type': 'application/json' }, cors));
      return res.end(JSON.stringify(out));
    }
    try { out = await db.rpc(m[1], JSON.parse(body || '{}')); } catch (e) { status = 400; out = { message: e.message }; }
    if (lose) { lose = false; return req.socket.destroy(); }
    res.writeHead(status, Object.assign({ 'content-type': 'application/json' }, cors));
    res.end(JSON.stringify(out));
  });
  await new Promise(ok => server.listen(port, '127.0.0.1', ok));
  return { url: `http://127.0.0.1:${server.address().port}`, db, pay, down: v => { isDown = v; }, loseNextReply: () => { lose = true; },
    close: () => { server.closeAllConnections(); server.close(); } };
}
module.exports = { startFakeBank };
