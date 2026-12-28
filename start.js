/* Home screen: account, chips, joining a lobby and settings. */
(function () {
  const ROOM = /^[A-Z0-9]{6}$/;
  const pounds = pence => '£' + (pence / 100).toFixed(2);
  const PACKS = [{ id: 'pack-1', chips: 1000, pence: 100 }, { id: 'pack-5', chips: 6000, pence: 500 }, { id: 'pack-10', chips: 15000, pence: 1000 }];
  const linked = (new URLSearchParams(location.search).get('room') || '').toUpperCase(); // came from a QR link
  let stream = null, scanTimer = null;

  const gameParam = new URLSearchParams(location.search).get('g');
  const join = (room, g = 'poker') => { location.href = g === 'poker' ? 'play.html?room=' + room : 'game.html?g=' + encodeURIComponent(g) + '&room=' + room; };
  let chosen = GAMES[0]; // the game whose picture was tapped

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
    $('roleName').textContent = player ? 'Player' : 'Dealer';
    $('bank').hidden = !player;
    $('streak').hidden = !player;
    $('openTitles').hidden = !player;
    header(account);
    $('openBoard').textContent = player ? 'Leaderboard' : 'Players';
    $('openShop').hidden = !player;
    showGames(player);
    $('install').hidden = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
    showOwe(0);
    if (player) { showBalance(account); Social.pulse(); askOwe(); }
  }
  function header(account) {
    const worn = store.get('pd-wearing') || {};
    $('hello').replaceChildren(namePlate(account.name, worn.plate, worn.title));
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
      thumb.onclick = () => openGame(g, player);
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
  function openGame(g, player) {
    chosen = g;
    $('gameName').textContent = g.name;
    $('openJoin').hidden = !player || !g.multi;
    $('openAi').hidden = !player || !g.solo;
    $('openAi').textContent = g.id === 'poker' ? 'Play against AI' : 'Play on your own';
    $('openTable').hidden = player;
    $('openVs').hidden = !player || !['chess', 'battleships'].includes(g.id);
    const table = store.get('pd-table') || {};
    $('resume').hidden = player || g.id !== 'poker' || !(table.game && table.people);
    $('gameDialog').showModal();
  }
  async function showBalance(account) {
    const put = (chips, note) => {
      if (chips === null) $('balance').textContent = '—'; else Fx.count($('balance'), chips);
      $('balance').classList.toggle('none', chips === null);
      const pile = () => $('stacks').replaceChildren(...(chips === null ? [] : [chipStacks(chips, undefined, myChips('bank', chips))]));
      pile();
      $('swapChips').replaceChildren(...(chips ? [changeButton('bank', chips, pile)] : []));
      $('bankNote').textContent = note;
    };
    put(null, 'Asking the bank…');
    try {
      const me = await Bank.call('daily', { p_token: account.token });
      put(me.balance, [me.available < me.balance ? (me.balance - me.available) + ' of them are on a table' : 'In the family bank',
        me.topped && me.topped + ' are top-up chips, for betting only'].filter(Boolean).join(' · '));
      wear(me.wearing);
      header(account);
      $('streakDays').textContent = me.streak;
      $('streak').classList.toggle('cold', !me.streak);
      $('today').textContent = 'Solo winnings today ' + me.won + ' of ' + me.cap;
      const had = (store.get('pd-best') || {})[account.name] || 0, fresh = LOOKS.filter(l => l.days > had && l.days <= me.best);
      store.set('pd-best', Object.assign(store.get('pd-best') || {}, { [account.name]: me.best }));
      applyPrefs();
      const next = LOOKS.find(l => l.days > me.best);
      $('nextLook').textContent = next ? 'Reach ' + next.days + ' days in a row to unlock: ' + next.name : 'Every look is unlocked';
      const gifts = [me.bonus && '+' + me.bonus + ' for ' + me.streak + ' days in a row', me.topup && '+' + me.topup + ' weekly top-up', fresh.length && 'Unlocked: ' + fresh.map(l => l.name).join(', ') + ' (see Settings)'].filter(Boolean);
      if (gifts.length) $('gift').textContent = gifts.join(' · ');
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
      if (got.role === 'player' && ROOM.test(linked)) return join(linked, gameParam || 'poker');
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
  $('openTable').onclick = () => {
    $('gameDialog').close();
    if (chosen.id === 'poker') setUp(); else location.href = 'game.html?g=' + chosen.id;
  };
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
  let sendTo = null, sendRef = null; // one reference per send, so a retry can't pay twice
  $('sendForm').onsubmit = async e => {
    e.preventDefault();
    const amount = Math.floor(Number($('sendAmount').value)), to = sendTo;
    if (!confirm('Send ' + amount + ' chips to ' + to.name + '?')) return;
    try {
      await Bank.call('send_chips', { p_token: getAccount().token, p_to: to.id, p_amount: amount, p_ref: sendRef });
      $('sendForm').hidden = true;
      await listBoard(false);
      $('pinNote').textContent = 'Sent ' + amount + ' chips to ' + to.name;
      showBalance(getAccount());
    } catch (err) { $('pinNote').textContent = err.message; }
  };
  $('openBoard').onclick = () => {
    $('sendForm').hidden = true;
    const dealer = getAccount().role === 'dealer';
    $('boardName').textContent = dealer ? 'Players' : 'Leaderboard';
    $('manage').hidden = true;
    $('pinNote').textContent = '';
    $('boardDialog').showModal();
    listBoard(dealer);
  };
  function listBoard(dealer) {
    return fill('leaderboard', {}, 'pinNote', { id: 'boardRows', make: r => {
      const tr = cells('', r.balance), who = tr.firstChild;
      const name = namePlate(r.name, r.wearing && r.wearing.plate, r.wearing && r.wearing.title);
      who.append(el('i', 'dot' + (r.online ? ' on' : '')), name, el('div', 'muted', r.online ? 'Online' : 'Offline'), Social.looks(r.wearing || {}));
      if (!dealer && r.name !== getAccount().name) {
        const go = el('button', 'small', 'Challenge');
        go.type = 'button';
        go.onclick = () => { $('boardDialog').close(); Social.make(r, chosen.id); };
        const give = el('button', 'small', 'Send');
        give.type = 'button';
        give.onclick = () => {
          sendTo = r; sendRef = crypto.randomUUID();
          $('sendTo').textContent = 'Send chips to ' + r.name;
          $('sendAmount').value = ''; $('pinNote').textContent = '';
          $('sendForm').hidden = false;
          $('sendAmount').focus();
        };
        const td = el('td'); td.append(go, give); tr.append(td);
      }
      if (dealer) {
        if (r.suspended) tr.firstChild.append(el('div', 'muted', 'Suspended'));
        if (r.owes) tr.firstChild.append(el('div', 'muted', 'Owes ' + pounds(r.owes)));
        const b = el('button', 'small', 'Manage');
        b.type = 'button';
        b.onclick = () => {
          managed = r;
          $('managing').textContent = r.name;
          $('suspend').textContent = r.suspended ? 'Allow back in' : 'Suspend';
          $('newPin').value = ''; $('pinNote').textContent = '';
          $('settleTab').hidden = !r.owes;
          $('settleTab').textContent = 'Mark ' + pounds(r.owes || 0) + ' as paid';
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
  $('settleTab').onclick = () => {
    const owed = managed.owes, name = managed.name;
    if (confirm('Has ' + name + ' paid you ' + pounds(owed) + '?')) act('tab_paid', { p_pence: owed }, () => name + ' owes nothing now.');
  };
  $('suspend').onclick = () => {
    const on = !managed.suspended, name = managed.name;
    if (on && !confirm('Suspend ' + name + '? They are signed out and cannot play until you allow them back.')) return;
    act('suspend', { p_on: on }, () => name + (on ? ' is suspended.' : ' can play again.'));
  };
  $('pinForm').onsubmit = e => {
    e.preventDefault();
    act('reset_pin', { p_pin: $('newPin').value }, () => 'Password changed.');
  };
  $('closeBoard').onclick = () => $('boardDialog').close();
  /* ---- Titles ---- */
  $('openTitles').onclick = () => { $('titleList').replaceChildren(); $('titlesDialog').showModal(); listTitles(); };
  $('closeTitles').onclick = () => { $('titlesDialog').close(); show(); };
  async function listTitles() {
    let got;
    try { got = await Bank.call('titles', { p_token: getAccount().token }); }
    catch (e) { if (e.code === 'not_signed_in') signOut(); $('titlesNote').textContent = e.message; return; }
    $('titleList').replaceChildren(...TITLES.list.map(t => {
      const have = got.earned.includes(t.id), worn = got.worn === t.id;
      const row = el('div', 'title-row' + (have ? ' have' : '') + (worn ? ' worn' : '')), words = el('div');
      row.dataset.title = t.id;
      const at = !have && t.need > 1 ? ' (' + Math.min(got.counts[t.ladder] || 0, t.need) + ' of ' + t.need + ')' : '';
      words.append(el('strong', '', t.name), el('small', '', t.how + at));
      if (t.reward) words.append(el('small', 'gives', 'Also unlocks: ' + t.reward));
      row.append(TITLES.badge(t), words);
      if (have) {
        const use = el('button', 'small' + (worn ? '' : ' primary'), worn ? 'Take off' : 'Wear');
        use.type = 'button';
        use.onclick = async () => {
          try { await Bank.call('wear_title', { p_token: getAccount().token, p_title: worn ? null : t.id }); } catch (e) { $('titlesNote').textContent = e.message; return; }
          const now = Object.assign({}, store.get('pd-wearing'));
          if (worn) delete now.title; else now.title = t.id;
          wear(now);
          listTitles();
        };
        row.append(use);
      }
      return row;
    }));
  }

  /* ---- The shop ---- */
  $('openShop').onclick = () => { $('shopNote').textContent = 'Asking the bank…'; $('shopDialog').showModal(); listShop(); };
  $('closeShop').onclick = () => { $('shopDialog').close(); show(); };
  let tab = 'chips';
  const REWARD = { 'plate-shop': 'shop', 'chips-poker': 'poker', 'plate-bj': 'blackjack', 'ball-wheel': 'roulette', 'horse-derby': 'horses', 'chess-grand': 'chess', 'fleet-admiral': 'battleships' };
  async function shopCall(fn, args) {
    try { return await Bank.call(fn, Object.assign({ p_token: getAccount().token }, args)); }
    catch (e) { if (e.code === 'not_signed_in') signOut(); $('shopNote').textContent = e.message; return null; }
  }
  async function listShop(say = '') {
    const got = await shopCall('shop');
    if (!got) return;
    $('shopNote').textContent = say;
    $('shopChips').textContent = got.balance + ' chips to spend' + (got.topped ? ' · ' + got.topped + ' top-up chips are for betting only' : '');
    wear(Object.fromEntries([...got.items, ...got.crowns].filter(i => i.worn).map(i => [i.kind, i.id]))); // a crown look covers the rest
    if (tab === 'packs') {
      $('shopItems').replaceChildren(...PACKS.map(k => {
        const card = el('div', 'item r-uncommon'), art = el('div', 'stage-art'), go = el('button', 'small primary', 'Buy');
        art.append(chipStacks(k.chips));
        go.type = 'button';
        go.dataset.item = k.id;
        go.onclick = () => choose({ id: k.id, name: k.chips.toLocaleString('en-GB') + ' chips', pence: k.pence }, got.balance);
        card.append(art, el('strong', '', k.chips.toLocaleString('en-GB') + ' chips'), el('div', 'cost', pounds(k.pence)), go);
        return card;
      }));
      return;
    }
    /* Unobtainables: nothing on this list can be bought. */
    const earnedOnly = i => i.rarity === 'Unobtainable' || i.id.endsWith('-crown');
    const listed = tab === 'unobtainable' ? [...got.items, ...got.crowns].filter(earnedOnly) : [...got.items, ...got.crowns].filter(i => i.kind === tab);
    const streaks = tab !== 'unobtainable' ? [] : LOOKS.map(l => {
      const best = (store.get('pd-best') || {})[getAccount().name] || 0, have = l.days <= best;
      const card = el('div', 'item r-unobtainable streak'), art = el('div', 'stage-art'), act = el('button', 'small', have ? 'Choose in Settings' : 'Locked');
      card.dataset.look = l.id;
      art.append(el('div', 'look-swatch ' + l.kind + '-look ' + l.id));
      act.type = 'button'; act.disabled = !have;
      act.onclick = () => { $('shopDialog').close(); $('openPrefs').click(); };
      card.append(art, el('strong', '', l.name.replace(/ \(.*/, '')), el('div', 'rarity', 'Unobtainable'), el('div', 'cost', have ? 'Earned' : 'Keep a ' + l.days + ' day streak'), act);
      return card;
    });
    $('shopItems').replaceChildren(...streaks, ...listed.map(i => {
      const exclusive = i.id.endsWith('-exclusive'), crown = i.id.endsWith('-crown'), prize = i.rarity === 'Unobtainable';
      const locked = (crown || prize) && !i.owned;
      const how = prize ? 'Earn the ' + ((TITLES.list.find(t => t.reward && REWARD[i.id] === t.ladder && t.tier === 3) || {}).name || 'top') + ' title' : 'Only for #1 on the leaderboard';
      const row = el('div', 'item r-' + i.rarity.toLowerCase() + (i.worn ? ' worn' : '') + (exclusive ? ' exclusive' : '') + (crown ? ' crown' : ''));
      const art = el('div', 'stage-art');
      if (i.kind === 'chips') {
        const swatch = el('div', 'swatch ' + i.id);
        swatch.append(chipEl(5, i.id), chipEl(100, i.id), chipEl(25, i.id));
        art.append(swatch);
      } else if (i.kind === 'fleet') art.append(Art.node('swatch sea-swatch ' + i.id, Art.ship(i.id, 3)));
      else if (i.kind === 'horse') art.append(Art.node('swatch turf-swatch', Art.horse(0, i.id)));
      else if (i.kind === 'ball') art.append(Art.node('swatch ball-swatch', Art.ball(i.id)));
      else if (i.kind === 'chess') art.append(Art.node('swatch board-swatch', Art.piece(i.id, 'n', true) + Art.piece(i.id, 'k', false) + Art.piece(i.id, 'q', true) + Art.piece(i.id, 'p', false)));
      else art.append(el('div', 'plate ' + i.id, getAccount().name));
      const act = el('button', 'small' + (i.owned ? '' : ' primary'), i.owned ? (i.worn ? 'Take off' : 'Wear') : locked ? 'Locked' : 'Buy');
      act.disabled = locked;
      act.type = 'button';
      act.dataset.item = i.id;
      act.onclick = async () => {
        if (i.owned) { if (await shopCall('equip', { p_item: i.id, p_on: !i.worn })) listShop(); return; }
        choose(i, got.balance);
      };
      row.append(art, el('strong', '', i.name), el('div', 'rarity', exclusive ? 'Exclusive' : i.rarity),
        ...(crown || (prize && !i.owned) ? [el('div', 'cost', how)] : i.owned ? [] : [el('div', 'cost', i.price.toLocaleString('en-GB') + ' chips or ' + pounds(i.pence))]), act);
      return row;
    }));
  }
  /* ---- Choosing how to pay ---- */
  let buying = null;
  async function choose(thing, balance) {
    buying = thing;
    $('payName').textContent = thing.name;
    $('payChips').hidden = !thing.price;
    $('payChips').textContent = thing.price > balance ? 'Not enough chips (' + thing.price + ')' : 'Pay ' + thing.price + ' chips';
    $('payChips').disabled = thing.price > balance;
    $('payMoney').textContent = 'Add ' + pounds(thing.pence) + ' to my tab';
    $('payMoney').disabled = false;
    $('payNote').textContent = 'Pay it back to the dealer later.';
    thing.tabId = crypto.randomUUID(); // kept for this dialog, so pressing again after a lost reply counts once
    $('payDialog').showModal();
  }
  $('closePay').onclick = () => $('payDialog').close();
  $('payChips').onclick = async () => {
    const thing = buying;
    $('payDialog').close();
    if (await shopCall('buy', { p_item: thing.id })) listShop(thing.name + ' is yours.');
  };
  $('payMoney').onclick = async () => {
    const thing = buying;
    $('payMoney').disabled = true;
    try {
      const got = await Bank.call('tab_buy', { p_token: getAccount().token, p_ref: thing.id, p_id: thing.tabId });
      $('payDialog').close();
      showOwe(got.owe);
      await listShop(got.name + ' is yours. ' + pounds(got.pence) + ' added to your tab.');
      showBalance(getAccount());
    } catch (e) {
      if (e.code === 'not_signed_in') return signOut();
      $('payNote').textContent = e.message;
      $('payMoney').disabled = false;
    }
  };
  /* ---- The family tab ---- */
  function showOwe(pence) {
    $('owe').hidden = !pence;
    $('owe').textContent = pence ? 'You owe ' + pounds(pence) : '';
  }
  async function askOwe() {
    const account = getAccount();
    if (!account || account.role !== 'player') return;
    try { showOwe((await Bank.call('tab', { p_token: account.token })).pence); } catch (e) { /* the balance shows what is wrong */ }
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !$('home').hidden) askOwe(); });
  for (const b of document.querySelectorAll('[data-tab]')) b.onclick = () => {
    tab = b.dataset.tab;
    for (const other of document.querySelectorAll('[data-tab]')) other.setAttribute('aria-selected', String(other === b));
    $('shopDialog').scrollTop = 0;
    listShop();
  };
  $('openHistory').onclick = () => {
    $('historyDialog').showModal();
    fill('history', { p_limit: 50 }, 'historyNote', { id: 'historyRows',
      make: r => cells(new Date(r.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }), r.name, r.reason, (r.delta > 0 ? '+' : '') + r.delta) });
  };
  $('closeHistory').onclick = () => $('historyDialog').close();
  $('openVs').onclick = () => { $('gameDialog').close(); $('openBoard').click(); };
  $('closeGame').onclick = () => $('gameDialog').close();
  $('openAi').onclick = () => {
    $('gameDialog').close();
    if (chosen.id === 'poker') $('aiDialog').showModal(); else location.href = 'game.html?g=' + chosen.id;
  };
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
    if (ROOM.test(room)) join(room, chosen.id); else $('code').select();
  };

  /* Accepts our join link (or a bare code). Nothing from the QR code is ever opened as an address. */
  function roomFrom(text) {
    try {
      const q = new URL(text).searchParams, room = q.get('room'), g = q.get('g') || 'poker';
      if (room && ROOM.test(room) && GAMES.some(x => x.id === g)) return { room, g };
    } catch (e) { /* not a link */ }
    return ROOM.test(text) ? { room: text, g: chosen.id } : null;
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
        const hit = roomFrom(found.data);
        if (hit) { stopScan(); return join(hit.room, hit.g); }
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
    showLooks();
    $('prefs').showModal();
  };
  function showLooks() {
    const account = getAccount(), best = account && (store.get('pd-best') || {})[account.name] || 0;
    $('looks').hidden = !account || account.role !== 'player';
    for (const [id, kind] of [['backPick', 'back'], ['feltPick', 'felt']]) {
      $(id).replaceChildren(...[{ id: '', name: 'Classic', days: 0 }, ...LOOKS.filter(l => l.kind === kind)].map(l => {
        const o = el('option', '', l.days > best ? l.name + ': locked' : l.name);
        o.value = l.id; o.disabled = l.days > best;
        return o;
      }));
      $(id).value = getPrefs()[kind] || '';
      $(id).onchange = () => { const prefs = getPrefs(); prefs[kind] = $(id).value; store.set('pd-prefs', prefs); applyPrefs(); };
    }
  }
  for (const box of document.querySelectorAll('[data-pref]')) box.onchange = () => {
    const prefs = getPrefs(); prefs[box.dataset.pref] = box.checked; store.set('pd-prefs', prefs); applyPrefs();
  };
  $('closePrefs').onclick = () => $('prefs').close();
  $('reset').onclick = async () => { if (confirm('Sign out on this device?')) { await Social.forget(); signOut(); } };
  window.addEventListener('pageshow', show); // also refreshes after coming back from a table

  const account = getAccount();
  if (account && account.role === 'player' && ROOM.test(linked)) join(linked, gameParam || 'poker');
  else show();
})();
