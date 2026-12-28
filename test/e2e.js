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
    await shopChecks(t);
    await soloChecks(t);
    await roomChecks(t);
    await socialChecks(t);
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
  await text(stranger, '#signNote', 'That password is not right.');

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
  await asha.waitForTimeout(900); // let the tiles finish arriving
  const thumb = await asha.locator('[data-game=poker] .thumb').boundingBox();
  const tutorial = asha.locator('[data-game=poker] >> text=Tutorial');
  const below = await tutorial.boundingBox();
  assert.ok(below.y >= thumb.y + thumb.height - 1 && below.y < thumb.y + thumb.height + 30, 'tutorial sits under the thumbnail');
  assert.equal(await asha.locator('#games >> text=Coming soon').count(), 0);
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
  await text(pad, '#practice', "Against AI");
  for (const p of phones) await p.close();
  const was = await balance('Cara');
  const again = await phone('Cara');
  await until('four seats', async () => await pad.locator('.seat').count() === 4);
  await deal(); await foldOut([again]);
  const net = async () => (await q("select coalesce(sum(delta), 0)::int as n from ledger l join people p on p.id = l.person where p.name = 'Cara' and reason = 'Poker (solo)'"))[0].n;
  await until('the AI hand in the bank', async () => await balance('Cara') === was + await net() && await text(pad, '#bankNote', ''));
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
  const rows = await asha.locator('#boardRows tr').evaluateAll(list => list.map(tr => tr.cells[0].querySelector('.namecard .name').textContent + tr.cells[1].textContent));
  const want = await q("select name, balance from people where role = 'player' order by balance desc, name");
  assert.deepEqual(rows, want.map(r => r.name + r.balance));

  const pad = await open(padSize);
  await signIn(pad, 'Robin', '9999');
  await pad.click('#openBoard');
  await pad.locator('#boardRows tr', { hasText: 'Dev' }).locator('button').click();
  await pad.fill('#newPin', '4321');
  await pad.click('#pinForm button');
  await text(pad, '#pinNote', 'Password changed');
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

