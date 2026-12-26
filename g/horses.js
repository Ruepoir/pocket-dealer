(function (root) {
  const C = typeof module !== 'undefined' ? require('./common.js') : root.Rules.common;
  const NAMES = ['Biscuit', 'Thunderfoot', 'Marmalade', 'Night Bus', 'Pickle', 'Comet'];
  const create = opts => Object.assign(C.state(opts), { bets: {}, order: null });
  function open(s) {
    if (s.phase !== 'done') return;
    Object.assign(s, { phase: 'bet', bets: {}, order: null, result: null });
    C.sweep(s);
  }
  function race(s) {
    const ids = Object.keys(s.bets);
    if (s.phase !== 'bet' || ids.length < 2) C.fail('At least two people need to back a horse.');
    const rand = s.opts.rand || C.random, order = NAMES.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) { const j = rand(i + 1); [order[i], order[j]] = [order[j], order[i]]; }
    if (order.includes(s.rig)) order.unshift(...order.splice(order.indexOf(s.rig), 1));
    s.rig = null;
    s.order = order;
    const first = s.order[0], pot = ids.reduce((n, id) => n + s.bets[id].amount, 0);
    const winners = ids.filter(id => s.bets[id].horse === first), backed = winners.reduce((n, id) => n + s.bets[id].amount, 0);
    const share = Object.fromEntries(winners.map(id => [id, Math.floor(pot * s.bets[id].amount / backed)]));
    if (winners.length) { // odd chips go to the biggest backer
      const top = winners.reduce((a, b) => s.bets[b].amount > s.bets[a].amount ? b : a);
      share[top] += pot - winners.reduce((n, id) => n + share[id], 0);
    }
    C.finish(s, ids.map(id => ({ id, delta: winners.length ? (share[id] || 0) - s.bets[id].amount : 0 })));
  }
  function act(s, id, msg) {
    if (id === null) {
      if (msg.type === 'rig') return void (s.rig = msg.horse === null ? null : Number(msg.horse));
      if (msg.type !== 'race') C.fail('That is not a move.');
      return race(s);
    }
    const p = C.find(s, id);
    if (!p) C.fail('You are not at this table.');
    if (msg.type === 'bet') {
      const horse = Number(msg.horse), amount = C.amountOf(msg.amount);
      if (!NAMES[horse]) C.fail('Pick a horse.');
      C.checkBet(s, p, amount);
      open(s);
      s.bets[id] = { horse, amount };
    } else if (msg.type === 'clear') { open(s); delete s.bets[id]; }
    else C.fail('That is not a move.');
  }
  const staked = (s, id) => (s.bets[id] || {}).amount || 0;
  const leave = (s, id) => { if (s.phase === 'bet') delete s.bets[id]; C.remove(s, id); return true; };
  const view = (s, id) => ({ phase: s.phase, round: s.round, players: s.players, bets: s.bets, you: id, order: s.order, result: s.result, names: NAMES });
  const api = { create, join: C.seat, leave, act, view, staked, NAMES };
  if (typeof module !== 'undefined') module.exports = api; else root.Rules.horses = api;
})(typeof window !== 'undefined' ? window : globalThis);
