/* The bank on this machine: the real schema in PGlite behind the same address shape as Supabase. */
const http = require('http');
const { openDb } = require('./pg.js');

async function startFakeBank(port) {
  const db = await openDb();
  let isDown = false, lose = false;
  const server = http.createServer(async (req, res) => {
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'apikey, content-type', 'access-control-allow-methods': 'POST' };
    if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
    if (isDown) return req.socket.destroy();
    let body = '';
    for await (const chunk of req) body += chunk;
    const m = /^\/rest\/v1\/rpc\/([a-z_]+)$/.exec(req.url);
    let status = 200, out;
    try { out = await db.rpc(m[1], JSON.parse(body || '{}')); } catch (e) { status = 400; out = { message: e.message }; }
    if (lose) { lose = false; return req.socket.destroy(); }
    res.writeHead(status, Object.assign({ 'content-type': 'application/json' }, cors));
    res.end(JSON.stringify(out));
  });
  await new Promise(ok => server.listen(port, '127.0.0.1', ok));
  return { url: `http://127.0.0.1:${server.address().port}`, db, down: v => { isDown = v; }, loseNextReply: () => { lose = true; },
    close: () => { server.closeAllConnections(); server.close(); } };
}
module.exports = { startFakeBank };
