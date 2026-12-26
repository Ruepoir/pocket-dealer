/* The games on the home screen. Thumbnails are drawn here, so there are no image files to load. */
const GAMES = (() => {
  const G = '#f2c14e', W = '#fbfaf6', R = '#c0272d', K = '#17231d';
  let n = 0;
  const art = (body, light = '#1f9269', dark = '#06291b') => { const id = 'bg' + (++n); return `<svg viewBox="0 0 160 112" aria-hidden="true">` +
    `<defs><radialGradient id="${id}" cx="50%" cy="35%" r="75%"><stop offset="0" stop-color="${light}"/><stop offset="1" stop-color="${dark}"/></radialGradient></defs>` +
    `<rect width="160" height="112" fill="url(#${id})"/>${body}</svg>`; };
  const card = (x, y, turn, rank, suit, colour) => `<g transform="translate(${x} ${y}) rotate(${turn})"><rect x="-19" y="-27" width="40" height="58" rx="5" fill="#0006"/><rect x="-21" y="-30" width="40" height="58" rx="5" fill="${W}"/>` +
    `<text x="-1" y="-5" text-anchor="middle" font-family="Didot, Georgia, serif" font-size="21" font-weight="700" fill="${colour}">${rank}</text><text x="-1" y="19" text-anchor="middle" font-size="23" fill="${colour}">${suit}&#xFE0E;</text></g>`;
  const chip = (x, y, c) => `<ellipse cx="${x}" cy="${y + 4}" rx="14" ry="7" fill="#0007"/><ellipse cx="${x}" cy="${y}" rx="14" ry="7" fill="${c}" stroke="${W}" stroke-width="2.5" stroke-dasharray="5 4"/>`;
  const stack = (x, y, c, h) => Array.from({ length: h }, (_, i) => chip(x, y - i * 5, c)).join('');
  const wheel = () => {
    let out = `<circle cx="80" cy="60" r="50" fill="#0007"/><circle cx="80" cy="56" r="49" fill="#4a2413" stroke="${G}" stroke-width="3"/>`;
    for (let i = 0; i < 18; i++) {
      const p = a => `${(80 + 42 * Math.cos(a)).toFixed(1)} ${(56 + 42 * Math.sin(a)).toFixed(1)}`, a = i * Math.PI / 9;
      out += `<path d="M80 56L${p(a)}A42 42 0 0 1 ${p(a + Math.PI / 9)}Z" fill="${i === 0 ? '#1d8a55' : i % 2 ? R : K}" stroke="${G}" stroke-width=".6"/>`;
    }
    return out + `<circle cx="80" cy="56" r="25" fill="#5a2d14" stroke="${G}" stroke-width="2"/><path d="M80 36v40M60 56h40" stroke="${G}" stroke-width="4" stroke-linecap="round"/><circle cx="80" cy="56" r="7" fill="#f6dfa0"/><circle cx="104" cy="28" r="4.5" fill="${W}"/>`;
  };
  const board = (cells, piece) => {
    let out = '<rect x="42" y="14" width="80" height="92" fill="#0006" rx="4"/><rect x="38" y="10" width="84" height="84" rx="4" fill="#4a2413"/>';
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) out += `<rect x="${42 + c * 19}" y="${14 + r * 19}" width="19" height="19" fill="${cells(r, c)}"/>`;
    return out + piece;
  };
  return [
    { id: 'poker', name: 'Poker', multi: true, solo: true, ready: true,
      thumb: art(card(54, 50, -16, 'A', '♠', K) + card(82, 46, 0, 'K', '♠', K) + card(110, 52, 16, 'Q', '♠', K) + stack(30, 96, R, 4) + stack(130, 98, '#1d1f24', 3) + stack(104, 100, '#1c8c4e', 2)) },
    { id: 'blackjack', name: 'Blackjack', multi: true, solo: true, ready: true,
      thumb: art(card(62, 50, -10, 'A', '♣', K) + card(98, 54, 10, 'J', '♦', R) + `<circle cx="132" cy="86" r="19" fill="${G}" stroke="#fff6cf" stroke-width="2"/><text x="132" y="93" text-anchor="middle" font-family="Didot, Georgia, serif" font-size="20" font-weight="800" fill="${K}">21</text>` + stack(28, 98, '#6b3fa0', 3), '#a8324a', '#2b0712') },
    { id: 'roulette', name: 'Roulette', multi: true, solo: true, ready: true, thumb: art(wheel()) },
    { id: 'higher', name: 'Higher or Lower', multi: false, solo: true, ready: true,
      thumb: art(card(80, 56, 0, '7', '♥', R) + `<path d="M32 26l20 26H40v20H24V52H12z" fill="#7dffb0" stroke="#0005"/><path d="M128 90l-20-26h12V44h16v20h12z" fill="#ff7a8a" stroke="#0005"/>`, '#3a4fa8', '#0b1033') },
    { id: 'horses', name: 'Horse racing', multi: true, solo: false, ready: true,
      thumb: art(`<rect y="66" width="160" height="46" fill="#9c6b37"/><path d="M0 66h160M0 90h160" stroke="${W}" stroke-width="3"/><circle cx="132" cy="24" r="13" fill="#ffe28a"/>` +
        `<g transform="translate(14 6) scale(1.02)">${Art.horse(0)}</g>`.replace('<svg ', '<svg width="130" height="94" '), '#7ec4e8', '#2b6d96') },
    { id: 'chess', name: 'Chess', multi: true, solo: false, ready: true,
      thumb: art(board((r, c) => (r + c) % 2 ? '#5c8f73' : '#e9e5d8', `<text x="80" y="74" text-anchor="middle" font-size="62" fill="${G}" stroke="${K}" stroke-width="1.5">♞&#xFE0E;</text>`), '#6b4a2a', '#1c1006') },
    { id: 'battleships', name: 'Battleships', multi: true, solo: false, ready: true,
      thumb: art([20, 42, 64, 86].map(y => `<path d="M0 ${y}q20-9 40 0t40 0t40 0t40 0" fill="none" stroke="#fff" stroke-opacity=".18" stroke-width="2"/>`).join('') +
        `<g transform="translate(8 40)">${Art.ship('', 3)}</g>`.replace('<svg ', '<svg width="144" height="48" ') + `<circle cx="126" cy="26" r="11" fill="#ff9a1f"/><circle cx="126" cy="26" r="5" fill="#fff4a8"/><circle cx="30" cy="92" r="7" fill="none" stroke="#fff" stroke-width="2"/>`, '#2484ad', '#06283f') },
  ];
})();
