/* The whole app in real browsers: fake bank, local PeerServer, the site served from this folder. */
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const { chromium } = require('playwright'), { PeerServer } = require('peer');
const { startFakeBank } = require('./fakebank.js');
const root = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

(async () => {
  const bank = await startFakeBank(0);
  await bank.db.sql("select setup_house('EMERAD', 'Robin', '9999')");
  PeerServer({ port: 9000, host: '127.0.0.1' });
  const site = http.createServer((q, r) => {
    const f = path.join(root, new URL(q.url, 'http://x').pathname.replace(/\/$/, '/index.html'));
    if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': TYPES[path.extname(f)] });
    r.end(fs.readFileSync(f));
  });
  await new Promise(ok => site.listen(0, '127.0.0.1', ok));
  const home = `http://127.0.0.1:${site.address().port}/`;
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] });
  const errors = [], phoneSize = { width: 393, height: 800 }, padSize = { width: 1180, height: 820 };
  async function open(size = phoneSize, url = home) {
    const ctx = await browser.newContext({ viewport: size });
    await ctx.addInitScript(u => {
      window.PEER_OPTIONS = { host: '127.0.0.1', port: 9000, path: '/', config: { iceServers: [] } };
      window.BANK = { url: u, key: 'test' };
    }, bank.url);
    const p = await ctx.newPage();
    p.on('pageerror', e => errors.push(e.message));
    p.on('dialog', d => d.accept());
    await p.goto(url);
    return p;
  }
  async function signIn(p, name, pin, code = 'EMERAD') {
    await p.fill('#house', code); await p.fill('#name', name); await p.fill('#pin', pin);
    await p.click('#create button.primary');
  }
  const text = (p, sel, want) => p.waitForFunction(([s, w]) => document.querySelector(s)?.textContent.includes(w), [sel, want], { timeout: 10000 });
  const t = { open, signIn, text, bank, home, phoneSize, padSize };

  try {
    await signInChecks(t);
    assert.deepEqual(errors, []);
    console.log('e2e: all passed');
  } finally {
    await browser.close(); site.close(); bank.close();
    setTimeout(() => process.exit(process.exitCode || 0), 100);
  }
})().catch(e => { console.error(e.message || e); process.exit(1); });

async function signInChecks({ open, signIn, text, padSize }) {
  const asha = await open();
  await signIn(asha, 'Asha', '1111');
  await text(asha, '#balance', '1000');
  assert.ok(await asha.locator('#bank').isVisible());
  await asha.reload();
  await text(asha, '#balance', '1000');

  const stranger = await open();
  await signIn(stranger, 'Asha', '2222');
  await text(stranger, '#signNote', 'That PIN is not right.');

  const pad = await open(padSize);
  await signIn(pad, 'Robin', '9999');
  await text(pad, '#roleName', 'Dealer');
  assert.ok(await pad.locator('#bank').isHidden());

  await asha.click('#openPrefs');
  await asha.click('text=Sign out');
  await asha.waitForSelector('#create:not([hidden])');
}
