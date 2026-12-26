/* Drawings made in code, so there are no picture files to load. Nothing here ever includes anything a person typed. */
const Art = (() => {
  const svg = (box, body, cls, extra) => `<svg viewBox="${box}" class="${cls || ''}" ${extra || ''} aria-hidden="true">${body}</svg>`;
  const node = (cls, markup) => { const d = document.createElement('div'); d.className = cls; d.innerHTML = markup; return d; };
  let n = 0; const uid = () => 'a' + (++n); // gradient names must not repeat on one page

  /* ---- Fleets. A ship is drawn lying left to right in a box 100 wide per square and 100 tall; bow on the right. ---- */
  const FLEETS = {
    '': L => `<path d="M10 20H${L - 40}Q${L - 2} 50 ${L - 40} 80H10Q0 50 10 20Z" fill="#aab4bb" stroke="#4a555c" stroke-width="4"/>` +
      `<rect x="${L * .3}" y="39" width="${L * .28}" height="22" rx="5" fill="#76828a"/><circle cx="${L * .72}" cy="50" r="9" fill="#4a555c"/><path d="M${L * .72} 50h30" stroke="#4a555c" stroke-width="6"/>`,
    'fleet-common': L => { let s = `<path d="M6 26Q${L * .5} 12 ${L - 30} 30L${L - 4} 50L${L - 30} 70Q${L * .5} 88 6 74Z" fill="#9a6431" stroke="#4d2c10" stroke-width="5"/>` +
      `<path d="M14 40H${L - 34}M14 52H${L - 24}M14 64H${L - 36}" stroke="#6f4320" stroke-width="3"/>`;
      for (let x = 55; x < L - 40; x += 70) s += `<path d="M${x} 6Q${x + 34} 50 ${x} 94Q${x + 12} 50 ${x} 6Z" fill="#f3e8cc" stroke="#b79f6d" stroke-width="2"/><circle cx="${x + 2}" cy="50" r="7" fill="#3d2410"/>`;
      return s + `<path d="M${L - 8} 50h10" stroke="#4d2c10" stroke-width="5"/>`; },
    'fleet-uncommon': L => `<path d="M8 24H${L - 40}L${L - 8} 40V60L${L - 40} 76H8Z" fill="#f4f9ff" stroke="#6b8fae" stroke-width="4"/>` +
      `<path d="M8 24H${L - 40}L${L - 8} 40" fill="none" stroke="#fff" stroke-width="6"/><path d="M${L * .58} 25L${L * .48} 75h24L${L * .58 + 34} 25Z" fill="#ff7a2f"/>` +
      `<rect x="16" y="34" width="${L * .3}" height="32" rx="6" fill="#d8434e"/><path d="M26 44h${L * .2}M26 56h${L * .2}" stroke="#ffe9e9" stroke-width="5" stroke-dasharray="10 7"/>` +
      `<circle cx="${L - 46}" cy="50" r="13" fill="none" stroke="#6b8fae" stroke-width="4"/><path d="M${L - 56} 50h20M${L - 46} 40v20" stroke="#6b8fae" stroke-width="3"/>`,
    'fleet-rare': L => { let s = `<path d="M4 20L30 30H${L - 40}Q${L - 18} 36 ${L - 2} 50Q${L - 18} 64 ${L - 40} 70H30L4 80L12 50Z" fill="#241a14" stroke="#c8a35a" stroke-width="3"/>`;
      for (let x = 62; x < L - 36; x += 64) s += `<path d="M${x - 8} 5Q${x + 30} 30 ${x + 22} 50Q${x + 30} 70 ${x - 8} 95L${x - 2} 72L${x - 14} 62L${x} 50L${x - 14} 36L${x - 2} 28Z" fill="#101010" stroke="#777" stroke-width="2"/>`;
      return s + `<g transform="translate(${L > 210 ? 126 : 62} 50)"><circle r="11" fill="#eee"/><circle cx="-4" cy="-2" r="3" fill="#111"/><circle cx="4" cy="-2" r="3" fill="#111"/><path d="M-5 9h10" stroke="#eee" stroke-width="5"/></g>`; },
    'fleet-epic': L => `<path d="M10 50Q14 28 50 28H${L - 46}Q${L - 6} 32 ${L - 4} 50Q${L - 6} 68 ${L - 46} 72H50Q14 72 10 50Z" fill="#35453f" stroke="#9fd0bd" stroke-width="3"/>` +
      `<path d="M14 50L0 26v48Z" fill="#35453f" stroke="#9fd0bd" stroke-width="3"/><path d="M24 50H${L - 16}" stroke="#1c2724" stroke-width="5"/>` +
      `<rect x="${L * .42}" y="34" width="${Math.max(40, L * .2)}" height="32" rx="16" fill="#54695f" stroke="#c9ffe8" stroke-width="3"/><circle cx="${L * .42 + 20}" cy="50" r="6" fill="#ff5340"/>` +
      `<circle cx="${L - 34}" cy="50" r="5" fill="#c9ffe8"/>`,
    'fleet-legendary': L => { const g = uid(); let s = `<defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff2b0"/><stop offset=".5" stop-color="#e5ab2d"/><stop offset="1" stop-color="#8a5a0a"/></linearGradient></defs>` +
      `<path d="M4 34Q10 14 34 24H${L - 44}Q${L - 30} 30 ${L - 20} 42L${L} 50L${L - 20} 58Q${L - 30} 70 ${L - 44} 76H34Q10 86 4 66Q18 50 4 34Z" fill="url(#${g})" stroke="#5c3a05" stroke-width="4"/>` +
      `<path d="M28 34H${L - 46}M28 66H${L - 46}" stroke="#fff6cf" stroke-width="4" stroke-dasharray="4 10" stroke-linecap="round"/>`;
      for (let x = 56; x < L - 36; x += 58) s += `<path d="M${x} 36l14 14l-14 14l-14-14Z" fill="${(x / 58) % 2 < 1 ? '#e0304e' : '#18a06c'}" stroke="#fff2b0" stroke-width="3"/>`;
      return s; },
    'fleet-mythic': L => { let s = `<g style="filter:drop-shadow(0 0 7px #7dfbe0)"><path d="M2 40Q30 14 70 28Q${L * .5} 8 ${L - 40} 28Q${L - 6} 34 ${L - 2} 50Q${L - 20} 74 ${L - 56} 70Q${L * .5} 92 60 72Q30 90 8 74L26 62L0 54Z" fill="#8ff7df" fill-opacity=".34" stroke="#cbfff2" stroke-width="3"/>`;
      for (let x = 48; x < L - 30; x += 52) s += `<path d="M${x} 30q10 20 0 40" fill="none" stroke="#eafffa" stroke-width="3" opacity=".8"/>`;
      return s + `<circle cx="${L - 38}" cy="42" r="6" fill="#f4ff8a"/><circle cx="${L - 38}" cy="60" r="6" fill="#f4ff8a"/></g>`; },
  };
  /* The whole ship, ready to lay over `len` squares. */
  function ship(set, len, down) {
    const L = len * 100, art = (FLEETS[set] || FLEETS[''])(L);
    return down ? svg(`0 0 100 ${L}`, `<g transform="translate(100 0) rotate(90)">${art}</g>`, 'ship-art', 'preserveAspectRatio="none"')
      : svg(`0 0 ${L} 100`, art, 'ship-art', 'preserveAspectRatio="none"');
  }

  /* ---- Horses: six with their own coats, silks and saddle numbers. ---- */
  const SILKS = [['#e23b4e', '#fff', 'plain', '#7a4421'], ['#2f6fe0', '#ffd23f', 'hoops', '#3a2a22'], ['#f28c28', '#1d1d1d', 'sash', '#b8743a'],
    ['#7b3fb3', '#7df0ff', 'spots', '#1f1b1d'], ['#1f9d5b', '#fff', 'halves', '#d8d2c6'], ['#f4f1e8', '#e23b4e', 'star', '#8a5a34']];
  function horse(i, id) {
    const skin = (Art.HORSES || {})[id] || {};
    const [a, b, pattern, own] = SILKS[i], clip = uid(), hide = uid(), coat = skin.coat || own, hair = skin.hair || '#1c130d';
    const BODY = 'M28 52q4-16 28-12l30 2 16-24q8-10 22 2l4 12-8 4-12-6-8 22q-6 14-26 12l-24-1q-20 1-22-11z';
    const torso = 'M54 20q10-8 22-2l-4 20h-16z';
    const mark = { plain: '', hoops: `<path d="M50 22h32M50 31h32" stroke="${b}" stroke-width="5"/>`, sash: `<path d="M52 16l26 24" stroke="${b}" stroke-width="7"/>`,
      spots: [[60, 22], [70, 26], [62, 33]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.4" fill="${b}"/>`).join(''),
      halves: `<rect x="65" y="10" width="20" height="34" fill="${b}"/>`, star: `<path d="M65 20l2.6 6h6l-5 4 2 7-5.600-4-5.600 4 2-7-5-4h6z" fill="${b}"/>` }[pattern];
    const leg = (x, cls) => `<g class="leg ${cls}" style="transform-origin:${x}px 56px"><path d="M${x - 4} 54l3 18-5 14h7l7-15-2-17z" fill="${coat}"/><path d="M${x - 6} 86h8v4h-9z" fill="#111"/></g>`;
    return svg('0 -6 130 100', (skin.back ? skin.back() : '') + leg(42, 'l2') + leg(92, 'l1') +
      `<path class="tail" d="M32 46Q12 42 2 62Q18 56 34 56Z" fill="${hair}"/>` +
      `<path d="${BODY}" fill="${coat}"${skin.glow ? ` style="filter:drop-shadow(0 0 4px ${skin.glow})"` : ''}/>` +
      (skin.body ? `<clipPath id="${hide}"><path d="${BODY}"/></clipPath><g clip-path="url(#${hide})">${skin.body()}</g>` : '') +
      `<path d="M101 18l2-12 8 10z" fill="${coat}"/><path d="M86 42l16-24" stroke="${hair}" stroke-width="6" stroke-linecap="round"/><circle cx="114" cy="22" r="2.4" fill="#111"/>` +
      leg(48, 'l1') + leg(86, 'l2') +
      `<rect x="52" y="40" width="26" height="16" rx="3" fill="#fbfaf6" stroke="${a}" stroke-width="2"/><text x="65" y="53" text-anchor="middle" font-size="13" font-weight="800" fill="#17231d">${i + 1}</text>` +
      `<clipPath id="${clip}"><path d="${torso}"/></clipPath><path d="${torso}" fill="${a}"/><g clip-path="url(#${clip})">${mark}</g>` +
      `<path d="M62 38l18 6 2 8" fill="none" stroke="#fbfaf6" stroke-width="6" stroke-linecap="round"/><path d="M72 24l18 14" stroke="${a}" stroke-width="6" stroke-linecap="round"/>` +
      `<circle cx="80" cy="11" r="8" fill="#e8b98e"/><path d="M71 11a9 9 0 0118-2l6 3H71z" fill="${b === '#1d1d1d' ? a : b}" stroke="#0006"/>` + (skin.front ? skin.front() : ''), 'horse-art');
  }

  /* ---- A European wheel, pockets in their real order. ---- */
  const ORDER = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
  const REDS = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36];
  function wheel() {
    const step = 360 / 37, at = (deg, r) => { const t = (deg - 90) * Math.PI / 180; return `${(100 + r * Math.cos(t)).toFixed(2)} ${(100 + r * Math.sin(t)).toFixed(2)}`; };
    let out = '<circle cx="100" cy="100" r="99" fill="#3a1c0e"/><circle cx="100" cy="100" r="94" fill="none" stroke="#d8ad5c" stroke-width="3"/>';
    ORDER.forEach((num, i) => {
      const a = i * step - step / 2, b = a + step, fill = num === 0 ? '#14855a' : REDS.includes(num) ? '#b3202e' : '#14130f';
      out += `<path d="M${at(a, 90)}A90 90 0 0 1 ${at(b, 90)}L${at(b, 62)}A62 62 0 0 0 ${at(a, 62)}Z" fill="${fill}" stroke="#d8ad5c" stroke-width=".7"/>` +
        `<text x="100" y="20.5" transform="rotate(${(i * step).toFixed(2)} 100 100)" text-anchor="middle" font-size="8.4" font-weight="700" fill="#fff">${num}</text>`;
    });
    out += '<circle cx="100" cy="100" r="62" fill="#5a2d14" stroke="#d8ad5c" stroke-width="2"/><circle cx="100" cy="100" r="44" fill="#2a140a"/>';
    for (let i = 0; i < 4; i++) out += `<path d="M100 100L${at(i * 90 + 45, 46)}" stroke="#d8ad5c" stroke-width="5" stroke-linecap="round"/><circle cx="${at(i * 90 + 45, 46).split(' ')[0]}" cy="${at(i * 90 + 45, 46).split(' ')[1]}" r="6" fill="#f6dfa0"/>`;
    return svg('0 0 200 200', out + '<circle cx="100" cy="100" r="15" fill="#d8ad5c"/><circle cx="100" cy="100" r="7" fill="#f6dfa0"/>', 'wheel-art');
  }
  /* Degrees to turn the wheel so this number sits under the marker at the top. */
  const turnTo = num => -ORDER.indexOf(num) * 360 / 37;

  return { svg, node, ship, horse, wheel, turnTo, FLEETS };
})();
