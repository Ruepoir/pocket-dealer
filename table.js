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
  const current = saved.game && saved.people; // saves from before the bank cannot be carried on
  let game = current ? saved.game : Poker.createGame();
  game.settings = Object.assign(Poker.createGame().settings, game.settings);
  let setup = null; // chosen on the home screen just now
  try {
    if (sessionStorage.getItem('pd-new')) { setup = store.get('pd-setup'); sessionStorage.removeItem('pd-new'); }
  } catch (e) { /* private mode */ }
  /* What the bank still has to hear from this table. Saved with the game, so a reload loses none of it. */
  let lobby = saved.table || null; // the bank's id for this lobby
  let ai = !!saved.ai; // computer players: solo rules, small bets, the daily cap
  const free = saved.free || {}; // bank person -> past today's cap, playing with practice chips
  let people = saved.people || {}; // player id -> bank person
  const plates = saved.plates || {}; // player id -> nameplate from the shop
  const titles = saved.titles || {};
  const looks = saved.looks || {}; // player id -> their chip set
  let rigged = null; // the seat the dealer has chosen to favour next hand
  const unsaved = saved.unsaved || []; // finished hands not yet accepted
  const dues = saved.waiting || []; // dealer top ups and penalties
  let gone = saved.gone || []; // people who have left and whose chips are still reserved
  let recorded = saved.recorded || 0;
  if (setup) {
    game = Poker.createGame(); // same table code, a fresh lobby
    for (const k of ['sb', 'bb', 'blindsEvery', 'timer', 'hints', 'showChips']) game.settings[k] = setup[k];
    ai = setup.bots > 0;
    for (const k of Object.keys(free)) delete free[k];
    lobby = null; people = {}; gone = []; recorded = 0;
  }
  const TABLE = 200, PRACTICE = 1000; // against AI: the most on the table, and the practice stack
  game.settings.startChips = 1000;
  game.settings.topUp = false;
  const lock = () => Object.assign(game.settings, ai ? { sb: 5, bb: 10, blindsEvery: 0, maxBet: 50 } : { maxBet: 0 });
  lock();
  const chipsFor = stack => ai ? Math.min(stack, TABLE) : stack;
  let clockKey = '', deadline = 0;
  const conns = new Map(); // player id -> open connection
  const seen = new Map(); // player id -> time last heard from
  const here = id => Bot.isBot(id) || conns.has(id) && conns.get(id).open && Date.now() - seen.get(id) < 10000;
  let shown = '';
  let peer, selected = null;

  const save = () => store.set('pd-table', { room, game, table: lobby, ai, free, people, unsaved, waiting: dues, gone, recorded, plates, looks, titles });

  function send(id) {
    const conn = conns.get(id), p = game.players.find(x => x.id === id);
    if (conn && conn.open && p) conn.send({ type: 'state', dealer, banked: !free[people[id]], view: Poker.view(game, p.seat), left: game.turnSeat === p.seat ? secondsLeft() : 0 });
  }
  let botTimer = null;
  function refresh() { record(); departures(); save(); armClock(); render(); conns.forEach((c, id) => send(id)); }
  function update() { refresh(); sync(); runBots(); }

  /* ---- The bank ---- */
  const seatOf = person => game.players.find(p => people[p.id] === person);
  const inPlay = p => !!p && Poker.betting(game) && p.inHand;
  /* Each finished hand is noted once, before anything else can change who sat where. */
  function record() {
    if (game.phase !== 'showdown' || recorded === game.handNo || !game.deltas) return;
    recorded = game.handNo;
    const deltas = game.deltas.filter(d => people[d.id] && !free[people[d.id]]).map(d => ({ person: people[d.id], delta: d.delta }));
    if (deltas.length) unsaved.push({ table: lobby, hand: game.handNo, deltas, game: ai ? 'poker_ai' : 'poker' });
  }
  function departures() {
    for (const [id, person] of Object.entries(people)) {
      if (game.players.some(p => p.id === id)) continue;
      delete people[id];
      if (!Object.values(people).includes(person)) gone.push(person);
    }
  }
  let line = Promise.resolve(), queued = false, retryTimer = null, bankOpen = false, bankNote = '';
  const inLine = job => (line = line.then(job, job));
  const ask = async (fn, args) => {
    try { return await Bank.call(fn, Object.assign({ p_token: account.token }, args)); }
    catch (e) { if (e.code === 'not_signed_in') signOut(); throw e; }
  };
  /* Sets the chips on the table to what the bank says, unless that player is mid-hand. */
  function align(person, stack) {
    const p = seatOf(person);
    if (p && typeof stack === 'number' && !inPlay(p) && !free[person]) Poker.buyIn(game, p.seat, chipsFor(stack));
  }
  /* Past today's limit: a fresh practice stack, and the bank hears no more about their hands. */
  function practise(person) {
    if (free[person]) return;
    free[person] = true;
    const p = seatOf(person);
    if (p && !inPlay(p)) Poker.buyIn(game, p.seat, PRACTICE);
  }
  /* After a refused hand the bank is right: take its chips, and reseat anyone whose seat it no longer has. */
  function putRight(stacks) {
    for (const [id, person] of Object.entries(people)) {
      if (person in stacks) { align(person, stacks[person]); continue; }
      const p = game.players.find(x => x.id === id), conn = conns.get(id);
      delete people[id];
      conns.delete(id);
      if (p) Poker.removePlayer(game, p.seat);
      if (conn && conn.open) conn.send({ type: 'reseat' }); // their phone comes back with a fresh ticket
    }
  }
  /* The dealer has suspended these people: they come off the table. */
  function drop(list) {
    for (const person of list || []) {
      const p = seatOf(person);
      if (!p) continue;
      const conn = conns.get(p.id);
      if (conn) { if (conn.open) conn.send({ type: 'left' }); conns.delete(p.id); }
      Poker.removePlayer(game, p.seat);
    }
  }
  /* Sends everything outstanding, oldest first. Throws when the bank cannot be reached. */
  async function flush() {
    while (unsaved.length) {
      const hand = unsaved[0];
      try {
        const r = await ask('settle', { p_table: hand.table, p_hand: hand.hand, p_deltas: hand.deltas, p_game: hand.game || 'poker' });
        unsaved.shift();
        bankNote = '';
        if (!unsaved.length && hand.table === lobby) for (const [person, stack] of Object.entries(r.stacks)) align(person, stack);
        if (hand.table === lobby) { drop(r.suspended); for (const person of r.capped || []) practise(person); }
      } catch (e) {
        if (e.code === 'offline' || e.code === 'not_signed_in') throw e; // it waits
        unsaved.shift(); // refused for good: retrying would only block the table
        bankNote = 'A hand was not saved. ' + e.message;
        if (hand.table === lobby && e.data && e.data.stacks) putRight(e.data.stacks);
      }
      refresh();
    }
    if (!bankOpen) {
      const r = await ask('open_table', { p_table: lobby });
      lobby = r.table; bankOpen = true;
      drop(r.suspended);
      refresh();
    }
    while (gone.length) {
      if (!seatOf(gone[0])) await ask('leave_table', { p_table: lobby, p_person: gone[0] });
      gone.shift(); save();
    }
    for (let i = 0; i < dues.length;) {
      const w = dues[i];
      if (inPlay(seatOf(w.person))) { i++; continue; }
      try {
        const r = await ask('adjust', { p_person: w.person, p_amount: w.amount, p_ref: w.ref });
        dues.splice(i, 1);
        align(w.person, r.stack);
      } catch (e) {
        if (e.code === 'offline') throw e;
        dues.splice(i, 1);
        bankNote = e.message;
      }
      refresh();
    }
  }
  const outstanding = () => !bankOpen || unsaved.length || gone.length || dues.some(w => !inPlay(seatOf(w.person)));
  function sync() {
    if (queued || !outstanding()) return;
    queued = true;
    clearTimeout(retryTimer);
    inLine(async () => {
      queued = false;
      try {
        await flush();
        if (bankNote === bankMessage('offline')) bankNote = '';
        refresh();
      } catch (e) {
        bankNote = e.message;
        render();
        retryTimer = setTimeout(sync, 2000);
      }
    });
  }

  /* Seats someone at a banked table. The bank decides their name and chips. */
  async function sitDown(msg, top) {
    await flush(); // their balance must include every finished hand
    const r = await ask('sit', { p_table: lobby, p_ticket: msg.ticket, p_top: !!top });
    gone = gone.filter(x => x !== r.person);
    return r;
  }
  function attach(id, conn) {
    seen.set(id, Date.now());
    for (const other of [...conns.keys()]) if (!game.players.some(p => p.id === other)) { conns.get(other).close(); conns.delete(other); }
    const old = conns.get(id);
    conns.set(id, conn);
    if (old && old !== conn) old.close();
  }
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
    let id = null, joining = false;
    const refuse = (e, fatal) => {
      if (conn.open) conn.send({ type: 'error', code: e.code, message: e.message, fatal: fatal && e.code !== 'offline' });
    };
    async function join(msg) {
      try {
        if (String(msg.name).trim().toLowerCase() === dealer.toLowerCase()) throw new Error('That is the dealer’s name. Pick another.');
        const already = game.players.find(p => p.id === msg.id);
        if (already && people[msg.id] && (ai && free[people[msg.id]])) {
          // A different device taking over a name is only allowed once the old one has gone quiet.
          id = Poker.addPlayer(game, msg.id, msg.name, here).id;
        } else {
          if (!msg.ticket) throw Object.assign(new Error(bankMessage('offline')), { code: 'offline' });
          await inLine(async () => {
            const r = await sitDown(msg);
            let p;
            try { p = Poker.addPlayer(game, msg.id, r.name, here); }
            catch (e) { if (!seatOf(r.person)) gone.push(r.person); sync(); throw e; }
            for (const [old, person] of Object.entries(people)) if (person === r.person && old !== p.id) delete people[old];
            people[p.id] = r.person;
            plates[p.id] = r.plate || null; titles[p.id] = (r.wearing || {}).title || ''; looks[p.id] = (r.wearing || {}).chips || '';
            if (ai && r.capped) {
              const fresh = !free[r.person] || !(already && already.seat === p.seat);
              free[r.person] = true;
              if (fresh && !inPlay(p)) Poker.buyIn(game, p.seat, PRACTICE);
            } else {
              delete free[r.person];
              if (!inPlay(p)) Poker.buyIn(game, p.seat, chipsFor(r.stack));
            }
            id = p.id;
          });
        }
        attach(id, conn);
        update();
      } catch (e) { refuse(e, true); }
    }
    conn.on('data', async msg => {
      if (!msg || typeof msg !== 'object') return;
      try {
        if (msg.type === 'join' && typeof msg.id === 'string' && msg.id.length >= 8) {
          if (joining) return;
          joining = true;
          try { await join(msg); } finally { joining = false; }
          return;
        }
        const p = game.players.find(x => x.id === id);
        if (!p || conns.get(id) !== conn) return;
        seen.set(id, Date.now());
        if (msg.type === 'ping') return conn.send({ type: 'pong' });
        if (msg.type === 'act') Poker.act(game, p.seat, msg.action, msg.amount);
        else if (msg.type === 'rebuy' && !free[people[id]] && !inPlay(p)) {
          await inLine(async () => {
            const r = await sitDown(msg, true);
            if (r.person === people[id]) align(r.person, r.stack);
          });
        }
        else if (msg.type === 'leave') { Poker.removePlayer(game, p.seat); conns.delete(id); conn.send({ type: 'left' }); }
        update();
      } catch (e) {
        refuse(e, false);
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
    if (move.amount && game.settings.showChips) Object.keys(Wallet.auto(move.amount)).map(Number).reverse().slice(0, 4).forEach((value, i) => fly(from, $('potChips'), chipEl(value, ''), i * 70, 550));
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
    const ready = v.players.filter(p => !p.sitOut && !p.skip && p.chips > 0).length;
    $('message').textContent = turn ? turn.name + "'s turn"
      : v.results ? v.results.map(r => r.name + ' wins ' + r.amount + (r.hand ? ' with ' + r.hand.toLowerCase() : '')).join(' · ')
      : ready < 2 ? (v.players.length < 2 ? 'Waiting for at least 2 players' : 'Not enough players: top someone up or bring them back in') : 'Ready when you are';
    $('deal').hidden = playing;
    $('deal').disabled = ready < 2 || !!(!playing && outstanding());
    $('practice').hidden = !ai;
    $('bankNote').textContent = bankNote || (!playing && unsaved.length ? 'Saving the hand…' : '');
    $('deal').textContent = v.handNo ? 'Deal next hand' : 'Deal';
    $('join').classList.toggle('compact', v.handNo > 0);
    for (const [field, k] of [['setupSb', 'sb'], ['setupBb', 'bb']])
      if (document.activeElement !== $(field)) $(field).value = game.settings[k];
    $('setup').hidden = v.handNo > 0;
    shown = presence();
    const order = v.players.filter(p => p.inHand);
    $('seats').replaceChildren(...v.players.map(p => {
      const id = game.players.find(x => x.seat === p.seat).id;
      const won = v.results && v.results.some(x => x.seat === p.seat);
      const seat = el('button', 'seat' + (won ? ' winner' : '') + (p.seat === v.turnSeat ? ' turn' : '') + (p.folded ? ' folded' : '') + (here(id) ? '' : ' offline'));
      const name = namePlate(p.name, plates[id], titles[id]);
      if (p.seat === v.dealerSeat) name.firstChild.append(el('span', 'button-chip', 'D'));
      const cards = el('div', 'cards small-cards');
      if (p.cards) cards.append(...p.cards.map(c => cardEl(c)));
      else if (p.inHand && !p.folded && playing) cards.append(cardEl(null, true), cardEl(null, true));
      if (dealt && playing) [...cards.children].forEach((c, i) => enter(c, 'arrive', (i * order.length + order.indexOf(order.find(x => x.seat === p.seat))) * 130 + 380));
      else if (ended && p.cards) [...cards.children].forEach((c, i) => enter(c, 'flip', i * 120));
      seat.dataset.seat = p.seat;
      seat.append(name);
      const front = el('div', 'front'), move = moves.get(p.seat);
      if (move) {
        if (chipsOn && move.amount) front.append(chipStacks(move.amount, looks[id] || ''));
        front.append(el('div', 'action', move.text + (move.amount ? ' ' + move.amount : '')));
      }
      seat.append(front);
      seat.append(el('div', 'stack', p.chips + ' chips'), cards,
        el('div', 'muted', !here(id) ? 'Disconnected' : p.sitOut ? 'Sitting out' : p.skip && !p.inHand ? 'Misses ' + p.skip + ' more' : [p.last, p.bet || ''].join(' ').trim()));
      const owed = free[people[id]] ? p.pending : dues.filter(w => w.person === people[id]).reduce((s, w) => s + w.amount, 0);
      if (owed) seat.append(el('div', 'muted', (owed > 0 ? '+' : '') + owed + ' after this hand'));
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
      Fx.confetti(500 + wait);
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
    $('rigRow').hidden = !RIGGING;
    $('rigBtn').textContent = rigged === seat ? 'Cancel the winning hand' : 'Winning hand next deal';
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
    if (what === 'rig') rigged = rigged === selected ? null : selected;
    else if (what === 'fold') Poker.forceFold(game, selected);
    else if (what === 'chips' || what === 'fine') {
      const amount = Math.floor(Math.min(1000000, Number($('giveAmount').value))), p = game.players.find(x => x.seat === selected);
      if (!p || !(amount > 0)) return;
      if (free[people[p.id]] || Bot.isBot(p.id)) (what === 'chips' ? Poker.addChips : Poker.takeChips)(game, selected, amount);
      else if (people[p.id]) dues.push({ person: people[p.id], amount: what === 'chips' ? amount : -amount, ref: crypto.randomUUID() });
    }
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

  function applySettings(small, big) {
    const num = (value, k, min) => Math.max(min, Math.floor(Number(value)) || game.settings[k]);
    const sb = num(small, 'sb', 1);
    game.settings.sb = sb; game.settings.bb = num(big, 'bb', sb);
    lock();
  }
  for (const field of ['setupSb', 'setupBb']) $(field).addEventListener('change', () => {
    applySettings($('setupSb').value, $('setupBb').value);
    update();
  });
  $('giveAmount').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('seatDialog').close('chips'); } });
  $('openSettings').onclick = () => {
    for (const k of ['sb', 'bb', 'timer', 'blindsEvery']) $(k).value = game.settings[k];
    for (const k of ['hints', 'showChips']) $(k).checked = game.settings[k];
    $('settings').returnValue = 'cancel';
    $('settings').showModal();
  };
  $('settings').addEventListener('close', () => {
    const what = $('settings').returnValue;
    if (what !== 'save') return;
    applySettings($('sb').value, $('bb').value);
    for (const k of ['timer', 'blindsEvery']) game.settings[k] = Number($(k).value);
    lock();
    for (const k of ['hints', 'showChips']) game.settings[k] = $(k).checked;
    clockKey = '';
    update();
  });
  $('openScores').onclick = () => {
    const rows = Poker.scores(game).map(r => {
      const tr = el('tr');
      tr.append(el('td', '', r.name), el('td', '', r.chips), el('td', '', (r.net > 0 ? '+' : '') + r.net), el('td', '', r.wins + ' of ' + r.hands));
      return tr;
    });
    $('scoreRows').replaceChildren(...rows);
    $('scores').showModal();
  };

  $('deal').onclick = () => { try {
    Bot.rebuy(game);
    for (const p of game.players) if (free[people[p.id]] && p.chips < game.settings.bb) Poker.buyIn(game, p.seat, PRACTICE); Poker.startHand(game, RIGGING && rigged !== null ? Poker.riggedDeck(game, rigged) : undefined); rigged = null; } catch (e) { $('message').textContent = e.message; return; } update(); };

  const presence = () => game.players.map(p => here(p.id) ? 1 : 0).join('');
  setInterval(() => { if (presence() !== shown) render(); }, 2000);

  if (setup) setBots(setup.bots);
  save(); // keeps the same table code next time, even if nobody has joined yet
  showJoin(); armClock(); render(); connect(); keepAwake(); runBots(); sync();
})();
