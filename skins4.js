/* The Emerald Sovereign collection: one exclusive look of every kind. They move, and stop when animations are off. */
(() => {
  let n = 0; const id = p => p + 'x' + (++n);
  const gold = g => `<linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6c8"/><stop offset=".45" stop-color="#f0bb3a"/><stop offset="1" stop-color="#7a4a06"/></linearGradient>`;
  const gem = g => `<linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d8fff0"/><stop offset=".4" stop-color="#19d98c"/><stop offset="1" stop-color="#024b34"/></linearGradient>`;
  const spark = (x, y, r, late = 0, fill = '#fff') => `<path class="sx-twinkle" style="animation-delay:${late}s" d="M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z" fill="${fill}"/>`;
  const jewel = (x, y, r, g, rim) => `<path d="M${x} ${y - r}L${x + r} ${y}L${x} ${y + r}L${x - r} ${y}Z" fill="url(#${g})" stroke="${rim}" stroke-width="${r / 5}"/><path d="M${x - r / 2} ${y}L${x} ${y - r / 2}" stroke="#fff" stroke-width="${r / 7}"/>`;

  Art.FLEETS['fleet-exclusive'] = L => { const g = id('g'), e = id('e');
    let s = `<defs>${gold(g)}${gem(e)}</defs><g style="filter:drop-shadow(0 0 6px #2dffb0)">` +
      /* engine wake, swept wings, then the hull */
      `<path class="sx-pulse" d="M0 34L26 40V60L0 66L12 50Z" fill="#7dffd0"/><path d="M26 24L${L * .46} 3L${L * .4} 30ZM26 76L${L * .46} 97L${L * .4} 70Z" fill="url(#${g})" stroke="#4a2e02" stroke-width="3"/>` +
      `<path d="M14 32L40 22H${L - 48}L${L} 50L${L - 48} 78H40L14 68Z" fill="#06231b" stroke="url(#${g})" stroke-width="6"/>` +
      `<path class="sx-pulse" d="M32 50H${L - 30}" stroke="#4dffb8" stroke-width="7" stroke-linecap="round"/>`;
    for (let x = 58; x < L - 40; x += 62) s += jewel(x, 50, 15, e, '#fff0a8');
    return s + spark(L - 24, 44, 11) + spark(46, 30, 8, .7) + '</g>'; };

  Art.HORSES['horse-exclusive'] = { coat: '#0b5c43', hair: '#ffd45a', glow: '#35ffb4',
    back: () => `<g class="sx-flap" style="transform-origin:62px 46px"><path d="M64 46Q40 36 4 2Q30 8 40 8Q24 -2 26 -5Q58 4 70 36Z" fill="#12c98a" stroke="#ffd45a" stroke-width="1.6"/><path d="M62 44Q44 34 20 14M66 40Q56 22 36 6" stroke="#d8fff0" stroke-width="1.2" fill="none"/></g>` +
      `<path class="sx-pulse" d="M30 48Q4 30 0 44Q12 44 8 54Q-2 62 2 74Q14 62 34 58Z" fill="#35ffb4"/>`,
    body: () => `<path d="M28 58q20-12 44 0t40-22" stroke="#ffd45a" stroke-width="2.4" fill="none"/><path d="M34 48q14 10 30 0" stroke="#7dffd0" stroke-width="1.6" fill="none"/>`,
    front: () => `<path d="M101 8l-3-12 6 6 3-8 3 8 6-5-4 12z" fill="#ffd45a" stroke="#7a4a06"/>` + spark(14, 28, 6) + spark(96, 62, 5, .5) + spark(46, 6, 4, 1.1) };

  const heart = () => { const e = id('e'), g = id('g');
    return `<defs>${gem(e)}${gold(g)}</defs><circle class="sx-pulse" cx="20" cy="20" r="19" fill="#2dffb055"/>` +
      `<path d="M13 7h14l7 9-14 19L6 16z" fill="url(#${e})" stroke="#fff0a8" stroke-width="1.4"/><path d="M6 16h28M13 7l2 9 5 19 5-19 2-9M15 16l5-9 5 9" stroke="#eafff6" stroke-width=".7" fill="none"/>` +
      `<g class="sx-spin" style="transform-origin:20px 20px"><ellipse cx="20" cy="20" rx="19" ry="6.5" fill="none" stroke="url(#${g})" stroke-width="1.6"/><circle cx="39" cy="20" r="2.4" fill="#fff6c8"/><circle cx="1" cy="20" r="1.8" fill="#7dffd0"/></g>` + spark(14, 12, 5) + spark(29, 24, 3.5, .8); };
  const ball = Art.ball;
  Art.ball = set => set === 'ball-exclusive' ? Art.svg('0 0 40 40', heart(), 'ball-art') : ball(set);

  /* Chess: gold for White, living emerald for Black, each crowned with a stone. */
  const BASE = 'M8 42h29v-4l-4-3H12l-4 3z';
  const SHAPE = {
    p: 'M22.5 8l7 8-4 4h3v3h-3q1 8 6 12H13.5q5-4 6-12h-3v-3h3l-4-4z',
    r: 'M10 7l5 5 3-6 4.5 6 4.500-6 3 6 5-5v13l-4 3v9l3 3H14l3-3v-9l-7-3z',
    n: 'M13 35q0-10 10-15l-9 4-6-4 4-8 8-4-1-6 7 5 6-3-2 7q9 7 6 24z',
    b: 'M22.5 3l4 6q8 8 4 16l-4 4 4 6H14l4-6-4-4q-4-8 4-16z',
    q: 'M6 11l9 11 1-16 6.500 13L29 6l1 16 9-11-6 24H12z',
    k: 'M22.500 1l4 5h-2v5q5-4 12-2l-4 7q2 9-4 13l3 6H13.500l3-6q-6-4-4-13l-4-7q7-2 12 2V6h-2z',
  };
  const piece = Art.piece;
  Art.piece = (set, type, white) => {
    if (set !== 'chess-exclusive') return piece(set, type, white);
    const body = id('b'), stone = id('s'), edge = white ? '#7a4a06' : '#ffd45a';
    return Art.svg('0 0 45 45', `<defs>${white ? gold(body) + gem(stone) : gem(body) + gold(stone)}</defs><g style="filter:drop-shadow(0 0 2.500px ${white ? '#ffcf4a' : '#2dffb0'})">` +
      `<path d="${SHAPE[type]}${BASE}" fill="url(#${body})" stroke="${edge}" stroke-width="1.4" stroke-linejoin="round"/>` +
      jewel(22.5, type === 'n' ? 27 : 26, 4.5, stone, '#fff') + spark(type === 'n' ? 17 : 22.5, type === 'k' ? 6 : 14, 4, white ? 0 : .9) + '</g>', 'piece-art');
  };
})();
