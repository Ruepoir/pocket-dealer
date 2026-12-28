/* Who is online, challenges between phones, and notifications. Runs on every player screen. */
const Social = (() => {
  const account = () => { const a = getAccount(); return a && a.role === 'player' ? a : null; };
  const GAME = { chess: 'chess', battleships: 'Battleships' };
  const call = (fn, args) => Bank.call(fn, Object.assign({ p_token: account().token }, args));
  const button = (text, onclick, cls) => { const b = el('button', cls || '', text); b.type = 'button'; b.onclick = onclick; return b; };
  const box = (id, ...kids) => { const d = el('dialog'); d.id = id; d.append(...kids); document.body.append(d); return d; };
  const here = () => new URLSearchParams(location.search).get('c');
  const open = m => { location.href = 'game.html?g=' + m.game + '&c=' + m.id; };

  /* Everything a player has on, drawn small. */
  function looks(w) {
    const row = el('div', 'worn-row');
    if (typeof Art !== 'undefined') {
      if (w.fleet) row.append(Art.node('w-ship', Art.ship(w.fleet, 3)));
      if (w.horse) row.append(Art.node('w-horse', Art.horse(0, w.horse)));
      if (w.ball) row.append(Art.node('w-ball', Art.ball(w.ball)));
      if (w.chess) row.append(Art.node('w-piece', Art.piece(w.chess, 'n', true)));
    }
    return row;
  }

  /* ---- Sending a challenge ---- */
  const game = el('select'), stake = el('input'), makeTitle = el('h2'), makeNote = el('p', 'error');
  game.id = 'vsGame'; stake.id = 'vsStake'; stake.type = 'number'; stake.min = 0; stake.inputMode = 'numeric'; stake.value = 50;
  game.append(...Object.keys(GAME).map(id => { const o = el('option', '', id === 'chess' ? 'Chess' : 'Battleships'); o.value = id; return o; }));
  const labelled = (text, input) => { const l = el('label', '', text + ' '); l.append(input); return l; };
  let target = null, making, waiting, incoming;
  const waitText = el('p'), inText = el('p'), inNote = el('p', 'error');
  let waitId = null, inId = null;
  function make(person, preferred) {
    target = person;
    makeTitle.textContent = 'Challenge ' + person.name;
    makeNote.textContent = '';
    if (GAME[preferred]) game.value = preferred;
    making.showModal();
  }
  async function sendIt() {
    try {
      const got = await call('challenge', { p_to: target.id, p_game: game.value, p_stake: Math.max(0, Math.floor(Number(stake.value)) || 0) });
      making.close();
      showWaiting(got.id, target.name, game.value, stake.value);
      notify({ type: 'challenge', id: got.id, token: account().token });
    } catch (e) { makeNote.textContent = e.code === 'busy' ? 'You already have a challenge or match going.' : e.message; }
  }
  function showWaiting(id, name, which, chips) {
    waitId = id;
    waitText.textContent = 'Waiting for ' + name + ' to accept ' + GAME[which] + ' for ' + chips + ' chips…';
    if (!waiting.open) waiting.showModal();
  }
  async function cancel() {
    try { await call('challenge_cancel', { p_id: waitId }); } catch (e) { waitText.textContent = e.message; return; }
    waitId = null; waiting.close(); pulse();
  }
  async function respond(yes) {
    try {
      const got = await call('challenge_respond', { p_id: inId, p_accept: yes });
      incoming.close();
      if (yes) open({ id: inId, game: got.game });
    } catch (e) { inNote.textContent = e.code === 'gone' ? 'That challenge was called off.' : e.message; }
  }

  /* ---- The heartbeat: marks this player online and fetches what is waiting. ---- */
  let busy = false;
  async function pulse() {
    if (busy || document.hidden || !account() || !Bank.ready) return;
    busy = true;
    try {
      const got = await call('pulse');
      const out = got.outgoing, m = got.match;
      if (out && out.status === 'waiting') showWaiting(out.id, out.to, out.game, out.stake);
      else if (waiting.open) {
        if (m && m.id === waitId) { open(m); return; }
        waiting.close();
        const said = $('gift') || $('note');
        if (said && out && out.id === waitId) said.textContent = out.to + ' said no to your challenge.';
      }
      const inc = got.incoming;
      if (inc && !here() && !waiting.open) {
        if (inc.id !== inId || !incoming.open) {
          inId = inc.id; inNote.textContent = '';
          inText.textContent = inc.from + ' challenges you to ' + GAME[inc.game] + ' for ' + inc.stake + ' chips.';
          if (!incoming.open) incoming.showModal();
        }
      } else if (incoming.open) incoming.close();
      bar(m);
    } catch (e) { /* offline: try again next time */ } finally { busy = false; }
  }
  /* A match left half way can be picked up again from the home screen. */
  function bar(m) {
    const home = $('games');
    if (!home) return;
    let b = $('matchBar');
    if (!m) { if (b) b.remove(); return; }
    if (!b) { b = button('', null, 'primary wide match-bar'); b.id = 'matchBar'; home.before(b); }
    b.textContent = 'Back to your ' + GAME[m.game] + ' match with ' + m.with;
    b.onclick = () => open(m);
  }

  /* ---- Notifications ---- */
  const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const wanted = () => Object.assign({ challenges: false, reminders: false }, store.get('pd-notify'));
  async function notify(body) {
    try {
      const res = await fetch((window.BANK.url || '') + '/functions/v1/notify', { method: 'POST', keepalive: true,
        headers: { apikey: window.BANK.key, 'content-type': 'application/json' }, body: JSON.stringify(body) });
      return await res.json();
    } catch (e) { return null; }
  }
  const bytes = text => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const save = (sub, want) => {
    const j = sub.toJSON();
    return call('push_save', { p_endpoint: j.endpoint, p_key: j.keys.p256dh, p_auth: j.keys.auth, p_challenges: want.challenges, p_reminders: want.reminders });
  };
  async function choose(kind, on, note) {
    const want = Object.assign(wanted(), { [kind]: on });
    note.textContent = '';
    if (!supported()) {
      note.textContent = 'Notifications need the app added to your Home Screen (iOS 16.4 or later).';
      return false;
    }
    try {
      // Asked first: phones only allow the question straight after a tap.
      if (on && await Notification.requestPermission() !== 'granted') { note.textContent = 'Notifications are blocked. Allow them in your device’s settings.'; return false; }
      const reg = await navigator.serviceWorker.register('sw.js');
      await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        if (!on) { store.set('pd-notify', want); return true; }
        const got = await notify({ type: 'key' });
        if (!got || !got.key) throw new Error('no key');
        sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(got.key) });
      }
      await save(sub, want);
      store.set('pd-notify', want);
      return true;
    } catch (e) { note.textContent = 'Could not change that just now.'; return false; }
  }
  /* Signing out stops this device getting the old account's notifications. */
  async function forget() {
    try {
      const reg = supported() && await navigator.serviceWorker.getRegistration();
      const sub = reg && await reg.pushManager.getSubscription();
      if (sub && account()) await save(sub, { challenges: false, reminders: false });
      store.set('pd-notify', null);
    } catch (e) { /* offline: the next account on this device replaces it */ }
  }

  /* ---- Set up ---- */
  making = box('challengeMake', button('×', () => making.close(), 'x'), makeTitle, labelled('Game', game), labelled('Chips each', stake), makeNote, button('Send challenge', sendIt, 'primary wide'));
  making.firstChild.setAttribute('aria-label', 'Close');
  waiting = box('challengeWait', el('h2', '', 'Challenge sent'), el('div', 'spinner'), waitText, button('Cancel challenge', cancel, 'danger wide'));
  waiting.addEventListener('cancel', e => e.preventDefault()); // only the button calls it off
  incoming = box('challengeIn', el('h2', '', 'You are challenged'), inText, inNote, button('Accept', () => respond(true), 'primary wide'), button('Decline', () => respond(false), 'wide'));
  incoming.addEventListener('cancel', e => e.preventDefault());
  for (const input of document.querySelectorAll('[data-notify]')) {
    input.checked = wanted()[input.dataset.notify];
    input.onchange = async () => { if (!await choose(input.dataset.notify, input.checked, $('notifyNote'))) input.checked = !input.checked; };
  }
  if ($('openPrefs')) $('openPrefs').addEventListener('click', () => { $('notify').hidden = !account(); });
  /* ---- New titles slide in at the bottom ---- */
  const queue = [];
  let showing = false, asked = 0;
  function announce() {
    if (showing || !queue.length) return;
    showing = true;
    // A title can give a win away: it waits for the wheel to stop.
    if (document.querySelector('.spin.going')) return void setTimeout(() => { showing = false; announce(); }, 500);
    const t = queue.shift(), card = el('div', 'toast'), words = el('div');
    card.setAttribute('role', 'status');
    words.append(el('small', '', 'Title earned'), el('strong', '', t.name));
    if (t.reward) words.append(el('small', '', 'Unlocked: ' + t.reward));
    card.append(TITLES.badge(t), words);
    document.body.append(card);
    sound('win');
    setTimeout(() => card.classList.add('going'), 4200);
    setTimeout(() => { card.remove(); showing = false; announce(); }, 4700);
  }
  async function newTitles() {
    if (!account() || document.hidden || Date.now() - asked < 4000) return;
    asked = Date.now();
    try {
      const got = await call('titles');
      queue.push(...got.fresh.map(TITLES.find).filter(Boolean));
      announce();
    } catch (e) { /* offline: they are announced next time */ }
  }
  setInterval(newTitles, 6000);
  document.addEventListener('visibilitychange', newTitles);
  setTimeout(newTitles, 300);
  setInterval(pulse, 5000);
  document.addEventListener('visibilitychange', pulse);
  setTimeout(pulse, 0);
  return { looks, make, forget, pulse };
})();
