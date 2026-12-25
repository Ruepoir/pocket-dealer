/* "How to play": a paged guide with diagrams, shown over either screen so the game stays connected. */
(function () {
  const svg = (h, body) => `<svg viewBox="0 0 320 ${h}" class="diagram" role="img">${body}</svg>`;
  const box = (x, y, w, h, fill, r = 8) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`;
  const txt = (x, y, s, size = 12, fill = '#f4f1e8', anchor = 'middle') =>
    `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" text-anchor="${anchor}">${s}</text>`;
  const GOLD = '#f2c14e', CREAM = '#e9e5d8', RED = '#c4533f', DARK = '#17231d', FELT = '#12623f';
  const phone = (x, y, label) => box(x, y, 46, 72, CREAM) + box(x + 4, y + 6, 38, 56, FELT, 4) + txt(x + 23, y + 88, label);
  const line = (x1, y1, x2, y2) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${GOLD}" stroke-width="2" stroke-dasharray="5 4"/>`;

  const setup = svg(290,
    line(160, 130, 45, 60) + line(160, 130, 275, 60) + line(160, 130, 45, 210) + line(160, 130, 275, 210) +
    box(95, 90, 130, 88, CREAM, 10) + box(101, 96, 118, 76, FELT, 6) + txt(160, 130, 'iPad', 18) + txt(160, 150, 'dealer and table') +
    phone(22, 20, 'Player 1') + phone(252, 20, 'Player 2') + phone(22, 176, 'Player 3') + phone(252, 176, 'Player 4'));

  const note = (y, s) => `<line x1="178" y1="${y}" x2="194" y2="${y}" stroke="${GOLD}" stroke-width="2"/>` + txt(198, y + 4, s, 12, '#f4f1e8', 'start');
  const mini = (x, y, w, h) => box(x, y, w, h, CREAM, 4);
  const phoneScreen = svg(330,
    box(10, 4, 168, 322, DARK, 20) + box(18, 14, 152, 302, FELT, 12) +
    txt(30, 34, 'Your name', 11, '#f4f1e8', 'start') + txt(158, 34, 'chips', 11, GOLD, 'end') +
    txt(94, 58, 'Your turn', 13) + [0, 1, 2, 3, 4].map(i => mini(43 + i * 21, 68, 17, 25)).join('') +
    mini(54, 112, 36, 52) + mini(98, 112, 36, 52) +
    box(28, 174, 132, 26, CREAM) + txt(94, 191, 'Hold to see', 11, DARK) +
    box(30, 218, 128, 5, CREAM, 2) + `<circle cx="70" cy="220" r="9" fill="${GOLD}"/>` +
    box(28, 244, 40, 28, RED) + txt(48, 262, 'Fold', 11) + box(74, 244, 40, 28, CREAM) + txt(94, 262, 'Call', 11, DARK) +
    box(120, 244, 40, 28, GOLD) + txt(140, 262, 'Raise', 11, DARK) +
    note(30, 'Your chips') + note(80, 'Shared cards') + note(138, 'Your two cards') + note(187, 'Peek at them') +
    note(220, 'Bet size') + note(258, 'Your move'));

  const step = (y, n, title, detail, cards) => box(4, y, 312, 46, '#1d5a40') +
    `<circle cx="24" cy="${y + 23}" r="11" fill="${GOLD}"/>` + txt(24, y + 27, n, 12, DARK) +
    txt(44, y + 20, title, 13, '#f4f1e8', 'start') + txt(44, y + 36, detail, 11, '#c9d6cd', 'start') +
    Array.from({ length: cards }, (_, i) => box(308 - (cards - i) * 19, y + 10, 16, 26, CREAM, 3)).join('');
  const flow = svg(300,
    step(2, 1, 'Deal', 'Two private cards each', 2) + step(62, 2, 'Flop', 'Three shared cards', 3) +
    step(122, 3, 'Turn', 'A fourth shared card', 4) + step(182, 4, 'River', 'The fifth shared card', 5) +
    step(242, 5, 'Showdown', 'Best five cards win the pot', 0) +
    [48, 108, 168, 228].map(y => `<path d="M154 ${y + 2} h12 l-6 9z" fill="${GOLD}"/>`).join(''));

  const seat = (x, y, tag, label, colour) => `<circle cx="${x}" cy="${y}" r="24" fill="${colour}"/>` + txt(x, y + 5, tag, 14, DARK) + txt(x, y + 42, label, 11);
  const move = (y, colour, ink, name, what) => box(4, y, 90, 38, colour) + txt(49, y + 24, name, 14, ink) + txt(106, y + 24, what, 12, '#f4f1e8', 'start');
  const moves = svg(228,
    move(2, RED, '#fff', 'Fold', 'Give up this hand') + move(48, CREAM, DARK, 'Check', 'Pass, if there is no bet') +
    move(94, CREAM, DARK, 'Call', 'Match the current bet') + move(140, GOLD, DARK, 'Raise', 'Bet more than others') +
    move(186, '#8d2438', '#fff', 'All in', 'Bet every chip you have'));

  const HANDS = [['Royal flush', 'As Ks Qs Js Ts'], ['Straight flush', '9h 8h 7h 6h 5h'], ['Four of a kind', 'Qs Qh Qd Qc 4s'],
    ['Full house', 'Ks Kh Kd 7c 7s'], ['Flush', 'Ad Jd 8d 6d 2d'], ['Straight', 'Ts 9h 8d 7c 6s'],
    ['Three of a kind', '8s 8h 8d Kc 3s'], ['Two pair', 'Js Jh 4d 4c As'], ['One pair', 'Ts Th Ad 7c 2s'], ['High card', 'Ah Jd 8c 6s 2h']];
  function rankings() {
    const list = el('ol', 'ranks');
    for (const [name, cards] of HANDS) {
      const row = el('li'), shown = el('div', 'cards tiny-cards');
      shown.append(...cards.split(' ').map(c => cardEl(c)));
      row.append(el('span', '', name), shown);
      list.append(row);
    }
    return list;
  }

  const cardsRow = (codes, cls) => { const r = el('div', 'cards ' + cls); r.append(...codes.map(c => cardEl(c))); return r; };
  const button = (label, cls, onclick) => { const b = el('button', cls, label); b.type = 'button'; b.onclick = onclick; return b; };

  /* A scripted hand against an imaginary opponent. Nothing here touches the real game. */
  function practice() {
    const root = el('div', 'practice');
    const BOARD = ['Ah', '7d', '2c', '9s', 'Kd'], MINE = ['As', 'Ks'], HERS = ['Qh', 'Ac'];
    let step = 0, chips = 995, pot = 15, bet = 40, seen = false;
    const STEPS = [
      { shown: 0, say: 'You have been dealt two cards. Press and hold the button to look at them.' },
      { shown: 0, say: 'Ace and king: a strong start. Rosa has put in 10 and you have put in 5. Tap Call to match her.', go: 'Call', pay: 5, adds: 5 },
      { shown: 3, say: 'The flop. You have a pair of aces. Rosa checks, so nothing to pay. Tap Check.', go: 'Check' },
      { shown: 4, say: 'The turn. Your pair is still good. Drag the slider to choose a bet, then tap Bet.', go: 'Bet', slider: true },
      { shown: 5, say: 'The river gives you two pair. Rosa calls your bet and bets 50 more. You could Fold, but your hand is strong: tap Call.', go: 'Call', pay: 50, adds: 100 },
      { shown: 5, say: '', end: true },
    ];
    function draw(note) {
      const s = STEPS[step];
      const board = el('div', 'cards small-cards');
      board.append(...[0, 1, 2, 3, 4].map(i => cardEl(i < s.shown ? BOARD[i] : null)));
      const mine = el('div', 'cards small-cards');
      mine.append(...MINE.map(c => step > 0 || seen ? cardEl(c) : cardEl(null, true)));
      const say = el('p', 'say', note || (s.end
        ? 'Showdown. Your two pair, aces and kings, beats her pair of aces. You win ' + (pot) + ' chips.'
        : s.say));
      const controls = el('div', 'row');
      if (step === 0) {
        const hold = button('Hold to see your cards', 'target', null);
        const look = on => { [...mine.children].forEach((c, i) => c.replaceWith(on ? cardEl(MINE[i]) : cardEl(null, true))); };
        hold.addEventListener('pointerdown', e => { e.preventDefault(); seen = 'looking'; look(true); });
        const release = () => { if (seen !== 'looking') return; seen = false; step = 1; draw(); };
        for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) hold.addEventListener(ev, release);
        // Keyboards and screen readers send a click with no pointer.
        hold.onclick = e => { if (e.detail === 0) { step = 1; draw(); } };
        hold.addEventListener('contextmenu', e => e.preventDefault());
        controls.append(hold);
      } else if (s.end) {
        controls.append(button('Play it again', 'target', () => { step = 0; chips = 995; pot = 15; seen = false; draw(); }));
      } else {
        const go = button(s.go, 'target', () => {
          if (s.slider) { chips -= bet; pot += bet * 2; }
          if (s.pay) { chips -= s.pay; pot += s.adds; }
          step++;
          if (STEPS[step].end) chips += pot;
          draw();
        });
        controls.append(button('Fold', 'danger', () => draw('Folding would give up the pot. Your hand is worth playing, so tap ' + s.go + '.')), go);
        if (s.slider) {
          const range = el('input'); range.type = 'range'; range.min = 10; range.max = 100; range.step = 10; range.value = bet;
          range.setAttribute('aria-label', 'Bet size');
          const set = () => { bet = Number(range.value); go.textContent = 'Bet ' + bet; };
          range.oninput = set; set();
          controls.prepend(range);
        }
      }
      root.replaceChildren(board, el('div', 'muted', 'Pot ' + pot), mine, el('div', 'muted', 'Your chips ' + chips), say, controls);
    }
    draw();
    return root;
  }

  /* Tap to move the dealer button and watch the blinds follow. */
  function dealerDemo() {
    const root = el('div'), names = ['Rosa', 'Theo', 'Mina', 'You'];
    let dealer = 0;
    const draw = () => {
      const at = [[160, 26], [280, 135], [160, 222], [40, 135]];
      const roles = [['D', 'Dealer', '#fbfaf6'], ['SB', 'Small blind', GOLD], ['BB', 'Big blind', GOLD], ['1st', 'Acts first', CREAM]];
      const picture = el('div');
      picture.innerHTML = svg(290, `<ellipse cx="160" cy="135" rx="105" ry="62" fill="${FELT}" stroke="#5b3a22" stroke-width="10"/>` +
        txt(160, 132, 'Play goes', 12) + txt(160, 150, 'clockwise ↻', 14, GOLD) +
        at.map(([x, y], i) => { const r = roles[(i - dealer + 4) % 4]; return seat(x, y, r[0], names[i] + ': ' + r[1], r[2]); }).join(''));
      root.replaceChildren(picture, button('Deal the next hand', 'target', () => { dealer = (dealer + 1) % 4; draw(); }));
    };
    draw();
    return root;
  }

  function quiz() {
    const QUESTIONS = [['Flush', '2h 6h 9h Jh Kh', 'Straight', '5s 6d 7c 8h 9s', 0],
      ['Two pair', 'As Ad Ks Kd 4c', 'Three of a kind', '3s 3h 3d 8c 9s', 1],
      ['Flush', 'Ac Qc 9c 5c 3c', 'Full house', '2s 2h 2d 4c 4s', 1]];
    const root = el('div');
    let n = 0, right = 0;
    function draw() {
      if (n === QUESTIONS.length) {
        root.replaceChildren(el('p', 'say', 'You got ' + right + ' of ' + n + '.'), button('Try again', 'target', () => { n = right = 0; draw(); }));
        return;
      }
      const q = QUESTIONS[n], result = el('p', 'say', 'Tap the hand that wins.');
      let answered = false;
      const choices = [0, 1].map(i => {
        const b = button('', 'choice', () => {
          if (answered) return;
          answered = true;
          const ok = i === q[4];
          if (ok) right++;
          result.textContent = (ok ? 'Correct. ' : 'Not quite. ') + q[q[4] * 2] + ' beats ' + q[(1 - q[4]) * 2].toLowerCase() + '.';
          choices[q[4]].classList.add('winner');
          root.append(button(n === QUESTIONS.length - 1 ? 'See score' : 'Next question', 'target', () => { n++; draw(); }));
        });
        b.append(cardsRow(q[i * 2 + 1].split(' '), 'tiny-cards'));
        b.setAttribute('aria-label', q[i * 2]);
        return b;
      });
      root.replaceChildren(...choices, result);
    }
    draw();
    return root;
  }

  const PAGES = [
    ['Set up the table', setup, ['Open Pocket Dealer on the iPad and put it where everyone can see.',
      'Each player scans the QR code, or types the table code, then enters their name.',
      'Choose starting chips and blinds, then tap Deal. You need at least two players.']],
    ['Your phone', phoneScreen, ['Hold the button to see your cards, and let go to hide them.',
      'The move buttons only appear on your turn.']],
    ['A hand, step by step', flow, ['There is a round of betting after steps 1 to 4.',
      'Use any five of your two cards and the five shared ones. If everyone else folds, you win without showing.']],
    ['Dealer and blinds', dealerDemo, ['The two players after the dealer put in forced bets, called blinds.',
      'After the flop, the first player still in after the dealer acts first.',
      'With two players, the dealer is the small blind and acts first before the flop only.',
      'The dealer moves on one place each hand. The iPad does all of this for you.']],
    ['Your moves', moves, ['Drag the slider, or tap Min, Pot or All in, to set the size of a bet or raise.']],
    ['Winning hands', rankings, ['Best at the top. Equal hands are settled by the higher cards, or split the pot.']],
    ['Practice hand', practice, []],
    ['Which hand wins?', quiz, []],
    ['Running the table', null, ['Tap a player on the iPad to fold for them, add chips or remove them.',
      'Scores shows everyone’s chips, how far up or down they are, and hands won.',
      'Table settings changes the blinds or resets all scores.',
      'Chips are saved against each name, so use the same name next time.']],
  ];

  const dialog = el('dialog', 'tutorial');
  const title = el('h2'), picture = el('div'), words = el('ul'), count = el('span', 'muted');
  const back = el('button', '', 'Back'), next = el('button', 'primary', 'Next'), close = el('button', 'small', 'Close');
  const top = el('header'), nav = el('div', 'row');
  top.append(count, close); nav.append(back, next);
  dialog.append(top, title, picture, words, nav);
  document.body.append(dialog);
  let page = 0;
  function show(n) {
    page = n;
    const [name, art, lines] = PAGES[n];
    title.textContent = name;
    if (typeof art === 'function') picture.replaceChildren(art());
    else picture.innerHTML = art || ''; // fixed diagrams written above, never user text
    words.replaceChildren(...lines.map(s => el('li', '', s)));
    count.textContent = (n + 1) + ' of ' + PAGES.length;
    back.disabled = n === 0;
    next.textContent = n === PAGES.length - 1 ? 'Done' : 'Next';
    dialog.scrollTop = 0;
  }
  back.onclick = () => show(page - 1);
  next.onclick = () => page === PAGES.length - 1 ? dialog.close() : show(page + 1);
  close.onclick = () => dialog.close();
  for (const b of document.querySelectorAll('[data-help]')) b.onclick = () => { show(0); dialog.showModal(); };
})();
