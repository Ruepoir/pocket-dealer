/* The iPad: holds the whole game and sends each player only what they may see. */
(function () {
  const account = getAccount();
  if (!account || account.role !== 'dealer') return location.replace('index.html');
  let opened = null;
  try { opened = sessionStorage.getItem('pd-open'); } catch (e) { opened = '1'; }
  if (!opened) return location.replace('index.html'); // a fresh launch starts at Home
  const dealer = account.name;
  applyPrefs();
  const LINGER = 2500; // how long a move stays in front of the player before the chips join the pot
  const moves = new Map(); // seat -> { amount, text, timer }
  let before = null; // last drawn state, so only changes are animated
  $('dealerName').textContent = 'Dealer: ' + dealer;
  const saved = store.get('pd-table') || {};
  const room = saved.room || randomCode(6);
  let game = saved.game || Poker.createGame();
  game.settings = Object.assign(Poker.createGame().settings, game.settings);
  let setup = null; // chosen on the home screen just now
  try {
    if (sessionStorage.getItem('pd-new')) { setup = store.get('pd-setup'); sessionStorage.removeItem('pd-new'); }
  } catch (e) { /* private mode */ }
  if (setup) {
    game = Poker.newLobby(game); // same table code, everyone level again
    for (const k of ['sb', 'bb', 'blindsEvery', 'timer', 'hints', 'showChips', 'topUp']) game.settings[k] = setup[k];
    Poker.setStartChips(game, setup.startChips);
  }
  let clockKey = '', deadline = 0;
  const conns = new Map(); // player id -> open connection
  const seen = new Map(); // player id -> time last heard from
  const here = id => Bot.isBot(id) || conns.has(id) && conns.get(id).open && Date.now() - seen.get(id) < 10000;
  let shown = '';
  let peer, selected = null;

  const save = () => store.set('pd-table', { room, game });

  function send(id) {
    const conn = conns.get(id), p = game.players.find(x => x.id === id);
    if (conn && conn.open && p) conn.send({ type: 'state', dealer, view: Poker.view(game, p.seat), left: game.turnSeat === p.seat ? secondsLeft() : 0 });
  }
  let botTimer = null;
  function update() { save(); armClock(); render(); conns.forEach((c, id) => send(id)); runBots(); }
  const secondsLeft = () => deadline ? Math.max(0, Math.ceil((deadline - Date.now()) / 1000)) : 0;
  /* One countdown per decision. When it runs out the player checks if that is free, and folds if not. */
  function armClock() {
    const key = [game.handNo, game.phase, game.turnSeat, game.currentBet].join();
    if (!Poker.betting(game) || !game.settings.timer || Bot.botToAct(game)) { clockKey = ''; deadline = 0; return; }
    if (key !== clockKey) { clockKey = key; deadline = Date.now() + game.settings.timer * 1000; }
  }
  setInterval(() => {
    if (!deadline) return;
    const o = Poker.options(game, game.turnSeat);
    if (o && Date.now() >= deadline) { Poker.act(game, game.turnSeat, o.canCheck ? 'check' : 'fold'); return update(); }
    const turn = game.players.find(p => p.seat === game.turnSeat);
    if (turn) $('message').textContent = turn.name + "'s turn · " + secondsLeft() + 's';
  }, 500);
  function runBots() {
    clearTimeout(botTimer);
    if (Bot.botToAct(game)) botTimer = setTimeout(() => { Bot.playTurn(game); update(); }, 1100);
  }
  /* Sets how many computer players sit at the table. During a hand, a leaving one folds first. */
  function setBots(want) {
    const bots = () => game.players.filter(p => Bot.isBot(p.id) && !p.leaving);
    while (bots().length > want) Poker.removePlayer(game, bots().pop().seat);
    try { while (bots().length < want) Bot.addBot(game); } catch (e) { $('status').textContent = e.message; } // table full
  }

  function onConnection(conn) {
    let id = null;
    conn.on('data', msg => {
      if (!msg || typeof msg !== 'object') return;
      try {
        if (msg.type === 'join' && typeof msg.id === 'string' && msg.id.length >= 8) {
          if (String(msg.name).trim().toLowerCase() === dealer.toLowerCase()) throw new Error('That is the dealer’s name. Pick another.');
          // A different device taking over a name is only allowed once the old one has gone quiet.
          id = Poker.addPlayer(game, msg.id, msg.name, here).id;
          seen.set(id, Date.now());
          for (const other of [...conns.keys()]) if (!game.players.some(p => p.id === other)) { conns.get(other).close(); conns.delete(other); }
          const old = conns.get(id);
          conns.set(id, conn);
          if (old && old !== conn) old.close();
          return update();
        }
        const p = game.players.find(x => x.id === id);
        if (!p || conns.get(id) !== conn) return;
        seen.set(id, Date.now());
        if (msg.type === 'ping') return conn.send({ type: 'pong' });
        if (msg.type === 'act') Poker.act(game, p.seat, msg.action, msg.amount);
        else if (msg.type === 'leave') { Poker.removePlayer(game, p.seat); conns.delete(id); conn.send({ type: 'left' }); }
        update();
      } catch (e) {
        if (conn.open) conn.send({ type: 'error', message: e.message, fatal: msg.type === 'join' });
        send(id);
      }
    });
    conn.on('close', () => { if (conns.get(id) === conn) { conns.delete(id); render(); } });
  }

  function connect() {
    peer = newPeer(peerId(room));
    peer.on('open', () => { $('status').textContent = 'Table open'; });
    peer.on('connection', onConnection);
    peer.on('disconnected', () => { $('status').textContent = 'Reconnecting…'; setTimeout(() => { if (!peer.destroyed) peer.reconnect(); }, 2000); });
    peer.on('error', e => {
      // 'unavailable-id' happens briefly after a reload, until the server forgets the old page.
      if (e.type === 'unavailable-id') $('status').textContent = 'Reopening the table… (close other table tabs)';
      else $('status').textContent = 'Connection problem: check Wi-Fi';
      if (peer.destroyed || e.type === 'unavailable-id') { peer.destroy(); setTimeout(connect, 3000); }
    });
  }

  function showJoin() {
    const url = new URL('play.html?room=' + room, location.href).href;
    const qr = qrcode(0, 'M');
    qr.addData(url); qr.make();
    const img = new Image();
    img.src = qr.createDataURL(8, 16); img.alt = 'QR code to join';
    $('qr').replaceChildren(img);
    $('code').textContent = room;
    $('link').textContent = url.replace(/^https?:\/\//, '').split('?')[0];
  }

  /* Notes what each player has just done, comparing with the last thing drawn. */
  function noteMoves(v, old, dealt) {
    if (dealt) { moves.forEach(m => clearTimeout(m.timer)); moves.clear(); }
    for (const p of v.players) {
      const was = old.players.find(x => x.seat === p.seat);
      const paid = dealt ? p.total : was ? p.total - was.total : 0;
      let text = '';
      if (paid > 0) text = dealt ? p.last : p.allIn ? 'All in' : was.bet + paid <= old.currentBet ? 'Call' : old.currentBet ? 'Raise' : 'Bet';
      else if (was && !dealt && p.folded && !was.folded) text = 'Fold';
      else if (was && !dealt && old.turnSeat === p.seat && (v.turnSeat !== p.seat || v.phase !== old.phase)) text = 'Check';
      if (!text) continue;
      if (moves.has(p.seat)) { clearTimeout(moves.get(p.seat).timer); toPot(p.seat); } // their last chips go in first
      const move = { amount: Math.max(0, paid), text };
      move.timer = setTimeout(() => collect(p.seat), LINGER);
      moves.set(p.seat, move);
      if (paid > 0) sound('chip');
    }
  }
  /* The chips leave the player's side of the table and join the pot. */
  function collect(seat) { toPot(seat); render(); }
  function toPot(seat) {
    const move = moves.get(seat);
    if (!move) return;
    const from = $('seats').querySelector('[data-seat="' + seat + '"] .front');
    moves.delete(seat);
    if (move.amount && game.settings.showChips) breakChips(move.amount).slice(0, 4).forEach(([value], i) => fly(from, $('potChips'), chipEl(value), i * 70, 550));
  }

  function render() {
    const v = Poker.view(game, null), playing = Poker.betting(game);
    const old = before || { handNo: v.handNo, board: v.board.length, phase: v.phase, players: v.players, currentBet: v.currentBet, turnSeat: v.turnSeat };
    const dealt = v.handNo !== old.handNo;
    const fresh = dealt ? 0 : old.board; // board cards already on screen
    const ended = v.phase === 'showdown' && (old.phase !== 'showdown' || dealt);
    before = { handNo: v.handNo, board: v.board.length, phase: v.phase, players: v.players, currentBet: v.currentBet, turnSeat: v.turnSeat };
    noteMoves(v, old, dealt);
    for (const [seat, m] of moves) if (!v.players.some(p => p.seat === seat)) { clearTimeout(m.timer); moves.delete(seat); }
    const chipsOn = v.settings.showChips;
    // The pot holds only what has arrived: chips still in front of a player are added when they get there.
    const waiting = [...moves.values()].reduce((s, m) => s + m.amount, 0);
    const potValue = Math.max(0, v.players.reduce((s, p) => s + p.total, 0) - waiting);
    const potOpen = playing || waiting > 0;
    $('pot').textContent = potOpen ? 'Pot ' + potValue : '';
    $('board').replaceChildren(...[0, 1, 2, 3, 4].map(i => {
      const c = cardEl(v.board[i]);
      if (i >= fresh && v.board[i]) { enter(c, 'flip', (i - fresh) * 220); sound('card', (i - fresh) * 220); }
      return c;
    }));
    $('potChips').replaceChildren(...(chipsOn && potOpen && potValue ? [chipStacks(potValue)] : []));
    $('felt').classList.toggle('chips-on', chipsOn);
    const turn = v.players.find(p => p.seat === v.turnSeat);
    const ready = v.players.filter(p => !p.sitOut && !p.skip && (p.chips > 0 || v.settings.topUp
      || Bot.isBot(game.players.find(x => x.seat === p.seat).id))).length;
    $('message').textContent = turn ? turn.name + "'s turn"
      : v.results ? v.results.map(r => r.name + ' wins ' + r.amount + (r.hand ? ' with ' + r.hand.toLowerCase() : '')).join(' · ')
      : ready < 2 ? (v.players.length < 2 ? 'Waiting for at least 2 players' : 'Not enough players: top someone up or bring them back in') : 'Ready when you are';
    $('deal').hidden = playing;
    $('deal').disabled = ready < 2;
    $('deal').textContent = v.handNo ? 'Deal next hand' : 'Deal';
    $('join').classList.toggle('compact', v.handNo > 0);
    $('setup').hidden = v.handNo > 0;
    $('offers').replaceChildren(...v.players.filter(p => p.offer).map(p => {
      const box = el('div', 'offer'), usual = game.settings.startChips, gap = p.offer - usual;
      box.append(el('div', '', p.name + ' had ' + p.offer + ' last time. This lobby starts at ' + usual + ' (' + (gap > 0 ? '+' : '') + gap + ').'));
      const row = el('div', 'row'), keep = el('button', 'small primary', 'Carry on with ' + p.offer), start = el('button', 'small', 'Start at ' + usual);
      keep.onclick = () => { Poker.carryOn(game, p.seat, true); update(); };
      start.onclick = () => { Poker.carryOn(game, p.seat, false); update(); };
      row.append(keep, start); box.append(row);
      return box;
    }));
    const botCount = game.players.filter(p => Bot.isBot(p.id) && !p.leaving).length;
    for (const b of document.querySelectorAll('[data-bots]')) b.classList.toggle('primary', Number(b.dataset.bots) === botCount);
    for (const [field, k] of [['setupChips', 'startChips'], ['setupSb', 'sb'], ['setupBb', 'bb']])
      if (document.activeElement !== $(field)) $(field).value = game.settings[k];
    shown = presence();
    const order = v.players.filter(p => p.inHand);
    $('seats').replaceChildren(...v.players.map(p => {
      const id = game.players.find(x => x.seat === p.seat).id;
      const won = v.results && v.results.some(x => x.seat === p.seat);
      const seat = el('button', 'seat' + (won ? ' winner' : '') + (p.seat === v.turnSeat ? ' turn' : '') + (p.folded ? ' folded' : '') + (here(id) ? '' : ' offline'));
      const name = el('div', 'name', p.name);
      if (p.seat === v.dealerSeat) name.append(el('span', 'button-chip', 'D'));
      const cards = el('div', 'cards small-cards');
      if (p.cards) cards.append(...p.cards.map(c => cardEl(c)));
      else if (p.inHand && !p.folded && playing) cards.append(cardEl(null, true), cardEl(null, true));
      if (dealt && playing) [...cards.children].forEach((c, i) => enter(c, 'arrive', (i * order.length + order.indexOf(order.find(x => x.seat === p.seat))) * 130 + 380));
      else if (ended && p.cards) [...cards.children].forEach((c, i) => enter(c, 'flip', i * 120));
      seat.dataset.seat = p.seat;
      const front = el('div', 'front'), move = moves.get(p.seat);
      if (move) {
        if (chipsOn && move.amount) front.append(chipStacks(move.amount));
        front.append(el('div', 'action', move.text + (move.amount ? ' ' + move.amount : '')));
      }
      seat.append(front);
      seat.append(name, el('div', 'stack', p.chips + ' chips'), cards,
        el('div', 'muted', !here(id) ? 'Disconnected' : p.sitOut ? 'Sitting out' : p.skip && !p.inHand ? 'Misses ' + p.skip + ' more' : [p.last, p.bet || ''].join(' ').trim()));
      if (p.pending) seat.append(el('div', 'muted', '+' + p.pending + ' after this hand'));
      seat.append(el('div', 'give', 'Manage'));
      seat.onclick = () => openSeat(p.seat);
      return seat;
    }));
    const seatOf = n => $('seats').querySelector('[data-seat="' + n + '"]');
    if (dealt && playing) {
      // Two cards each, one at a time round the table.
      for (let round = 0; round < 2; round++) order.forEach((p, i) => {
        const delay = (round * order.length + i) * 130;
        fly($('shoe'), seatOf(p.seat), cardEl(null, true), delay);
        sound('card', delay);
      });
    }
    if (ended) {
      const wait = waiting ? LINGER + 300 : 0; // let the last bet reach the pot first
      sound('win', 300 + wait);
      for (const r of v.results || []) for (let i = 0; i < 8; i++) fly($('pot'), seatOf(r.seat), chipEl(DENOMS[1 + i % 4]), 350 + wait + i * 80, 600);
    }
  }

  function openSeat(seat) {
    const p = game.players.find(x => x.seat === seat);
    selected = seat;
    $('seatName').textContent = p.name;
    $('foldFor').hidden = !(Poker.betting(game) && p.inHand && !p.folded);
    $('giveAmount').value = game.settings.bb * 10; // small, so one stray tap on Penalise cannot empty a stack
    $('giveNote').textContent = Poker.betting(game) && p.inHand ? 'They are in this hand, so changes take effect after it.' : '';
    $('seatHints').value = typeof p.hints === 'boolean' ? (p.hints ? 'on' : 'off') : '';
    $('sitBtn').textContent = p.sitOut || p.skip ? 'Bring back in' : 'Sit out';
    $('noteRow').hidden = Bot.isBot(p.id);
    $('noteText').value = '';
    $('seatDialog').returnValue = 'cancel';
    $('seatDialog').showModal();
  }
  // Hints apply as soon as they are picked, whichever button closes the menu.
  $('seatHints').onchange = () => {
    const p = game.players.find(x => x.seat === selected), value = $('seatHints').value;
    if (!p) return;
    p.hints = value ? value === 'on' : null;
    update();
  };
  $('noteText').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('seatDialog').close('note'); } });
  $('seatDialog').addEventListener('close', () => {
    const what = $('seatDialog').returnValue;
    if (what === 'fold') Poker.forceFold(game, selected);
    else if (what === 'chips') { if (!Poker.addChips(game, selected, Math.min(1000000, Number($('giveAmount').value)))) return; }
    else if (what === 'fine') { if (!Poker.takeChips(game, selected, Math.min(1000000, Number($('giveAmount').value)))) return; }
    else if (what === 'sit') { const p = game.players.find(x => x.seat === selected); if (p) Poker.sitOut(game, selected, !(p.sitOut || p.skip)); }
    else if (what === 'miss1' || what === 'miss3') Poker.missHands(game, selected, what === 'miss1' ? 1 : 3);
    else if (what === 'button') Poker.buttonTo(game, selected);
    else if (what === 'note') {
      const p = game.players.find(x => x.seat === selected), conn = p && conns.get(p.id), text = $('noteText').value.trim();
      if (conn && conn.open && text) conn.send({ type: 'note', message: text });
      return;
    }
    else if (what === 'remove') {
      const p = game.players.find(x => x.seat === selected);
      const conn = p && conns.get(p.id);
      if (conn) { conn.send({ type: 'left' }); conns.delete(p.id); }
      Poker.removePlayer(game, selected);
    } else return;
    update();
  });

  function applySettings(chips, small, big) {
    const num = (value, k, min) => Math.max(min, Math.floor(Number(value)) || game.settings[k]);
    const sb = num(small, 'sb', 1);
    game.settings.sb = sb; game.settings.bb = num(big, 'bb', sb);
    Poker.setStartChips(game, num(chips, 'startChips', 10));
  }
  for (const field of ['setupChips', 'setupSb', 'setupBb']) $(field).addEventListener('change', () => {
    applySettings($('setupChips').value, $('setupSb').value, $('setupBb').value);
    update();
  });
  $('giveAmount').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('seatDialog').close('chips'); } });
  $('openSettings').onclick = () => {
    for (const k of ['startChips', 'sb', 'bb', 'timer', 'blindsEvery']) $(k).value = game.settings[k];
    for (const k of ['hints', 'showChips', 'topUp']) $(k).checked = game.settings[k];
    $('settings').returnValue = 'cancel';
    $('settings').showModal();
  };
  $('settings').addEventListener('close', () => {
    const what = $('settings').returnValue;
    if (what === 'save') {
      applySettings($('startChips').value, $('sb').value, $('bb').value);
      for (const k of ['timer', 'blindsEvery']) game.settings[k] = Number($(k).value);
      for (const k of ['hints', 'showChips', 'topUp']) game.settings[k] = $(k).checked;
      clockKey = '';
    }
    else if (what === 'reset' && confirm('Reset all scores? Everyone goes back to the starting chips.')) {
      const fresh = Poker.createGame(game.settings); // all-time scores go too
      moves.forEach(m => clearTimeout(m.timer)); moves.clear();
      game.players.filter(p => !p.leaving).forEach(p => Poker.addPlayer(fresh, p.id, p.name));
      game = fresh;
    } else return;
    update();
  });
  $('openScores').onclick = () => {
    const rows = Poker.scores(game).map(r => {
      const tr = el('tr');
      tr.append(el('td', '', r.name), el('td', '', r.chips), el('td', '', (r.net > 0 ? '+' : '') + r.net), el('td', '', (r.allTime > 0 ? '+' : '') + r.allTime), el('td', '', r.wins + ' of ' + r.hands));
      return tr;
    });
    $('scoreRows').replaceChildren(...rows);
    $('scores').showModal();
  };

  for (const b of document.querySelectorAll('[data-bots]')) b.onclick = () => { setBots(Number(b.dataset.bots)); update(); };
  $('deal').onclick = () => { try { Bot.rebuy(game); Poker.startHand(game); } catch (e) { $('message').textContent = e.message; return; } update(); };

  const presence = () => game.players.map(p => here(p.id) ? 1 : 0).join('');
  setInterval(() => { if (presence() !== shown) render(); }, 2000);

  if (setup) setBots(setup.bots);
  save(); // keeps the same table code next time, even if nobody has joined yet
  showJoin(); armClock(); render(); connect(); keepAwake(); runBots();
})();
