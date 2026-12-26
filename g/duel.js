/* Two people, one stake they both agree. Winner takes it, a draw returns it. */
(function (root) {
  const C = typeof module !== 'undefined' ? require('./common.js') : root.Rules.common;
  function make(game) {
    const create = opts => Object.assign(C.state(opts), { phase: 'setup', stake: 10, seats: [], agreed: [], over: null, winner: null });
    const name = (s, id) => (C.find(s, id) || {}).name || '';
    function end(s, winner, why) {
      s.winner = winner; s.over = why;
      C.finish(s, s.seats.map(id => ({ id, delta: winner === null ? 0 : id === winner ? s.stake : -s.stake })));
    }
    function reset(s) {
      Object.assign(s, { phase: 'setup', seats: [], agreed: [], over: null, winner: null, result: null });
      C.sweep(s);
      game.reset(s);
    }
    function act(s, id, msg) {
      if (id !== null && !C.find(s, id)) C.fail('You are not at this table.');
      if (msg.type === 'again' && s.phase === 'done') return reset(s);
      if (id === null) {
        if (msg.type !== 'stake') C.fail('That is not a move.');
        if (s.phase === 'play') C.fail('A game is on.');
        if (s.phase === 'done') reset(s);
        const n = Math.max(0, Math.floor(Number(msg.amount)) || 0);
        if (n !== s.stake) s.agreed = []; // a new stake must be agreed again
        s.stake = n;
        return;
      }
      const mine = s.seats.indexOf(id);
      if (s.phase === 'setup') {
        if (msg.type === 'sit' && mine < 0) {
          if (s.seats.length >= 2) C.fail('Both places are taken.');
          s.seats.push(id); game.sat(s, id);
        } else if (msg.type === 'stand' && mine >= 0) { s.seats.splice(mine, 1); s.agreed = []; }
        else if (msg.type === 'agree' && mine >= 0) {
          if (C.find(s, id).chips < s.stake) C.fail('Not enough chips for that stake.');
          if (!s.agreed.includes(id)) s.agreed.push(id);
          if (s.agreed.length === 2) { s.phase = 'play'; game.start(s); }
        } else game.setup(s, id, msg);
        return;
      }
      if (s.phase !== 'play' || mine < 0) C.fail('You are watching this one.');
      if (msg.type === 'resign') return end(s, s.seats[1 - mine], name(s, id) + ' gave up');
      game.play(s, id, msg, mine, end);
    }
    function leave(s, id) {
      const mine = s.seats.indexOf(id);
      if (s.phase === 'play' && mine >= 0) {
        C.find(s, id).leaving = true;
        end(s, s.seats[1 - mine], name(s, id) + ' left');
        return false;
      }
      if (s.phase === 'setup' && mine >= 0) { s.seats.splice(mine, 1); s.agreed = []; }
      C.remove(s, id);
      return true;
    }
    const view = (s, id) => Object.assign({ phase: s.phase, round: s.round, players: s.players, you: id, stake: s.stake,
      seats: s.seats, agreed: s.agreed, over: s.over, winner: s.winner, result: s.result }, game.view(s, id));
    const staked = (s, id) => s.phase === 'play' && s.seats.includes(id) ? s.stake : 0;
    return { create: opts => { const s = create(opts); game.reset(s); return s; }, join: C.seat, leave, act, view, staked };
  }
  const api = { make };
  if (typeof module !== 'undefined') module.exports = api; else root.Rules.duel = api;
})(typeof window !== 'undefined' ? window : globalThis);
