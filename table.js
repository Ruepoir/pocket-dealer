/* The iPad: holds the whole game and sends each player only what they may see. */
(function () {
  const dealer = store.get('pd-dealer');
  if (!dealer) return location.replace('index.html');
  $('dealerName').textContent = 'Dealer: ' + dealer;
  const saved = store.get('pd-table') || {};
  const room = saved.room || randomCode(6);
  let game = saved.game || Poker.createGame();
  const conns = new Map(); // player id -> open connection
  const seen = new Map(); // player id -> time last heard from
  const here = id => conns.has(id) && conns.get(id).open && Date.now() - seen.get(id) < 10000;
  let shown = '';
  let peer, selected = null;

  const save = () => store.set('pd-table', { room, game });

  function send(id) {
    const conn = conns.get(id), p = game.players.find(x => x.id === id);
    if (conn && conn.open && p) conn.send({ type: 'state', dealer, view: Poker.view(game, p.seat) });
  }
  function update() { save(); render(); conns.forEach((c, id) => send(id)); }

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

  function render() {
    const v = Poker.view(game, null), playing = Poker.betting(game);
    $('pot').textContent = playing ? 'Pot ' + v.pot : '';
    $('board').replaceChildren(...[0, 1, 2, 3, 4].map(i => cardEl(v.board[i])));
    const turn = v.players.find(p => p.seat === v.turnSeat);
    const ready = v.players.filter(p => p.chips > 0).length;
    $('message').textContent = turn ? turn.name + "'s turn"
      : v.results ? v.results.map(r => r.name + ' wins ' + r.amount + (r.hand ? ' with ' + r.hand.toLowerCase() : '')).join(' · ')
      : ready < 2 ? 'Waiting for at least 2 players' : 'Ready when you are';
    $('deal').hidden = playing;
    $('deal').disabled = ready < 2;
    $('deal').textContent = v.handNo ? 'Deal next hand' : 'Deal';
    $('join').classList.toggle('compact', v.handNo > 0);
    $('setup').hidden = v.handNo > 0;
    for (const [field, k] of [['setupChips', 'startChips'], ['setupSb', 'sb'], ['setupBb', 'bb']])
      if (document.activeElement !== $(field)) $(field).value = game.settings[k];
    shown = presence();
    $('seats').replaceChildren(...v.players.map(p => {
      const id = game.players.find(x => x.seat === p.seat).id;
      const seat = el('button', 'seat' + (p.seat === v.turnSeat ? ' turn' : '') + (p.folded ? ' folded' : '') + (here(id) ? '' : ' offline'));
      const name = el('div', 'name', p.name);
      if (p.seat === v.dealerSeat) name.append(el('span', 'button-chip', 'D'));
      const cards = el('div', 'cards small-cards');
      if (p.cards) cards.append(...p.cards.map(c => cardEl(c)));
      else if (p.inHand && !p.folded && playing) cards.append(cardEl(null, true), cardEl(null, true));
      seat.append(name, el('div', 'stack', p.chips + ' chips'), cards,
        el('div', 'muted', !here(id) ? 'Disconnected' : [p.last, p.bet || ''].join(' ').trim()));
      if (p.pending) seat.append(el('div', 'muted', '+' + p.pending + ' after this hand'));
      seat.append(el('div', 'give', 'Give chips'));
      seat.onclick = () => openSeat(p.seat);
      return seat;
    }));
  }

  function openSeat(seat) {
    const p = game.players.find(x => x.seat === seat);
    selected = seat;
    $('seatName').textContent = p.name;
    $('foldFor').hidden = !(Poker.betting(game) && p.inHand && !p.folded);
    $('giveAmount').value = game.settings.startChips;
    $('giveNote').textContent = Poker.betting(game) && p.inHand ? 'They are in this hand, so the chips arrive when it ends.' : '';
    $('seatDialog').returnValue = 'cancel';
    $('seatDialog').showModal();
  }
  $('seatDialog').addEventListener('close', () => {
    const what = $('seatDialog').returnValue;
    if (what === 'fold') Poker.forceFold(game, selected);
    else if (what === 'chips') { if (!Poker.addChips(game, selected, Math.min(1000000, Number($('giveAmount').value)))) return; }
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
    for (const k of ['startChips', 'sb', 'bb']) $(k).value = game.settings[k];
    $('settings').returnValue = 'cancel';
    $('settings').showModal();
  };
  $('settings').addEventListener('close', () => {
    const what = $('settings').returnValue;
    if (what === 'save') applySettings($('startChips').value, $('sb').value, $('bb').value);
    else if (what === 'reset' && confirm('Reset all scores? Everyone goes back to the starting chips.')) {
      const fresh = Poker.createGame(game.settings);
      game.players.filter(p => !p.leaving).forEach(p => Poker.addPlayer(fresh, p.id, p.name));
      game = fresh;
    } else return;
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

  $('deal').onclick = () => { try { Poker.startHand(game); } catch (e) { $('message').textContent = e.message; return; } update(); };

  const presence = () => game.players.map(p => here(p.id) ? 1 : 0).join('');
  setInterval(() => { if (presence() !== shown) render(); }, 2000);

  save(); // keeps the same table code next time, even if nobody has joined yet
  showJoin(); render(); connect(); keepAwake();
})();
