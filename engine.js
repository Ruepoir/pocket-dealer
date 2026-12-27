/* Pocket Dealer: Texas Hold'em rules. No DOM, no network. */
(function (root) {
  'use strict';
  const RANKS = '23456789TJQKA', SUITS = 'shdc', MAX_PLAYERS = 8;

  function randomInt(n) {
    const c = root.crypto || require('crypto').webcrypto, a = new Uint32Array(1);
    const limit = Math.floor(0x100000000 / n) * n;
    do c.getRandomValues(a); while (a[0] >= limit);
    return a[0] % n;
  }
  function newDeck() {
    const d = [];
    for (const r of RANKS) for (const s of SUITS) d.push(r + s);
    for (let i = d.length - 1; i > 0; i--) { const j = randomInt(i + 1); [d[i], d[j]] = [d[j], d[i]]; }
    return d;
  }

  const NAMES = ['High card', 'Pair', 'Two pair', 'Three of a kind', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush'];
  function straightHigh(vals) {
    const set = new Set(vals);
    if (set.has(14)) set.add(1);
    for (let h = 14; h >= 5; h--) if ([0, 1, 2, 3, 4].every(k => set.has(h - k))) return h;
    return 0;
  }
  /* Best hand from 5 to 7 cards, as [category, tiebreakers...]. */
  function evaluate(cards) {
    const vals = cards.map(c => RANKS.indexOf(c[0]) + 2).sort((a, b) => b - a);
    let flush = null;
    for (const s of SUITS) {
      const f = cards.filter(c => c[1] === s).map(c => RANKS.indexOf(c[0]) + 2).sort((a, b) => b - a);
      if (f.length >= 5) flush = f;
    }
    if (flush && straightHigh(flush)) return [8, straightHigh(flush)];
    const count = {};
    vals.forEach(v => count[v] = (count[v] || 0) + 1);
    const groups = Object.keys(count).map(Number).sort((a, b) => count[b] - count[a] || b - a);
    const [a, b] = groups;
    const kick = (used, n) => vals.filter(v => !used.includes(v)).slice(0, n);
    if (count[a] === 4) return [7, a, ...kick([a], 1)];
    if (count[a] === 3 && count[b] >= 2) return [6, a, b];
    if (flush) return [5, ...flush.slice(0, 5)];
    if (straightHigh(vals)) return [4, straightHigh(vals)];
    if (count[a] === 3) return [3, a, ...kick([a], 2)];
    if (count[a] === 2 && count[b] === 2) return [2, a, b, ...kick([a, b], 1)];
    if (count[a] === 2) return [1, a, ...kick([a], 3)];
    return [0, ...vals.slice(0, 5)];
  }
  function compare(x, y) {
    for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
    return 0;
  }
  const handName = s => (s[0] === 8 && s[1] === 14) ? 'Royal flush' : NAMES[s[0]];

  function createGame(settings) {
    return {
      settings: Object.assign({ startChips: 1000, sb: 5, bb: 10, hints: false, showChips: true, timer: 0, blindsEvery: 0, topUp: false }, settings),
      players: [], phase: 'lobby', board: [], deck: [], dealerSeat: -1, turnSeat: null,
      currentBet: 0, minRaise: 0, results: null, handNo: 0, nextSeat: 0, bank: {}, past: {}, lobby: Date.now().toString(36) + randomInt(1e6),
    };
  }
  const bySeat = (g, seat) => g.players.find(p => p.seat === seat);
  const betting = g => ['preflop', 'flop', 'turn', 'river'].includes(g.phase);
  const live = g => g.players.filter(p => p.inHand && !p.folded);
  const actionable = g => live(g).filter(p => !p.allIn);

  const nameKey = name => 'n:' + name.toLowerCase();
  /* Chips belong to the username. isConnected(id) says whether a seated player's device is still there. */
  function addPlayer(g, id, name, isConnected) {
    const existing = g.players.find(p => p.id === id);
    if (existing) { existing.leaving = false; return existing; }
    name = String(name || '').trim().slice(0, 16) || 'Player ' + (g.nextSeat + 1);
    const same = g.players.find(p => nameKey(p.name) === nameKey(name));
    if (same) {
      // Same person on another device or app: hand over the seat, but never from someone still connected.
      if (isConnected && isConnected(same.id)) throw new Error('That name is already at the table');
      same.id = id; same.leaving = false;
      return same;
    }
    if (g.players.length >= MAX_PLAYERS) throw new Error('The table is full');
    const record = g.bank[nameKey(name)] || (g.bank[nameKey(name)] =
      { name, chips: g.settings.startChips, boughtIn: g.settings.startChips, hands: 0, wins: 0 });
    const p = { id, seat: g.nextSeat++, name: record.name, chips: record.chips, bet: 0, total: 0, cards: [],
      inHand: false, folded: false, allIn: false, actedAt: null, last: '', leaving: false };
    g.players.push(p);
    // Someone back from an earlier lobby: the dealer chooses whether they carry their old stack over.
    const before = (g.past || {})[nameKey(name)];
    if (before && !id.startsWith('bot:') && !record.hands && !record.asked && before.chips > 0 && before.chips !== record.chips)
      record.offer = before.chips;
    return p;
  }
  /* Every lobby starts level. What people finished earlier ones with is kept, to offer back and for all-time scores. */
  function newLobby(old, settings) {
    const g = createGame(Object.assign({}, old.settings, settings));
    g.past = Object.assign({}, old.past);
    for (const [key, r] of Object.entries(old.bank)) {
      if (key.endsWith(' (ai)')) continue; // computer players are new every time
      if (!r.hands && r.chips === r.boughtIn && !r.carried) continue; // never did anything: keep what we knew
      const was = g.past[key] || { net: 0, hands: 0, wins: 0 };
      g.past[key] = { name: r.name, chips: r.chips, net: was.net + r.chips - r.boughtIn, hands: was.hands + r.hands, wins: was.wins + r.wins };
    }
    return g;
  }
  function carryOn(g, seat, yes) {
    const p = bySeat(g, seat);
    if (!p) return;
    const record = g.bank[nameKey(p.name)];
    if (yes && record.offer && !(betting(g) && p.inHand)) {
      p.chips = record.chips = record.boughtIn = record.offer;
      record.carried = true;
    }
    delete record.offer;
    record.asked = true;
  }
  const remember = (g, p) => { g.bank[nameKey(p.name)].chips = p.chips; };
  /* A new starting amount applies to everyone who has not finished a hand yet. */
  function setStartChips(g, amount) {
    g.settings.startChips = amount;
    if (betting(g)) return;
    for (const r of Object.values(g.bank)) if (!r.hands && !r.carried) r.chips = r.boughtIn = amount;
    for (const p of g.players) p.chips = g.bank[nameKey(p.name)].chips;
  }
  const scores = g => Object.values(g.bank).map(r => ({ name: r.name, chips: r.chips, net: r.chips - r.boughtIn, hands: r.hands, wins: r.wins,
    allTime: r.chips - r.boughtIn + (((g.past || {})[nameKey(r.name)] || {}).net || 0) }))
    .sort((a, b) => b.net - a.net || b.chips - a.chips);
  /* Removes now if between hands; otherwise folds and removes after the hand. */
  function removePlayer(g, seat) {
    const p = bySeat(g, seat);
    if (!p) return;
    if (betting(g) && p.inHand) { p.leaving = true; forceFold(g, seat); }
    else g.players = g.players.filter(x => x !== p);
  }
  function addChips(g, seat, amount) {
    const p = bySeat(g, seat);
    amount = Math.floor(amount);
    if (!p || !(amount > 0)) return false;
    const record = g.bank[nameKey(p.name)];
    record.pending = (record.pending || 0) + amount;
    if (!(betting(g) && p.inHand)) payPending(g);
    return true;
  }
  /* Handed over between hands, so a gift never changes a bet that is being made. */
  function payPending(g) {
    for (const [key, record] of Object.entries(g.bank)) {
      const p = g.players.find(x => nameKey(x.name) === key);
      if (record.fine && !(p && betting(g) && p.inHand)) {
        const n = Math.min(record.fine, p ? p.chips : record.chips);
        if (p) p.chips -= n;
        record.chips -= n; record.fine = 0;
      }
      if (!record.pending) continue;
      if (p) p.chips += record.pending;
      record.chips += record.pending; record.boughtIn += record.pending; record.pending = 0;
    }
  }

  /* A penalty counts against the player's score. Like a gift, it waits until their hand is over. */
  function takeChips(g, seat, amount) {
    const p = bySeat(g, seat);
    amount = Math.floor(amount);
    if (!p || !(amount > 0)) return false;
    const record = g.bank[nameKey(p.name)];
    record.fine = (record.fine || 0) + amount;
    if (!(betting(g) && p.inHand)) payPending(g);
    return true;
  }
  /* Sets what a player has in front of them, from the bank. Never while their hand is running. */
  function buyIn(g, seat, stack) {
    const p = bySeat(g, seat);
    if (!p) return;
    if (betting(g) && p.inHand) throw new Error('Not during a hand');
    const record = g.bank[nameKey(p.name)];
    record.boughtIn += stack - record.chips;
    p.chips = record.chips = stack;
  }
  const canPlay = p => p.chips > 0 && !p.sitOut && !p.skip;
  /* Sitting out lasts until the dealer says otherwise; missing hands counts itself down. */
  function sitOut(g, seat, on) { const p = bySeat(g, seat); if (p) { p.sitOut = on; if (!on) p.skip = 0; } }
  function missHands(g, seat, count) { const p = bySeat(g, seat); if (p) p.skip = count; }
  /* The button moves to this player on the next deal (or the next one along if they are not playing). */
  function buttonTo(g, seat) { if (bySeat(g, seat)) g.dealerSeat = seat - 0.5; }

  /* First player after `seat`, going round the table, who passes `test`. */
  function nextAfter(g, seat, test) {
    const order = g.players.slice().sort((a, b) => a.seat - b.seat);
    const rotated = order.filter(p => p.seat > seat).concat(order.filter(p => p.seat <= seat));
    return rotated.find(test) || null;
  }
  function put(p, amount) {
    const n = Math.min(amount, p.chips);
    p.chips -= n; p.bet += n; p.total += n;
    if (p.chips === 0) p.allIn = true;
    return n;
  }

  /* The dealer's secret: hole cards, flop, turn and river that make this seat the winner. They have
     three of a kind or better by the flop, using their own cards. Decks are shuffled until one fits, so
     the hand differs every time. */
  function riggedDeck(g, seat) {
    const dealt = p => !p.leaving && (canPlay(p) || (g.settings.topUp && p.chips < g.settings.bb && !p.sitOut && !p.skip));
    const playing = g.players.filter(dealt), n = playing.length, k = playing.findIndex(p => p.seat === seat);
    let deck = newDeck();
    if (k < 0 || n < 2) return deck;
    for (let tries = 0; tries < 20000; tries++, deck = newDeck()) {
      const card = at => deck[deck.length - 1 - at]; // cards are dealt from the end
      const hole = i => [card(i), card(n + i)];
      // The deal is two rounds, then a burn before the flop, the turn and the river.
      const flop = [1, 2, 3].map(i => card(2 * n + i)), board = flop.concat(card(2 * n + 5), card(2 * n + 7));
      const mine = hole(k), early = evaluate(mine.concat(flop));
      const uses = mine[0][0] === mine[1][0] || flop.some(c => c[0] === mine[0][0] || c[0] === mine[1][0]);
      if (early[0] < 3 || !uses) continue;
      const best = evaluate(mine.concat(board));
      if (playing.every((p, i) => i === k || compare(evaluate(hole(i).concat(board)), best) < 0)) break;
    }
    return deck;
  }

  function startHand(g, deck) {
    if (betting(g)) throw new Error('A hand is already running');
    g.players = g.players.filter(p => !p.leaving);
    g.deltas = [];
    if (g.settings.topUp) for (const p of g.players) if (p.chips < g.settings.bb) addChips(g, p.seat, g.settings.startChips);
    const playing = g.players.filter(canPlay);
    if (playing.length < 2) throw new Error('Need at least 2 players with chips');
    for (const p of g.players) {
      Object.assign(p, { bet: 0, total: 0, cards: [], folded: false, allIn: false, actedAt: null, last: '' });
      p.inHand = canPlay(p);
      p.start = p.chips;
    }
    for (const p of g.players) if (p.skip) p.skip--;
    const inHand = p => p.inHand;
    const every = g.settings.blindsEvery;
    if (every && g.handNo && g.handNo % every === 0) { g.settings.sb *= 2; g.settings.bb *= 2; }
    g.deck = deck ? deck.slice() : newDeck();
    g.board = []; g.results = null; g.handNo++; g.phase = 'preflop';
    g.dealerSeat = nextAfter(g, g.dealerSeat, inHand).seat;
    const heads = playing.length === 2;
    const sb = heads ? bySeat(g, g.dealerSeat) : nextAfter(g, g.dealerSeat, inHand);
    const bb = nextAfter(g, sb.seat, inHand);
    put(sb, g.settings.sb); sb.last = 'Small blind';
    put(bb, g.settings.bb); bb.last = 'Big blind';
    for (let i = 0; i < 2; i++) for (const p of playing) p.cards.push(g.deck.pop());
    g.currentBet = g.settings.bb; g.minRaise = g.settings.bb;
    moveOn(g, bb.seat);
  }

  function options(g, seat) {
    const p = bySeat(g, seat);
    if (!p || !betting(g) || g.turnSeat !== seat) return null;
    const toCall = Math.min(g.currentBet - p.bet, p.chips);
    const max = g.settings.maxBet ? Math.min(p.bet + p.chips, g.settings.maxBet) : p.bet + p.chips;
    const reopened = p.actedAt === null || g.currentBet - p.actedAt >= g.minRaise;
    const canRaise = reopened && max > g.currentBet && actionable(g).length > 1;
    return { toCall, canCheck: toCall === 0, canRaise,
      minTo: Math.min(g.currentBet + g.minRaise, max), maxTo: max };
  }

  /* type: fold | check | call | raise (amount = total bet for this round) */
  function act(g, seat, type, amount) {
    const o = options(g, seat);
    if (!o) throw new Error('Not your turn');
    const p = bySeat(g, seat);
    if (type === 'fold') { p.folded = true; p.last = 'Fold'; }
    else if (type === 'check') { if (!o.canCheck) throw new Error('You cannot check'); p.last = 'Check'; }
    else if (type === 'call') { if (o.canCheck) p.last = 'Check'; else { put(p, o.toCall); p.last = p.allIn ? 'All in' : 'Call'; } }
    else if (type === 'raise') {
      if (!o.canRaise || !Number.isInteger(amount) || amount > o.maxTo || amount < o.minTo || amount <= g.currentBet)
        throw new Error('That raise is not allowed');
      const size = amount - g.currentBet;
      const opening = g.currentBet === 0;
      if (size >= g.minRaise) g.minRaise = size;
      put(p, amount - p.bet);
      g.currentBet = amount;
      p.last = p.allIn ? 'All in' : (opening ? 'Bet' : 'Raise');
    } else throw new Error('Unknown action');
    p.actedAt = g.currentBet;
    moveOn(g, seat);
  }

  /* Used for players who leave or lose connection. */
  function forceFold(g, seat) {
    const p = bySeat(g, seat);
    if (!p || !betting(g) || !p.inHand || p.folded) return;
    p.folded = true; p.last = 'Fold';
    if (g.turnSeat === seat || live(g).length === 1) moveOn(g, seat);
    else if (roundDone(g)) endRound(g);
  }

  const needsToAct = (g, p) => p.inHand && !p.folded && !p.allIn && (p.actedAt === null || p.bet < g.currentBet);
  function roundDone(g) {
    const a = actionable(g);
    if (a.length === 1 && live(g).every(q => q === a[0] || q.bet <= a[0].bet)) return true;
    return !a.some(p => needsToAct(g, p));
  }
  function moveOn(g, fromSeat) {
    if (live(g).length === 1) return finish(g);
    if (roundDone(g)) return endRound(g);
    g.turnSeat = nextAfter(g, fromSeat, p => needsToAct(g, p)).seat;
  }
  function endRound(g) {
    while (g.phase !== 'river') {
      for (const p of g.players) { p.bet = 0; p.actedAt = null; if (!p.folded && !p.allIn) p.last = ''; }
      g.currentBet = 0; g.minRaise = g.settings.bb;
      g.deck.pop(); // burn
      const n = g.phase === 'preflop' ? 3 : 1;
      for (let i = 0; i < n; i++) g.board.push(g.deck.pop());
      g.phase = { preflop: 'flop', flop: 'turn', turn: 'river' }[g.phase];
      if (actionable(g).length > 1) {
        g.turnSeat = nextAfter(g, g.dealerSeat, p => needsToAct(g, p)).seat;
        return;
      }
    }
    finish(g);
  }

  function buildPots(g) {
    const contenders = live(g);
    const levels = [...new Set(contenders.map(p => p.total))].sort((a, b) => a - b);
    let prev = 0;
    const pots = levels.map(level => {
      const amount = g.players.reduce((s, p) => s + Math.max(0, Math.min(p.total, level) - prev), 0);
      prev = level;
      return { amount, eligible: contenders.filter(p => p.total >= level) };
    }).filter(p => p.amount > 0);
    const extra = g.players.reduce((s, p) => s + Math.max(0, p.total - prev), 0);
    if (extra && pots.length) pots[pots.length - 1].amount += extra;
    else if (extra) pots.push({ amount: extra, eligible: contenders });
    return pots;
  }
  function finish(g) {
    const showdown = live(g).length > 1;
    const scores = new Map();
    if (showdown) live(g).forEach(p => scores.set(p, evaluate(p.cards.concat(g.board))));
    const won = new Map();
    for (const pot of buildPots(g)) {
      let winners = pot.eligible;
      if (showdown) {
        const best = pot.eligible.map(p => scores.get(p)).sort(compare).pop();
        winners = pot.eligible.filter(p => compare(scores.get(p), best) === 0);
      }
      const order = [];
      let from = g.dealerSeat;
      while (order.length < winners.length) { const w = nextAfter(g, from, p => winners.includes(p)); order.push(w); from = w.seat; }
      const share = Math.floor(pot.amount / winners.length);
      let odd = pot.amount - share * winners.length;
      for (const w of order) {
        const n = share + (odd-- > 0 ? 1 : 0);
        w.chips += n;
        // A pot only one person could win is their own uncalled bet coming back.
        if (!(showdown && pot.eligible.length === 1 && w.total >= pot.amount)) won.set(w, (won.get(w) || 0) + n);
      }
    }
    g.results = [...won].map(([p, amount]) => ({ seat: p.seat, name: p.name, amount,
      hand: showdown ? handName(scores.get(p)) : null }));
    g.phase = 'showdown'; g.turnSeat = null; g.currentBet = 0;
    for (const p of g.players) {
      p.bet = 0;
      remember(g, p);
      if (!p.inHand) continue;
      const record = g.bank[nameKey(p.name)];
      record.hands++;
      delete record.offer; // too late to swap stacks once they have played
      if (g.results.some(r => r.seat === p.seat)) record.wins++;
    }
    g.deltas = g.players.filter(p => p.inHand).map(p => ({ id: p.id, seat: p.seat, delta: p.chips - p.start }));
    payPending(g);
    g.players = g.players.filter(p => !p.leaving);
  }

  /* What one screen may see. seat = null for the table. Never includes ids or the deck. */
  function view(g, seat) {
    const reveal = g.phase === 'showdown' && live(g).length > 1;
    const total = betting(g) ? g.players.reduce((s, p) => s + p.total, 0) : 0;
    const me = seat === null ? null : bySeat(g, seat);
    return {
      phase: g.phase, board: g.board.slice(), pot: total, currentBet: g.currentBet, turnSeat: g.turnSeat,
      dealerSeat: g.dealerSeat, results: g.results, handNo: g.handNo, lobby: g.lobby || '',
      // The dealer can allow or block hints for one player, over the table's own setting.
      settings: me && typeof me.hints === 'boolean' ? Object.assign({}, g.settings, { hints: me.hints }) : g.settings,
      players: g.players.map(p => ({ seat: p.seat, name: p.name, chips: p.chips, pending: g.bank[nameKey(p.name)].pending || 0, offer: seat === null ? g.bank[nameKey(p.name)].offer || 0 : 0, bet: p.bet, total: p.total, last: p.last,
        inHand: p.inHand, folded: p.folded, allIn: p.allIn, sitOut: !!p.sitOut, skip: p.skip || 0,
        cards: reveal && p.inHand && !p.folded ? p.cards.slice() : null })),
      you: me ? { seat: me.seat, cards: me.cards.slice(), options: options(g, seat),
        hand: me.cards.length && g.board.length >= 3 ? handName(evaluate(me.cards.concat(g.board))) : null } : null,
    };
  }

  const api = { MAX_PLAYERS, newDeck, evaluate, compare, handName, createGame, addPlayer, removePlayer, addChips,
    setStartChips, riggedDeck, newLobby, carryOn, takeChips, buyIn, canPlay, sitOut, missHands, buttonTo, scores, startHand, act, options, forceFold, view, betting };
  if (typeof module !== 'undefined') module.exports = api; else root.Poker = api;
})(typeof window !== 'undefined' ? window : globalThis);
