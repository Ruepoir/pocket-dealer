/* Advice for one player, worked out only from what that player is allowed to know. */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined';
  const P = node ? require('./engine.js') : root.Poker, B = node ? require('./bot.js') : root.Bot;
  const RANKS = '23456789TJQKA';
  const word = (r, many) => ({ T: 'ten', J: 'jack', Q: 'queen', K: 'king', A: 'ace' }[r] || r) + (many ? 's' : '');

  function describe(hole, board) {
    const [a, b] = hole.map(c => c[0]);
    if (!board.length) {
      if (a === b) return 'you were dealt a pair of ' + word(a, true);
      const high = [a, b].filter(r => RANKS.indexOf(r) >= 8).length;
      const bits = [high === 2 ? 'two high cards' : high ? 'one high card' : 'no high cards'];
      if (hole[0][1] === hole[1][1]) bits.push('both the same suit');
      if (Math.abs(RANKS.indexOf(a) - RANKS.indexOf(b)) === 1) bits.push('next to each other');
      return 'you have ' + bits.join(', ');
    }
    const score = P.evaluate(hole.concat(board)), name = P.handName(score).toLowerCase();
    const draws = [];
    if (board.length < 5) {
      if ('shdc'.split('').some(s => hole.some(c => c[1] === s) && hole.concat(board).filter(c => c[1] === s).length === 4)) draws.push('one card off a flush');
      const vals = new Set(hole.concat(board).map(c => RANKS.indexOf(c[0]) + 2));
      if (vals.has(14)) vals.add(1);
      if (score[0] < 4 && [...Array(10)].some((_, i) => [0, 1, 2, 3, 4].filter(k => vals.has(i + 1 + k)).length === 4)) draws.push('one card off a straight');
    }
    let what = score[0] === 0 ? 'you only have a high card' : 'you have ' + (/^(pair|flush|straight|full)/.test(name) ? 'a ' : '') + name;
    if (score[0] === 1) {
      const r = RANKS[score[1] - 2];
      if (!hole.some(c => c[0] === r)) what = 'the only pair is on the table, so everyone has it';
      else what = 'you have a pair of ' + word(r, true);
    }
    return what + (draws.length ? ', and you are ' + draws.join(' and ') : '');
  }

  const nice = n => n < 50 ? Math.round(n / 5) * 5 : Math.round(n / 10) * 10;

  /* view = what this player's device receives. Returns { strength, reason, suggestion }. */
  function hint(view, rnd) {
    const o = view.you.options;
    if (!o) return null;
    const me = view.players.find(p => p.seat === view.you.seat);
    const rivals = view.players.filter(p => p.inHand && !p.folded && p.seat !== me.seat);
    const eq = B.equity(view.you.cards, view.board, rivals.length, 800, rnd);
    const power = eq * (rivals.length + 1); // 1 is an average hand
    const strength = power > 1.5 ? 'strong' : power > 0.95 ? 'fair' : 'weak';
    const average = rivals.reduce((s, p) => s + p.chips + p.bet, 0) / (rivals.length || 1);
    const stack = me.chips + me.bet;
    const chips = stack > average * 1.15 ? 'ahead' : stack < average * 0.85 ? 'behind' : 'level';
    const size = share => Math.max(o.minTo, Math.min(o.maxTo, me.bet + Math.max(o.toCall, nice(me.chips * share))));
    const bet = share => {
      const to = size(share), put = to - me.bet;
      return (put >= me.chips ? 'go all in with ' : (view.currentBet ? 'raise, putting in ' : 'bet ')) + put + ' of your ' + me.chips + ' chips';
    };
    const price = o.toCall / (view.pot + o.toCall);
    let suggestion;
    if (strength === 'strong') suggestion = o.canRaise ? bet(power > 2.2 ? 0.25 : 0.12) + '.' : o.canCheck ? 'check.' : 'call.';
    else if (o.canCheck) suggestion = 'check. It costs nothing to see more.';
    else if (strength === 'fair' && (eq > price || chips === 'ahead' || o.toCall <= me.chips * 0.03) && o.toCall < me.chips * 0.35)
      suggestion = chips === 'ahead' ? 'you’re ahead on chips, so call ' + o.toCall + ' and let it play out.' : 'call ' + o.toCall + ', but don’t raise.';
    else if (eq > price + 0.05 && o.toCall <= me.chips * 0.05) suggestion = 'call ' + o.toCall + ' as it is cheap, and play carefully.';
    else suggestion = (chips === 'behind' ? 'you’re behind on chips, so ' : '') + 'fold. Play it carefully if you stay in.';
    return { strength, reason: describe(view.you.cards, view.board),
      suggestion: suggestion[0].toUpperCase() + suggestion.slice(1) };
  }

  const api = { hint, describe };
  if (node) module.exports = api; else root.Hints = api;
})(typeof window !== 'undefined' ? window : globalThis);
