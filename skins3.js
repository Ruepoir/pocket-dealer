/* The third wave of shop looks: fleets, horses, roulette balls and chess sets. All drawn here in code. */
(() => {
  const P = (d, fill, stroke, w = 1.5, extra = '') => `<path d="${d}" fill="${fill}" stroke="${stroke || 'none'}" stroke-width="${w}" stroke-linejoin="round" ${extra}/>`;
  const C = (x, y, r, fill, stroke, w = 1.5, extra = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${stroke || 'none'}" stroke-width="${w}" ${extra}/>`;
  const E = (x, y, rx, ry, fill, stroke, w = 1.5, extra = '') => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" stroke="${stroke || 'none'}" stroke-width="${w}" ${extra}/>`;
  const line = (d, colour, w, extra = '') => P(d, 'none', colour, w, 'stroke-linecap="round" ' + extra);
  const each = (from, to, step, f) => { let out = ''; for (let x = from; x < to; x += step) out += f(x); return out; };

  /* ---- Fleets: 100 per square long and 100 tall, bow on the right. ---- */
  Object.assign(Art.FLEETS, {
    'fleet-common3': L => [22, 40, 58, 76].map((y, i) => `<rect x="${4 + i % 2 * 8}" y="${y - 9}" width="${L - 16}" height="18" rx="9" fill="#9b6a38" stroke="#4a2c10" stroke-width="3"/>` + C(L - 17 + i % 2 * 8, y, 6, '#d9b27a', '#4a2c10', 2)).join('') +
      each(30, L - 20, 62, x => line(`M${x} 10V90`, '#e8d9a8', 6)) + P(`M${L * .42} 14L${L * .42 + 44} 30L${L * .42} 46Z`, '#c2442c', '#4a1608', 3),
    'fleet-uncommon3': L => P(`M4 30Q10 26 18 34Q${L * .5} 76 ${L - 16} 24L${L - 4} 14L${L - 1} 30Q${L - 20} 92 ${L * .5} 90Q22 88 4 30Z`, '#ffd92e', '#8a6a00', 3) +
      line(`M20 42Q${L * .5} 90 ${L - 14} 34`, '#c99a00', 4) + P(`M${L - 16} 24L${L - 4} 14L${L - 1} 30Z`, '#5a3a10') + each(52, L - 30, 46, x => C(x, 68, 3, '#8a5a10')) + P(`M${L * .45} 56V8l30 20l-30 10Z`, '#fffdf2', '#8a6a00', 2),
    'fleet-rare3': L => P(`M2 30H28V44H${L - 50}L${L - 2} 38L${L - 28} 82Q${L * .5} 96 26 84Z`, '#4a2a16', '#1c0c04', 3) + line(`M10 58H${L - 20}`, '#d8a84a', 4) +
      each(42, L - 46, 30, x => C(x, 70, 6, '#140a04', '#d8a84a', 2)) + each(54, L - 30, 62, x => line(`M${x} 2V46`, '#2c1608', 4) + P(`M${x - 24} 8Q${x} 16 ${x + 24} 8Q${x + 16} 24 ${x + 22} 38Q${x} 30 ${x - 24} 38Q${x - 14} 22 ${x - 24} 8Z`, '#16161a', '#000', 2) + C(x, 19, 6, '#f2efe6') + line(`M${x - 8} 26L${x + 8} 34M${x + 8} 26L${x - 8} 34`, '#f2efe6', 2.500)),
    'fleet-epic3': L => P(`M16 50Q40 22 ${L * .5} 24Q${L - 20} 24 ${L - 2} 50Q${L - 20} 80 ${L * .5} 80Q40 80 16 50Z`, '#3c4a3e', '#10180f', 4) + P(`M${L * .42} 26V8H${L * .6}L${L * .64} 26Z`, '#56685a', '#10180f', 3) +
      line(`M${L * .52} 8V0H${L * .57}`, '#10180f', 4) + line(`M16 50L2 30M16 50L2 70M4 38V62`, '#9aa89a', 5) + each(56, L - 34, 34, x => C(x, 52, 7, '#ffe27a', '#10180f', 3)) + each(1, 4, 1, i => C(L - 8 - i * 9, 16 + i * 3 % 9, 4 - i * .6, 'none', '#bff4ff', 2)),
    'fleet-legendary3': L => P(`M2 26Q16 56 34 58H${L - 34}Q${L - 16} 56 ${L - 2} 26Q${L - 4} 80 ${L - 44} 86H44Q4 80 2 26Z`, '#e8b02e', '#6b4a00', 3) + line(`M18 68H${L - 18}`, '#a5202f', 6) +
      `<rect x="${L * .28}" y="30" width="${L * .44}" height="28" fill="#a5202f" stroke="#6b4a00" stroke-width="3"/>` + P(`M${L * .22} 32Q${L * .5} -8 ${L * .78} 32Z`, '#ffd75a', '#6b4a00', 3) +
      each(L * .32, L * .7, 24, x => line(`M${x} 36V56`, '#ffd75a', 5)) + C(L * .5, 8, 6, '#46f0c0', '#fff', 2) + each(40, L - 24, 24, x => line(`M${x} 80l-10 16`, '#c8881a', 4)),
    'fleet-mythic3': L => { let body = line(`M20 50` + each(20, L - 90, 60, x => `q15 -34 30 0t30 0`), '#8a2f8f', 17), curls = each(44, L - 70, 60, x => line(`M${x} 52q-22 30 2 40q16 4 12-10`, '#a8439f', 9) + C(x - 8, 72, 3, '#ffc2e8') + C(x + 1, 90, 3, '#ffc2e8'));
      return `<g style="filter:drop-shadow(0 0 5px #e05ad0)">${curls}${body}` + P(`M${L - 96} 50Q${L - 92} 2 ${L - 46} 6Q${L - 2} 14 ${L - 3} 50Q${L - 2} 86 ${L - 46} 94Q${L - 92} 98 ${L - 96} 50Z`, '#a23aa0', '#3a0a40', 4) +
        [34, 66].map(y => C(L - 34, y, 12, '#ffe23a', '#3a0a40', 3) + E(L - 31, y, 3, 8, '#140014')).join('') + C(L - 70, 26, 5, '#d977d0') + C(L - 74, 66, 7, '#d977d0') + '</g>'; },
  });

  /* ---- Horses. ---- */
  Object.assign(Art.HORSES, {
    'horse-common3': { coat: '#9a4a1e', hair: '#c96a2a', front: () => P('M112 8q8 6 14 22l-6 1q-4-12-12-18z', '#fff') + [38, 98].map(x => line(`M${x} 74l-3 12`, '#fff', 6)).join('') },
    'horse-uncommon3': { coat: '#f2c45a', hair: '#8a4a12', body: () => [[34, 46], [47, 58], [50, 42], [62, 52], [72, 64], [76, 44], [88, 54], [94, 36], [104, 24], [116, 14]].map(([x, y]) => P(`M${x - 6} ${y - 4}l8-3 5 7-4 7-9-1z`, '#8a4a12')).join(''), front: () => line('M106 9l-3-11M113 9l1-11', '#8a4a12', 3.500) + C(103, -3, 3.500, '#5a2c08') + C(114, -3, 3.500, '#5a2c08') },
    'horse-rare3': { coat: '#fdf2f6', hair: '#f08ab4', back: () => line('M66 -6V96', '#d9a022', 5) + line('M66 -6V96', '#fff3c0', 1.500, 'stroke-dasharray="4 5"'), body: () => line('M38 42q14 22 30 4t28 0', '#38b6c8', 5) + [[46, 54], [70, 56], [90, 48]].map(([x, y]) => C(x, y, 3.500, '#ffd23f')).join(''), front: () => P('M104 8q-8-14 6-12q-6 6 2 10z', '#38b6c8') + line('M100 30l14 8', '#d9a022', 3) },
    'horse-epic3': { coat: '#8e99a6', hair: '#39424e', body: () => line('M44 40v28M70 42v26M88 36l10 22M100 16l14 14', '#3a434f', 2) + [[38, 48], [50, 62], [64, 46], [78, 62], [92, 46]].map(([x, y]) => C(x, y, 2, '#e8edf2', '#39424e', 1)).join(''), front: () => `<rect x="108" y="17" width="16" height="7" rx="3" fill="#0b0f16"/>` + line('M111 20.500h10', '#ff3b3b', 3) + line('M106 8V-4', '#39424e', 2.500) + C(106, -4, 3, '#5fe4ff') + [46, 90].map(x => C(x, 56, 6, '#39424e', '#cfd8e2', 2)).join('') },
    'horse-legendary3': { coat: '#e8ae22', hair: '#fff0b0', glow: '#ffd75a', body: () => line('M36 46q22-10 44 4M94 40l12-18', '#fff6c8', 4) + P('M44 66q20 8 40-2', 'none', '#b27a00', 4), back: () => line('M34 48Q10 36 0 58M34 52Q16 50 10 72', '#ffe680', 6), front: () => P('M100 10l2-14 6 8 5-10 4 11 8-5-4 14z', '#ffd23f', '#6b4a00', 1.500) + C(112, 4, 2.500, '#e0304e') },
    'horse-mythic3': { coat: '#bfeefa', hair: '#3f8fc0', glow: '#7fe6ff', back: () => P('M38 46Q14 36 0 50q12 0 10 8q-8 4-6 18q8-14 16-12q-2 10 6 14q0-18 20-22z', '#5fc4e8', '#1d6a94', 1.500), body: () => line('M40 44l12 24M58 40l-6 30M76 46l14 18M96 20l8 22', '#ffffff', 2.500), front: () => P('M96 22L86 8l14 6zM92 32L78 24l16 2zM108 8l4-14 4 16z', '#e8fbff', '#2b7b99', 1.500) + C(114, 22, 3.500, '#1a7fff', '#fff', 1) + [42, 98].map(x => line(`M${x - 8} 92q8-8 16 0`, '#7fe6ff', 3)).join('') },
  });

  /* ---- Roulette balls, in a 40 by 40 box. ---- */
  const svgBall = body => Art.svg('0 0 40 40', body, 'ball-art');
  const BALLS = {
    'ball-common3': C(20, 20, 16, '#f4f6f4', '#9aa09a') + [[13, 13], [20, 11], [27, 13], [10, 20], [17, 18], [24, 18], [30, 20], [13, 26], [20, 25], [27, 26], [17, 31], [24, 31]].map(([x, y]) => C(x, y, 1.700, '#b9c0ba')).join(''),
    'ball-uncommon3': C(20, 20, 16, '#e8741c', '#3a1a02') + line('M4 20H36M20 4V36M9 8q12 12 0 24M31 8q-12 12 0 24', '#3a1a02', 1.800),
    'ball-rare3': C(20, 17, 15, '#cdeeff', '#4a7a9a') + P('M13 24l7-12 7 12z', '#1f8a54') + P('M16 17l4-7 4 7z', '#2fa86b') + [[11, 12], [27, 10], [29, 21], [12, 21], [22, 6]].map(([x, y]) => C(x, y, 1.400, '#fff')).join('') + P('M8 29h24l3 9H5z', '#8a2a22', '#3a0e08') + line('M9 10q4-6 9-6', '#fff', 2),
    'ball-epic3': C(20, 20, 16, '#150a3a', '#9a6bff', 2) + line('M20 20L8 9M20 20l-2 16M20 20l15-4M20 20l9 11M20 20l3-15', '#8fe4ff', 1.400) + line('M20 20l-7-2-1 7-7 3M20 20l6-5 6 1', '#e88aff', 1.800) + C(20, 20, 4.500, '#fff'),
    'ball-legendary3': E(20, 21, 13, 17, '#f0bc38', '#6b4a00') + line('M7 20q6 7 13 0t13 0', '#a5202f', 3) + line('M9 29q11 6 22 0', '#1f7a5a', 2.500) + C(20, 13, 3.500, '#e0304e', '#fff', 1) + C(11, 14, 1.600, '#fff') + C(29, 14, 1.600, '#fff') + E(15, 10, 2.500, 5, '#fff', null, 0, 'opacity=".6"'),
    'ball-mythic3': P('M20 0l3.500 12L34 6l-6 10.500L40 20l-12 3.500L34 34l-10.500-6L20 40l-3.500-12L6 34l6-10.500L0 20l12-3.500L6 6l10.500 6z', '#ff6ad5') + C(20, 20, 11, '#ffd23f') + C(20, 20, 7, '#fff6c0') + C(20, 20, 17, 'none', '#7fe6ff', 1.500, 'stroke-dasharray="3 6"'),
  };
  const ball = Art.ball;
  Art.ball = id => BALLS[id] ? svgBall(BALLS[id]) : ball(id);

  /* ---- Chess sets, in a 45 by 45 box. ---- */
  const BASE = 'M9 41h27v-4l-3-2H12l-3 2z';
  const SHAPE = {
    p: 'M22.500 9a6 6 0 0 1 4 10.500h3v3h-3.500q1 8 6 12.500H13q5-4.500 6-12.500h-3.500v-3h3A6 6 0 0 1 22.500 9z',
    r: 'M11 9h5v4h4V9h5v4h4V9h5v9l-4 3v11l3 3H12l3-3V21l-4-3z',
    n: 'M14 35q0-9 9-15l-8 4-5-3 3-7 8-5 1-4 4 4q10 3 9 17l-1 9z',
    b: 'M22.500 6a3 3 0 0 1 1.500 5.600q9 7 6 15q-1 3-3.500 4l3 4.400H15.500l3-4.400q-2.500-1-3.500-4q-3-8 6-15A3 3 0 0 1 22.500 6z',
    q: 'M8 12l7 12 2-15 5.500 14L28 9l2 15 7-12-4 23H12z',
    k: 'M20.500 4h4v4h4v4h-4v4q14-6 13 5q-1 7-6 9l2 5H11.500l2-5q-5-2-6-9q-1-11 13-5v-4h-4V8h4z',
  };
  /* Where the stars sit for the constellation set: each piece's own outline, point by point. */
  const STARS = { p: [[22, 8], [28, 16], [25, 22], [32, 40], [13, 40], [20, 22], [17, 16]], r: [[11, 8], [18, 14], [27, 14], [34, 8], [30, 22], [33, 40], [12, 40], [15, 22]],
    n: [[10, 22], [22, 4], [34, 16], [32, 40], [15, 40], [24, 22], [15, 26]], b: [[22, 3], [32, 20], [26, 30], [33, 40], [12, 40], [19, 30], [13, 20]],
    q: [[6, 10], [16, 24], [22, 6], [29, 24], [39, 10], [33, 40], [12, 40]], k: [[22, 2], [22, 14], [35, 12], [36, 24], [31, 40], [14, 40], [9, 24], [10, 12], [22, 14], [15, 6], [29, 6], [22, 6]] };
  let n = 0;
  const SETS = {
    'chess-common3': (t, w) => { const f = w ? '#f2e3c6' : '#a83248', s = w ? '#a8632c' : '#ffd9a0';
      return P(SHAPE[t] + BASE, f, w ? '#8a6a3a' : '#4a0e1c', 1) + `<g transform="translate(22.500 24) scale(.8) translate(-22.500 -24)">${P(SHAPE[t], 'none', s, 1.300, 'stroke-dasharray="2.200 2"')}</g>` + C(22.500, 38, 1.800, s); },
    'chess-uncommon3': (t, w) => { const id = 'k' + (++n), a = w ? '#ff5a8a' : '#22b5a0', b = w ? '#fff3f7' : '#6a2fb0', e = w ? '#7a1038' : '#170a36';
      const head = { p: 'M22.500 6a10 10 0 1 1-.1 0z', r: 'M11 6h23v20H11z', n: 'M13 27V16l-7-3 10-10h13q11 6 7 24z', b: 'M22.500 2q15 16 8 22q-8 6-16 0q-7-6 8-22z', q: 'M22.500 2l6 8 11-3-5 11 5 10H6l5-10L6 7l11 3z', k: 'M18 2h9v7h8v9h-8v10h-9V18h-8V9h8z' }[t];
      let stripes = ''; for (let i = -30; i < 45; i += 9) stripes += line(`M${i} 34L${i + 30} -2`, b, 4);
      return `<rect x="20" y="24" width="5" height="14" fill="#fbf7ee" stroke="${e}"/><clipPath id="${id}"><path d="${head}"/></clipPath>` + P(head, a) + `<g clip-path="url(#${id})">${stripes}</g>` + P(head, 'none', e, 1.500) + P('M12 37h21v5H12z', a, e); },
    'chess-rare3': (t, w) => { const f = w ? '#ffd23f' : '#3a7bff', e = w ? '#8a5a00' : '#0a2a70';
      const blow = (x, y, rx, ry, turn = 0) => `<g transform="rotate(${turn} ${x} ${y})">${E(x, y, rx, ry, f, e, 1.200)}${E(x - rx * .35, y - ry * .4, rx * .2, ry * .25, '#fff', null, 0, 'opacity=".85"')}</g>`;
      const d = { p: blow(22.500, 20, 8, 9) + P('M20 30l2.500-2 2.500 2z', f, e) + blow(22.500, 34, 9, 5),
        r: blow(22.500, 33, 12, 6) + blow(22.500, 22, 8, 7) + blow(13, 11, 5, 6) + blow(22.500, 10, 5, 6) + blow(32, 11, 5, 6),
        n: blow(25, 32, 10, 8) + blow(27, 20, 5, 11, 20) + blow(20, 12, 11, 6, -22) + blow(27, 5, 2.500, 5, 30) + C(19, 11, 1.600, e),
        b: blow(22.500, 17, 8, 14) + blow(22.500, 34, 10, 5) + C(22.500, 3, 2, f, e),
        q: blow(12, 14, 5, 8, -30) + blow(33, 14, 5, 8, 30) + blow(17, 11, 4.500, 9, -10) + blow(28, 11, 4.500, 9, 10) + blow(22.500, 26, 10, 8) + blow(22.500, 37, 12, 4),
        k: blow(22.500, 9, 4, 9) + blow(22.500, 8, 11, 3.500) + blow(15, 24, 7, 10, -12) + blow(30, 24, 7, 10, 12) + blow(22.500, 36, 12, 5) };
      return d[t]; },
    'chess-epic3': (t, w) => { const f = w ? '#dfe5ec' : '#4a5260', e = w ? '#4a5260' : '#0d1118', eye = w ? '#1a9fff' : '#ff4a3a';
      const box = (x, y, wd, h, r = 2, fill = f) => `<rect x="${x}" y="${y}" width="${wd}" height="${h}" rx="${r}" fill="${fill}" stroke="${e}" stroke-width="1.500"/>`;
      const eyes = (y, gap = 5, r = 2.200) => C(22.500 - gap, y, r, eye) + C(22.500 + gap, y, r, eye);
      const d = { p: box(14, 16, 17, 13, 6) + eyes(22, 4) + line('M22.500 16V9', e, 2) + C(22.500, 8, 2.500, eye) + box(17, 30, 11, 6),
        r: box(10, 8, 7, 8) + box(28, 8, 7, 8) + box(12, 14, 21, 22, 1) + box(16, 19, 13, 6, 1, e) + C(22.500, 22, 2.200, eye) + line('M16 30h13', e, 2),
        n: P('M16 36V22l-9-2 2-8 12-8h11l4 8-3 24z', f, e) + box(17, 11, 10, 5, 2, e) + C(21, 13.500, 2, eye) + line('M7 17h9M29 4l3-4', e, 2) + C(30, 26, 3, e),
        b: P('M22.500 3l10 14-4 19H16.500L12.500 17z', f, e) + C(22.500, 18, 5.500, e) + C(22.500, 18, 2.800, eye) + line('M16 29h13', e, 2),
        q: line('M12 12L7 4M22.500 9V2M33 12l5-8', e, 2) + [[7, 4], [22.500, 3], [38, 4]].map(([x, y]) => C(x, y, 2.500, eye)).join('') + P('M10 12h25l-4 12 3 12H11l3-12z', f, e) + eyes(17) + box(17, 27, 11, 5, 1, e),
        k: box(20, 1, 5, 11, 1, eye) + box(16, 4, 13, 5, 1, eye) + box(11, 12, 23, 16, 4) + eyes(19, 6, 3) + line('M18 24h9', e, 2) + box(6, 18, 4, 14) + box(35, 18, 4, 14) + box(15, 29, 15, 7) };
      return d[t] + P(BASE, f, e); },
    'chess-legendary3': (t, w) => { const id = 'g' + (++n), panes = w ? ['#ffe37a', '#ffb02e', '#fff3c0', '#ff8a5a'] : ['#2f8fd8', '#8a4fd0', '#1f9d7a', '#3a4fb8'];
      const cuts = [['0,0 24,0 20,22 0,16', 0], ['24,0 45,0 45,19 20,22', 1], ['0,16 20,22 14,45 0,45', 2], ['20,22 45,19 45,45 30,45', 3], ['20,22 30,45 14,45', 1]];
      return `<clipPath id="${id}"><path d="${SHAPE[t]}${BASE}"/></clipPath><g clip-path="url(#${id})">${cuts.map(([pts, i]) => `<polygon points="${pts}" fill="${panes[i]}" stroke="#14100a" stroke-width="1.600"/>`).join('')}</g>` + P(SHAPE[t] + BASE, 'none', '#14100a', 2.400) + line('M17 15l5-4', '#fff', 1.500); },
    'chess-mythic3': (t, w) => { const c = w ? '#ffe9a0' : '#9fd8ff', pts = STARS[t];
      return `<g style="filter:drop-shadow(0 0 2.500px ${w ? '#ffb02e' : '#3a8bff'})">` + P('M' + pts.join('L') + 'Z', w ? '#4a3600cc' : '#0a1650cc', c, 1.400) +
        pts.map(([x, y], i) => i % 2 ? C(x, y, 1.900, c) : P(`M${x} ${y - 3.800}l1.100 2.700 2.700 1.100-2.700 1.100-1.100 2.700-1.100-2.700-2.700-1.100 2.700-1.100z`, '#fff')).join('') + '</g>'; },
  };
  const piece = Art.piece;
  Art.piece = (set, type, white) => SETS[set] ? Art.svg('0 0 45 45', SETS[set](type, white), 'piece-art') : piece(set, type, white);
})();