async function shopChecks({ open, signIn, text, bank }) {
  const p = await open();
  await signIn(p, 'Sam', '4321');
  await text(p, '#streakDays', '1');
  await bank.db.sql("update people set balance = 2000 where name = 'Sam'");
  await p.click('#openShop');
  await p.click('[data-tab=plate]');
  await p.click('[data-item=plate-common]');
  await text(p, '#payMoney', 'to my tab');
  assert.ok(await p.locator('#owe').isHidden(), 'nothing owed yet');
  await p.click('#payChips');
  await text(p, '#shopNote', 'Slate nameplate is yours');
  await p.click('[data-item=plate-common]');
  await text(p, '[data-item=plate-common]', 'Take off');
  await p.screenshot({ path: '/tmp/shots/shop.png' });
  await p.click('[data-tab=chips]');
  await p.click('[data-tab=chips]');
  await p.locator('[data-item=chips-common]').waitFor();
  const faces = await p.evaluate(() => [...document.querySelectorAll('#shopItems .swatch')].map(s => getComputedStyle(s.children[1]).backgroundImage));
  assert.ok(faces.length > 6, 'chip sets are listed');
  assert.equal(new Set(faces).size, faces.length, 'every chip set preview looks different');
  for (const kind of ['chips', 'fleet', 'plate', 'horse', 'ball', 'chess']) {
    await p.click(`[data-tab=${kind}]`);
    await p.locator(`[data-item=${kind}-mythic3]`).waitFor();
    const looks = await p.evaluate(() => [...document.querySelectorAll('#shopItems .stage-art')].map(art => [...art.querySelectorAll('*')].map(n => {
      const c = getComputedStyle(n);
      return n.tagName + c.backgroundImage + c.backgroundColor + c.borderColor + c.borderRadius + c.clipPath + (n.getAttribute('d') || '') + (n.getAttribute('fill') || '').replace(/url\(.*\)/, '');
    }).join('|')));
    assert.equal(looks.length, kind === 'plate' ? 22 : 21, kind + ' has three of each rarity, an exclusive, a crown and its title prizes');
    assert.equal(new Set(looks).size, looks.length, 'every ' + kind + ' looks different');
    await p.locator('#shopItems').screenshot({ path: `/tmp/shots/tab-${kind}.png` });
  }
  /* The crown look sits last, locked to everyone but whoever is alone at the top. */
  assert.equal(await p.locator('[data-item=chess-crown]').textContent(), 'Locked');
  await bank.db.sql("update people set balance = 900000 where name = 'Sam'");
  await p.click('[data-tab=plate]');
  await text(p, '[data-item=plate-crown]', 'Take off');
  await p.screenshot({ path: '/tmp/shots/crown-shop.png' });
  await bank.db.sql("update people set balance = 1500 where name = 'Sam'");
  // Someone richer for the rest of this check, so the crown chips don't cover the ones being tried.
  await bank.db.rpc('join_house', { p_code: 'EMERAD', p_name: 'Rex', p_pin: '2468' });
  await bank.db.sql("update people set balance = 500000 where name = 'Rex'");
  /* Money goes on the family tab: the thing arrives at once and the debt shows at home. */
  await p.click('[data-tab=ball]');
  await p.locator('[data-item=ball-exclusive] >> xpath=..').screenshot({ path: '/tmp/shots/exclusive-ball.png' });
  await p.click('[data-item=ball-exclusive]');
  await text(p, '#payMoney', 'to my tab');
  await p.screenshot({ path: '/tmp/shots/pay.png' });
  await p.click('#payMoney');
  await text(p, '#shopNote', 'Heart of the Emerald is yours');
  await p.click('[data-tab=packs]');
  const had = Number((await p.locator('#shopChips').textContent()).split(' ')[0]);
  await p.click('[data-item=pack-1]');
  assert.ok(await p.locator('#payChips').isHidden(), 'chips are not bought with chips');
  await p.click('#payMoney');
  await text(p, '#shopNote', '1,000 chips is yours');
  await p.click('#closeShop');
  await text(p, '#owe', 'You owe £61.00');
  await p.screenshot({ path: '/tmp/shots/owe.png' });
  const boss = await open();
  await signIn(boss, 'Robin', '9999');
  await boss.click('#openBoard');
  await text(boss, '#boardRows', 'Owes £61.00');
  await boss.locator('#boardRows tr', { hasText: 'Sam' }).locator('button').click();
  await boss.click('#settleTab');
  await text(boss, '#pinNote', 'Sam owes nothing now');
  await p.reload();
  await text(p, '#streakDays', '1');
  assert.ok(await p.locator('#owe').isHidden(), 'settled');
  await p.click('#openShop');
  await text(p, '#shopChips', had + 1000 + ' chips');
  await p.click('[data-tab=chips]');
  await p.click('[data-item=chips-common]');
  await p.click('#payChips');
  await text(p, '[data-item=chips-common]', 'Wear');
  await p.click('[data-item=chips-common]');
  await text(p, '[data-item=chips-common]', 'Take off');
  await p.locator('#shopItems').screenshot({ path: '/tmp/shots/shop-chips.png' });
  await p.click('#closeShop');
  await p.locator('#stacks .chip.chips-common').first().waitFor();
  await p.click('#openShop');
  await p.click('[data-tab=chips]');
  await p.click('[data-tab=plate]');
  await p.click('[data-item=plate-common]');
  await text(p, '[data-item=plate-common]', 'Wear');
  await p.click('#closeShop');
  await text(p, '#balance', '2000');
  await p.screenshot({ path: '/tmp/shots/home.png', fullPage: true });
  await bank.db.sql("delete from people where name = 'Rex'");

  /* Chips can be swapped for others of the same worth, for nothing. */
  await p.setViewportSize({ width: 390, height: 800 });
  await p.click('#swapChips .change-chips');
  await p.click('#exchange [data-value="1000"] [aria-label="As many 1000s as fit"]');
  assert.equal(await p.locator('#exchange [data-value="1000"] strong').textContent(), '×2');
  await p.screenshot({ path: '/tmp/shots/exchange.png' });
  await p.click('#exchange .x');
  assert.equal(await p.locator('#stacks .stack-col').count(), 1, 'the pile shows the chosen chips');
  assert.equal(await p.textContent('#balance'), '2000');

  /* Titles slide in when earned, and can be worn under your name. */
  await text(p, '#openTitles', 'Titles');
  await p.click('#openTitles');
  await p.click('[data-title=shop-1] button');
  await text(p, '[data-title=shop-1] button', 'Take off');
  await p.screenshot({ path: '/tmp/shots/titles.png' });
  await p.click('#closeTitles');
  await text(p, '#hello .title-tag', 'Window Shopper');
  // A title can name a win, so none is announced while a wheel is still turning.
  await p.evaluate(() => document.body.append(Object.assign(document.createElement('div'), { id: 'fakeSpin', className: 'spin going' })));
  await bank.db.sql("insert into ledger (person, delta, reason) select id, 5, 'Chess challenge (won)' from people where name = 'Sam'");
  await p.waitForTimeout(8000);
  assert.equal(await p.locator('.toast').count(), 0, 'no title toast while a wheel turns');
  await p.evaluate(() => document.getElementById('fakeSpin').remove());
  await text(p, '.toast', 'Pawn Pusher');
  await p.screenshot({ path: '/tmp/shots/toast.png' });
  await p.click('#openShop');
  await p.click('[data-tab=unobtainable]');
  await p.locator('[data-look=sunfire]').waitFor();
  assert.equal(await p.locator('[data-look=sunfire] button').isDisabled(), true);
  assert.equal(await p.locator('[data-item=chips-poker]').textContent(), 'Locked');
  await p.screenshot({ path: '/tmp/shots/unobtainable.png', fullPage: true });
  await p.click('#closeShop');
  await p.screenshot({ path: '/tmp/shots/home-phone.png', fullPage: true });
  /* With only thousands in hand, a small bet cannot be made. */
  await p.evaluate(() => store.set('pd-mix', { bank: { 1000: 2 } }));
  await p.goto(new URL('game.html?g=roulette', p.url()).href);
  await p.waitForSelector('#stage .layout .cell');
  assert.equal(await p.locator('#stage .tray .pick').count(), 0, 'no chip small enough for a solo bet');
  await p.click('#stage .change-chips');
  await p.click('#exchange [data-value="5"] [aria-label="As many 5s as fit"]');
  await p.click('#exchange .x');
  await p.click('#stage .tray .pick[aria-label="Add 5"]');
  await p.screenshot({ path: '/tmp/shots/roulette-chips.png', fullPage: true });
}
async function soloChecks({ open, signIn, text, bank, home }) {
  const p = await open();
  await signIn(p, 'Sola', '5555');
  await p.waitForSelector('#games .game');
  const balance = async () => (await bank.db.sql("select balance from people where name = 'Sola'"))[0].balance;
  const rounds = async game => (await bank.db.sql(`select count(*)::int n from rounds where game = '${game}' and payout is not null`))[0].n;

  await p.goto(home + 'game.html?g=blackjack');
  await p.click('#stage button.primary:has-text("and deal")');
  await until('blackjack round', async () => {
    const stand = p.locator('#stage button', { hasText: /^Stand$/ });
    if (await stand.count()) await stand.click();
    return await rounds('blackjack') === 1;
  });
  await p.screenshot({ path: '/tmp/shots/blackjack.png', fullPage: true });

  await p.goto(home + 'game.html?g=roulette');
  await p.click('#stage .outside .cell.red');
  const tells = async () => [await p.textContent('#chips'), await p.textContent('#who')];
  const untold = await tells();
  await p.click('#stage button:has-text("Spin (")');
  await until('roulette round', async () => await rounds('roulette') === 1);
  await p.locator('.spin.going').waitFor();
  await p.waitForTimeout(900);
  await p.click('#stage .tray .pick >> nth=0'); // redraws the screen halfway through the spin
  const spun = await p.locator('.spin').evaluate(n => n.getAnimations().map(a => [a.animationName, a.playState, a.currentTime - a.effect.getTiming().delay])); // how far in it is
  assert.ok(spun.some(([name, state, at]) => name === 'rolled' && state === 'running' && at > 700), 'the wheel carries on spinning after a redraw: ' + JSON.stringify(spun));
  assert.equal(await p.locator('.results').evaluate(n => getComputedStyle(n).opacity), '0', 'the result waits for the wheel');
  assert.equal(await p.locator('.wheel > .ball').evaluate(n => getComputedStyle(n).opacity), '0', 'the winning number is not shown mid-spin');
  assert.deepEqual(await tells(), untold, 'chips and winnings say nothing mid-spin');
  assert.equal(await p.locator('.layout .cell:not([disabled])').count(), 0, 'no betting while the wheel turns');
  await p.screenshot({ path: '/tmp/shots/roulette-mid.png' });
  await p.waitForTimeout(4200);
  assert.equal(await p.locator('.results').evaluate(n => getComputedStyle(n).opacity), '1');
  assert.notEqual(await p.textContent('#chips'), untold[0]);
  assert.equal(await p.locator('.layout .cell[disabled]').count(), 0, 'betting opens again');
  await p.screenshot({ path: '/tmp/shots/roulette.png', fullPage: true });


  /* Values differ by colour alone: no shapes are laid over a set's design. */
  assert.deepEqual(await p.evaluate(() => ['', 'chips-common', 'chips-exclusive', 'chips-crown'].flatMap(set => [1, 5, 25, 100, 500, 1000].map(v => {
    const c = chipEl(v, set); document.body.append(c);
    const mark = getComputedStyle(c, '::before').backgroundImage; c.remove(); return mark;
  })).filter(mark => mark.includes('data:image/svg'))), []);
  assert.deepEqual(await p.evaluate(() => [miniChip(''), Object.assign(chipEl(5), { className: 'chip c5 flying' })].map(c => {
    document.body.append(c); const at = getComputedStyle(c).position; c.remove(); return at;
  })), ['relative', 'fixed'], 'a sheen is held by its own chip, and flying chips still fly');
  /* Each set colours its values from its own theme, not from the plain set. */
  const paint = await p.evaluate(() => {
    const sets = ['', 'common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic', 'common2', 'uncommon2', 'rare2', 'epic2', 'legendary2', 'mythic2',
      'common3', 'uncommon3', 'rare3', 'epic3', 'legendary3', 'mythic3', 'exclusive', 'crown'].map(n => n && 'chips-' + n);
    return sets.map(set => [1, 5, 25, 100, 500, 1000].map(v => {
      const c = chipEl(v, set); document.body.append(c);
      const main = getComputedStyle(c).getPropertyValue('--chip').trim(); c.remove(); return main;
    }));
  });
  for (const [i, colours] of paint.entries()) assert.equal(new Set(colours).size, 6, 'set ' + i + ': ' + colours);
  assert.equal(new Set(paint.map(String)).size, paint.length, 'no two sets share a palette');
  /* Mythics move; Exclusives and crowns move much more. */
  const moving = await p.evaluate(() => {
    const box = document.createElement('div'); document.body.append(box);
    const chip = id => { const c = chipEl(5, id); box.append(c); return getComputedStyle(c, '::after').animationName; };
    const art = markup => { const d = Art.node('', markup); box.append(d); return [getComputedStyle(d.firstChild).animationName, d.querySelectorAll('.sparkle').length]; };
    const plate = id => { const n = el('span', 'plate ' + id, 'Bea'); box.append(n); return getComputedStyle(n, '::after').animationName; };
    const out = {
      chips: ['chips-epic', 'chips-mythic', 'chips-mythic3', 'chips-exclusive', 'chips-crown'].map(chip),
      plates: ['plate-mythic2', 'plate-exclusive', 'plate-crown'].map(plate),
      art: [Art.ball('ball-epic'), Art.ball('ball-mythic'), Art.piece('chess-mythic2', 'k', true), Art.horse(0, 'horse-exclusive'), Art.ship('fleet-crown', 3)].map(art),
    };
    box.remove(); return out;
  });
  assert.deepEqual(moving.chips, ['none', 'mythic-sheen', 'mythic-sheen', 'top-halo', 'top-halo']);
  assert.ok(moving.plates.every(n => n !== 'none'), String(moving.plates));
  assert.deepEqual(moving.art.map(a => a[0]), ['none', 'mythic-art', 'mythic-art', 'top-art', 'top-art']);
  assert.ok(moving.art[1][1] > 0 && moving.art[3][1] > moving.art[1][1], 'exclusives sparkle more than mythics: ' + JSON.stringify(moving.art));
  /* A device set to reduce motion still animates; only the switch in Settings stops it. */
  await p.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal(await p.evaluate(() => { applyPrefs(); const c = chipEl(5, 'chips-mythic'); document.body.append(c); const n = getComputedStyle(c, '::after').animationName; c.remove(); return motion() && n; }), 'mythic-sheen');
  await p.emulateMedia({ reducedMotion: 'no-preference' });
  await p.goto(home + 'game.html?g=higher');
  await p.click('#stage button.primary:has-text("turn a card")');
  await p.locator('#stage button:has-text("Higher"):not([disabled]), #stage button:has-text("Lower"):not([disabled])').first().click();
  await until('higher round', async () => await rounds('higher') === 1);

  await p.goto(home + 'play.html?solo=3');
  if (await p.locator('#hintNo').isVisible()) await p.click('#hintNo');
  await p.click('#next');
  if (await p.locator('#hintNo').isVisible()) await p.click('#hintNo');
  await p.waitForSelector('#fold:visible', { timeout: 20000 });
  await p.click('#fold');
  await until('solo poker hand', async () => await rounds('poker') === 1, 40000);
  await bank.db.sql("update people set won = 500, won_day = (now() at time zone 'Europe/London')::date where name = 'Sola'");
  const kept = await balance();
  await p.goto(home + 'play.html?solo=3');
  await text(p, '#chips', '1000 chips');
  await text(p, '#dealerName', "chips don't count");
  await p.goto(home + 'game.html?g=roulette');
  await text(p, '#who', 'practice chips');
  await text(p, '#chips', '1000 chips');
  await p.click('#stage .outside .cell.red');
  await p.click('#stage button:has-text("Spin (")');
  await p.locator('.ball').waitFor();
  assert.equal(await balance(), kept);
  await bank.db.sql("update people set won = 0 where name = 'Sola'");
  const lost = (await bank.db.sql("select coalesce(sum(payout - stake), 0)::int d from rounds r join people q on q.id = r.person where q.name = 'Sola'"))[0].d;
  assert.equal(await balance(), 1000 + lost);
}
async function roomChecks(t) {
  const seen = [];
  const open = async (...a) => { const p = await t.open(...a); seen.push(p); return p; };
  try { await rooms(Object.assign({}, t, { open })); }
  catch (e) {
    for (const p of seen) console.log(p.url(), (await p.textContent('body')).replace(/\s+/g, ' ').slice(0, 500));
    throw e;
  }
}
async function rooms({ open, signIn, text, bank, home, padSize }) {
  const pad = await open(padSize);
  await signIn(pad, 'Robin', '9999');
  await pad.waitForSelector('#games .game');
  const phone = async name => { const p = await open(); await signIn(p, name, '2468'); await p.waitForSelector('#games .game'); return p; };
  const a = await phone('Uma'), b = await phone('Vik');
  const balance = async n => (await bank.db.sql(`select balance from people where name = '${n}'`))[0].balance;
  const stage = (p, label) => p.locator('#stage button', { hasText: label }).first();
  async function room(g) {
    await pad.goto(home + 'game.html?g=' + g);
    await pad.waitForFunction(() => document.querySelector('#join').dataset.open === '1');
    const code = await pad.textContent('#code');
    for (const p of [a, b]) await p.goto(home + 'game.html?g=' + g + '&room=' + code);
    await until('two players at ' + g, async () => (await pad.textContent('#who')) === '2 at the table');
  }
  const total = async () => await balance('Uma') + await balance('Vik');
  const settled = async () => (await bank.db.sql('select count(*)::int n from hands'))[0].n;

  /* Sending chips from the leaderboard. */
  await bank.db.sql("update people set balance = 2000 where name = 'Uma'");
  const vik = await balance('Vik');
  await a.goto(home + 'index.html');
  await a.click('#openBoard');
  await a.locator('#boardRows tr', { hasText: 'Vik' }).locator('button', { hasText: 'Send' }).click();
  await a.fill('#sendAmount', '150');
  await a.click('#sendForm button.primary');
  await until('chips sent', async () => await balance('Vik') === vik + 150 && await balance('Uma') === 1850);
  await text(a, '#pinNote', 'Sent 150 chips to Vik');
  await a.screenshot({ path: '/tmp/shots/send.png' });
  /* Top-up chips are shown apart, and the shop does not count them. */
  await bank.db.sql("update people set topped = 500 where name = 'Uma'");
  await a.goto(home + 'index.html');
  await text(a, '#bankNote', '500 are top-up chips, for betting only');
  await a.click('#openShop');
  await text(a, '#shopChips', '1350 chips to spend · 500 top-up chips are for betting only');
  assert.ok(await a.evaluate(() => { const r = document.createRange(); r.selectNodeContents(document.querySelector('#shopChips')); return r.getBoundingClientRect().right <= document.querySelector('#closeShop').getBoundingClientRect().left; }), 'the chip line stays clear of the close button');
  await a.screenshot({ path: '/tmp/shots/topup-shop.png' });
  await a.click('#closeShop');
  await bank.db.sql("update people set topped = 0 where name = 'Uma'");
  await room('blackjack');
  for (const p of [a, b]) await stage(p, 'Place bet').click();
  await until('both bets', async () => (await pad.locator('#stage', { hasText: 'Bet 5' }).count()) === 1).catch(async e => { for (const [n, p] of [['pad', pad], ['a', a], ['b', b]]) console.log(n, p.url(), await p.textContent('body').then(x => x.replace(/\s+/g, ' ').slice(0, 400))); throw e; });
  let done = await settled();
  await stage(pad, 'Deal').click();
  await until('blackjack settled', async () => {
    for (const p of [a, b]) { const s = p.locator('#stage button', { hasText: /^Stand$/ }); if (await s.count()) await s.click({ timeout: 500 }).catch(() => {}); }
    return await settled() > done;
  });
  await pad.screenshot({ path: '/tmp/shots/host-blackjack.png', fullPage: true });

  await room('roulette');
  await a.click('#stage .outside .cell.red'); await b.click('#stage .outside .cell.black');
  await until('both bets', async () => /Red 5/.test(await pad.textContent('#stage')) && /Black 5/.test(await pad.textContent('#stage')));
  assert.ok(await pad.locator('#rig').isHidden(), 'rigging is out of sight');
  await pad.click('#gameTitle');
  await pad.selectOption('#rig', '1'); // 1 is red
  let before = [await balance('Uma'), await balance('Vik')];
  const stacks = () => pad.locator('#stage .roster .stack').allTextContents();
  const unspun = await stacks(), before_a = await a.textContent('#chips');
  await stage(pad, 'Spin').click();
  await pad.waitForTimeout(1500);
  assert.deepEqual(await stacks(), unspun, 'the iPad keeps the old chip counts until the wheel stops');
  assert.equal(await a.textContent('#chips'), before_a);
  assert.ok(await stage(pad, 'Spin').isDisabled(), 'no second spin mid-spin');
  await until('counts catch up', async () => String(await stacks()) !== String(unspun) && await a.textContent('#chips') !== before_a);
  await until('rigged spin paid', async () => await balance('Uma') === before[0] + 5 && await balance('Vik') === before[1] - 5);

  await room('horses');
  await a.click('.lane >> nth=2'); await stage(a, 'Back').click();
  await b.click('.lane >> nth=4'); await stage(b, 'Back').click();
  await until('both backed', async () => !(await stage(pad, 'Start the race').isDisabled()));
  await pad.click('#gameTitle');
  await pad.selectOption('#rig', '2');
  before = [await balance('Uma'), await balance('Vik')];
  await stage(pad, 'Start the race').click();
  await pad.waitForTimeout(1700);
  assert.equal(await pad.locator('.horse.run').count(), 6, 'the horses are running');
  await pad.screenshot({ path: '/tmp/shots/race-mid.png' });
  assert.deepEqual(await pad.evaluate(() => {
    const lane = document.querySelector('.lane.first');
    return [getComputedStyle(lane).borderTopColor, getComputedStyle(lane.querySelector('b')).opacity, getComputedStyle(lane.querySelector('.win')).opacity];
  }), ['rgba(0, 0, 0, 0)', '1', '0'], 'the winner is not given away mid-race');
  await until('race paid', async () => await balance('Uma') === before[0] + 5 && await balance('Vik') === before[1] - 5);
  await pad.waitForTimeout(5000);
  await pad.screenshot({ path: '/tmp/shots/host-horses.png', fullPage: true });

  async function start(g) {
    await room(g);
    await stage(a, 'Take a place').click();
    await until('first place', async () => (await b.locator('#stage', { hasText: 'Take a place' }).count()) === 1);
    await stage(b, 'Take a place').click();
    await stage(a, 'Agree').click(); await stage(b, 'Agree').click();
    await until('game on', async () => /Your turn|turn/.test(await a.textContent('#stage')) && (await a.locator('#stage', { hasText: "turn" }).count()) === 1);
  }
  await start('chess');
  const sq = q => 'abcdefgh'.indexOf(q[0]) + (8 - q[1]) * 8;
  before = [await balance('Uma'), await balance('Vik')];
  const sum = await total();
  for (const [p, from, to] of [[a, 'f2', 'f3'], [b, 'e7', 'e5'], [a, 'g2', 'g4'], [b, 'd8', 'h4']]) {
    await until('turn', async () => (await p.locator('#stage', { hasText: 'Your turn' }).count()) === 1);
    await p.click(`.sq[data-sq="${sq(from)}"]`);
    await p.click(`.sq[data-sq="${sq(to)}"]`);
    await p.locator(`.sq.moving[data-sq="${sq(to)}"]`).waitFor();
  }
  await until('checkmate paid', async () => await balance('Vik') === before[1] + 10);
  assert.equal(await total(), sum);
  await b.screenshot({ path: '/tmp/shots/chess.png', fullPage: true });

  await start('battleships');
  before = [await balance('Uma'), await balance('Vik')];
  await a.click('.sea.theirs .sq[data-sq="0"]');
  await a.locator('.sea.theirs .sq.fx-hit, .sea.theirs .sq.fx-miss').waitFor();
  await until('their turn', async () => (await b.locator('#stage', { hasText: 'Your turn' }).count()) === 1);
  await b.screenshot({ path: '/tmp/shots/battleships.png', fullPage: true });
  b.removeAllListeners('dialog'); b.on('dialog', d => d.accept());
  await a.click('#leave'); // leaving a game forfeits it
  await until('forfeit paid', async () => await balance('Vik') === before[1] + 10);
}

