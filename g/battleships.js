/* Battleships on a 10 by 10 sea. Ships are placed at random; press shuffle for another layout. */
(function (root) {
  const C = typeof module !== 'undefined' ? require('./common.js') : root.Rules.common;
  const Duel = typeof module !== 'undefined' ? require('./duel.js') : root.Rules.duel;
  const SHIPS = [5, 4, 3, 3, 2];
  function fleet(rand = C.random) {
    const used = new Set();
    return SHIPS.map(size => {
      for (;;) {
        const across = rand(2) === 0, x = rand(across ? 11 - size : 10), y = rand(across ? 10 : 11 - size);
        const cells = Array.from({ length: size }, (_, i) => (y + (across ? 0 : i)) * 10 + x + (across ? i : 0));
        if (cells.some(c => used.has(c))) continue;
        cells.forEach(c => used.add(c));
        return cells;
      }
    });
  }
  const sunk = (ships, shots) => ships.filter(ship => ship.every(c => shots.includes(c)));
  const api = Duel.make({
    reset(s) { s.fleets = {}; s.shots = {}; s.turn = 0; },
    sat(s, id) { s.fleets[id] = fleet(s.opts.rand); s.shots[id] = []; },
    setup(s, id, msg) {
      if (msg.type !== 'shuffle' || !s.seats.includes(id) || s.agreed.includes(id)) C.fail('That is not a move.');
      s.fleets[id] = fleet(s.opts.rand);
    },
    start(s) { s.turn = 0; for (const id of s.seats) s.shots[id] = []; },
    play(s, id, msg, mine, end) {
      if (msg.type !== 'fire') C.fail('That is not a move.');
      if (s.turn !== mine) C.fail('It is not your turn.');
      const cell = Number(msg.cell), shots = s.shots[id], enemy = s.fleets[s.seats[1 - mine]];
      if (!Number.isInteger(cell) || cell < 0 || cell > 99 || shots.includes(cell)) C.fail('Pick a new square.');
      shots.push(cell);
      if (sunk(enemy, shots).length === enemy.length) return end(s, id, 'The whole fleet is sunk');
      s.turn = 1 - mine;
    },
    view(s, id) {
      // What each shooter has fired, and only the hits and sunk ships they are entitled to know.
      const sea = (shooter, i) => {
        const target = s.fleets[s.seats[1 - i]] || [], shots = s.shots[shooter] || [];
        const hull = target.flat();
        return { id: shooter, shots: shots.map(c => [c, hull.includes(c) ? 1 : 0]), sunk: sunk(target, shots).flat(), left: target.length - sunk(target, shots).length };
      };
      return { turn: s.turn, ships: s.seats.includes(id) ? s.fleets[id] : null, seas: s.seats.map(sea) };
    },
  });
  if (typeof module !== 'undefined') module.exports = api; else root.Rules.battleships = api;
})(typeof window !== 'undefined' ? window : globalThis);
