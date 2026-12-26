/* Home screen: account, chips, joining a lobby and settings. */
(function () {
  const ROOM = /^[A-Z0-9]{6}$/;
  const linked = (new URLSearchParams(location.search).get('room') || '').toUpperCase(); // came from a QR link
  let stream = null, scanTimer = null;

  const join = room => { location.href = 'play.html?room=' + room; };

  function show() {
    const account = getAccount();
    applyPrefs();
    $('create').hidden = !!account;
    $('home').hidden = !account;
    if (!account) {
      // Accounts from before the bank keep their name, so only the code and PIN are new.
      if (!$('name').value) $('name').value = (store.get('pd-account') || {}).name || store.get('pd-dealer') || '';
      $('signNote').textContent = Bank.ready ? '' : 'The bank is not set up yet.';
      return;
    }
    const player = account.role === 'player';
    $('hello').textContent = account.name;
    $('roleName').textContent = player ? 'Player' : 'Dealer';
    $('openJoin').hidden = $('openAi').hidden = $('bank').hidden = !player;
    $('openTable').hidden = player;
    $('openBoard').textContent = player ? 'Leaderboard' : 'Players';
    showGames(player);
    const table = store.get('pd-table') || {};
    $('resume').hidden = player || !(table.game && table.people);
    $('install').hidden = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
    if (player) showBalance(account);
  }
  function showGames(player) {
    $('games').replaceChildren(...GAMES.filter(g => player || g.multi).map(g => {
      const box = el('div', 'game' + (g.ready ? '' : ' soon'));
      box.dataset.game = g.id;
      const thumb = el('button', 'thumb');
      thumb.type = 'button';
      thumb.innerHTML = g.thumb; // our own drawings, never anything typed by a person
      thumb.append(el('b', '', g.name));
      thumb.disabled = !g.ready;
      thumb.onclick = () => { $('gameName').textContent = g.name; $('gameDialog').showModal(); };
      box.append(thumb);
      if (player) {
        const help = el('button', 'small', 'Tutorial');
        help.type = 'button';
        help.dataset.help = g.id;
        box.append(help);
      }
      if (!g.ready) box.append(el('p', 'muted', 'Coming soon'));
      return box;
    }));
  }
  async function showBalance(account) {
    const put = (chips, note) => {
      $('balance').textContent = chips === null ? '—' : chips;
      $('balance').classList.toggle('none', chips === null);
      $('stacks').replaceChildren(...(chips === null ? [] : [chipStacks(chips)]));
      $('bankNote').textContent = note;
    };
    put(null, 'Asking the bank…');
    try {
      const me = await Bank.call('me', { p_token: account.token });
      put(me.balance, me.available < me.balance ? (me.balance - me.available) + ' of them are on a table' : 'In the family bank');
    } catch (e) {
      if (e.code === 'not_signed_in') return signOut();
      put(null, e.message);
    }
  }

  $('create').onsubmit = async e => {
    e.preventDefault();
    $('signNote').textContent = '';
    const button = $('create').querySelector('button.primary');
    button.disabled = true;
    try {
      const got = await Bank.call('join_house', { p_code: $('house').value, p_name: $('name').value, p_pin: $('pin').value });
      store.set('pd-account', { name: got.name, role: got.role, token: got.token });
      $('pin').value = '';
      if (got.role === 'player' && ROOM.test(linked)) return join(linked);
      show();
    } catch (err) {
      $('signNote').textContent = err.message;
    } finally { button.disabled = false; }
  };

  /* The dealer chooses how the table runs before the lobby exists. */
  function setUp() {
    const last = Object.assign({ sb: 5, bb: 10, blindsEvery: 0, timer: 0, bots: 0, hints: false, showChips: true },
      store.get('pd-setup'));
    for (const field of $('setupForm').elements) {
      if (!field.name) continue;
      if (field.type === 'checkbox') field.checked = !!last[field.name];
      else field.value = String(last[field.name]);
    }
    $('setupDialog').showModal();
  }
  $('setupForm').onsubmit = e => {
    e.preventDefault();
    const f = $('setupForm').elements, setup = { bots: Number(f.bots.value) };
    for (const k of ['sb', 'bb', 'blindsEvery', 'timer']) setup[k] = Math.floor(Number(f[k].value)) || 0;
    for (const k of ['hints', 'showChips']) setup[k] = f[k].checked;
    setup.sb = Math.max(1, setup.sb); setup.bb = Math.max(setup.sb, setup.bb);
    store.set('pd-setup', setup);
    try { sessionStorage.setItem('pd-open', '1'); sessionStorage.setItem('pd-new', '1'); } catch (err) { /* private mode */ }
    location.href = 'table.html';
  };
  $('closeSetup').onclick = () => $('setupDialog').close();
  $('openTable').onclick = () => { $('gameDialog').close(); setUp(); };
  $('resume').onclick = () => { // for when the app was closed by mistake: same chips, same settings
    try { sessionStorage.setItem('pd-open', '1'); } catch (e) { /* private mode */ }
    location.href = 'table.html';
  };
  /* ---- What the bank remembers ---- */
  async function fill(fn, args, note, rows) {
    $(rows.id).replaceChildren();
    $(note).textContent = 'Asking the bank…';
    try {
      const got = await Bank.call(fn, Object.assign({ p_token: getAccount().token }, args));
      $(note).textContent = got.rows.length ? '' : 'Nothing yet.';
      $(rows.id).replaceChildren(...got.rows.map(rows.make));
    } catch (e) {
      if (e.code === 'not_signed_in') return signOut();
      $(note).textContent = e.message;
    }
  }
  const cells = (...texts) => { const tr = el('tr'); tr.append(...texts.map(t => el('td', '', t))); return tr; };
  let managed = null; // the player the dealer is editing
  $('openBoard').onclick = () => {
    const dealer = getAccount().role === 'dealer';
    $('boardName').textContent = dealer ? 'Players' : 'Leaderboard';
    $('manage').hidden = true;
    $('pinNote').textContent = '';
    $('boardDialog').showModal();
    listBoard(dealer);
  };
  function listBoard(dealer) {
    return fill('leaderboard', {}, 'pinNote', { id: 'boardRows', make: r => {
      const tr = cells(r.name, r.balance);
      if (dealer) {
        if (r.suspended) tr.firstChild.append(el('div', 'muted', 'Suspended'));
        const b = el('button', 'small', 'Manage');
        b.type = 'button';
        b.onclick = () => {
          managed = r;
          $('managing').textContent = r.name;
          $('suspend').textContent = r.suspended ? 'Allow back in' : 'Suspend';
          $('newPin').value = ''; $('pinNote').textContent = '';
          $('manage').hidden = false;
        };
        const td = el('td'); td.append(b); tr.append(td);
      }
      return tr;
    } });
  }
  /* One dealer action: run it, show the list again, then say what happened. */
  async function act(fn, args, say) {
    try {
      const got = await Bank.call(fn, Object.assign({ p_token: getAccount().token, p_person: managed.id }, args));
      $('manage').hidden = true;
      await listBoard(true);
      $('pinNote').textContent = say(got);
    } catch (err) { $('pinNote').textContent = err.message; }
  }
  // The same gift or penalty keeps its reference until it is answered, so pressing again after a lost reply counts once.
  let pending = null;
  function chips(sign) {
    const amount = sign * Math.floor(Number($('topAmount').value));
    if (!(Math.abs(amount) > 0) || (sign < 0 && !confirm('Take ' + -amount + ' chips from ' + managed.name + '?'))) return;
    const key = managed.id + ' ' + amount;
    if (!pending || pending.key !== key) pending = { key, ref: crypto.randomUUID() };
    act('adjust', { p_amount: amount, p_ref: pending.ref }, got => {
      pending = null;
      if (!got.applied) return 'No change.';
      return (got.applied > 0 ? 'Added ' + got.applied : 'Took ' + -got.applied) + '. They now have ' + got.balance + '.';
    });
  }
  $('topForm').onsubmit = e => { e.preventDefault(); chips(1); };
  $('penalise').onclick = () => chips(-1);
  $('suspend').onclick = () => {
    const on = !managed.suspended, name = managed.name;
    if (on && !confirm('Suspend ' + name + '? They are signed out and cannot play until you allow them back.')) return;
    act('suspend', { p_on: on }, () => name + (on ? ' is suspended.' : ' can play again.'));
  };
  $('pinForm').onsubmit = e => {
    e.preventDefault();
    act('reset_pin', { p_pin: $('newPin').value }, () => 'PIN changed.');
  };
  $('closeBoard').onclick = () => $('boardDialog').close();
  $('openHistory').onclick = () => {
    $('historyDialog').showModal();
    fill('history', { p_limit: 50 }, 'historyNote', { id: 'historyRows',
      make: r => cells(new Date(r.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }), r.name, r.reason, (r.delta > 0 ? '+' : '') + r.delta) });
  };
  $('closeHistory').onclick = () => $('historyDialog').close();
  $('closeGame').onclick = () => $('gameDialog').close();
  $('openAi').onclick = () => { $('gameDialog').close(); $('aiDialog').showModal(); };
  $('closeAi').onclick = () => $('aiDialog').close();
  for (const b of document.querySelectorAll('[data-ai]')) b.onclick = () => {
    $('aiDialog').close();
    location.href = 'play.html?solo=' + b.dataset.ai;
  };
  $('openJoin').onclick = () => { $('gameDialog').close(); $('code').value = (store.get('pd-last') || {}).room || ''; $('joinDialog').showModal(); };
  $('closeJoin').onclick = () => $('joinDialog').close();
  $('codeForm').onsubmit = e => {
    e.preventDefault();
    const room = $('code').value.trim().toUpperCase();
    if (ROOM.test(room)) join(room); else $('code').select();
  };

  /* Accepts our join link (or a bare code). Nothing from the QR code is ever opened as an address. */
  function roomFrom(text) {
    try { const room = new URL(text).searchParams.get('room'); if (room && ROOM.test(room)) return room; } catch (e) { /* not a link */ }
    return ROOM.test(text) ? text : null;
  }
  function stopScan() {
    clearTimeout(scanTimer);
    if (stream) stream.getTracks().forEach(t => t.stop());
    stream = null;
  }
  $('scan').onclick = async () => {
    $('scanNote').textContent = 'Starting the camera…';
    $('scanner').showModal();
    try {
      stopScan();
      const got = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      if (!$('scanner').open) return got.getTracks().forEach(t => t.stop());
      stream = got;
      $('video').srcObject = stream;
      await $('video').play();
      $('scanNote').textContent = '';
      look();
    } catch (e) {
      $('scanNote').textContent = 'The camera could not be used. Allow camera access, or close this and type the code.';
    }
  };
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true });
  function look() {
    if (!stream) return;
    const v = $('video');
    if (v.videoWidth) {
      const scale = Math.min(1, 640 / v.videoWidth);
      canvas.width = v.videoWidth * scale; canvas.height = v.videoHeight * scale;
      ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
      const found = jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
      if (found) {
        const room = roomFrom(found.data);
        if (room) { stopScan(); return join(room); }
        $('scanNote').textContent = 'That is not an Emerald Table code.';
      }
    }
    scanTimer = setTimeout(look, 180);
  }
  $('closeScan').onclick = () => $('scanner').close();
  $('scanner').addEventListener('close', stopScan);
  document.addEventListener('visibilitychange', () => { if (document.hidden && $('scanner').open) $('scanner').close(); });

  $('openPrefs').onclick = () => {
    const prefs = getPrefs();
    for (const box of document.querySelectorAll('[data-pref]')) box.checked = prefs[box.dataset.pref];
    $('prefs').showModal();
  };
  for (const box of document.querySelectorAll('[data-pref]')) box.onchange = () => {
    const prefs = getPrefs(); prefs[box.dataset.pref] = box.checked; store.set('pd-prefs', prefs); applyPrefs();
  };
  $('closePrefs').onclick = () => $('prefs').close();
  $('reset').onclick = () => { if (confirm('Sign out on this device?')) signOut(); };
  window.addEventListener('pageshow', show); // also refreshes after coming back from a table

  const account = getAccount();
  if (account && account.role === 'player' && ROOM.test(linked)) location.replace('play.html?room=' + linked);
  else show();
})();
