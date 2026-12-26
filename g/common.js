/* What every table game shares. */
(function (root) {
  const fail = m => { throw new Error(m); };
  const random = n => { const a = new Uint32Array(1); globalThis.crypto.getRandomValues(a); return a[0] % n; };
  function shuffled(rand = random) {
    const d = [];
    for (const s of 'shdc') for (const r of '23456789TJQKA') d.push(r + s);
    for (let i = d.length - 1; i > 0; i--) { const j = rand(i + 1); [d[i], d[j]] = [d[j], d[i]]; }
    return d;
  }
  const state = opts => ({ opts: Object.assign({ max: 1e6, min: 1 }, opts), players: [], phase: 'bet', round: 0, result: null });
  const find = (s, id) => s.players.find(p => p.id === id);
  function seat(s, id, name, chips) {
    const p = find(s, id);
    if (!p) return void s.players.push({ id, name, chips });
    p.name = name; p.leaving = false;
    if (chips !== undefined && s.phase !== 'play') p.chips = chips;
  }
  const remove = (s, id) => { s.players = s.players.filter(p => p.id !== id); };
  const amountOf = v => { const n = Math.floor(Number(v)); return n > 0 ? n : fail('Put some chips in.'); };
  const checkBet = (s, p, total) => {
    if (total > s.opts.max) fail('That is over the limit of ' + s.opts.max + '.');
    if (total > p.chips) fail('Not enough chips.');
  };
  /* Ends a round: notes who won what, moves the chips and forgets anyone who was waiting to leave. */
  function finish(s, deltas) {
    s.result = deltas;
    s.round++;
    s.phase = 'done';
    for (const d of deltas) { const p = find(s, d.id); if (p) p.chips += d.delta; }
  }
  const sweep = s => { s.players = s.players.filter(p => !p.leaving); };
  const api = { fail, random, shuffled, state, find, seat, remove, amountOf, checkBet, finish, sweep };
  if (typeof module !== 'undefined') module.exports = api; else (root.Rules = root.Rules || {}).common = api;
})(typeof window !== 'undefined' ? window : globalThis);
