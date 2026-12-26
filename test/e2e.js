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
    await gameListChecks(t);
    await tableChecks(t);
    await playerChecks(t);
    await bankPageChecks(t);
    await reviewChecks(t);
    await dealerChecks(t);
    assert.deepEqual(errors, []);
    console.log('e2e: all passed');
  } finally {
    if (errors.length) console.log('page errors:', errors);
    await browser.close(); site.close(); bank.close();
    setTimeout(() => process.exit(process.exitCode || 0), 100);
  }
})().catch(e => { console.error(e.stack || e); process.exit(1); });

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

async function gameListChecks({ open, signIn, text, padSize }) {
  const asha = await open();
  await signIn(asha, 'Asha', '1111');
  await asha.waitForSelector('#games .game');
  assert.equal(await asha.title(), 'Emerald Table');
  assert.equal(await asha.locator('#games .game').count(), 7);
  const thumb = await asha.locator('[data-game=poker] .thumb').boundingBox();
  const tutorial = asha.locator('[data-game=poker] >> text=Tutorial');
  const below = await tutorial.boundingBox();
  assert.ok(below.y >= thumb.y + thumb.height - 1 && below.y < thumb.y + thumb.height + 30, 'tutorial sits under the thumbnail');
  assert.equal(await asha.locator('#games >> text=Coming soon').count(), 6);
  for (const id of ['poker', 'blackjack', 'roulette', 'higher', 'horses', 'chess', 'battleships']) {
    const art = await asha.locator(`[data-game=${id}] .thumb`).boundingBox(), help = asha.locator(`[data-game=${id}] >> text=Tutorial`);
    const box = await help.boundingBox();
    assert.ok(box.y >= art.y + art.height - 1 && box.y < art.y + art.height + 30, id + ': tutorial under the picture');
    await help.click();
    const dialog = asha.locator('dialog.tutorial[open]');
    assert.equal(await dialog.getAttribute('data-game'), id);
    const pages = Number((await dialog.locator('header span').textContent()).split(' of ')[1]);
    assert.ok(pages >= 4, id + ' has ' + pages + ' pages');
    for (let n = 1; n < pages; n++) await dialog.locator('button', { hasText: 'Next' }).last().click();
    assert.ok((await dialog.locator('button.choice').count()) >= 2, id + ' ends with a question');
    await dialog.locator('button.choice').first().click();
    await dialog.locator('p.say', { hasText: /Correct|Not quite/ }).waitFor();
    await asha.keyboard.press('Escape');
  }
  await tutorial.click();
  await asha.waitForSelector('dialog.tutorial[open]');
  await asha.keyboard.press('Escape');
  await asha.click('[data-game=poker] .thumb');
  assert.ok(await asha.locator('#openJoin').isVisible() && await asha.locator('#openAi').isVisible());
  assert.ok(await asha.locator('#openTable').isHidden());

  const pad = await open(padSize);
  await signIn(pad, 'Robin', '9999');
  await pad.waitForSelector('#games .game');
  assert.equal(await pad.locator('#games .game').count(), 6);
  assert.equal(await pad.locator('[data-game=higher]').count(), 0);
  assert.equal(await pad.locator('#games >> text=Tutorial').count(), 0);
  await pad.click('[data-game=poker] .thumb');
  assert.ok(await pad.locator('#openTable').isVisible());
  assert.ok(await pad.locator('#openAi').isHidden() && await pad.locator('#openJoin').isHidden());
}

