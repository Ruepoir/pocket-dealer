/* Every table game except poker: on your own, hosting on the dealer's iPad, or joining from a phone. */
(function () {
  const params = new URLSearchParams(location.search);
  const id = params.get('g'), game = GAMES.find(g => g.id === id && g.id !== 'poker');
  const account = getAccount(), query = (params.get('room') || '').toUpperCase();
  if (!game) return location.replace('index.html');
  const match = params.get('c'); // a challenge between two phones
  if (!account) return location.replace('index.html' + (query ? '?room=' + encodeURIComponent(query) + '&g=' + id : ''));
  const rules = Rules[id], draw = UI[id];
  const host = account.role === 'dealer';
  const solo = !host && !query && !match;
  if ((host && !game.multi) || (solo && !game.solo) || (!host && query && !game.multi)) return location.replace('index.html');
  applyPrefs();
  $('gameTitle').textContent = game.name;
  $('helpBtn').dataset.help = id;
  $('helpBtn').hidden = host;
  let view = null, lastSound = -1, chipTimer = null;
  const SHOW = { roulette: 4600, horses: 5500, blackjack: 700, higher: 700 }; // how long the action lasts before a result is out
  const note = text => { $('note').textContent = text || ''; };
  /* Anything that would give the outcome away waits for the action on screen to finish. */
  const afterAction = job => {
    const wait = view && view.result ? Fx.left('result:' + view.round, SHOW[id] || 0) : 0;
    if (wait) setTimeout(job, wait); else job();
  };

  function render(send) {
    if (!view) return;
    const again = () => render(send);
    const scroll = window.scrollY;
    $('stage').replaceChildren(draw(view, send, host, again));
    window.scrollTo(0, scroll);
    if (view.result && view.round !== lastSound) {
      const r = view.result.find(x => x.id === view.you);
      if (r && r.delta > 0) { const wait = SHOW[id] || 100; sound('win', wait); Fx.confetti(wait); }
    }
    lastSound = view.result ? view.round : lastSound;
    const me = view.players.find(p => p.id === view.you);
    clearTimeout(chipTimer);
    if (!me) return;
    const showChips = () => { $('chips').textContent = me.chips + ' chips'; };
    const wait = view.result ? Fx.left('result:' + view.round, SHOW[id] || 0) : 0; // not before the wheel stops
    if (wait) chipTimer = setTimeout(showChips, wait); else showChips();
  }
  const ask = async (fn, args) => {
    try { return await Bank.call(fn, Object.assign({ p_token: account.token }, args)); }
    catch (e) { if (e.code === 'not_signed_in') signOut(); throw e; }
  };
  keepAwake();
  $('leave').onclick = () => leave();
  let leave = () => { location.href = 'index.html'; };

  if (match && !host) return playMatch();
  if (solo) return playSolo();
  if (host) return hostRoom();
  return joinRoom();

  /* ---- A challenge: the challenger's phone holds the game, the bank holds the stakes ---- */
  async function playMatch() {
    let info, mineSaid = false;
    try { info = await ask('challenge_get', { p_id: match }); } catch (e) { return note(e.message); }
    if (info.game !== id) return location.replace('game.html?g=' + info.game + '&c=' + match);
    wear(info.me.wearing);
    $('who').textContent = 'Challenge against ' + info.them.name + ' · stake ' + info.stake;
    $('chips').hidden = true;
    $('helpBtn').hidden = false;
    /* Both phones tell the bank how it ended. */
    async function report(v) {
      if (mineSaid || v.phase !== 'done') return;
      mineSaid = true;
      try { await ask('challenge_report', { p_id: match, p_winner: v.winner }); }
      catch (e) { if (e.code === 'offline') { mineSaid = false; setTimeout(() => report(v), 3000); } else note(e.message); }
    }
    const mark = v => Object.assign(v, { challenge: true });
    leave = () => { location.href = 'index.html'; };
    return info.host ? hostMatch(info, report, mark) : joinMatch(report, mark);
  }
  function hostMatch(info, report, mark) {
    const key = 'pd-match-' + match, me = info.me.person, them = info.them.person;
    let state = store.get(key), conn = null;
    if (!state) {
      if (info.status !== 'accepted') return note('That match is over.');
      state = rules.create({ min: 2 });
      state.stake = info.stake;
      for (const p of [info.me, info.them]) {
        rules.join(state, p.person, p.name, info.stake);
        rules.act(state, p.person, { type: 'sit' });
      }
      // Chess starts at once. In Battleships each player may shuffle their ships before saying ready.
      if (id === 'chess') for (const p of [me, them]) rules.act(state, p, { type: 'agree' });
    }
    for (const p of [info.me, info.them]) Object.assign(state.players.find(x => x.id === p.person), { wearing: p.wearing, plate: p.wearing.plate || null });
    const update = () => {
      store.set(key, state);
      view = mark(rules.view(state, me));
      render(send);
      if (conn && conn.open) conn.send({ type: 'state', view: mark(rules.view(state, them)) });
      report(view);
    };
    const move = (who, msg) => {
      if (['sit', 'stand', 'again', 'stake'].includes(msg.type)) return;
      rules.act(state, who, msg);
      update();
    };
    const send = msg => { note(''); try { move(me, msg); } catch (e) { note(e.message); } };
    const connect = () => {
      const peer = newPeer(peerId('c-' + match));
      peer.on('open', () => { $('status').textContent = conn ? '' : 'Waiting for ' + info.them.name + ' to open the match…'; });
      peer.on('disconnected', () => setTimeout(() => { if (!peer.destroyed) peer.reconnect(); }, 2000));
      peer.on('error', e => {
        $('status').textContent = 'Connecting…';
        if (peer.destroyed || e.type === 'unavailable-id') { peer.destroy(); setTimeout(connect, 3000); }
      });
      peer.on('connection', c => {
        let known = false;
        c.on('data', async msg => {
          if (!msg || typeof msg !== 'object') return;
          try {
            if (msg.type === 'join') {
              await ask('challenge_join', { p_id: match, p_ticket: msg.ticket });
              known = true; conn = c; $('status').textContent = '';
              return update();
            }
            if (!known || c !== conn) return;
            if (msg.type === 'ping') return c.send({ type: 'pong' });
            if (msg.type === 'do' && msg.msg && typeof msg.msg === 'object') move(them, msg.msg);
          } catch (e) { if (c.open) c.send({ type: 'error', message: e.message }); }
        });
      });
    };
    update();
    connect();
  }
  function joinMatch(report, mark) {
    let peer = null, conn = null, timer = null, heard = 0;
    const send = msg => { note(''); if (conn && conn.open) conn.send({ type: 'do', msg }); };
    const retry = (from, why) => {
      if (peer !== from) return;
      $('status').textContent = why;
      clearTimeout(timer);
      timer = setTimeout(join, 3000);
    };
    function join() {
      clearTimeout(timer);
      if (peer) { const old = peer; peer = null; old.destroy(); }
      const mine = peer = newPeer();
      $('status').textContent = 'Connecting…';
      mine.on('open', () => {
        conn = mine.connect(peerId('c-' + match), { reliable: true });
        conn.on('open', async () => {
          const link = conn;
          try { const { ticket } = await ask('ticket'); if (peer === mine) link.send({ type: 'join', ticket }); }
          catch (e) { retry(mine, e.message); }
        });
        conn.on('data', msg => {
          if (peer !== mine) return;
          heard = Date.now();
          if (msg.type === 'state') { clearTimeout(timer); view = mark(msg.view); $('status').textContent = ''; render(send); report(view); }
          else if (msg.type === 'error') { if (view) note(msg.message); else retry(mine, msg.message); }
        });
        conn.on('close', () => retry(mine, 'Lost the match. Reconnecting…'));
      });
      mine.on('error', e => retry(mine, e.type === 'peer-unavailable' ? 'Waiting for the other player to open the match…' : 'Connection problem. Retrying…'));
      timer = setTimeout(() => retry(mine, 'Still trying to reach the match…'), 10000);
    }
    setInterval(() => {
      if (!view || view.phase === 'done' || !conn || !conn.open) return;
      if (Date.now() - heard > 12000) { heard = Date.now(); join(); }
      else conn.send({ type: 'ping' });
    }, 3000);
    join();
  }

  /* ---- On your own: stakes and winnings go through the bank ---- */
  function playSolo() {
    const max = 25, state = rules.create({ max, solo: true });
    let round = null, busy = false, today = null, free = false;
    const PRACTICE = 1000; // past today's limit: fresh each visit, never saved
    function practise() {
      if (!today || today.won < today.cap) return;
      if (!free) { free = true; state.players[0].chips = PRACTICE; }
      afterAction(() => { $('who').textContent = 'Daily limit reached: practice chips, nothing counts'; });
    }
    const owed = () => store.get('pd-pay'); // winnings the bank has not heard about yet
    const show = () => { view = Object.assign(rules.view(state, 'me'), { solo: true }); render(send); };
    const sync = r => {
      const me = state.players[0];
      me.chips = r.available !== undefined ? r.available : r.balance;
      today = r;
      afterAction(() => { $('who').textContent = 'Solo winnings today: ' + r.won + ' of ' + r.cap; });
    };
    async function settleUp() {
      const due = owed();
      if (!due || due.token !== account.token) return;
      try {
        const r = await ask('solo_pay', { p_round: due.round, p_payout: due.payout });
        store.set('pd-pay', null);
        sync(r);
        if (r.trimmed) afterAction(() => note('You reached today’s winnings cap, so that win was trimmed.'));
      } catch (e) { if (e.code !== 'offline') store.set('pd-pay', null); throw e; }
    }
    const stakeNow = (amount, ref) => ask('solo_start', { p_game: id, p_stake: amount, p_round: round, p_ref: ref });
    /* A move that costs chips is paid for first, and only then played. */
    async function send(msg) {
      if (busy) return;
      busy = true; note('');
      try {
        if (!free) await settleUp();
        const me = state.players[0];
        let cost = 0, fresh = false;
        if (msg.type === 'deal') { cost = msg.amount; fresh = true; }
        else if (msg.type === 'spin') { cost = rules.staked(state, 'me'); fresh = true; }
        else if (msg.type === 'double' || msg.type === 'split') cost = state.hands[state.turn.hand].bet;
        if (free && fresh && me.chips < cost) me.chips = PRACTICE;
        if (cost && !free) {
          if (fresh) {
            if (cost > me.chips) throw new Error(bankMessage('short'));
            round = crypto.randomUUID();
          }
          const r = await stakeNow(cost, crypto.randomUUID());
          today = r;
          // The rules count stakes against the chips held, so they see the balance from before this round.
          if (fresh) me.chips = r.balance + cost;
        }
        if (id === 'blackjack' && msg.type === 'deal') {
          rules.act(state, 'me', { type: 'bet', amount: msg.amount });
          rules.act(state, 'me', { type: 'deal' });
        } else {
          const before = state.round;
          if (msg.type === 'bet' && state.phase === 'done' && !free) { sync(await ask('daily')); practise(); }
          rules.act(state, 'me', msg);
          if (state.round === before && msg.type === 'spin') throw new Error('Nothing happened.');
        }
        if (state.phase === 'done' && state.result && (msg.type !== 'bet' && msg.type !== 'clear')) {
          const delta = state.result[0].delta, payout = rules.staked(state, 'me') + delta;
          if (!free) {
            store.set('pd-pay', { token: account.token, round, payout });
            show();
            await settleUp();
            practise();
          }
        }
      } catch (e) { note(e.message); }
      busy = false;
      show();
    }
    (async () => {
      try {
        const r = await ask('daily');
        wear(r.wearing);
        rules.join(state, 'me', account.name, r.available);
        sync(r);
        await settleUp().catch(e => note(e.message));
        practise();
        show();
      } catch (e) { note(e.message); }
    })();
  }

  /* ---- The dealer's iPad holds the game ---- */
  function hostRoom() {
    const key = 'pd-room-' + id, saved = store.get(key) || {};
    const room = saved.room || randomCode(6);
    const state = saved.state || rules.create({ min: 2 });
    let lobby = saved.lobby || null, open = false;
    // Between rounds, a reopened table starts empty: phones still there join again within seconds.
    if (state.phase !== 'play') for (const p of [...state.players]) rules.leave(state, p.id);
    const unsaved = saved.unsaved || [];
    let seated = saved.seated || [], recorded = saved.recorded === undefined ? state.round : saved.recorded;
    let hands = saved.hands || 0;
    const conns = new Map();
    let line = Promise.resolve(), retryTimer = null, peer = null;
    const inLine = job => (line = line.then(job, job));
    const save = () => store.set(key, { room, state, lobby, unsaved, seated, recorded, hands });
    function refresh() {
      if (state.result && recorded !== state.round) {
        recorded = state.round;
        const deltas = state.result.map(r => ({ person: r.id, delta: r.delta }));
        if (deltas.length) unsaved.push({ table: lobby, hand: ++hands, deltas });
      }
      save();
      view = Object.assign(rules.view(state, null), { rigged: state.rig });
      render(hostSend);
      $('who').textContent = state.players.length + ' at the table';
      for (const [person, conn] of conns) if (conn.open) conn.send({ type: 'state', view: rules.view(state, person) });
    }
    /* Tells the bank everything it has not heard: finished rounds first, then who has left. */
    async function flush() {
      if (!open) { lobby = (await ask('open_table', { p_table: lobby })).table; open = true; unsaved.forEach(u => { u.table = u.table || lobby; }); }
      while (unsaved.length) {
        const u = unsaved[0];
        try {
          const r = await ask('settle', { p_table: u.table, p_hand: u.hand, p_deltas: u.deltas, p_game: id });
          unsaved.shift();
          for (const [person, stack] of Object.entries(r.stacks || {})) setChips(person, stack);
          for (const person of r.suspended || []) removePlayer(person, true);
        } catch (e) {
          if (e.code === 'offline' || e.code === 'not_signed_in') throw e;
          unsaved.shift();
          note('A round was not saved. ' + e.message);
          for (const [person, stack] of Object.entries((e.data && e.data.stacks) || {})) setChips(person, stack);
        }
        save();
      }
      const here = state.players.map(p => p.id);
      for (const person of seated.filter(x => !here.includes(x))) {
        await ask('leave_table', { p_table: lobby, p_person: person });
        seated = seated.filter(x => x !== person);
      }
      save();
    }
    const setChips = (person, chips) => { const p = state.players.find(x => x.id === person); if (p && state.phase !== 'play') p.chips = chips; };
    function sync() {
      clearTimeout(retryTimer);
      return inLine(async () => {
        try { await flush(); if ($('status').textContent === bankMessage('offline')) $('status').textContent = ''; refresh(); }
        catch (e) { $('status').textContent = e.message; retryTimer = setTimeout(sync, 2000); }
      });
    }
    function update() { refresh(); sync(); }
    function removePlayer(person, tell) {
      const conn = conns.get(person);
      if (tell && conn && conn.open) conn.send({ type: 'left' });
      conns.delete(person);
      if (state.players.some(p => p.id === person)) rules.leave(state, person);
    }
    function hostSend(msg) {
      note('');
      if (msg.type === 'rig' && !RIGGING) return;
      /* Over 1,000 on one number is worth a title. */
      const rollers = msg.type === 'spin' && id === 'roulette' ? Object.entries(state.bets || {})
        .filter(([, b]) => Object.entries(b).some(([on, n]) => on[0] === 'n' && n > 1000)).map(([person]) => person) : [];
      if (unsaved.length && ['deal', 'spin', 'race', 'stake', 'again'].includes(msg.type)) return note('Still saving the last round. Try again.');
      try { rules.act(state, null, msg); } catch (e) { return note(e.message); }
      for (const person of rollers) ask('feat', { p_table: lobby, p_person: person, p_feat: 'high-roller' }).catch(() => {});
      update();
    }
    function onConnection(conn) {
      let person = null, joining = false;
      const refuse = e => { if (conn.open) conn.send({ type: 'error', message: e.message, fatal: !person && e.code !== 'offline' }); };
      conn.on('data', async msg => {
        if (!msg || typeof msg !== 'object') return;
        try {
          if (msg.type === 'join') {
            if (joining) return;
            joining = true;
            await inLine(async () => {
              await flush();
              const r = await ask('sit', { p_table: lobby, p_ticket: msg.ticket, p_top: state.phase !== 'play' });
              person = r.person;
              if (!seated.includes(person)) seated.push(person);
              rules.join(state, person, r.name, r.stack);
              Object.assign(state.players.find(p => p.id === person), { plate: r.plate || null, wearing: r.wearing || {} });
              const old = conns.get(person);
              conns.set(person, conn);
              if (old && old !== conn) old.close();
            }).finally(() => { joining = false; });
            return update();
          }
          if (!person || conns.get(person) !== conn) return;
          if (msg.type === 'ping') return conn.send({ type: 'pong' });
          if (msg.type === 'leave') { removePlayer(person, true); return update(); }
          if (msg.type === 'do' && msg.msg && typeof msg.msg === 'object') {
            if (unsaved.length) throw new Error('Still saving the last round. Try again.');
            rules.act(state, person, msg.msg);
            update();
          }
        } catch (e) { refuse(e); }
      });
      conn.on('close', () => { if (conns.get(person) === conn) conns.delete(person); });
    }
    function connect() {
      peer = newPeer(peerId(id + '-' + room));
      peer.on('open', () => { $('status').textContent = ''; $('join').dataset.open = '1'; });
      peer.on('connection', onConnection);
      peer.on('disconnected', () => { setTimeout(() => { if (!peer.destroyed) peer.reconnect(); }, 2000); });
      peer.on('error', e => {
        $('status').textContent = e.type === 'unavailable-id' ? 'Reopening the table…' : 'Connection problem: check Wi-Fi';
        if (peer.destroyed || e.type === 'unavailable-id') { peer.destroy(); setTimeout(connect, 3000); }
      });
    }
    const url = new URL('game.html?g=' + id + '&room=' + room, location.href).href;
    const qr = qrcode(0, 'M'); qr.addData(url); qr.make();
    const img = new Image(); img.src = qr.createDataURL(6, 12); img.alt = 'QR code to join';
    $('qr').replaceChildren(img);
    $('code').textContent = room;
    $('join').hidden = false;
    $('gameTitle').onclick = () => document.body.classList.toggle('secret'); // the dealer's hidden controls
    // Tapping a player's name takes them off the table.
    $('stage').addEventListener('click', e => {
      const seat = e.target.closest('.roster .seat');
      const p = seat && state.players.find(x => x.name === seat.querySelector('.name').textContent);
      if (p && e.target.closest('.name') && confirm('Remove ' + p.name + ' from the table?')) { removePlayer(p.id, true); update(); }
    });
    save(); refresh(); connect(); sync();
  }

  /* ---- A player's phone ---- */
  function joinRoom() {
    let peer = null, conn = null, timer = null, heard = 0, stopped = false;
    const send = msg => { note(''); if (conn && conn.open) conn.send({ type: 'do', msg }); };
    const stop = message => { stopped = true; clearTimeout(timer); if (peer) peer.destroy(); view = null; $('stage').replaceChildren(); $('status').textContent = message; };
    function retry(from, why) {
      if (peer !== from || stopped) return;
      $('status').textContent = why;
      clearTimeout(timer);
      timer = setTimeout(join, 3000);
    }
    function join() {
      clearTimeout(timer);
      if (peer) { const old = peer; peer = null; old.destroy(); }
      const mine = peer = newPeer();
      $('status').textContent = 'Connecting…';
      mine.on('open', () => {
        conn = mine.connect(peerId(id + '-' + query), { reliable: true });
        conn.on('open', async () => {
          const link = conn;
          try {
            const { ticket } = await ask('ticket');
            if (peer === mine) link.send({ type: 'join', ticket });
          } catch (e) { retry(mine, e.message); }
        });
        conn.on('data', msg => {
          if (peer !== mine) return;
          heard = Date.now();
          if (msg.type === 'state') { clearTimeout(timer); view = msg.view; $('status').textContent = ''; render(send); }
          else if (msg.type === 'left') stop('You are no longer at this table.');
          else if (msg.type === 'error') { if (msg.fatal) stop(msg.message); else if (view) note(msg.message); else retry(mine, msg.message); }
        });
        conn.on('close', () => retry(mine, 'Lost the table. Reconnecting…'));
      });
      mine.on('error', e => retry(mine, e.type === 'peer-unavailable' ? 'No ' + game.name + ' table with that code yet. Still trying…' : 'Connection problem. Retrying…'));
      timer = setTimeout(() => retry(mine, 'Still trying to reach the table…'), 10000);
    }
    setInterval(() => {
      if (stopped || !view || !conn || !conn.open) return;
      if (Date.now() - heard > 12000) { heard = Date.now(); join(); }
      else conn.send({ type: 'ping' });
    }, 3000);
    leave = () => {
      if (view && !stopped && !confirm('Leave the table?')) return;
      if (conn && conn.open) conn.send({ type: 'leave' });
      setTimeout(() => { location.href = 'index.html'; }, 200);
    };
    $('who').textContent = account.name;
    ask('daily').then(r => wear(r.wearing)).catch(() => {});
    join();
  }
})();
