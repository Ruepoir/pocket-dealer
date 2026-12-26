/* Chess. Squares run 0 (a8) to 63 (h1); white pieces are capitals. */
(function (root) {
  const C = typeof module !== 'undefined' ? require('./common.js') : root.Rules.common;
  const Duel = typeof module !== 'undefined' ? require('./duel.js') : root.Rules.duel;
  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  function position(fen = START) {
    const [rows, turn, castle, ep, half] = fen.split(' ');
    const board = [];
    for (const ch of rows) if (ch !== '/') { if (ch > '0' && ch <= '8') for (let i = 0; i < Number(ch); i++) board.push(''); else board.push(ch); }
    return { board, turn, castle: castle === '-' ? '' : castle, ep: ep === '-' ? -1 : 'abcdefgh'.indexOf(ep[0]) + (8 - ep[1]) * 8, half: Number(half) || 0 };
  }
  const colour = p => p === p.toUpperCase() ? 'w' : 'b';
  const STEPS = { n: [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]], b: [[1, 1], [1, -1], [-1, 1], [-1, -1]],
    r: [[1, 0], [-1, 0], [0, 1], [0, -1]] };
  STEPS.q = STEPS.k = [...STEPS.b, ...STEPS.r];
  const at = (x, y) => x >= 0 && x < 8 && y >= 0 && y < 8 ? y * 8 + x : -1;
  /* Is this square attacked by that colour? */
  function attacked(board, sq, by) {
    const x = sq % 8, y = sq >> 3, is = (i, kinds) => i >= 0 && board[i] && colour(board[i]) === by && kinds.includes(board[i].toLowerCase());
    const back = by === 'w' ? 1 : -1; // pawns attack towards the other side
    if (is(at(x - 1, y + back), 'p') || is(at(x + 1, y + back), 'p')) return true;
    if (STEPS.n.some(([dx, dy]) => is(at(x + dx, y + dy), 'n')) || STEPS.k.some(([dx, dy]) => is(at(x + dx, y + dy), 'k'))) return true;
    for (const [list, kinds] of [[STEPS.r, 'rq'], [STEPS.b, 'bq']]) for (const [dx, dy] of list) {
      for (let i = 1; i < 8; i++) {
        const t = at(x + dx * i, y + dy * i);
        if (t < 0) break;
        if (board[t]) { if (is(t, kinds)) return true; break; }
      }
    }
    return false;
  }
  const other = t => t === 'w' ? 'b' : 'w';
  const inCheck = (p, side = p.turn) => attacked(p.board, p.board.indexOf(side === 'w' ? 'K' : 'k'), other(side));
  function pseudo(p) {
    const out = [], { board, turn } = p;
    for (let from = 0; from < 64; from++) {
      const piece = board[from];
      if (!piece || colour(piece) !== turn) continue;
      const kind = piece.toLowerCase(), x = from % 8, y = from >> 3;
      if (kind === 'p') {
        const dir = turn === 'w' ? -1 : 1, last = turn === 'w' ? 0 : 7;
        const add = to => { if (to >> 3 === last) for (const promo of 'qrbn') out.push({ from, to, promo }); else out.push({ from, to }); };
        const one = at(x, y + dir);
        if (one >= 0 && !board[one]) {
          add(one);
          const two = at(x, y + 2 * dir);
          if (y === (turn === 'w' ? 6 : 1) && !board[two]) out.push({ from, to: two });
        }
        for (const dx of [-1, 1]) {
          const t = at(x + dx, y + dir);
          if (t >= 0 && (board[t] && colour(board[t]) !== turn || t === p.ep)) add(t);
        }
        continue;
      }
      const slides = 'brq'.includes(kind);
      for (const [dx, dy] of STEPS[kind]) for (let i = 1; i < 8; i++) {
        const t = at(x + dx * i, y + dy * i);
        if (t < 0 || board[t] && colour(board[t]) === turn) break;
        out.push({ from, to: t });
        if (board[t] || !slides) break;
      }
      if (kind === 'k') {
        const home = turn === 'w' ? 60 : 4, them = other(turn), rook = turn === 'w' ? 'R' : 'r';
        const can = side => p.castle.includes(turn === 'w' ? side.toUpperCase() : side);
        if (from !== home || attacked(board, home, them)) continue;
        if (can('k') && board[home + 3] === rook && !board[home + 1] && !board[home + 2] && !attacked(board, home + 1, them)) out.push({ from, to: home + 2 });
        if (can('q') && board[home - 4] === rook && !board[home - 1] && !board[home - 2] && !board[home - 3] && !attacked(board, home - 1, them)) out.push({ from, to: home - 2 });
      }
    }
    return out;
  }
  const LOSES = { 60: 'KQ', 63: 'K', 56: 'Q', 4: 'kq', 7: 'k', 0: 'q' };
  function apply(p, m) {
    const board = p.board.slice(), piece = board[m.from], kind = piece.toLowerCase(), taken = board[m.to];
    board[m.to] = m.promo ? (p.turn === 'w' ? m.promo.toUpperCase() : m.promo) : piece;
    board[m.from] = '';
    let ep = -1;
    if (kind === 'p') {
      if (m.to === p.ep) board[m.to + (p.turn === 'w' ? 8 : -8)] = '';
      if (Math.abs(m.to - m.from) === 16) ep = (m.to + m.from) / 2;
    }
    if (kind === 'k' && Math.abs(m.to - m.from) === 2) {
      const [a, b] = m.to > m.from ? [m.from + 3, m.from + 1] : [m.from - 4, m.from - 1];
      board[b] = board[a]; board[a] = '';
    }
    const lost = (LOSES[m.from] || '') + (LOSES[m.to] || '');
    return { board, turn: other(p.turn), ep, castle: [...p.castle].filter(c => !lost.includes(c)).join(''),
      half: kind === 'p' || taken ? 0 : p.half + 1 };
  }
  const moves = p => pseudo(p).filter(m => !inCheck(apply(p, m), p.turn));
  const key = p => p.board.map(x => x || '.').join('') + p.turn + p.castle + p.ep;
  /* Why the game is over after a move, if it is. */
  function verdict(p, seen) {
    if (!moves(p).length) return inCheck(p) ? 'Checkmate' : 'Stalemate';
    const rest = p.board.filter(x => x && x.toLowerCase() !== 'k');
    if (!rest.length || rest.length === 1 && 'bn'.includes(rest[0].toLowerCase())) return 'Not enough pieces to win';
    if (p.half >= 100) return 'Fifty moves without progress';
    if (seen[key(p)] >= 3) return 'The same position three times';
    return null;
  }
  const api = Duel.make({
    reset(s) { s.pos = position(); s.seen = { [key(s.pos)]: 1 }; s.last = null; s.offer = null; },
    sat() {},
    setup() { C.fail('That is not a move.'); },
    start() {},
    play(s, id, msg, mine, end) {
      if (msg.type === 'draw') {
        if (s.offer && s.offer !== id) return end(s, null, 'Draw agreed');
        s.offer = id;
        return;
      }
      if (msg.type !== 'move') C.fail('That is not a move.');
      if ((s.pos.turn === 'w' ? 0 : 1) !== mine) C.fail('It is not your turn.');
      const m = moves(s.pos).find(x => x.from === msg.from && x.to === msg.to && (!x.promo || x.promo === (msg.promo || 'q')));
      if (!m) C.fail('That move is not allowed.');
      s.pos = apply(s.pos, m);
      s.last = [m.from, m.to];
      if (s.offer !== id) s.offer = null;
      s.seen[key(s.pos)] = (s.seen[key(s.pos)] || 0) + 1;
      const why = verdict(s.pos, s.seen);
      if (why) end(s, why === 'Checkmate' ? id : null, why);
    },
    view(s, id) {
      const mine = s.seats.indexOf(id);
      const yours = s.phase === 'play' && mine === (s.pos.turn === 'w' ? 0 : 1);
      return { board: s.pos.board, turn: s.pos.turn, last: s.last, offer: s.offer, check: inCheck(s.pos),
        flip: mine === 1, legal: yours ? moves(s.pos).map(m => [m.from, m.to, m.promo ? 1 : 0]) : [] };
    },
  });
  Object.assign(api, { position, moves, apply });
  if (typeof module !== 'undefined') module.exports = api; else root.Rules.chess = api;
})(typeof window !== 'undefined' ? window : globalThis);
