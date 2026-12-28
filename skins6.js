/* The looks that come with the top title of each ladder. */
(() => {
  let n = 0; const id = () => 'un' + (++n);
  /* Derby champion: a gleaming black horse under a rose blanket and winner's rosette. */
  Art.HORSES['horse-derby'] = { coat: '#1c1a22', hair: '#f4f1ea', glow: '#ff6f91',
    back: () => '',
    body: () => '<path d="M46 42h38l-3 26H50Z" fill="#b3123f" stroke="#ffe08a" stroke-width="2.5"/>' +
      [[52, 46], [62, 45], [72, 46], [78, 50], [56, 54], [68, 55]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5" fill="#ff5c8a" stroke="#7a0b2a" stroke-width="1"/><circle cx="${x}" cy="${y}" r="1.6" fill="#ffd0dc"/>`).join(''),
    front: () => '<circle cx="103" cy="30" r="7" fill="#1f6fd6" stroke="#fff" stroke-width="2"/><path d="M100 36l-4 12 6-4 3 6 2-13Z" fill="#1f6fd6"/><text x="103" y="33" text-anchor="middle" font-size="9" font-weight="800" fill="#fff">1</text>' };

  /* Admiral's fleet: white and navy warships under a gold-starred flag. */
  Art.FLEETS['fleet-admiral'] = L => { const g = id();
    let s = `<defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".55" stop-color="#dfe7f2"/><stop offset=".56" stop-color="#12264f"/><stop offset="1" stop-color="#060f26"/></linearGradient></defs>` +
      `<path d="M4 40H${L - 34}L${L - 3} 52Q${L - 18} 84 ${L - 50} 86H34Q10 80 4 40Z" fill="url(#${g})" stroke="#d9a72e" stroke-width="3"/><path d="M18 62H${L - 24}" stroke="#d9a72e" stroke-width="3"/>`;
    for (let x = 34; x < L - 56; x += 60) s += `<rect x="${x}" y="24" width="30" height="16" rx="3" fill="#12264f" stroke="#d9a72e" stroke-width="2"/><path d="M${x + 24} 30h20" stroke="#12264f" stroke-width="5"/>`;
    for (let x = 34; x < L - 40; x += 28) s += `<circle cx="${x}" cy="73" r="3.4" fill="#ffd75a"/>`;
    return s + `<path d="M${L / 2} 24V3" stroke="#d9a72e" stroke-width="3"/><path d="M${L / 2 + 2} 3h26v15h-26Z" fill="#b3123f"/><path d="M${L / 2 + 15} 5l2 4h4l-3 3 1 4-4-2-4 2 1-4-3-3h4Z" fill="#ffd75a"/>`; };

  /* Wheel of fortune: a tiny roulette wheel that is the ball. */
  const wheel = () => {
    let s = '<circle cx="20" cy="20" r="18" fill="#f2bd36" stroke="#6b4a00" stroke-width="1.5"/>';
    for (let i = 0; i < 12; i++) {
      const p = a => `${(20 + 14.5 * Math.cos(a)).toFixed(2)} ${(20 + 14.5 * Math.sin(a)).toFixed(2)}`, a = i * Math.PI / 6;
      s += `<path d="M20 20L${p(a)}A14.5 14.5 0 0 1 ${p(a + Math.PI / 6)}Z" fill="${i === 0 ? '#1d8a55' : i % 2 ? '#c0272d' : '#15151a'}"/>`;
    }
    return s + '<circle cx="20" cy="20" r="6.5" fill="#fff4c2" stroke="#6b4a00"/><path d="M20 10v20M10 20h20" stroke="#f2bd36" stroke-width="1.8"/><circle cx="20" cy="20" r="2.4" fill="#8a5606"/>';
  };
  const ball = Art.ball;
  Art.ball = set => set === 'ball-wheel' ? Art.svg('0 0 40 40', wheel(), 'ball-art') : ball(set);

  /* Grandmaster: veined marble against dark jade, each piece on a gold-banded plinth with a star. */
  const SHAPE = {
    p: 'M22.5 12a5.5 5.5 0 1 1-.1 0zM19 23h7l4 12H15z',
    r: 'M13 10h5v4h2v-4h5v4h2v-4h5v10l-4 3 2 12H15l2-12-4-3z',
    n: 'M15 35q0-10 10-14l-10 1-2-6 9-8 2-4 3 5q9 6 5 26z',
    b: 'M22.5 6l3 5q7 7 1 14l4 10H14.500l4-10q-6-7 1-14z',
    q: 'M10 10l8 9 4.5-13 4.500 13 8-9-5 18 2 7H13l2-7z',
    k: 'M20 4h5v4h4v5h-4v4l6 4-2 6 2 8H14l2-8-2-6 6-4v-4h-4V8h4z',
  };
  const piece = Art.piece;
  Art.piece = (set, type, white) => {
    if (set !== 'chess-grand') return piece(set, type, white);
    const g = id(), edge = white ? '#8a7a55' : '#e8c766';
    return Art.svg('0 0 45 45', `<defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${white ? '#ffffff' : '#2f8a6c'}"/><stop offset=".5" stop-color="${white ? '#e8e2d4' : '#0d4a38'}"/><stop offset="1" stop-color="${white ? '#bfb49c' : '#021c15'}"/></linearGradient></defs>` +
      `<path d="${SHAPE[type]}" fill="url(#${g})" stroke="${edge}" stroke-width="1.3" stroke-linejoin="round"/>` +
      `<path d="M11 36h23l2 7H9z" fill="url(#${g})" stroke="${edge}" stroke-width="1.3"/><path d="M11 36.500h23" stroke="#f2bd36" stroke-width="2.200"/>` +
      `<path d="M22.5 37.500l1 2h2l-1.6 1.300.6 2-2-1.200-2 1.200.6-2-1.600-1.300h2z" fill="#f2bd36"/>` +
      `<path d="M19 27q4-3 3-8M25 31q-3-2-2-5" fill="none" stroke="${white ? '#9a927f' : '#7fe0bd'}" stroke-width=".6" opacity=".7"/>`, 'piece-art');
  };
})();
