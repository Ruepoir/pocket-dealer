/* A player's device: shows what the table sends and sends back button presses. */
(function () {
  const account = getAccount();
  const query = (new URLSearchParams(location.search).get('room') || '').toUpperCase();
  if (!account || account.role !== 'player') return location.replace('index.html' + (query && !account ? '?room=' + encodeURIComponent(query) : ''));
  applyPrefs();
  let id = store.get('pd-id');
  if (!id) { id = randomCode(16); store.set('pd-id', id); }
  const count = Number(new URLSearchParams(location.search).get('solo'));
  const solo = count >= 3 && count <= 6 ? count : 0; // practising against computer players
  const name = account.name, room = query || (store.get('pd-last') || {}).room;
  if (!room && !solo) return location.replace('index.html');
  let pickSpot = '', picked = 0, hintCache = { key: '' }, deadline = 0;
  let peer = null, conn = null, view = null, peeking = false, timer = null, heard = 0, before = null, leaving = false;

  function join() {
    clearTimeout(timer);
    if (peer) { const old = peer; peer = null; old.destroy(); }
    const mine = peer = newPeer();
    status('Connecting…');
    mine.on('open', () => {
      conn = mine.connect(peerId(room), { reliable: true });
      conn.on('open', async () => {
        const link = conn, ticket = await getTicket();
        if (peer === mine) link.send({ type: 'join', id, name, ticket });
      });
      conn.on('data', msg => { if (peer === mine) receive(msg); });
      conn.on('close', () => retry(mine, 'Lost the table. Reconnecting…'));
    });
    mine.on('disconnected', () => retry(mine, 'Reconnecting…'));
    mine.on('error', e => retry(mine, e.type === 'peer-unavailable' ? 'No table with that code yet. Still trying…' : 'Connection problem. Retrying…'));
    timer = setTimeout(() => retry(mine, 'Still trying to reach the table…'), 10000);
  }
  /* A one-use pass the table swaps for this player's chips. */
  async function getTicket() {
    try { return (await Bank.call('ticket', { p_token: account.token })).ticket; }
    catch (e) { if (e.code === 'not_signed_in') signOut(); return null; }
  }
  /* Between hands, someone short of the big blind can bring more from their bank. */
  async function offerChips(banked, mine) {
    const short = () => banked && view && view.turnSeat === null && myself().chips < view.settings.bb;
    if (!short()) { $('addChips').hidden = true; return; }
    try {
      const me = await Bank.call('me', { p_token: account.token });
      if (!short()) return;
      $('addChips').hidden = !(me.balance > mine.chips);
      if (me.balance === 0) $('status').textContent = bankMessage('no_chips');
    } catch (e) { if (e.code === 'not_signed_in') signOut(); }
  }
  function retry(from, why) {
    if (peer !== from) return;
    status(why);
    $('joinError').textContent = view ? '' : why;
    $('actions').hidden = true;
    clearTimeout(timer);
    timer = setTimeout(join, 3000);
  }
  /* Stops playing and says why, with a way back to the home screen. */
  function stop(message) {
    clearTimeout(timer);
    const old = peer; peer = null; view = null;
    if (old) old.destroy();
    store.set('pd-last', { room: '' });
    if ($('hintAsk').open) $('hintAsk').close();
    $('game').hidden = true; $('waiting').hidden = false;
    $('waiting').classList.add('stopped');
    $('joinError').textContent = message;
  }
  const home = () => { location.href = 'index.html'; };

  function receive(msg) {
    heard = Date.now();
    if (msg.type === 'pong') return;
    if (msg.type === 'reseat') return join();
    if (msg.type === 'left') {
      store.set('pd-last', { room: '' });
      return leaving ? home() : stop('The dealer removed you from the table.');
    }
    if (msg.type === 'error') {
      if (msg.code === 'offline' && !view) return retry(peer, msg.message);
      if (msg.fatal || !view) { stop(msg.message); return; }
      return status(msg.message);
    }
    if (msg.type === 'note') {
      $('noteShown').textContent = 'Dealer: ' + String(msg.message).slice(0, 80);
      $('noteShown').hidden = false;
      setTimeout(() => { $('noteShown').hidden = true; }, 8000);
      return;
    }
    if (msg.type !== 'state') return;
    clearTimeout(timer);
    const wasMine = view && view.turnSeat === view.you.seat;
    view = msg.view;
    deadline = msg.left ? Date.now() + msg.left * 1000 : 0;
    $('dealerName').textContent = msg.dealer ? 'Dealer: ' + msg.dealer : '';
    const mine = view.players.find(p => p.seat === view.you.seat);
    if (!solo) store.set('pd-last', { room });
    else $('dealerName').textContent = 'Against AI';
    if (msg.banked === false) $('dealerName').textContent += ' · chips don\'t count';
    if (!solo) offerChips(msg.banked, mine);
    $('waiting').hidden = true; $('game').hidden = false;
    askAboutHints();
    render();
    if (!wasMine && view.you.options && navigator.vibrate) navigator.vibrate(200);
  }

  const status = text => { $('status').textContent = text; };
  const myself = () => view.players.find(p => p.seat === view.you.seat);

  function renderCards(how) {
    const cards = view.you.cards;
    const nodes = cards.length ? cards.map(c => peeking ? cardEl(c) : cardEl(null, true)) : [cardEl(), cardEl()];
    if (cards.length && how) nodes.forEach((n, i) => enter(n, how, how === 'deal-in' ? i * 260 : 0));
    $('hole').replaceChildren(...nodes);
    $('handName').textContent = peeking && view.you.hand ? view.you.hand : '';
  }
  function render() {
    const p = myself(), o = view.you.options, turn = view.players.find(x => x.seat === view.turnSeat);
    const old = before || { handNo: view.handNo, board: view.board.length, chips: p.chips, mine: false, phase: view.phase };
    const dealt = view.handNo !== old.handNo;
    const fresh = dealt ? 0 : old.board;
    before = { handNo: view.handNo, board: view.board.length, chips: p.chips, mine: !!o, phase: view.phase };
    const worn = store.get('pd-wearing') || {};
    $('me').replaceChildren(namePlate(p.name, worn.plate, worn.title));
    $('chips').textContent = p.chips + ' chips';
    if (p.chips !== old.chips || !$('stacks').firstChild) {
      $('stacks').replaceChildren(chipStacks(p.chips, undefined, myChips('poker', p.chips)), changeButton('poker', p.chips, () => { $('stacks').replaceChildren(); render(); }));
      if (p.chips !== old.chips) {
        const up = p.chips > old.chips;
        $('stacks').querySelectorAll('.stack-col').forEach((c, i) => enter(c, up ? 'drop' : 'bump', i * 70));
        for (let i = 0; i < 5; i++) fly(up ? $('pot') : $('stacks'), up ? $('stacks') : $('pot'), chipEl(DENOMS[1 + i % 4]), i * 70);
        sound('chip');
      }
    }
    $('board').replaceChildren(...[0, 1, 2, 3, 4].map(i => {
      const c = cardEl(view.board[i]);
      if (solo && i >= fresh && view.board[i]) { enter(c, 'flip', (i - fresh) * 220); sound('card', (i - fresh) * 220); }
      return c;
    }));
    $('pot').textContent = view.pot ? 'Pot ' + view.pot : '';
    $('myBet').textContent = p.bet ? 'Your bet ' + p.bet : '';
    const won = view.results && view.results.some(r => r.seat === p.seat);
    // A player's own screen says nothing about anyone else: that is what the table is for.
    const win = view.results && view.results.find(r => r.seat === p.seat);
    status(o ? 'Your turn'
      : p.sitOut ? 'The dealer has sat you out'
      : p.skip && !p.inHand ? 'You miss ' + p.skip + ' more hand' + (p.skip > 1 ? 's' : '')
      : win ? 'You win ' + win.amount + (win.hand ? ' (' + win.hand.toLowerCase() + ')' : '')
      : view.results ? 'Hand over'
      : turn ? (p.folded ? 'You folded' : p.allIn ? 'You are all in' : 'Waiting for your turn')
      : solo ? 'Tap Deal to start' : 'Waiting for the deal');
    $('tableStatus').textContent = o ? 'Your turn' : turn ? turn.name + "'s turn"
      : view.results ? view.results.map(r => (r.seat === p.seat ? 'You win ' : r.name + ' wins ') + r.amount + (r.hand ? ' (' + r.hand.toLowerCase() + ')' : '')).join(' · ')
      : 'Tap Deal to start';
    document.body.classList.toggle('my-turn', !!o);
    document.body.classList.toggle('won', !!won);
    if (won && old.phase !== 'showdown') { sound('win', 200); Fx.confetti(500); }
    renderCards(dealt && view.you.cards.length ? 'deal-in' : null);
    if (dealt && view.you.cards.length) { sound('card'); sound('card', 260); }
    if (solo) renderOpponents();
    $('actions').hidden = !o;
    showHint();
    if (!o) return openPicker(false);
    const spot = [view.handNo, view.phase, view.currentBet].join();
    if (!old.mine) { enter($('actions'), 'rise'); sound('turn'); }
    if (!old.mine || spot !== pickSpot) openPicker(false); else if (!$('picker').hidden) drawPicker();
    pickSpot = spot;
    $('call').textContent = o.canCheck ? 'Check' : 'Call ' + o.toCall;
    $('raise').hidden = !o.canRaise;
    $('raise').textContent = view.currentBet ? 'Raise' : 'Bet';
  }

  function renderOpponents() {
    const playing = !!turnOn();
    $('opponents').replaceChildren(...view.players.filter(p => p.seat !== view.you.seat).map(p => {
      const won = view.results && view.results.some(r => r.seat === p.seat);
      const row = el('div', 'opp' + (won ? ' winner' : '') + (p.seat === view.turnSeat ? ' turn' : '') + (p.folded ? ' folded' : ''));
      const plate = namePlate(p.name);
      if (p.seat === view.dealerSeat) plate.firstChild.append(el('span', 'button-chip', 'D'));
      const cards = el('div', 'cards small-cards');
      if (p.cards) cards.append(...p.cards.map(c => cardEl(c)));
      else if (p.inHand && !p.folded && playing) cards.append(cardEl(null, true), cardEl(null, true));
      row.append(plate, el('div', 'muted', p.chips + ' chips'), cards, el('div', 'muted', [p.last, p.bet || ''].join(' ').trim()));
      return row;
    }));
    $('next').hidden = playing;
    $('next').textContent = view.handNo ? 'Deal next hand' : 'Deal';
  }
  const turnOn = () => view.turnSeat !== null;
  /* Betting is done by putting chips forward, one tap at a time. */
  const limits = () => {
    const o = view.you.options, mine = myself();
    return { min: o.minTo - mine.bet, max: o.maxTo - mine.bet, bet: mine.bet };
  };
  const mine = () => myChips('poker', myself().chips);
  let put = []; // the chips chosen so far
  function openPicker(open) {
    picked = 0; put = [];
    $('picker').hidden = !open;
    $('mainActions').hidden = open;
    document.body.classList.toggle('picking', open);
    if (open) drawPicker();
  }
  function drawPicker() {
    const { min, max, bet } = limits();
    $('pickSum').replaceChildren(el('strong', '', String(picked)),
      el('span', 'muted', picked < min && picked < max ? ' put in at least ' + min : ' chips going in'));
    // Where bets are limited, the most you can put in is not all you have.
    const capped = view.you.options.maxTo < myself().bet + myself().chips;
    const held = mine(), left = Wallet.spend(held, put);
    $('allBtn').textContent = capped ? 'Max' : 'All in';
    $('pickChips').replaceChildren(...DENOMS.filter(v => held[v]).map(v => {
      const b = el('button', 'pick');
      b.type = 'button'; b.disabled = !left[v] || picked + v > max; b.setAttribute('aria-label', 'Add ' + v);
      b.append(chipEl(v), el('small', '', '×' + (left[v] || 0)));
      b.onclick = () => { picked += v; put.push(v); sound('chip'); drawPicker(); };
      return b;
    }), changeButton('poker', myself().chips, () => { picked = 0; put = []; drawPicker(); }));
    const ok = picked > 0 && (picked >= min || picked === max);
    $('confirmPick').disabled = !ok;
    $('confirmPick').textContent = !ok ? 'Put in chips' : picked === max && !capped ? 'All in ' + picked
      : (view.currentBet ? 'Raise to ' : 'Bet ') + (bet + picked);
  }

  /* Hints are offered only if the dealer allows them, and each player says yes or no for themselves. */
  const hintRoom = () => solo ? 'solo' : room + ':' + view.lobby; // asked again in each new lobby
  const hintChoice = () => { const c = store.get('pd-hints'); return c && c.room === hintRoom() ? c.on : null; };
  function chooseHints(on) {
    store.set('pd-hints', { room: hintRoom(), on });
    if ($('hintAsk').open) $('hintAsk').close();
    if (view) { showToggle(); showHint(); }
  }
  function showToggle() {
    $('hintToggle').hidden = !view.settings.hints;
    $('hintToggle').textContent = hintChoice() ? 'Hints: on' : 'Hints: off';
  }
  function askAboutHints() {
    showToggle();
    if (view.settings.hints && hintChoice() === null && !$('hintAsk').open) $('hintAsk').showModal();
    if (!view.settings.hints && $('hintAsk').open) $('hintAsk').close();
  }
  function showHint() {
    const on = view.settings.hints && hintChoice() && view.you.options;
    $('hint').hidden = !on;
    if (!on) return;
    $('hint').classList.toggle('closed', !peeking);
    if (!peeking) return $('hint').replaceChildren(el('div', 'muted', 'Hint hidden - see cards to show'));
    const key = [view.handNo, view.phase, view.currentBet, view.pot].join();
    if (hintCache.key !== key) hintCache = { key, hint: Hints.hint(view) };
    const h = hintCache.hint;
    $('hint').replaceChildren(el('strong', '', 'Your hand is ' + h.strength + ': ' + h.reason + '.'), el('div', '', 'Suggestion: ' + h.suggestion));
  }
  $('hintYes').onclick = () => chooseHints(true);
  $('hintNo').onclick = () => chooseHints(false);
  $('hintAsk').addEventListener('cancel', () => chooseHints(false));
  $('hintToggle').onclick = () => chooseHints(!hintChoice());
  setInterval(() => {
    if (!view || !deadline || !view.you.options) return;
    $('status').textContent = 'Your turn · ' + Math.max(0, Math.ceil((deadline - Date.now()) / 1000)) + 's';
  }, 500);

  function act(action, amount) {
    if (!conn || !conn.open) return;
    $('actions').hidden = true; // stops double taps; the table replies with the new state
    conn.send({ type: 'act', action, amount });
  }
  // Notices a table that has silently gone, and tells the table this player is still here.
  setInterval(() => {
    if (solo || !view || !conn || !conn.open) return;
    if (Date.now() - heard > 12000) { heard = Date.now(); join(); }
    else conn.send({ type: 'ping' });
  }, 3000);
  $('fold').onclick = () => act('fold');
  $('addChips').onclick = async () => {
    $('addChips').hidden = true;
    const ticket = await getTicket();
    if (ticket && conn && conn.open) conn.send({ type: 'rebuy', ticket });
    else status(bankMessage('offline'));
  };
  $('call').onclick = () => {
    const o = view.you.options;
    if (o.canCheck) return act('check');
    const all = o.toCall >= myself().chips;
    if (!all && !Wallet.canPay(mine(), o.toCall)) return changeChips('poker', myself().chips, () => {}, 'Your chips cannot make exactly ' + o.toCall + '. Change some to call.');
    spendChips('poker', takenFor(Math.min(o.toCall, myself().chips)));
    act('call');
  };
  /* The very chips that make up a payment. */
  const takenFor = amount => {
    const held = mine(), { left } = Wallet.take(held, amount);
    return DENOMS.flatMap(d => Array((held[d] || 0) - (left[d] || 0)).fill(d));
  };
  $('raise').onclick = () => openPicker(true);
  $('backPick').onclick = () => openPicker(false);
  $('clearPick').onclick = () => { picked = 0; put = []; drawPicker(); };
  $('allBtn').onclick = () => {
    const { max } = limits();
    // All in takes everything; a capped Max is the most these chips can make.
    put = takenFor(max); picked = put.reduce((a, b) => a + b, 0); drawPicker();
  };
  $('confirmPick').onclick = () => { const to = limits().bet + picked; spendChips('poker', put); openPicker(false); act('raise', to); };

  const peek = on => { if (on === peeking) return; peeking = on; if (view) { renderCards('turn-over'); showHint(); } };
  $('peek').addEventListener('pointerdown', e => { e.preventDefault(); peek(true); });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) $('peek').addEventListener(ev, () => peek(false));
  $('peek').addEventListener('contextmenu', e => e.preventDefault());
  document.addEventListener('visibilitychange', () => {
    peek(false);
    if (!document.hidden && peer && (!conn || !conn.open || Date.now() - heard > 8000)) join();
  });

  $('leave').onclick = () => {
    if (!confirm('Leave the table?')) return;
    if (solo) return home();
    leaving = true;
    store.set('pd-last', { room: '' });
    if (conn && conn.open) conn.send({ type: 'leave' });
    setTimeout(home, 1500); // in case the table never answers
  };
  $('cancel').onclick = () => { store.set('pd-last', { room: '' }); if (conn && conn.open) conn.send({ type: 'leave' }); setTimeout(home, 150); };
  keepAwake();
  if (!solo) return join();
  document.body.classList.add('solo', 'v-hand');
  $('views').hidden = false;
  for (const b of document.querySelectorAll('[data-view]')) b.onclick = () => {
    peek(false);
    document.body.classList.toggle('v-hand', b.dataset.view === 'hand');
    document.body.classList.toggle('v-table', b.dataset.view === 'table');
    for (const other of document.querySelectorAll('[data-view]')) other.classList.toggle('primary', other === b);
  };
  $('opponents').hidden = false;
  $('next').onclick = () => conn.send({ type: 'deal' });
  const table = createSolo(solo, name, receive, Bank.ready && { token: account.token,
    call: (fn, args) => Bank.call(fn, Object.assign({ p_token: account.token }, args)) });
  Bank.call('daily', { p_token: account.token }).then(r => wear(r.wearing)).catch(() => {});
  conn = { open: true, send: table.send };
  table.start();
})();
