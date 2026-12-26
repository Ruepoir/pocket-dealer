/* The games on the home screen. Thumbnails are drawn here, so there are no image files to load. */
const GAMES = (() => {
  const G = '#f2c14e', W = '#fbfaf6', R = '#c0272d', K = '#17231d';
  const art = body => `<svg viewBox="0 0 160 96" aria-hidden="true"><rect width="160" height="96" rx="12" fill="#12623f"/>${body}</svg>`;
  const card = (x, y, turn, rank, suit, colour) => `<g transform="translate(${x} ${y}) rotate(${turn})"><rect x="-18" y="-26" width="36" height="52" rx="5" fill="${W}"/>` +
    `<text y="-3" text-anchor="middle" font-size="18" font-weight="700" fill="${colour}">${rank}</text><text y="18" text-anchor="middle" font-size="20" fill="${colour}">${suit}&#xFE0E;</text></g>`;
  const wheel = () => {
    let out = `<circle cx="80" cy="48" r="38" fill="${G}"/>`;
    for (let i = 0; i < 12; i++) {
      const p = a => `${(80 + 33 * Math.cos(a)).toFixed(1)} ${(48 + 33 * Math.sin(a)).toFixed(1)}`, a = i * Math.PI / 6;
      out += `<path d="M80 48L${p(a)}A33 33 0 0 1 ${p(a + Math.PI / 6)}Z" fill="${i === 0 ? '#1d8a55' : i % 2 ? R : K}"/>`;
    }
    return out + `<circle cx="80" cy="48" r="13" fill="${G}"/><circle cx="80" cy="20" r="4" fill="${W}"/>`;
  };
  const board = (cells, piece) => {
    let out = '';
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) out += `<rect x="${44 + c * 18}" y="${12 + r * 18}" width="18" height="18" fill="${cells(r, c)}"/>`;
    return out + piece;
  };
  return [
    { id: 'poker', name: 'Poker', multi: true, solo: true, ready: true,
      thumb: art(card(62, 50, -12, 'A', '♠', K) + card(98, 50, 12, 'K', '♥', R)) },
    { id: 'blackjack', name: 'Blackjack', multi: true, solo: true, ready: false,
      thumb: art(card(56, 48, -8, 'A', '♣', K) + card(92, 52, 8, 'J', '♦', R) + `<text x="138" y="84" text-anchor="middle" font-size="22" font-weight="800" fill="${G}">21</text>`) },
    { id: 'roulette', name: 'Roulette', multi: true, solo: true, ready: false, thumb: art(wheel()) },
    { id: 'higher', name: 'Higher or Lower', multi: false, solo: true, ready: false,
      thumb: art(card(80, 48, 0, '7', '♥', R) + `<path d="M36 26l14 22H22zM124 70l-14-22h28z" fill="${G}"/>`) },
    { id: 'horses', name: 'Horse racing', multi: true, solo: false, ready: false,
      thumb: art(`<path d="M0 66h160M0 80h160" stroke="${W}" stroke-width="2" opacity=".5"/><path d="M128 18v44" stroke="${W}" stroke-width="3"/><path d="M128 18h22v16h-22z" fill="${G}"/>` +
        `<path d="M38 62l8-16 24-3 10-16 16 3-9 7-4 19-7 1-3-10-20 2-7 15z" fill="${G}"/>`) },
    { id: 'chess', name: 'Chess', multi: true, solo: false, ready: false,
      thumb: art(board((r, c) => (r + c) % 2 ? '#0b3d2a' : '#e9e5d8', `<text x="80" y="68" text-anchor="middle" font-size="58" fill="${G}">♞&#xFE0E;</text>`)) },
    { id: 'battleships', name: 'Battleships', multi: true, solo: false, ready: false,
      thumb: art(board(() => '#1b5f7a', `<path d="M44 30h72M44 48h72M44 66h72M62 12v72M80 12v72M98 12v72" stroke="#ffffff55"/><rect x="47" y="50" width="48" height="14" rx="7" fill="${W}"/><circle cx="107" cy="21" r="6" fill="${R}"/>`)) },
  ];
})();
