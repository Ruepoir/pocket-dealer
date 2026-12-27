/* The crown looks: worn only by whoever leads the leaderboard. Purple, gold and ermine, each topped with a crown. */
(() => {
  let n = 0; const id = () => 'cr' + (++n);
  const gold = g => `<linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6c8"/><stop offset=".5" stop-color="#f2bd36"/><stop offset="1" stop-color="#8a5606"/></linearGradient>`;
  const INK = '#5a3a02';
  /* A crown w wide, standing with the middle of its base at x, y. */
  const crown = (x, y, w, fill = '#ffd75a') => { const h = w * .62;
    return `<path d="M${x - w / 2} ${y}L${x - w * .56} ${y - h}L${x - w * .2} ${y - h * .5}L${x} ${y - h * 1.15}L${x + w * .2} ${y - h * .5}L${x + w * .56} ${y - h}L${x + w / 2} ${y}Z" fill="${fill}" stroke="${INK}" stroke-width="${w / 16}" stroke-linejoin="round"/>` +
      `<circle cx="${x}" cy="${y - h * .28}" r="${w * .09}" fill="#a92ad8"/>`; };

  Art.FLEETS['fleet-crown'] = L => { const g = id();
    let s = `<defs>${gold(g)}</defs><path d="M2 46Q18 50 26 58H${L - 42}Q${L - 18} 54 ${L - 8} 30L${L - 1} 40Q${L - 6} 84 ${L - 52} 88H46Q10 84 2 46Z" fill="url(#${g})" stroke="${INK}" stroke-width="3"/>` +
      `<path d="M22 68H${L - 24}" stroke="#4a1470" stroke-width="11"/>`;
    for (let x = 50; x < L - 40; x += 75) s += `<path d="M${x} 58V16" stroke="${INK}" stroke-width="4"/><path d="M${x + 2} 18Q${x + 44} 30 ${x + 4} 54Z" fill="#6a2396" stroke="#ffd75a" stroke-width="2.5"/>` + crown(x, 18, 20);
    for (let x = 40; x < L - 36; x += 36) s += `<circle cx="${x}" cy="68" r="4" fill="#fdfaf2"/>`;
    return s; };

  Art.HORSES['horse-crown'] = { coat: '#fdfaf2', hair: '#e9b830', glow: '#ffd75a',
    back: () => `<path d="M62 40Q30 34 2 52Q16 56 8 68Q30 66 34 78Q46 62 66 56Z" fill="#6a2396" stroke="#ffd75a" stroke-width="2"/><path d="M10 68Q30 66 34 78" stroke="#fdfaf2" stroke-width="5" fill="none"/>`,
    body: () => `<path d="M50 44h32l-4 22H54Z" fill="#6a2396" stroke="#ffd75a" stroke-width="2.5"/>` + crown(66, 60, 16) + `<path d="M86 40q8 10 18-4" stroke="#ffd75a" stroke-width="3" fill="none"/>`,
    front: () => crown(108, 11, 18) + `<circle cx="114" cy="22" r="3" fill="#2a0b40"/>` };

  const orb = () => { const g = id();
    return `<defs>${gold(g)}</defs><circle cx="20" cy="24" r="14" fill="url(#${g})" stroke="${INK}" stroke-width="1.2"/><path d="M6 24h28M20 10q-9 14 0 28M20 10q9 14 0 28" stroke="#6a2396" stroke-width="2.6" fill="none"/>` +
      `<circle cx="20" cy="24" r="3" fill="#a92ad8" stroke="#fff" stroke-width=".8"/>` + crown(20, 11, 15); };
  const ball = Art.ball;
  Art.ball = set => set === 'ball-crown' ? Art.svg('0 0 40 40', orb(), 'ball-art') : ball(set);

  /* Chess: every piece, pawns and all, wears its own crown. Ivory for White, royal purple for Black. */
  const SHAPE = {
    p: 'M22.5 17a6 6 0 0 1 4 10q1 7 6 11H12.5q5-4 6-11a6 6 0 0 1 4-10z',
    r: 'M13 16h19v7l-3 2v9l4 4H12l4-4v-9l-3-2z',
    n: 'M14 38q0-8 9-13l-8 3-4-4 4-7 8-4 4 3q9 6 6 22z',
    b: 'M22.5 14q10 9 3 18l5 6h-16l5-6q-7-9 3-18z',
    q: 'M11 17l7 8 4.5-11 4.500 11 7-8-4 17 3 4H12l3-4z',
    k: 'M20 12h5v4h4v5h-4v4q8 1 5 8l-3 5H18l-3-5q-3-7 5-8v-4h-4v-5h4z',
  };
  const TOP = { p: 17, r: 15, n: 14, b: 14, q: 13, k: 12 };
  const piece = Art.piece;
  Art.piece = (set, type, white) => {
    if (set !== 'chess-crown') return piece(set, type, white);
    const g = id(), edge = white ? INK : '#ffd75a';
    return Art.svg('0 0 45 45', `<defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${white ? '#fffdf6' : '#9b4fd0'}"/><stop offset="1" stop-color="${white ? '#d9c79a' : '#2a0b40'}"/></linearGradient></defs>` +
      `<path d="${SHAPE[type]}M10 42h25v-4H10z" fill="url(#${g})" stroke="${edge}" stroke-width="1.4" stroke-linejoin="round"/>` +
      `<path d="M14 38h17" stroke="#ffd75a" stroke-width="1.8"/>` + crown(type === 'n' ? 20 : 22.5, TOP[type], type === 'k' || type === 'q' ? 13 : 10), 'piece-art');
  };
})();
