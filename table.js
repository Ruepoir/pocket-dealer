/* The iPad: holds the whole game and sends each player only what they may see. */
(function () {
  const saved = store.get('pd-table') || {};
  const room = saved.room || randomCode(6);
  let game = saved.game || Poker.createGame();
  const conns = new Map(); // player id -> open connection
  let peer, selected = null;

  const save = () => store.set('pd-table', { room, game });

  function send(id) {
    const conn = conns.get(id), p = game.players.find(x => x.id === id);
    if (conn && conn.open && p) conn.send({ type: 'state', view: Poker.view(game, p.seat) });
  }
  function update() { save(); render(); conns.forEach((c, id) => send(id)); }

  function onConnection(conn) {
    let id = null;
    conn.on('data', msg => {
      if (!msg || typeof msg !== 'object') return;
      try {
        if (msg.type === 'join' && typeof msg.id === 'string' && msg.id.length >= 8) {
          Poker.addPlayer(game, msg.id, msg.name);
          id = msg.id;
          const old = conns.get(id);
          conns.set(id, conn);
          if (old && old !== conn) old.close();
          return update();
        }
        const p = game.players.find(x => x.id === id);
        if (!p || conns.get(id) !== conn) return;
        if (msg.type === 'act') Poker.act(game, p.seat, msg.action, msg.amount);
        else if (msg.type === 'leave') { Poker.removePlayer(game, p.seat); conns.delete(id); conn.send({ type: 'left' }); }
        update();
      } catch (e) {
        if (conn.open) conn.send({ type: 'error', message: e.message });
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
    $('seats').replaceChildren(...v.players.map(p => {
      const id = game.players.find(x => x.seat === p.seat).id;
      const seat = el('button', 'seat' + (p.seat === v.turnSeat ? ' turn' : '') + (p.folded ? ' folded' : '') + (conns.has(id) ? '' : ' offline'));
      const name = el('div', 'name', p.name);
      if (p.seat === v.dealerSeat) name.append(el('span', 'button-chip', 'D'));
      const cards = el('div', 'cards small-cards');
      if (p.cards) cards.append(...p.cards.map(c => cardEl(c)));
      else if (p.inHand && !p.folded && playing) cards.append(cardEl(null, true), cardEl(null, true));
      seat.append(name, el('div', 'stack', p.chips + ' chips'), cards,
        el('div', 'muted', !conns.has(id) ? 'Disconnected' : [p.last, p.bet || ''].join(' ').trim()));
      seat.onclick = () => openSeat(p.seat);
      return seat;
    }));
  }

  function openSeat(seat) {
    const p = game.players.find(x => x.seat === seat);
    selected = seat;
    $('seatName').textContent = p.name;
    $('foldFor').hidden = !(Poker.betting(game) && p.inHand && !p.folded);
    $('topUp').hidden = Poker.betting(game) && p.inHand;
    $('seatDialog').returnValue = 'cancel';
    $('seatDialog').showModal();
  }
  $('seatDialog').addEventListener('close', () => {
    const what = $('seatDialog').returnValue;
    if (what === 'fold') Poker.forceFold(game, selected);
    else if (what === 'chips') Poker.addChips(game, selected, game.settings.startChips);
    else if (what === 'remove') {
      const p = game.players.find(x => x.seat === selected);
      const conn = p && conns.get(p.id);
      if (conn) { conn.send({ type: 'left' }); conns.delete(p.id); }
      Poker.removePlayer(game, selected);
    } else return;
    update();
  });

  $('openSettings').onclick = () => {
    for (const k of ['startChips', 'sb', 'bb']) $(k).value = game.settings[k];
    $('settings').returnValue = 'cancel';
    $('settings').showModal();
  };
  $('settings').addEventListener('close', () => {
    const what = $('settings').returnValue;
    const num = (k, min) => Math.max(min, Math.floor(Number($(k).value)) || game.settings[k]);
    if (what === 'save') {
      const sb = num('sb', 1);
      game.settings = { startChips: num('startChips', 10), sb, bb: num('bb', sb) };
    } else if (what === 'reset' && confirm('Start a new game? Chips go back to the starting amount.')) {
      const fresh = Poker.createGame(game.settings);
      game.players.filter(p => !p.leaving).forEach(p => Poker.addPlayer(fresh, p.id, p.name));
      game = fresh;
    } else return;
    update();
  });

  $('deal').onclick = () => { try { Poker.startHand(game); } catch (e) { $('message').textContent = e.message; return; } update(); };

  showJoin(); render(); connect(); keepAwake();
})();
