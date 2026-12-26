(function (root) {
  const C = typeof module !== 'undefined' ? require('./common.js') : root.Rules.common;
  const REDS = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36];
  const colour = n => n === 0 ? 'green' : REDS.includes(n) ? 'red' : 'black';
  /* How many times the stake comes back, stake included. */
  function pays(on, n) {
    if (on[0] === 'n') return Number(on.slice(1)) === n ? 36 : 0;
    if (n === 0) return 0;
    if (on[0] === 'd') return Math.ceil(n / 12) === Number(on[1]) ? 3 : 0;
    if (on[0] === 'c') return (n - 1) % 3 + 1 === Number(on[1]) ? 3 : 0;
    const hit = { red: colour(n) === 'red', black: colour(n) === 'black', odd: n % 2 === 1, even: n % 2 === 0, low: n <= 18, high: n > 18 }[on];
    return hit ? 2 : 0;
  }
  const VALID = /^(n([0-9]|[12][0-9]|3[0-6])|[cd][123]|red|black|odd|even|low|high)$/;
  const create = opts => Object.assign(C.state(opts), { bets: {}, number: null, history: [] });
  const staked = (s, id) => Object.values(s.bets[id] || {}).reduce((a, b) => a + b, 0);
  function open(s) {
    if (s.phase !== 'done') return;
    Object.assign(s, { phase: 'bet', bets: {}, number: null, result: null });
    C.sweep(s);
  }
  function spin(s) {
    if (s.phase !== 'bet') C.fail('Place your bets first.');
    if (s.opts.min > 1 && s.players.length < s.opts.min) C.fail('Two or more people need to be at this table.');
    const ids = Object.keys(s.bets).filter(id => staked(s, id));
    if (!ids.length) C.fail('Nobody has bet yet.');
    const fixed = Number.isInteger(s.rig) && s.rig >= 0 && s.rig < 37;
    s.number = fixed ? s.rig : (s.opts.rand || C.random)(37);
    s.rig = null;
    s.history = [s.number, ...s.history].slice(0, 10);
    C.finish(s, ids.map(id => ({ id, delta: Object.entries(s.bets[id]).reduce((d, [on, n]) => d + n * pays(on, s.number) - n, 0) })));
  }
  function act(s, id, msg) {
    if (id === null || (msg.type === 'spin' && s.opts.solo)) {
      if (msg.type === 'rig' && id === null) return void (s.rig = msg.number === null ? null : Number(msg.number));
      if (msg.type !== 'spin') C.fail('That is not a move.');
      return spin(s);
    }
    const p = C.find(s, id);
    if (!p) C.fail('You are not at this table.');
    if (msg.type === 'bet') {
      if (!VALID.test(msg.on)) C.fail('That is not a bet.');
      const n = C.amountOf(msg.amount);
      C.checkBet(s, p, (s.phase === 'done' ? 0 : staked(s, id)) + n);
      open(s);
      s.bets[id] = s.bets[id] || {};
      s.bets[id][msg.on] = (s.bets[id][msg.on] || 0) + n;
    } else if (msg.type === 'clear') { open(s); delete s.bets[id]; }
    else C.fail('That is not a move.');
  }
  const leave = (s, id) => { if (s.phase === 'bet') delete s.bets[id]; C.remove(s, id); return true; };
  const view = (s, id) => ({ phase: s.phase, round: s.round, players: s.players, bets: s.bets, max: s.opts.max, you: id,
    number: s.number, history: s.history, result: s.result });
  const api = { create, join: C.seat, leave, act, view, staked, colour, pays };
  if (typeof module !== 'undefined') module.exports = api; else root.Rules.roulette = api;
})(typeof window !== 'undefined' ? window : globalThis);
