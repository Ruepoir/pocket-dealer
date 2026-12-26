(function (root) {
  const C = typeof module !== 'undefined' ? require('./common.js') : root.Rules.common;
  const RANK = c => c[0] === 'A' ? 11 : 'TJQK'.includes(c[0]) ? 10 : Number(c[0]);
  function total(cards) {
    let sum = 0, aces = 0;
    for (const c of cards) { sum += RANK(c); if (c[0] === 'A') aces++; }
    while (sum > 21 && aces) { sum -= 10; aces--; }
    return sum;
  }
  const natural = h => !h.split && h.cards.length === 2 && total(h.cards) === 21;
  const create = opts => Object.assign(C.state(opts), { bets: {}, hands: [], dealer: [], turn: null, deck: [] });
  const staked = (s, id) => s.phase === 'bet' ? s.bets[id] || 0 : s.hands.filter(h => h.id === id).reduce((n, h) => n + h.bet, 0);
  const draw = s => s.deck.shift();
  function open(s) { // a new round starts with the first bet after the last one
    if (s.phase !== 'done') return;
    Object.assign(s, { phase: 'bet', bets: {}, hands: [], dealer: [], turn: null, result: null });
    C.sweep(s);
  }
  function deal(s) {
    if (s.phase !== 'bet') C.fail('Place your bets first.');
    const playing = s.players.filter(p => s.bets[p.id] && !p.leaving);
    if (s.opts.min > 1 && s.players.length < s.opts.min) C.fail('Two or more people need to be at this table.');
    if (!playing.length) C.fail('Nobody has bet yet.');
    s.deck = s.opts.deck ? s.opts.deck.slice() : C.shuffled(s.opts.rand);
    s.hands = playing.map(p => ({ id: p.id, bet: s.bets[p.id], cards: [], done: false, split: false }));
    s.dealer = [];
    if (s.rig) rigDeck(s);
    for (let i = 0; i < 2; i++) { for (const h of s.hands) h.cards.push(draw(s)); s.dealer.push(draw(s)); }
    s.phase = 'play';
    for (const h of s.hands) h.done = natural(h);
    if (total(s.dealer) === 21) for (const h of s.hands) h.done = true;
    next(s);
  }
  /* Puts an ace and a king where the chosen player's two cards will come from. */
  function rigDeck(s) {
    const n = s.hands.length, k = s.hands.findIndex(h => h.id === s.rig), d = s.deck;
    s.rig = null;
    if (k < 0) return;
    const place = (at, ranks, keep) => {
      const from = d.findIndex((c, i) => ranks.includes(c[0]) && !keep.includes(i));
      [d[at], d[from]] = [d[from], d[at]];
    };
    place(k, 'A', []);
    place(n + 1 + k, 'K', [k]);
    // The dealer must not tie it by chance.
    if (total([d[n], d[2 * n + 1]]) === 21) place(n, '9', [k, n + 1 + k, 2 * n + 1]);
  }
  function next(s) {
    const i = s.hands.findIndex(h => !h.done);
    if (i >= 0) return void (s.turn = { hand: i, id: s.hands[i].id });
    s.turn = null;
    const live = s.hands.some(h => total(h.cards) <= 21 && !natural(h));
    if (live) while (total(s.dealer) < 17) s.dealer.push(draw(s));
    const theirs = total(s.dealer), theirNatural = s.dealer.length === 2 && theirs === 21;
    const won = {};
    for (const h of s.hands) {
      const mine = total(h.cards);
      let d;
      if (mine > 21) d = -h.bet;
      else if (natural(h)) d = theirNatural ? 0 : Math.floor(h.bet * 1.5);
      else if (theirNatural) d = -h.bet;
      else d = theirs > 21 || mine > theirs ? h.bet : mine < theirs ? -h.bet : 0;
      h.won = d;
      won[h.id] = (won[h.id] || 0) + d;
    }
    C.finish(s, Object.entries(won).map(([id, delta]) => ({ id, delta })));
  }
  function play(s, id, type) {
    if (!s.turn || s.turn.id !== id) C.fail('It is not your turn.');
    const h = s.hands[s.turn.hand], p = C.find(s, id);
    if (type === 'stand') h.done = true;
    else if (type === 'hit') { h.cards.push(draw(s)); h.done = total(h.cards) >= 21; }
    else if (type === 'double') {
      if (h.cards.length !== 2) C.fail('You can only double your first two cards.');
      C.checkBet({ opts: { max: 1e9 } }, p, staked(s, id) + h.bet);
      h.bet *= 2; h.cards.push(draw(s)); h.done = true;
    } else if (type === 'split') {
      if (!canSplit(s, h)) C.fail('Those cards cannot be split.');
      C.checkBet({ opts: { max: 1e9 } }, p, staked(s, id) + h.bet);
      const other = { id, bet: h.bet, cards: [h.cards.pop()], done: false, split: true };
      h.split = true;
      s.hands.splice(s.turn.hand + 1, 0, other);
      for (const x of [h, other]) { x.cards.push(draw(s)); x.done = x.cards[0][0] === 'A' || total(x.cards) === 21; }
    } else C.fail('That is not a move.');
    next(s);
  }
  const canSplit = (s, h) => h.cards.length === 2 && h.cards[0][0] === h.cards[1][0] && !s.hands.some(x => x.id === h.id && x.split);
  function act(s, id, msg) {
    if (id === null) {
      if (msg.type === 'deal') { open(s); return deal(s); }
      if (msg.type === 'rig') return void (s.rig = msg.id);
      if (msg.type === 'skip' && s.turn) return play(s, s.turn.id, 'stand');
      return C.fail('That is not a move.');
    }
    const p = C.find(s, id);
    if (!p) C.fail('You are not at this table.');
    if (msg.type === 'bet') {
      if (s.phase === 'play') C.fail('Wait for this round to end.');
      const n = C.amountOf(msg.amount);
      C.checkBet(s, p, n);
      open(s);
      s.bets[id] = n;
    } else if (msg.type === 'clear' && s.phase === 'bet') delete s.bets[id];
    else if (msg.type === 'deal' && s.opts.solo) { open(s); deal(s); }
    else play(s, id, msg.type);
  }
  function leave(s, id) {
    if (s.phase === 'play' && s.hands.some(h => h.id === id)) {
      const p = C.find(s, id);
      if (p) p.leaving = true;
      for (const h of s.hands) if (h.id === id) h.done = true;
      next(s);
      return false;
    }
    delete s.bets[id];
    C.remove(s, id);
    return true;
  }
  function view(s, id) {
    const hidden = s.phase === 'play';
    const p = C.find(s, id), h = s.turn && s.turn.id === id ? s.hands[s.turn.hand] : null;
    const room = p ? p.chips - staked(s, id) : 0;
    return { phase: s.phase, round: s.round, players: s.players, bets: s.bets, max: s.opts.max, you: id, result: s.result,
      dealer: hidden ? [s.dealer[0], null] : s.dealer, dealerTotal: hidden ? total([s.dealer[0]]) : total(s.dealer),
      hands: s.hands.map(x => Object.assign({ total: total(x.cards) }, x)), turn: s.turn,
      can: h ? { double: h.cards.length === 2 && room >= h.bet, split: canSplit(s, h) && room >= h.bet } : null };
  }
  const api = { create, join: C.seat, leave, act, view, staked, total };
  if (typeof module !== 'undefined') module.exports = api; else root.Rules.blackjack = api;
})(typeof window !== 'undefined' ? window : globalThis);