async function until(what, check, ms = 20000) {
  const end = Date.now() + ms;
  while (!(await check())) {
    if (Date.now() > end) throw new Error('timed out waiting for ' + what);
    await new Promise(ok => setTimeout(ok, 100));
  }
}
async function tableChecks({ open, signIn, text, bank, home, padSize }) {
  const q = sql => bank.db.sql(sql);
  const balance = async n => (await q(`select balance from people where name = '${n}'`))[0].balance;
  const lines = async reason => (await q(`select count(*)::int as n from ledger where reason = '${reason}'`))[0].n;

  const pad = await open(padSize);
  await signIn(pad, 'Robin', '9999');
  const newLobby = async bots => {
    await pad.click('[data-game=poker] .thumb'); await pad.click('#openTable');
    await pad.selectOption('#setupForm select[name=bots]', String(bots));
    await pad.click('#setupForm button.primary');
    await text(pad, '#status', 'Table open');
    return pad.textContent('#code');
  };
  const room = await newLobby(0);
  const phone = async name => {
    const p = await open();
    await signIn(p, name, '1234');
    await p.waitForSelector('#games .game');
    await p.goto(home + 'play.html?room=' + room);
    return p;
  };
  const cara = await phone('Cara'), dev = await phone('Dev'), phones = [cara, dev];
  await until('two seats', async () => await pad.locator('.seat').count() === 2);
  const stack = async n => parseInt(await pad.locator('.seat', { hasText: n }).locator('.stack').textContent(), 10);
  const dealReady = () => until('Deal', () => pad.locator('#deal').isEnabled().then(on => on && pad.locator('#deal').isVisible()));
  const deal = async () => { await dealReady(); await pad.click('#deal'); };
  const foldOut = async (who = phones) => {
    await until('the hand to end', async () => {
      for (const p of who) if (await p.locator('#fold').isVisible()) await p.click('#fold').catch(() => {});
      return pad.locator('#deal').isVisible();
    }, 60000);
  };
  const matches = () => until('bank to match the table', async () => await balance('Cara') === await stack('Cara') && await balance('Dev') === await stack('Dev'));

  await deal(); await foldOut(); await dealReady(); await matches();
  assert.equal(await balance('Cara') + await balance('Dev'), 2000);
  assert.equal(await lines('Poker'), 2);

  await deal(); bank.loseNextReply(); await foldOut(); await dealReady(); await matches();
  assert.equal(await lines('Poker'), 4, 'a lost reply must not pay twice');

  await deal(); bank.down(true); await foldOut();
  await text(pad, '#bankNote', "The bank can't be reached");
  assert.ok(await pad.locator('#deal').isDisabled());
  bank.down(false); await dealReady(); await matches();
  assert.equal(await lines('Poker'), 6);

  await deal(); bank.down(true); await foldOut();
  await pad.reload(); bank.down(false);
  await until('the hand saved after a reload', async () => await lines('Poker') === 8);
  await text(pad, '#status', 'Table open');
  await until('phones back', async () => await pad.locator('.seat.offline').count() === 0, 40000);
  await matches();

  await deal();
  const before = await balance('Cara');
  await pad.locator('.seat', { hasText: 'Cara' }).click();
  await pad.fill('#giveAmount', '100');
  await pad.click('#seatDialog button[value=chips]');
  await pad.waitForTimeout(500);
  assert.equal(await lines('Top up'), 0, 'no top up in the middle of a hand');
  assert.equal(await balance('Cara'), before);
  await foldOut(); await dealReady(); await matches();
  assert.equal(await lines('Top up'), 1);

  await pad.goto(home);
  const practiceRoom = await newLobby(3);
  assert.equal(practiceRoom, room);
  await text(pad, '#practice', "Practice: chips don't count");
  for (const p of phones) await p.close();
  const was = await balance('Cara');
  const again = await phone('Cara');
  await until('four seats', async () => await pad.locator('.seat').count() === 4);
  await deal(); await foldOut([again]);
  assert.equal(await balance('Cara'), was);
  assert.equal(await lines('Poker'), 10);
  await again.close(); await pad.close();
}

async function playerChecks({ open, signIn, text, bank, home, padSize }) {
  const q = sql => bank.db.sql(sql);
  const person = async n => (await q(`select p.balance, s.stack from people p left join seats s on s.person = p.id where p.name = '${n}'`))[0];
  const pad = await open(padSize);
  await signIn(pad, 'Robin', '9999');
  await pad.click('[data-game=poker] .thumb'); await pad.click('#openTable');
  await pad.selectOption('#setupForm select[name=bots]', '0');
  await pad.click('#setupForm button.primary');
  await text(pad, '#status', 'Table open');
  const room = await pad.textContent('#code');
  const signedIn = async name => {
    const p = await open();
    await signIn(p, name, '1234');
    await p.waitForSelector('#games .game');
    return p;
  };

  const eve = await signedIn('Eve');
  await q("update people set balance = 2500 where name = 'Eve'");
  bank.down(true);
  await eve.goto(home + 'play.html?room=' + room);
  await text(eve, '#joinError', "The bank can't be reached");
  bank.down(false);
  await eve.waitForSelector('#game:not([hidden])', { timeout: 30000 });
  assert.equal((await person('Eve')).stack, 1000);
  assert.ok(await eve.locator('#addChips').isHidden());

  await pad.locator('.seat', { hasText: 'Eve' }).click();
  await pad.fill('#giveAmount', '995');
  await pad.click('#seatDialog button[value=fine]');
  await eve.waitForSelector('#addChips:not([hidden])');
  await eve.click('#addChips');
  await text(eve, '#chips', '1000 chips');
  assert.deepEqual(await person('Eve'), { balance: 1505, stack: 1000 });

  const finn = await signedIn('Finn');
  await q("update people set balance = 0 where name = 'Finn'");
  await finn.goto(home + 'play.html?room=' + room);
  await text(finn, '#joinError', 'You have no chips left.');

  await eve.click('#leave');
  await eve.waitForSelector('#home:not([hidden])');
  await until('the chips to be freed', async () => (await person('Eve')).stack === null);
  assert.equal((await person('Eve')).balance, 1505);
  await text(eve, '#balance', '1505');
}

