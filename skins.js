/* The second wave of shop looks: more fleets, horses, roulette balls and chess sets. All drawn here in code. */
(() => {
  const { svg } = Art;
  let n = 0; const uid = () => 's' + (++n);
  const P = (d, fill, stroke, w = 1.5, extra = '') => `<path d="${d}" fill="${fill}" stroke="${stroke || 'none'}" stroke-width="${w}" stroke-linejoin="round" ${extra}/>`;
  const C = (x, y, r, fill, stroke, w = 1.5, extra = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${stroke || 'none'}" stroke-width="${w}" ${extra}/>`;
  const grad = (id, stops, x2 = 0, y2 = 1) => `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient>`;

  /* ---- Fleets: lying left to right, 100 per square long and 100 tall, bow on the right. ---- */
  Object.assign(Art.FLEETS, {
    'fleet-common2': L => { let s = P(`M4 52H${L - 4}L${L - 34} 84H34Z`, '#f7f4ea', '#8c8676', 3) + P(`M4 52L40 66H${L - 40}L${L - 4} 52`, 'none', '#c9c2ae', 3);
      for (let x = 50; x < L; x += 100) s += P(`M${x} 6L${x + 28} 52H${x - 28}Z`, '#fffdf6', '#8c8676', 3) + P(`M${x} 6V52`, 'none', '#c9c2ae', 2);
      return s; },
    'fleet-uncommon2': L => { let s = '';
      for (let x = 0; x < L; x += 100) s += P(`M${x + 8} 50Q${x + 4} 90 ${x + 50} 88Q${x + 94} 86 ${x + 86} 52Q${x + 60} 66 ${x + 40} 52Q${x + 24} 40 ${x + 8} 50Z`, '#ffd52e', '#a87400', 3) +
        C(x + 66, 34, 22, '#ffd52e', '#a87400', 3) + C(x + 72, 28, 4, '#1a1a1a') + P(`M${x + 82} 34q18 0 14 10q-10 6-18-1z`, '#ff7a1f', '#a84200', 2) + P(`M${x + 26} 66q14 12 30 0`, 'none', '#c99400', 4);
      return s; },
    'fleet-rare2': L => { let s = P(`M2 34Q14 40 22 56H${L - 40}Q${L - 16} 52 ${L - 18} 22Q${L - 6} 8 ${L - 2} 20L${L - 12} 26Q${L - 2} 40 ${L - 8} 58Q${L - 22} 86 ${L - 60} 86H50Q10 82 2 34Z`, '#7a4a22', '#3a2008', 3);
      for (let x = 44; x < L - 44; x += 34) s += C(x, 66, 14, (x / 34 | 0) % 2 ? '#c2342c' : '#e8d9a8', '#3a2008', 3) + C(x, 66, 4, '#8d8d8d');
      return s + P(`M${L * .3} 8H${L * .64}L${L * .6} 50H${L * .34}Z`, '#f1e6c4', '#7a2a20', 3) + P(`M${L * .39} 8L${L * .42} 50M${L * .5} 8V50M${L * .59} 8L${L * .54} 50`, 'none', '#b83a2e', 7); },
    'fleet-epic2': L => P(`M2 14L30 46Q${L * .35} 20 ${L * .48} 26L${L * .54} 2L${L * .64} 30Q${L - 30} 34 ${L - 2} 56Q${L - 30} 80 ${L * .6} 80L${L * .5} 98L${L * .44} 78Q${L * .25} 70 30 58L2 90L14 52Z`, '#5f7487', '#223240', 3) +
      P(`M${L - 2} 56Q${L * .5} 70 30 56Q${L * .5} 92 ${L - 2} 56Z`, '#dfe8ee') + P(`M${L - 46} 62l8 10l6-9l7 8l5-9l7 6l6-10z`, '#fff', '#7a1f1f', 2) + C(L - 36, 48, 5, '#0a0a0a') +
      P(`M${L - 70} 42v22M${L - 82} 42v22M${L - 94} 42v22`, 'none', '#223240', 3),
    'fleet-legendary2': L => { const g = uid(); let s = `<defs>${grad(g, [[0, '#dfe6ff'], [.5, '#7d88b8'], [1, '#2b3158']])}</defs>` +
      P(`M24 34L${L * .3} 30L${L * .42} 6H${L * .56}L${L * .6} 32L${L - 2} 50L${L * .6} 68L${L * .56} 94H${L * .42}L${L * .3} 70L24 66Z`, `url(#${g})`, '#161a36', 3);
      for (const y of [40, 60]) s += `<ellipse cx="14" cy="${y}" rx="18" ry="8" fill="#5fe4ff" opacity=".9"/><ellipse cx="20" cy="${y}" rx="9" ry="4" fill="#fff"/>`;
      for (let x = 62; x < L - 46; x += 26) s += C(x, 50, 5, '#ffe37a');
      return s + P(`M${L - 52} 42Q${L - 26} 50 ${L - 52} 58Z`, '#5fe4ff', '#161a36', 2); },
    'fleet-mythic2': L => { const g = uid(), m = L - 76; let top = `M4 70`, under = '';
      for (let x = 4; x < m; x += 80) { const w = Math.min(80, m - x); top += `Q${x + w / 2} 8 ${x + w} 58`; }
      let s = `<defs>${grad(g, [[0, '#63f0b0'], [1, '#0a6a58']])}</defs><g style="filter:drop-shadow(0 0 5px #39d99a)">` + P(top, 'none', `url(#${g})`, 26, 'stroke-linecap="round"') + P(top, 'none', '#d8ffe9', 4, 'stroke-dasharray="3 13"');
      for (let x = 44; x < m; x += 80) under += P(`M${x - 8} 26L${x} 4L${x + 8} 26Z`, '#ff5a7a', '#4a0a1c', 2);
      return s + under + P(`M${m - 8} 46Q${m + 20} 14 ${L - 8} 36L${L - 2} 46L${L - 30} 52L${L - 2} 62Q${L - 30} 84 ${m - 4} 70Z`, '#1fae7e', '#063d30', 3) +
        P(`M${m + 14} 26L${m + 2} 2L${m + 34} 26Z`, '#ffd76a', '#6b4a00', 2) + C(L - 36, 38, 6, '#ffe23a', '#000', 2) + '</g>'; },
  });

  /* ---- Horses: a skin changes the animal; the jockey's silks and number still say which horse it is. ---- */
  const HORSES = {
    'horse-common': { coat: '#aeb4bb', body: () => [[36, 50], [46, 60], [58, 46], [70, 62], [82, 52], [94, 40], [104, 24], [40, 64]].map(([x, y]) => C(x, y, 5, '#e6e9ec')).join('') },
    'horse-common2': { coat: '#f4efe4', hair: '#5a3418', body: () => P('M28 40q18-6 26 8q-4 16-26 14zM70 44q22-8 24 12q-12 14-26 6zM98 14q16-4 20 14q-14 6-20-14z', '#7a4421') },
    'horse-uncommon': { coat: '#f7f7f2', hair: '#111', body: () => [34, 46, 58, 70, 82, 94, 106].map((x, i) => P(`M${x} ${i > 4 ? 6 : 34}l6 0l-8 40l-6 0z`, '#161616')).join('') },
    'horse-uncommon2': { coat: '#8b5a2b', hair: '#f1e4cf', front: () => P('M104 10q-6-10-16-8m10 6l-2-8M112 10q4-12 16-9m-9 5l4-8', 'none', '#d9b27a', 4, 'stroke-linecap="round"') + C(121, 29, 5, '#ff2f2f', '#fff', 1) + P('M90 40q8 8 14-2', 'none', '#d8434e', 5) + C(98, 45, 3.5, '#ffd23f') },
    'horse-rare': { coat: '#fdf6ff', hair: '#ff6fc0', front: () => P('M108 10L128 0L114 15Z', '#ffd76a', '#a87400', 1) + ['#ff5a5a', '#ffb02e', '#5fdc6a', '#4ab8ff', '#a86bff'].map((c, i) => P(`M${103 - i * 5} ${10 + i * 7}q-12 0-12 12`, 'none', c, 5, 'stroke-linecap="round"')).join('') + P('M32 47Q10 40 4 66', 'none', '#a86bff', 7, 'stroke-linecap="round"') + P('M32 50Q14 50 12 68', 'none', '#4ab8ff', 5) },
    'horse-rare2': { coat: '#b98a45', hair: '#5c4020', body: () => P('M50 40v28M76 42v26M98 18l12 16', 'none', '#6e4c1c', 2) + [[40, 54], [88, 56], [106, 22]].map(([x, y]) => C(x, y, 8, '#d9b46a', '#4a3310', 3, 'stroke-dasharray="3 2.3"') + C(x, y, 2.5, '#4a3310')).join(''), front: () => P('M32 46H12l-6 8h10l-6 8h12', 'none', '#c99a52', 4) + C(114, 22, 4, '#6ef2ff', '#123', 1) },
    'horse-epic': { coat: '#171a20', hair: '#3a404a', body: () => P('M34 50H86L102 22M56 44q-8 12 0 24M64 44q-8 13 0 25M72 44q-8 13 0 25M80 44q-6 12 2 22', 'none', '#eee9d8', 3.5, 'stroke-linecap="round"'), front: () => P('M103 14q14-4 18 14l-8 2l-10-8z', '#eee9d8') + C(113, 21, 3.5, '#7dff6a') + P('M44 68l4 16M90 68l-4 18', 'none', '#eee9d8', 3) },
    'horse-epic2': { coat: '#3a1008', hair: '#ff7a1f', back: () => P('M36 48Q8 26 0 40q14-2 10 10q-12 6-8 22q10-18 34-12z', '#ff5a1f') + P('M32 50Q14 42 8 52q12 0 8 12q8-10 18-8z', '#ffd23f'), front: () => P('M102 14q-8-14 2-14q0 6 6 6q-2 8 4 12q-18 2-26 30q-12-4-4-14q-8-2 0-12q2 6 8 2q-2-10 10-10z', '#ff8a1f') + [38, 98].map(x => P(`M${x} 92q-8-10 6-16q-2 8 8 8q2 8-4 8z`, '#ffb02e')).join('') + C(114, 22, 3, '#ffe23a') },
    'horse-legendary': { coat: '#fbfaf6', hair: '#e8d9a0', front: () => P('M58 44Q30 40 8 2q22 8 30 2q2 12 16 12q0 10 14 12q4 10 6 16z', '#fffdf4', '#d9a022', 2) + P('M22 12l26 20M34 8l24 26', 'none', '#e8c860', 1.5) },
    'horse-legendary2': { coat: '#4a3a30', body: () => P('M84 42L102 18q8-8 20 2l2 8-10 2-8-4-8 24z', '#cfd6dd', '#5a646e', 2) + P('M28 52q4-16 28-12l8 2q-4 24-10 26q-24 2-26-16z', '#cfd6dd', '#5a646e', 2) + P('M54 52h30v12H54z', '#a5202f', '#ffd76a', 2), front: () => P('M104 10q-4-16 -22-6q14 0 14 10z', '#d8303c', '#7a0f18', 1) + C(114, 22, 3, '#111') },
    'horse-mythic': { coat: '#1d8a5a', hair: '#0b4a30', back: () => P('M60 46Q46 8 6 4q10 10 6 18q12-2 14 10q10-4 14 8q8 0 20 14z', '#c2344c', '#4a0a14', 2) + P('M32 48Q10 44 6 60l-6-4l2 16l12-8l-4-2q6-10 24-4z', '#1d8a5a', '#063d28', 1.5), body: () => [[40, 56], [50, 62], [62, 58], [74, 62], [84, 52], [92, 40], [100, 30], [36, 46]].map(([x, y]) => P(`M${x - 5} ${y}q5 7 10 0`, 'none', '#8ff0b8', 2)).join(''), front: () => P('M103 9l-8-9l14 6zM113 8l2-8l5 10z', '#ffd76a', '#6b4a00', 1) + C(114, 21, 3.5, '#ffe23a', '#000', 1) + P('M122 28q10 0 8 10q-4-4-10-4', '#ff7a1f') },
    'horse-mythic2': { coat: '#1b1148', hair: '#8fd8ff', glow: '#9a6bff', body: () => [[36, 50, 2], [48, 58, 1.2], [60, 46, 1.6], [72, 60, 2.2], [86, 48, 1.2], [96, 32, 1.8], [108, 18, 1.4], [44, 66, 1]].map(([x, y, r]) => C(x, y, r, '#fff')).join('') + C(66, 54, 14, '#ff4fd855') + C(98, 30, 10, '#38d6ff55'), back: () => P('M36 48Q12 34 0 56q14-8 14 0q-10 6-10 20q12-18 34-18z', '#38d6ff', 'none', 0, 'opacity=".85"'), front: () => P('M102 14q-12 4-16 26', 'none', '#8fd8ff', 5, 'stroke-linecap="round"') + C(114, 22, 3, '#fff') },
  };
  Art.HORSES = HORSES;

  /* ---- Roulette balls, in a 40 by 40 box. ---- */
  const sphere = (c1, c2) => { const g = uid(); return { fill: `url(#${g})`, defs: `<defs><radialGradient id="${g}" cx=".35" cy=".3" r=".75"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></radialGradient></defs>` }; };
  const round = (c1, c2, extra = '', r = 16) => { const s = sphere(c1, c2); return s.defs + C(20, 20, r, s.fill) + extra; };
  const BALLS = {
    '': () => round('#ffffff', '#b9b6ac'),
    'ball-common': () => round('#dff6ff', '#2f7fb0', P('M8 26q6-18 14-8t10-10', 'none', '#ff8a3d', 4) + P('M12 32q10-12 22-6', 'none', '#fff', 2.5)),
    'ball-common2': () => round('#e8b97a', '#7a4a20', P('M6 14q14 6 28 0M4 22q16 7 32 0M7 29q13 6 26 0', 'none', '#6b3d16', 1.6)),
    'ball-uncommon': () => round('#eaff6a', '#8fb000', P('M7 8q14 12 0 25M33 8q-14 12 0 25', 'none', '#fff', 3)),
    'ball-uncommon2': () => round('#555', '#000', C(20, 19, 9, '#fff') + `<text x="20" y="24" text-anchor="middle" font-size="13" font-weight="800" fill="#000">8</text>`),
    'ball-rare': () => P('M12 4h16l9 11l-17 22L3 15z', '#0f9d63', '#05402a', 1.5) + P('M3 15h34M12 4l-2 11l10 22l10-22l-2-11M10 15l10-11l10 11', 'none', '#9ff5cd', 1.2) + P('M12 4l-2 11h-7z', '#8fffd0'),
    'ball-rare2': () => round('#fff', '#d9d2cc', C(20, 20, 8, '#2f9ad8', '#0c3f66', 1) + C(20, 20, 4, '#050505') + C(17, 17, 2, '#fff') + P('M5 16q5 1 8 3M35 26q-5 0-8-3M8 30q4-3 7-3', 'none', '#d8434e', 1)),
    'ball-epic': () => P('M20 2q4 8 12 8q-2 4 2 8q6 4 2 14q-6 10-18 6Q4 34 4 22q2-8 8-10q0 6 4 6q-4-10 4-16z', '#ff6a1f') + C(20, 25, 10, '#ffc22e') + C(19, 26, 5, '#fff6c0'),
    'ball-epic2': () => round('#ffd9a0', '#b0662a', P('M8 14q12 4 25-1M6 24q14 5 28-1', 'none', '#8a4a1c', 3), 12) + `<ellipse cx="20" cy="21" rx="19" ry="6" fill="none" stroke="#e8d9ff" stroke-width="2.6" transform="rotate(-18 20 20)"/>`,
    'ball-legendary': () => round('#f4f8ff', '#6d7890', P('M4 20h32M6 12h28M6 28h28M20 4v32M12 6q-7 14 0 28M28 6q7 14 0 28', 'none', '#39415a', 1) + P('M10 10h5v5h-5zM24 18h5v5h-5zM15 25h5v5h-5z', '#fff') + P('M32 3l1.5 4.500 4.500 1.500-4.500 1.500-1.500 4.500-1.500-4.500-4.500-1.500 4.500-1.500z', '#fff')),
    'ball-legendary2': () => round('#ffd27a', '#8a3d00', `<ellipse cx="20" cy="21" rx="4" ry="7" fill="#3a1600" opacity=".85" transform="rotate(25 20 21)"/>` + P('M18 17l-8-4M19 21l-10 1M20 25l-6 7M23 18l8-6M23 22l9 2M22 26l5 7', 'none', '#3a1600', 1.3) + C(20, 14, 2.6, '#3a1600') + `<ellipse cx="13" cy="11" rx="5" ry="3" fill="#fff" opacity=".65" transform="rotate(-35 13 11)"/>` + C(29, 29, 1.4, '#fff3c4') + C(10, 26, 1, '#fff3c4')),
    'ball-mythic': () => `<ellipse cx="20" cy="20" rx="19.500" ry="8" fill="none" stroke="#ff9b2f" stroke-width="3.500" transform="rotate(-24 20 20)"/>` + C(20, 20, 11, '#000', '#b36bff', 2.500) + P('M3 27Q20 24 37 13', 'none', '#ffe38a', 2),
    'ball-mythic2': () => round('#ffe23a', '#a3230f', `<ellipse cx="20" cy="20" rx="3.600" ry="13" fill="#0a0303"/><ellipse cx="14" cy="13" rx="3" ry="2" fill="#fff" opacity=".8"/>` + P('M5 14q15-12 30 0M5 27q15 12 30 0', 'none', '#2a5a2a', 3)),
  };
  Art.ball = id => svg('0 0 40 40', (BALLS[id] || BALLS[''])(), 'ball-art');

  /* ---- Chess sets, in a 45 by 45 box. Each draws a light and a dark side. ---- */
  const BASE = 'M9 41h27v-4l-3-2H12l-3 2z';
  const STAUNTON = {
    p: 'M22.500 9a6 6 0 0 1 4 10.500h3v3h-3.500q1 8 6 12.500H13q5-4.500 6-12.500h-3.500v-3h3A6 6 0 0 1 22.500 9z',
    r: 'M11 9h5v4h4V9h5v4h4V9h5v9l-4 3v11l3 3H12l3-3V21l-4-3z',
    n: 'M14 35q0-9 9-15l-8 4-5-3 3-7 8-5 1-4 4 4q10 3 9 17l-1 9z',
    b: 'M22.500 6a3 3 0 0 1 1.500 5.600q9 7 6 15q-1 3-3.500 4l3 4.400H15.500l3-4.400q-2.500-1-3.500-4q-3-8 6-15A3 3 0 0 1 22.500 6z',
    q: 'M8 12l7 12 2-15 5.500 14L28 9l2 15 7-12-4 23H12z',
    k: 'M20.500 4h4v4h4v4h-4v4q14-6 13 5q-1 7-6 9l2 5H11.500l2-5q-5-2-6-9q-1-11 13-5v-4h-4V8h4z',
  };
  const staunton = (t, fill, edge) => P(STAUNTON[t], fill, edge) + P(BASE, fill, edge) + (t === 'q' ? [[8, 11], [17, 8], [28, 8], [37, 11]].map(([x, y]) => C(x, y, 2.600, fill, edge)).join('') : '') +
    (t === 'b' ? P('M25 15l-5 8', 'none', edge) : t === 'n' ? C(19, 14, 1.500, edge) : '');
  const small = (t, fill, x, y, k) => `<g transform="translate(${x} ${y}) scale(${k}) translate(-22.500 -23)">${P(STAUNTON[t], fill)}</g>`;
  const BLOCK = { p: 'M17 16h11v10H17zM14 28h17v8H14z', r: 'M10 10h7v5h3v-5h5v5h3v-5h7v11H10zM14 22h17v14H14z', n: 'M13 36V20l-4-1v-8h10V6h8v5h7v25z',
    b: 'M22.500 5l9 13H13.500zM17 19h11v17H17z', q: 'M10 8h6v8h3V8h7v8h3V8h6v14H10zM15 23h15v13H15z', k: 'M19 3h7v5h5v7h-5v5h9v8h-3v8H13v-8h-3v-8h9v-5h-5V8h5z' };
  const PIXEL = { p: ['....', '...##', '..####', '...##', '..####', '...##', '..####', '.######'], r: ['.#.##.#', '.######', '..####', '..####', '..####', '..####', '.######', '########'],
    n: ['...##', '..####', '.##o###', '#######', '##.####', '...###', '..####', '.######'], b: ['...##', '..##o#', '..#o##', '..####', '...##', '...##', '..####', '.######'],
    q: ['#..##..#', '#..##..#', '##.##.##', '########', '.######', '..####', '.######', '########'], k: ['...##', '.######', '...##', '.######', '########', '.######', '..####', '########'] };
  const SETS = {
    'chess-common': (t, w) => { const g = uid(); return `<defs>${grad(g, w ? [[0, '#f6d9a2'], [.5, '#dcae68'], [1, '#a9763a']] : [[0, '#8a4f28'], [.5, '#5a2c12'], [1, '#2c1406']], 1, 0)}</defs>` + staunton(t, `url(#${g})`, w ? '#5a3a12' : '#160a02') + P('M13 37h19', 'none', w ? '#8a5a22' : '#c58a4e', 1); },
    'chess-common2': (t, w) => P(BLOCK[t] + 'M9 37h27v5H9z', w ? '#d9d6cc' : '#4d535c', w ? '#4a4a44' : '#0d0f12', 2) + [[18, 30], [26, 24], [21, 34], [24, 14]].map(([x, y]) => C(x, y, 1.100, w ? '#8d897c' : '#9aa1ab')).join(''),
    'chess-uncommon': (t, w) => { const f = w ? '#fbf7ee' : '#1c1c22', e = w ? '#1c1c22' : '#fbf7ee', a = w ? '#e0483a' : '#ffd23f';
      const body = { p: C(22.500, 20, 7, f, e) + P('M15 41v-9h15v9z', f, e), r: P('M12 41V14h21v27z', f, e) + P('M12 14h21v7H12z', a, e), n: P('M13 41V11h7q17 2 15 22h-13v8z', f, e) + C(20, 19, 3, a),
        b: P('M15 41V17L30 6v35z', f, e) + P('M15 27l15-11', 'none', a, 3), q: P('M10 41L22.500 15L35 41z', f, e) + C(22.500, 11, 7, a, e), k: P('M14 41V20h17v21z', f, e) + P('M19 3h7v5h6v7h-6v5h-7v-5h-6V8h6z', a, e) };
      return body[t]; },
    'chess-uncommon2': (t, w) => { const rows = PIXEL[t], wide = 8, k = 4.200, f = w ? '#f7f3e2' : '#3b2a6b', e = w ? '#37305c' : '#ffcf5a';
      let out = ''; rows.forEach((row, y) => { const full = row.padEnd(wide, '.'); [...full].forEach((c, x) => { if (c !== '.') out += `<rect x="${(5.700 + x * k).toFixed(1)}" y="${(8 + y * k).toFixed(1)}" width="4.300" height="4.300" fill="${c === 'o' ? e : f}"/>`; }); });
      return `<g shape-rendering="crispEdges" style="filter:drop-shadow(1px 0 0 ${e}) drop-shadow(-1px 0 0 ${e}) drop-shadow(0 1px 0 ${e}) drop-shadow(0 -1px 0 ${e})">${out}</g>`; },
    'chess-rare': (t, w) => { const c = w ? '#7ffcff' : '#ff3fc0'; const line = d => P(d, 'none', c, 2.600, 'stroke-linecap="round"');
      const d = { p: 'M22.500 12a6 6 0 1 0 .1 0M18 25l-5 13h19l-5-13', r: 'M11 17V8h6v5h3V8h5v5h3V8h6v9zM15 18v20h15V18', n: 'M13 38q1-13 12-19l-12 2 2-9 11-7q10 5 8 21l-2 12z', b: 'M22.500 5q14 12 0 24q-14-12 0-24M22.500 12v10M17 17h11M13 38h19l-6-9', q: 'M8 10l6 16 8.500-20 8.500 20 6-16-4 28H12z', k: 'M22.500 3v13M17 8h11M12 38V22q10-10 21 0v16zM12 30h21' };
      return `<g style="filter:drop-shadow(0 0 3px ${c})">${P(d[t], w ? '#082a30cc' : '#300824cc')}${line(d[t])}</g>`; },
    'chess-rare2': (t, w) => { const a = w ? '#fffaf0' : '#d8434e', b = w ? '#e3d6bd' : '#9b2430', c = w ? '#c9b894' : '#66121c', e = w ? '#7a6c50' : '#2a060a';
      const f = { p: [['22.500,9 30,18 22.500,24', a], ['22.500,9 15,18 22.500,24', b], ['22.500,24 33,40 22.500,40', c], ['22.500,24 12,40 22.500,40', a]],
        r: [['11,8 22.500,13 22.500,40 14,40', a], ['34,8 22.500,13 22.500,40 31,40', c], ['11,8 17,6 22.500,13', b], ['34,8 28,6 22.500,13', a]],
        n: [['12,19 27,5 29,20', a], ['12,19 29,20 17,26', c], ['27,5 36,40 29,20', b], ['29,20 36,40 13,40', a], ['27,5 22,4 24,10', c]],
        b: [['22.500,4 32,24 22.500,30', a], ['22.500,4 13,24 22.500,30', b], ['22.500,30 34,40 22.500,40', c], ['22.500,30 11,40 22.500,40', a]],
        q: [['6,9 18,24 12,40', a], ['39,9 27,24 33,40', c], ['22.500,4 18,24 27,24', a], ['12,40 18,24 22.500,40', b], ['18,24 27,24 22.500,40', c], ['27,24 33,40 22.500,40', b]],
        k: [['19,3 26,3 26,14 19,14', a], ['13,7 32,7 32,11 13,11', b], ['8,20 22.500,14 22.500,40 13,40', a], ['37,20 22.500,14 22.500,40 32,40', c]] };
      return f[t].map(([pts, fill]) => `<polygon points="${pts.replace(/ /g, ' ')}" fill="${fill}" stroke="${e}" stroke-width="1" stroke-linejoin="round"/>`).join(''); },
    'chess-epic': (t, w) => { const rim = w ? '#e8b85a' : '#6e7480', face = w ? '#fff1cf' : '#20242c', ink = w ? '#6b4310' : '#e8ecf4', teeth = { p: 8, r: 4, n: 10, b: 6, q: 14, k: 12 }[t];
      let gear = ''; for (let i = 0; i < teeth; i++) gear += `<rect x="19.500" y="1.500" width="6" height="8" fill="${rim}" stroke="${ink}" stroke-width="1" transform="rotate(${i * 360 / teeth} 22.500 22.500)"/>`;
      return gear + C(22.500, 22.500, 16.500, rim, ink) + C(22.500, 22.500, 13, face, ink, 1) + small(t, ink, 22.500, 22.500, t === 'p' ? .66 : .62); },
    'chess-epic2': (t, w) => { const f = w ? '#ffe1d2' : '#17567a', e = w ? '#8a3b28' : '#bff4ff';
      const d = { p: P('M22.500 36L7 20q4-12 15.500-12T38 20z', f, e) + P('M22.500 35V9M22 34L12 13M23 34l10-21', 'none', e, 1.200) + P('M14 36h17v5H14z', f, e),
        r: P('M16 41l3-27h7l3 27z', f, e) + P('M15 14h15l-7.500-9z', f, e) + P('M18 24h9M17 32h11', 'none', e, 2.500) + C(22.500, 17.500, 2, '#ffd23f'),
        n: P('M18 41q-9-7 4-13q8-5 0-9l-12 3q0-7 9-10q1-8 8-7l-1 5q12 4 7 17q-3 6-8 9q-4 5 3 5z', f, e) + C(22, 12, 1.800, e),
        b: P('M22.500 3q14 14 7 25h-14q-7-11 7-25z', f, e) + P('M17 28q-6 6-3 13M21 28q0 8-3 13M25 28q0 8 3 13M28 28q7 6 3 13', 'none', e, 2.600, 'stroke-linecap="round"') + C(19, 20, 2, e) + C(26, 20, 2, e),
        q: P('M6 24q0-20 16.500-20T39 24q-5 3-8 0q-4 4-8.500 0q-4.500 4-8.500 0q-3 3-8 0z', f, e) + P('M11 26q-4 6 2 8t-2 8M19 27q4 7-1 14M27 27q-4 7 2 14M34 26q4 6-2 8t2 8', 'none', e, 2.200, 'stroke-linecap="round"'),
        k: P('M12 22q-4-18 10.500-18T33 22q-2 5-4 6q3 8 11 5q-2 8-11 4l-3-6l-1 12h-5l-1-12l-3 6q-9 4-11-4q8 3 11-5q-2-1-4-6z', f, e) + C(18, 17, 2.200, e) + C(27, 17, 2.200, e) + P('M19 3l-1-3 4.500 2L27 0l-1 3z', '#ffd23f', e, 1) };
      return d[t]; },
    'chess-legendary': (t, w) => { const g = uid(); return `<defs>${grad(g, w ? [[0, '#fff6c2'], [.5, '#f0bc38'], [1, '#a8700a']] : [[0, '#9b6be0'], [.5, '#4d2290'], [1, '#1e0844']])}</defs>` + staunton(t, `url(#${g})`, w ? '#5e3c00' : '#f4cf62') +
      P('M12 36h21', 'none', w ? '#a5202f' : '#f4cf62', 2.200) + C(22.500, t === 'k' ? 24 : t === 'r' ? 27 : 28.500, 3, w ? '#e0304e' : '#46f0c0', '#fff', 1) + C(16, 38.500, 1.400, '#fff') + C(29, 38.500, 1.400, '#fff'); },
    'chess-legendary2': (t, w) => { const c1 = w ? '#f4fdff' : '#3fb9d8', c2 = w ? '#bfe9f5' : '#14708f', e = w ? '#2b7b99' : '#d6fbff';
      const shard = (x, y, h, wd) => P(`M${x} ${y}l${wd} ${wd * 1.2}V${y + h}H${x}z`, c2, e, 1) + P(`M${x} ${y}l${-wd} ${wd * 1.2}V${y + h}H${x}z`, c1, e, 1);
      const tall = { p: shard(22.500, 17, 20, 6), r: shard(14.500, 11, 26, 4.500) + shard(30.500, 11, 26, 4.500) + shard(22.500, 19, 18, 4), n: P('M13 37l2-17L8 17l15-12l12 10l-3 22z', c1, e, 1) + P('M23 5l3 32h6l3-22z', c2, e, 1),
        b: shard(22.500, 5, 32, 7) + P('M26 13l-7 10', 'none', e, 2), q: shard(10.500, 14, 23, 4) + shard(34.500, 14, 23, 4) + shard(17, 9, 28, 4) + shard(28, 9, 28, 4) + C(22.500, 7, 3.500, c1, e, 1),
        k: shard(22.500, 13, 24, 7.500) + shard(12.500, 24, 13, 4) + shard(32.500, 24, 13, 4) + P('M20.500 1h4v4h4v4h-4v5h-4V9h-4V5h4z', c1, e, 1) };
      return `<g style="filter:drop-shadow(0 0 2px ${w ? '#bff4ff' : '#1aa6d0'})">${tall[t]}${P('M9 37h27l-3 5H12z', c2, e, 1)}</g>`; },
    'chess-mythic': (t, w) => { const f = w ? '#f6ead0' : '#7d141f', e = w ? '#7a5a1c' : '#ffcf5a', eye = w ? '#c2202f' : '#ffe23a';
      const d = { p: P('M22.500 8q11 9 11 21q-1 9-11 9t-11-9q0-12 11-21z', f, e) + P('M14 22l5 4l4-5l4 5l4-4', 'none', e, 1.600),
        r: P('M10 6l6 7l3-9l3.500 9L26 4l3 9l6-7l-3 14l-2 2v15H15V22l-2-2z', f, e) + P('M19 37v-8q3.500-5 7 0v8z', e),
        n: P('M14 37q-1-9 9-15l-15 2l2-7l12-7l-1-7l8 6l8-7l-3 11q7 12 0 24z', f, e) + C(23, 14, 2.200, eye) + P('M9 24l3 3l2-3', f, e, 1),
        b: P('M22.500 3q2 9 9 13q5 9-1 17q-3 4-8 4q-11 0-11-11q1-5 4-7q0 5 3 6q-4-12 4-22z', f, e) + P('M22.500 20q6 7 0 14q-6-6 0-14z', eye),
        q: P('M22.500 16Q14 2 2 8q7 2 6 8q6-1 6 5q5 0 8.500 5q3.500-5 8.500-5q0-6 6-5q-1-6 6-8q-12-6-20.500 8z', f, e) + P('M17 37l-2-13l5 4l2.500-9l2.500 9l5-4l-2 13z', f, e) + C(22.500, 14, 2.600, eye),
        k: P('M13 17L4 3q12 2 14 10zM32 17l9-14q-12 2-14 10z', f, e) + P('M12 17q10.500-9 21 0l-3 12l-4 3v5h-7v-5l-4-3z', f, e) + C(18, 22, 2.400, eye) + C(27, 22, 2.400, eye) + P('M17 11l1-8l4.500 4L27 3l1 8z', '#ffcf5a', '#6b4a00', 1) };
      return d[t] + P(BASE, f, e); },
    'chess-mythic2': (t, w) => { const f = w ? '#ffe9a0' : '#5a3fd0', e = w ? '#8a5a00' : '#c8f0ff';
      const star = (x, y, r) => P(`M${x} ${y - r}q${r * .18} ${r * .82} ${r} ${r}q${-r * .82} ${r * .18} ${-r} ${r}q${-r * .18} ${-r * .82} ${-r} ${-r}q${r * .82} ${-r * .18} ${r} ${-r}z`, f, e, 1.300);
      let rays = ''; for (let i = 0; i < 10; i++) rays += `<path d="M22.500 2l3 9h-6z" fill="${f}" stroke="${e}" stroke-width="1" transform="rotate(${i * 36} 22.500 22.500)"/>`;
      const d = { p: star(22.500, 24, 13), r: P('M12 24q0-17 10.500-17T33 24z', f, e) + P('M19 8h7v16h-7z', e) + P('M14 25h17l3 16H11z', f, e),
        n: P('M40 6Q20 4 8 24q8-6 12-6q-14 12-14 20q10-12 20-12z', f, e) + C(28, 29, 10, f, e) + C(31, 27, 2, e),
        b: P('M29 5a18 18 0 1 0 8 27a15 15 0 0 1-8-27z', f, e) + star(33, 17, 6),
        q: rays + C(22.500, 22.500, 11.500, f, e) + P('M17 26q5.500 4 11 0', 'none', e, 1.600) + C(19, 20, 1.500, e) + C(26, 20, 1.500, e),
        k: C(22.500, 28, 11, f, e) + `<ellipse cx="22.500" cy="29" rx="20" ry="5.500" fill="none" stroke="${e}" stroke-width="2.200" transform="rotate(-16 22.500 29)"/>` + P('M20 2h5v4h4v5h-4v6h-5v-6h-4V6h4z', f, e, 1.200) };
      return `<g style="filter:drop-shadow(0 0 2px ${w ? '#ffcf5a' : '#38d6ff'})">${d[t]}</g>`; },
  };
  Art.piece = (set, type, white) => SETS[set] ? svg('0 0 45 45', SETS[set](type, white), 'piece-art') : null;
})();
