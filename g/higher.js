/* One player against the deck. Each round is one card and one guess. */
(function (root) {
  const C = typeof module !== 'undefined' ? require('./common.js') : root.Rules.common;
  const value = c => '23456789TJQKA'.indexOf(c[0]) + 2;
  const winners = (card, dir) => 4 * (dir === 'higher' ? 14 - value(card) : value(card) - 2);
  const create = opts => Object.assign(C.state(opts), { bet: 0, card: null, next: null, deck: [] });
  const staked = s => s.phase === 'bet' ? 0 : s.bet;
  function act(s, id, msg) {
    const p = C.find(s, id);
    if (!p) C.fail('You are not playing.');
    if (msg.type === 'deal') {
      if (s.phase === 'play') C.fail('Guess first.');
      const n = C.amountOf(msg.amount);
      C.checkBet(s, p, n);
      s.deck = s.opts.deck ? s.opts.deck.slice() : C.shuffled(s.opts.rand);
      Object.assign(s, { bet: n, card: s.deck.shift(), next: null, result: null, phase: 'play' });
    } else if (msg.type === 'guess') {
      if (s.phase !== 'play' || !['higher', 'lower'].includes(msg.dir)) C.fail('That is not a move.');
      const w = winners(s.card, msg.dir);
      if (!w) C.fail('There is nothing ' + msg.dir + ' than that.');
      s.next = s.deck.shift();
      const right = msg.dir === 'higher' ? value(s.next) > value(s.card) : value(s.next) < value(s.card);
      C.finish(s, [{ id, delta: (right ? Math.floor(s.bet * 51 / w) : 0) - s.bet }]);
    } else C.fail('That is not a move.');
  }
  const view = (s, id) => ({ phase: s.phase, round: s.round, players: s.players, max: s.opts.max, you: id, bet: s.bet,
    card: s.card, next: s.next, result: s.result,
    back: s.phase === 'play' ? { higher: winners(s.card, 'higher') && Math.floor(s.bet * 51 / winners(s.card, 'higher')),
      lower: winners(s.card, 'lower') && Math.floor(s.bet * 51 / winners(s.card, 'lower')) } : null });
  const leave = (s, id) => { C.remove(s, id); return true; };
  const api = { create, join: C.seat, leave, act, view, staked };
  if (typeof module !== 'undefined') module.exports = api; else root.Rules.higher = api;
})(typeof window !== 'undefined' ? window : globalThis);