async function bankPageChecks({ open, signIn, text, bank, padSize }) {
  const q = sql => bank.db.sql(sql);
  const asha = await open();
  await signIn(asha, 'Cara', '1234');
  await asha.click('#openHistory');
  const last = (await q("select l.delta from ledger l join people p on p.id = l.person where p.name = 'Cara' and l.reason = 'Poker' order by l.id desc limit 1"))[0].delta;
  await text(asha, '#historyRows', 'Poker');
  const first = await asha.locator('#historyRows tr', { hasText: 'Poker' }).first().textContent();
  assert.ok(first.includes((last > 0 ? '+' : '') + last), first);
  assert.ok((await asha.textContent('#historyRows')).includes('Top up'));
  await asha.click('#closeHistory');

  await asha.click('#openBoard');
  await asha.waitForSelector('#boardRows tr');
  const rows = await asha.locator('#boardRows tr').allTextContents();
  const want = await q("select name, balance from people where role = 'player' order by balance desc, name");
  assert.deepEqual(rows, want.map(r => r.name + r.balance));

  const pad = await open(padSize);
  await signIn(pad, 'Robin', '9999');
  await pad.click('#openBoard');
  await pad.locator('#boardRows tr', { hasText: 'Dev' }).locator('button').click();
  await pad.fill('#newPin', '4321');
  await pad.click('#pinForm button');
  await text(pad, '#pinNote', 'PIN changed');
  const dev = await open();
  await signIn(dev, 'Dev', '4321');
  await text(dev, '#roleName', 'Player');
}

