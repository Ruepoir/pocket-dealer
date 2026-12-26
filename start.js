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
    if (!account) return;
    const player = account.role === 'player';
    $('hello').textContent = account.name;
    $('roleName').textContent = player ? 'Player' : 'Dealer';
    $('openJoin').hidden = $('openHelp').hidden = $('bank').hidden = !player;
    $('openTable').hidden = player;
    $('resume').hidden = player || !(store.get('pd-table') || {}).game;
    $('install').hidden = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
    const bank = store.get('pd-chips');
    $('balance').textContent = bank ? bank.chips : 'No chips yet';
    $('balance').classList.toggle('none', !bank);
    $('stacks').replaceChildren(...(bank ? [chipStacks(bank.chips)] : []));
    $('bankNote').textContent = bank ? 'At ' + (bank.dealer ? bank.dealer + '’s' : 'your last') + ' table' : 'Join a lobby to be given chips.';
  }

  $('create').onsubmit = e => {
    e.preventDefault();
    const name = $('name').value.trim();
    if (!name) return;
    const role = new FormData($('create')).get('role');
    store.set('pd-account', { name, role });
    if (role === 'player' && ROOM.test(linked)) return join(linked);
    show();
  };

  /* The dealer chooses how the table runs before the lobby exists. */
  function setUp(bots) {
    const last = Object.assign({ startChips: 1000, sb: 5, bb: 10, blindsEvery: 0, timer: 0, bots: 0, hints: false, showChips: true, topUp: false },
      store.get('pd-setup'));
    if (bots !== undefined) last.bots = bots;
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
    for (const k of ['startChips', 'sb', 'bb', 'blindsEvery', 'timer']) setup[k] = Math.floor(Number(f[k].value)) || 0;
    for (const k of ['hints', 'showChips', 'topUp']) setup[k] = f[k].checked;
    setup.sb = Math.max(1, setup.sb); setup.bb = Math.max(setup.sb, setup.bb); setup.startChips = Math.max(10, setup.startChips);
    store.set('pd-setup', setup);
    try { sessionStorage.setItem('pd-open', '1'); sessionStorage.setItem('pd-new', '1'); } catch (err) { /* private mode */ }
    location.href = 'table.html';
  };
  $('closeSetup').onclick = () => $('setupDialog').close();
  $('openTable').onclick = () => setUp();
  $('resume').onclick = () => { // for when the app was closed by mistake: same chips, same settings
    try { sessionStorage.setItem('pd-open', '1'); } catch (e) { /* private mode */ }
    location.href = 'table.html';
  };
  $('openAi').onclick = () => $('aiDialog').showModal();
  $('closeAi').onclick = () => $('aiDialog').close();
  for (const b of document.querySelectorAll('[data-ai]')) b.onclick = () => {
    $('aiDialog').close();
    if (getAccount().role === 'dealer') setUp(Number(b.dataset.ai));
    else location.href = 'play.html?solo=' + b.dataset.ai;
  };
  $('openJoin').onclick = () => { $('code').value = (store.get('pd-last') || {}).room || ''; $('joinDialog').showModal(); };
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
        $('scanNote').textContent = 'That is not a Pocket Dealer code.';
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
  $('reset').onclick = () => {
    if (!confirm('Reset your account on this device?')) return;
    // A new id too, so a table treats this as a new person. The dealer's saved table is left alone.
    for (const k of ['pd-account', 'pd-chips', 'pd-last', 'pd-id', 'pd-dealer', 'pd-solo']) try { localStorage.removeItem(k); } catch (e) { /* private mode */ }
    location.replace('index.html');
  };
  window.addEventListener('pageshow', show); // also refreshes after coming back from a table

  const account = getAccount();
  if (account && account.role === 'player' && ROOM.test(linked)) location.replace('play.html?room=' + linked);
  else show();
})();
