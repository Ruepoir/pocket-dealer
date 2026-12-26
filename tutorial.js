/* "How to play": teaches Texas Hold'em from nothing. It covers the game, not the app. Shown over the game so it stays connected. */
(function () {
  const svg = (h, body) => `<svg viewBox="0 0 320 ${h}" class="diagram" role="img">${body}</svg>`;
  const box = (x, y, w, h, fill, r = 8) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`;
  const txt = (x, y, s, size = 12, fill = '#f4f1e8', anchor = 'middle') =>
    `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" text-anchor="${anchor}">${s}</text>`;
  const GOLD = '#f2c14e', CREAM = '#e9e5d8', RED = '#c4533f', DARK = '#17231d', FELT = '#12623f';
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

  const HANDS = [['Royal flush', 'As Ks Qs Js Ts', '10 up to ace, all one suit'], ['Straight flush', '9h 8h 7h 6h 5h', 'Five in a row, all one suit'],
    ['Four of a kind', 'Qs Qh Qd Qc 4s', 'Four cards of one rank'], ['Full house', 'Ks Kh Kd 7c 7s', 'Three of one rank and two of another'],
    ['Flush', 'Ad Jd 8d 6d 2d', 'Five of one suit, in any order'], ['Straight', 'Ts 9h 8d 7c 6s', 'Five in a row, suits mixed'],
    ['Three of a kind', '8s 8h 8d Kc 3s', 'Three cards of one rank'], ['Two pair', 'Js Jh 4d 4c As', 'Two different pairs'],
    ['One pair', 'Ts Th Ad 7c 2s', 'Two cards of one rank'], ['High card', 'Ah Jd 8c 6s 2h', 'None of the above']];
  function rankings() {
    const list = el('ol', 'ranks');
    for (const [name, cards, what] of HANDS) {
      const row = el('li'), shown = el('div', 'cards tiny-cards');
      shown.append(...cards.split(' ').map(c => cardEl(c)));
      row.append(el('span', '', name), shown, el('div', 'muted', what));
      list.append(row);
    }
    return list;
  }

  /* A labelled group of cards, used by the explaining diagrams. */
  function group(label, codes, size = 'small-cards') {
    const g = el('div', 'group'), row = el('div', 'cards ' + size);
    row.append(...codes.split(' ').map(c => cardEl(c)));
    g.append(row, el('div', 'muted', label));
    return g;
  }
  const picture_ = (...parts) => () => { const d = el('div', 'groups'); d.append(...parts.map(a => group(...a))); return d; };
  const idea = picture_(['Your two cards: only you see these', 'As Ks'], ['Five table cards: everyone shares these', 'Ah 7d Ac 9s 2d'],
    ['Your best five: three aces', 'As Ah Ac Ks 9s']);
  const deck = picture_(['Lowest', '2s 3h 4d 5c 6s'], ['Higher', '7h 8d 9c Ts'], ['Highest: jack, queen, king, ace', 'Jh Qd Kc As'],
    ['The four suits: spades, hearts, diamonds, clubs', '7s 7h 7d 7c']);
  const stages = () => {
    const d = el('div', 'groups'), row = el('div', 'board-parts');
    row.append(group('Flop', 'Ah 7d 2c', 'tiny-cards'), group('Turn', '9s', 'tiny-cards'), group('River', 'Kd', 'tiny-cards'));
    d.append(row);
    return d;
  };

  const cardsRow = (codes, cls) => { const r = el('div', 'cards ' + cls); r.append(...codes.map(c => cardEl(c))); return r; };
  const button = (label, cls, onclick) => { const b = el('button', cls, label); b.type = 'button'; b.onclick = onclick; return b; };

  /* A scripted hand against an imaginary opponent. Nothing here touches the real game. */
  function practice() {
    const root = el('div', 'practice');
    const BOARD = ['Ah', '7d', '2c', '9s', 'Kd'], MINE = ['As', 'Ks'], HERS = ['Qh', 'Ac'];
    let step = 0, chips = 995, pot = 15, bet = 0, seen = false;
    const STEPS = [
      { shown: 0, say: 'You and Rosa have two private cards each. Press and hold the button to look at yours.' },
      { shown: 0, say: 'Ace and king is a strong start. Before the deal, you had to put in 5 and Rosa 10. To stay in, you must match her: tap Call to pay 5 more.', go: 'Call', pay: 5, adds: 5 },
      { shown: 3, say: 'This is the flop: the first three table cards, turned over together. Your ace and the table ace make a pair. Rosa checks, meaning she bets nothing. Tap Check to do the same.', go: 'Check' },
      { shown: 4, say: 'This is the turn: the fourth table card. Rosa checks again. Your pair is still good, so tap chips to build a bet. She has to match it or give up.', go: 'Bet', chips: true },
      { shown: 5, say: 'Rosa called. This is the river: the fifth and last table card. A king, so you now have two pairs. Rosa bets 50. Tap Call to match it.', go: 'Call', pay: 50, adds: 100 },
      { shown: 5, say: '', end: true },
    ];
    function draw(note) {
      const s = STEPS[step];
      const board = el('div', 'cards small-cards');
      board.append(...[0, 1, 2, 3, 4].map(i => cardEl(i < s.shown ? BOARD[i] : null)));
      const mine = el('div', 'cards small-cards');
      mine.append(...MINE.map(c => step > 0 || seen ? cardEl(c) : cardEl(null, true)));
      const hers = s.end ? [group('Rosa had one pair of aces', HERS.join(' '))] : [];
      const say = el('p', 'say', note || (s.end
        ? 'This is the showdown: both show their cards. Your two pairs, aces and kings, beat her one pair. You win the pot of ' + pot + ' chips.'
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
        controls.append(button('Play it again', 'target', () => { step = 0; chips = 995; pot = 15; bet = 0; seen = false; draw(); }));
      } else {
        const go = button(s.go, 'target', () => {
          if (s.chips) { chips -= bet; pot += bet * 2; }
          if (s.pay) { chips -= s.pay; pot += s.adds; }
          step++;
          if (STEPS[step].end) chips += pot;
          draw();
        });
        controls.append(button('Fold', 'danger', () => draw('Folding would give up the pot. Your hand is worth playing, so tap ' + s.go + '.')), go);
        if (s.chips) {
          const label = () => { go.textContent = bet ? 'Bet ' + bet : 'Tap a chip first'; go.disabled = !bet; };
          const tray = el('div', 'tray');
          for (const value of [5, 25, 100]) {
            const pick = button('', 'pick', () => { bet = Math.min(200, bet + value); label(); });
            pick.setAttribute('aria-label', 'Add ' + value); pick.append(chipEl(value)); tray.append(pick);
          }
          tray.append(button('Clear', 'small', () => { bet = 0; label(); }));
          controls.prepend(tray); label();
        }
      }
      root.replaceChildren(...hers, board, el('div', 'muted', 'Pot ' + pot), mine, el('div', 'muted', 'Your chips ' + chips), say, controls);
    }
    draw();
    return root;
  }

  /* Tap to move the dealer button and watch the blinds follow. */
  function dealerDemo() {
    const root = el('div'), names = ['Rosa', 'Theo', 'Mina', 'You'];
    let dealer = 0;
    const draw = () => {
      const at = [[160, 26], [268, 135], [160, 222], [52, 135]];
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
    ['What is poker?', idea, ['This is Texas Hold’em, the most popular kind of poker.',
      'You want to win the chips that players bet. All those chips together are called the pot.',
      'You win it by having the best five cards at the end, or by betting so that everyone else gives up.',
      'You make your five from your two cards and the five on the table. Use any five of the seven.']],
    ['The cards', deck, ['A card has a rank (its number or letter) and a suit (its symbol). J is jack, Q is queen, K is king, A is ace.',
      'Ace is the highest. It can also count as 1 in A, 2, 3, 4, 5.', 'No suit is better than another.']],
    ['A hand, step by step', flow, ['One round from dealing to winning is also called a hand.',
      'After each of steps 1 to 4, players take turns to bet. That is a betting round.']],
    ['Flop, turn and river', stages, ['These are the names for the table cards, which are placed face up.',
      'The flop is the first three, shown together.', 'The turn is the fourth card.', 'The river is the fifth and last card.',
      'Each one can change who is winning, so there is a new betting round after each.']],
    ['Dealer and blinds', dealerDemo, ['A marker called the dealer button shows whose turn it is to be the dealer. It moves one place every hand.',
      'Before any cards are seen, the two players after the button must put chips in. These forced bets are the small blind and the big blind.',
      'Before the flop, the player after the big blind goes first. After that, the first player after the button goes first.',
      'With only two players, the one with the button pays the small blind and goes first before the flop only.']],
    ['Your choices', moves, ['On your turn you pick one of these.', 'If someone has bet, you cannot check: call, raise or fold.',
      'A betting round ends when everyone still in has put in the same amount.',
      'If you are all in, you can only win as much from each player as you put in yourself.']],
    ['Winning hands', rankings, ['Best at the top. A hand higher on the list always beats one lower down.',
      'If two players have the same kind, the higher cards win. If they match exactly, the pot is shared.']],
    ['Practice hand', practice, []],
    ['Which hand wins?', quiz, []],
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
  document.addEventListener('click', e => { if (e.target.closest('[data-help]')) { show(0); dialog.showModal(); } });
})();