async function reviewChecks({ open, signIn, text, bank, home, padSize }) {
  const q = sql => bank.db.sql(sql);
  const balance = async n => (await q(`select balance from people where name = '${n}'`))[0].balance;
  const lines = async () => (await q("select count(*)::int as n from ledger where reason = 'Poker'"))[0].n;
  const seats = async () => (await q("select count(*)::int as n from seats s join people p on p.id = s.person where p.name in ('Gil', 'Hana')"))[0].n;

  const pad = await open(padSize);
  await signIn(pad, 'Robin', '9999');
  await pad.click('[data-game=poker] .thumb'); await pad.click('#openTable');
  await pad.selectOption('#setupForm select[name=bots]', '0');
  await pad.click('#setupForm button.primary');
  await text(pad, '#status', 'Table open');
  const room = await pad.textContent('#code');
  const phones = [];
  for (const name of ['Gil', 'Hana']) {
    const p = await open();
    await signIn(p, name, '1234');
    await p.waitForSelector('#games .game');
    await p.goto(home + 'play.html?room=' + room);
    phones.push(p);
  }
  await until('two seats', async () => await pad.locator('.seat').count() === 2);
  const dealReady = () => until('Deal', async () => await pad.locator('#deal').isVisible() && await pad.locator('#deal').isEnabled(), 40000);
  const foldOut = () => until('the hand to end', async () => {
    for (const p of phones) if (await p.locator('#fold').isVisible()) await p.click('#fold').catch(() => {});
    return pad.locator('#deal').isVisible();
  }, 60000);
  const stack = async n => parseInt(await pad.locator('.seat', { hasText: n }).locator('.stack').textContent(), 10);
  const matches = () => until('bank to match the table', async () => await balance('Gil') === await stack('Gil') && await balance('Hana') === await stack('Hana'));

  /* Another dealer device opens a lobby, which frees this table's seats. */
  const other = (await bank.db.rpc('join_house', { p_code: 'EMERAD', p_name: 'Robin', p_pin: '9999' })).token;
  await bank.db.rpc('open_table', { p_token: other, p_table: null });
  await dealReady(); await pad.click('#deal');
  let before = await lines();
  await foldOut();
  await text(pad, '#bankNote', 'A hand was not saved');
  await until('both reseated', async () => await seats() === 2 && await pad.locator('.seat:not(.offline)').count() === 2, 40000);
  await matches();
  await dealReady(); await pad.click('#deal'); await foldOut(); await dealReady(); await matches();
  assert.equal(await lines(), before + 2, 'the next hand is saved');
  assert.equal(await pad.textContent('#bankNote'), '');

  /* The dealer's sign-in vanishes mid-hand: the hand waits for them to sign in again. */
  await pad.click('#deal');
  before = await lines();
  await q("delete from sessions using people p where p.id = sessions.person and p.role = 'dealer'");
  await foldOut().catch(() => {});
  await pad.waitForSelector('#create:not([hidden])');
  await signIn(pad, 'Robin', '9999');
  await pad.click('[data-game=poker] .thumb'); await pad.click('#resume');
  await until('the waiting hand saved', async () => await lines() === before + 2);

  /* Someone with nothing and no seat is rescued from the leaderboard. */
  const ivy = await open();
  await signIn(ivy, 'Ivy', '1234');
  await ivy.waitForSelector('#games .game');
  await q("update people set balance = 0 where name = 'Ivy'");
  await pad.goto(home);
  await pad.click('#openBoard');
  await pad.locator('#boardRows tr', { hasText: 'Ivy' }).locator('button').click();
  await pad.fill('#topAmount', '300');
  await pad.click('#topForm button.primary');
  await text(pad, '#pinNote', '300');
  assert.equal(await balance('Ivy'), 300);
  await pad.click('#closeBoard');

  /* A lobby saved by the old version cannot be resumed. */
  await pad.evaluate(() => localStorage.setItem('pd-table', JSON.stringify({ room: 'ABCDEF', game: { players: [], bank: {} } })));
  await pad.reload();
  await pad.click('[data-game=poker] .thumb');
  assert.ok(await pad.locator('#resume').isHidden());
}

async function dealerChecks({ open, signIn, text, bank, home, padSize }) {
  const q = sql => bank.db.sql(sql);
  const jo = async () => (await q("select balance, suspended from people where name = 'Jo'"))[0];
  const pad = await open(padSize);
  await signIn(pad, 'Robin', '9999');
  await pad.click('[data-game=poker] .thumb'); await pad.click('#openTable');
  await pad.selectOption('#setupForm select[name=bots]', '0');
  await pad.click('#setupForm button.primary');
  await text(pad, '#status', 'Table open');
  const room = await pad.textContent('#code');
  const phone = await open();
  await signIn(phone, 'Jo', '1234');
  await phone.waitForSelector('#games .game');
  await phone.goto(home + 'play.html?room=' + room);
  await until('Jo seated', async () => await pad.locator('.seat', { hasText: 'Jo' }).count() === 1);

  await pad.goto(home);
  assert.equal(await pad.textContent('#openBoard'), 'Players');
  const manage = async () => { await pad.click('#openBoard'); await pad.locator('#boardRows tr', { hasText: 'Jo' }).locator('button').click(); };
  await manage();
  await pad.fill('#topAmount', '100');
  await pad.click('#penalise');
  await text(pad, '#pinNote', 'Took 100');
  assert.equal((await jo()).balance, 900);

  await pad.locator('#boardRows tr', { hasText: 'Jo' }).locator('button').click();
  await pad.click('#suspend');
  await text(pad, '#boardRows', 'Suspended');
  assert.equal((await jo()).suspended, true);
  await pad.click('#closeBoard');
  await pad.click('[data-game=poker] .thumb'); await pad.click('#resume');
  await until('Jo removed from the table', async () => await pad.locator('.seat', { hasText: 'Jo' }).count() === 0);
  await until('the chips freed', async () => (await q("select count(*)::int as n from seats s join people p on p.id = s.person where p.name = 'Jo'"))[0].n === 0);
  const again = await open();
  await signIn(again, 'Jo', '1234');
  await text(again, '#signNote', 'suspended');

  await pad.goto(home);
  await manage();
  assert.equal(await pad.textContent('#suspend'), 'Allow back in');
  await pad.click('#suspend');
  await until('Jo allowed back', async () => (await jo()).suspended === false);
  await again.click('#create button.primary');
  await again.waitForSelector('#games .game');
}