async function socialChecks({ open, signIn, text, bank, phoneSize }) {
  const q = sql => bank.db.sql(sql);
  const balance = async n => (await q(`select balance from people where name = '${n}'`))[0].balance;
  const nia = await open(), sol = await open();
  await signIn(nia, 'Nia', '3333');
  await signIn(sol, 'Wren', '4444');
  await text(nia, '#balance', '1000'); await text(sol, '#balance', '1000');
  await q("insert into owned (person, item, worn) select id, i, true from people, unnest(array['chips-epic','fleet-epic','ball-epic','horse-epic','chess-epic','plate-epic']) i where name = 'Wren'");

  await nia.click('#openBoard');
  const row = nia.locator('#boardRows tr', { hasText: 'Wren' });
  await row.locator('.dot.on').waitFor();
  assert.ok(await row.locator('button', { hasText: 'Challenge' }).evaluate(b => b.offsetHeight < 60), 'Challenge stays on one line');
  assert.equal(await row.locator('.chip').count(), 0, 'no chip icon beside a name');
  assert.equal(await row.locator('.w-ship, .w-horse, .w-ball, .w-piece').count(), 4, 'and the rest of their looks');
  await nia.waitForTimeout(1200);
  await nia.screenshot({ path: '/tmp/shots/board.png' });

  // Called off before it is answered: nothing moves.
  await row.locator('text=Challenge').click();
  await nia.click('#challengeMake >> text=Send challenge');
  await nia.waitForSelector('#challengeWait[open]');
  await sol.waitForSelector('#challengeIn[open]');
  await nia.click('#challengeWait >> text=Cancel challenge');
  await sol.waitForSelector('#challengeIn:not([open])', { state: 'attached' });
  assert.equal(await balance('Nia'), 1000);

  async function start(game, stake) {
    await nia.click('#openBoard');
    await nia.locator('#boardRows tr', { hasText: 'Wren' }).locator('text=Challenge').click();
    await nia.selectOption('#vsGame', game);
    await nia.fill('#vsStake', String(stake));
    await nia.click('#challengeMake >> text=Send challenge');
    await text(sol, '#challengeIn', 'for ' + stake);
    await sol.screenshot({ path: '/tmp/shots/incoming.png' });
    await sol.click('#challengeIn >> text=Accept');
    await nia.waitForURL(/game\.html\?g=/);
    await sol.waitForURL(/game\.html\?g=/);
  }

  await start('chess', 100);
  await sol.waitForSelector('.chessboard .piece');
  await nia.waitForSelector('.chessboard');
  assert.equal(await balance('Nia'), 900);
  await nia.screenshot({ path: '/tmp/shots/match-chess.png' });
  await sol.click('text=Resign');
  await text(nia, '#stage', 'You win');
  await until('the winner to be paid', async () => await balance('Nia') === 1100 && await balance('Wren') === 900);

  await nia.click('text=Back to home');
  await sol.click('text=Back to home');
  await text(nia, '#balance', '1100');
  await start('battleships', 50);
  await sol.click('text=Agree to play');
  await nia.click('text=Agree to play');
  await nia.waitForSelector('.sea.theirs');
  assert.equal(await nia.locator('.sea.theirs.fleet-epic').count(), 1, 'their water and fleet are seen');
  await nia.screenshot({ path: '/tmp/shots/match-ships.png', fullPage: true });
  // Leaving half way keeps the match; it is picked up from the home screen.
  await nia.click('#leave');
  await nia.click('#matchBar');
  await nia.waitForSelector('.sea.theirs');
  await nia.click('text=Resign');
  await until('Wren to be paid', async () => await balance('Wren') === 950 && await balance('Nia') === 1050);
}
