/* A player's device: shows what the table sends and sends back button presses. */
(function () {
  let id = store.get('pd-id');
  if (!id) { id = randomCode(16); store.set('pd-id', id); }
  let room = '', name = '', peer = null, conn = null, view = null, peeking = false, timer = null, heard = 0;

  $('install').hidden = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  const query = new URLSearchParams(location.search).get('room');
  const last = store.get('pd-last') || {};
  $('room').value = (query || last.room || '').toUpperCase();
  $('name').value = last.name || '';

  function join() {
    clearTimeout(timer);
    if (peer) { const old = peer; peer = null; old.destroy(); }
    const mine = peer = newPeer();
    status('Connecting…');
    mine.on('open', () => {
      conn = mine.connect(peerId(room), { reliable: true });
      conn.on('open', () => conn.send({ type: 'join', id, name }));
      conn.on('data', msg => { if (peer === mine) receive(msg); });
      conn.on('close', () => retry(mine, 'Lost the table. Reconnecting…'));
    });
    mine.on('disconnected', () => retry(mine, 'Reconnecting…'));
    mine.on('error', e => retry(mine, e.type === 'peer-unavailable' ? 'No table with that code yet. Still trying…' : 'Connection problem. Retrying…'));
    timer = setTimeout(() => retry(mine, 'Still trying to reach the table…'), 10000);
  }
  function retry(from, why) {
    if (peer !== from) return;
    status(why);
    $('joinError').textContent = view ? '' : why;
    $('actions').hidden = true;
    clearTimeout(timer);
    timer = setTimeout(join, 3000);
  }
  function leave(message) {
    clearTimeout(timer);
    const old = peer; peer = null; view = null;
    if (old) old.destroy();
    store.set('pd-last', { room: '', name });
    $('game').hidden = true; $('joinForm').hidden = false;
    $('joinError').textContent = message;
  }

  function receive(msg) {
    heard = Date.now();
    if (msg.type === 'pong') return;
    if (msg.type === 'left') return leave('You have left the table.');
    if (msg.type === 'error') {
      if (msg.fatal || !view) { leave(msg.message); return; }
      return status(msg.message);
    }
    if (msg.type !== 'state') return;
    clearTimeout(timer);
    const wasMine = view && view.turnSeat === view.you.seat;
    view = msg.view;
    $('dealerName').textContent = msg.dealer ? 'Dealer: ' + msg.dealer : '';
    store.set('pd-last', { room, name });
    $('joinForm').hidden = true; $('game').hidden = false;
    render();
    if (!wasMine && view.you.options && navigator.vibrate) navigator.vibrate(200);
  }

  const status = text => { $('status').textContent = text; };
  const myself = () => view.players.find(p => p.seat === view.you.seat);

  function renderCards() {
    const cards = view.you.cards;
    $('hole').replaceChildren(...(cards.length ? cards.map(c => peeking ? cardEl(c) : cardEl(null, true)) : [cardEl(), cardEl()]));
    $('handName').textContent = peeking && view.you.hand ? view.you.hand : '';
  }
  function render() {
    const p = myself(), o = view.you.options, turn = view.players.find(x => x.seat === view.turnSeat);
    $('me').textContent = p.name;
    $('chips').textContent = p.chips + ' chips';
    $('board').replaceChildren(...[0, 1, 2, 3, 4].map(i => cardEl(view.board[i])));
    $('pot').textContent = view.pot ? 'Pot ' + view.pot + (p.bet ? ' · your bet ' + p.bet : '') : '';
    status(o ? 'Your turn' : turn ? turn.name + "'s turn"
      : view.results ? view.results.map(r => (r.seat === p.seat ? 'You win ' : r.name + ' wins ') + r.amount + (r.hand ? ' (' + r.hand.toLowerCase() + ')' : '')).join(' · ')
      : 'Waiting for the deal');
    if (p.folded && turn) status('You folded · ' + turn.name + "'s turn");
    document.body.classList.toggle('my-turn', !!o);
    renderCards();
    $('actions').hidden = !o;
    if (!o) return;
    $('call').textContent = o.canCheck ? 'Check' : 'Call ' + o.toCall;
    $('raise').hidden = $('raiseBox').hidden = !o.canRaise;
    const s = $('slider');
    s.min = o.minTo; s.max = o.maxTo; s.step = 1; s.value = o.minTo;
    label();
  }
  function label() {
    const o = view.you.options, n = Number($('slider').value);
    $('raise').textContent = n >= o.maxTo ? 'All in ' + n : (view.currentBet ? 'Raise to ' : 'Bet ') + n;
  }
  function setRaise(n) { const o = view.you.options; $('slider').value = Math.max(o.minTo, Math.min(o.maxTo, n)); label(); }

  function act(action, amount) {
    if (!conn || !conn.open) return;
    $('actions').hidden = true; // stops double taps; the table replies with the new state
    conn.send({ type: 'act', action, amount });
  }
  // Notices a table that has silently gone, and tells the table this player is still here.
  setInterval(() => {
    if (!view || !conn || !conn.open) return;
    if (Date.now() - heard > 12000) { heard = Date.now(); join(); }
    else conn.send({ type: 'ping' });
  }, 3000);
  $('slider').oninput = label;
  $('minBtn').onclick = () => setRaise(view.you.options.minTo);
  $('potBtn').onclick = () => setRaise(view.currentBet + view.pot + view.you.options.toCall);
  $('allBtn').onclick = () => setRaise(view.you.options.maxTo);
  $('fold').onclick = () => act('fold');
  $('call').onclick = () => act(view.you.options.canCheck ? 'check' : 'call');
  $('raise').onclick = () => act('raise', Number($('slider').value));

  const peek = on => { peeking = on; if (view) renderCards(); };
  $('peek').addEventListener('pointerdown', e => { e.preventDefault(); peek(true); });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) $('peek').addEventListener(ev, () => peek(false));
  $('peek').addEventListener('contextmenu', e => e.preventDefault());
  document.addEventListener('visibilitychange', () => {
    peek(false);
    if (!document.hidden && peer && (!conn || !conn.open || Date.now() - heard > 8000)) join();
  });

  $('leave').onclick = () => {
    if (!confirm('Leave the table?')) return;
    if (conn && conn.open) conn.send({ type: 'leave' }); else leave('You have left the table.');
  };
  $('joinForm').onsubmit = e => {
    e.preventDefault();
    room = $('room').value.trim().toUpperCase(); name = $('name').value.trim();
    if (!room || !name) return;
    $('joinError').textContent = 'Connecting…';
    keepAwake(); join();
  };
  // Reopening the page puts you straight back in your seat.
  if (last.room && last.name && (!query || query.toUpperCase() === last.room)) $('joinForm').requestSubmit();
})();
