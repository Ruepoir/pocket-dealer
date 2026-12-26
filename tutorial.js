/* "How to play": teaches each game from nothing (poker in most detail). It covers the games, not the app. Shown over the game so it stays connected. */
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

  /* Tap an answer to one question at a time. Questions: [asked, answers, index of the right one, why]. */
  function ask(questions) {
    return () => {
      const root = el('div');
      let n = 0, right = 0;
      function draw() {
        if (n === questions.length) {
          root.replaceChildren(el('p', 'say', 'You got ' + right + ' of ' + n + '.'), button('Try again', 'target', () => { n = right = 0; draw(); }));
          return;
        }
        const [asked, answers, good, why] = questions[n], result = el('p', 'say', 'Tap your answer.');
        let done = false;
        const choices = answers.map((answer, i) => button(answer, 'choice', () => {
          if (done) return;
          done = true;
          if (i === good) right++;
          result.textContent = (i === good ? 'Correct. ' : 'Not quite. ') + why;
          choices[good].classList.add('winner');
          root.append(button(n === questions.length - 1 ? 'See score' : 'Next question', 'target', () => { n++; draw(); }));
        }));
        root.replaceChildren(el('p', 'say', asked), ...choices, result);
      }
      draw();
      return root;
    };
  }
  const drawing = (h, body) => svg(h, body);
  const squares = (n, size, x0, y0, fill) => Array.from({ length: n * n }, (_, i) =>
    box(x0 + (i % n) * size, y0 + Math.floor(i / n) * size, size, size, fill(Math.floor(i / n), i % n), 0)).join('');
  const BACK = ['♖', '♘', '♗', '♕', '♔', '♗', '♘', '♖'];
  const chessboard = drawing(200, squares(8, 23, 68, 6, (r, c) => (r + c) % 2 ? FELT : CREAM) +
    BACK.map((p, c) => txt(79 + c * 23, 185, p + '&#xFE0E;', 20, (7 + c) % 2 ? '#fff' : DARK) +
      txt(79 + c * 23, 162, '♙&#xFE0E;', 20, (6 + c) % 2 ? '#fff' : DARK)).join(''));
  const fleet = drawing(200, squares(8, 23, 68, 6, (r, c) => (r + c) % 2 ? '#1b5f7a' : '#1f6b88') +
    box(94, 55, 87, 17, CREAM) + box(209, 78, 17, 64, CREAM) + box(71, 147, 41, 17, CREAM) +
    `<circle cx="126" cy="63" r="6" fill="${RED}"/><circle cx="149" cy="109" r="5" fill="#fff"/>`);
  const table = drawing(190, [...Array(12)].map((_, i) => box(4 + i * 26, 40, 24, 30, [1, 3, 5, 7, 9, 12].includes(i + 1) ? RED : DARK, 4) + txt(16 + i * 26, 60, i + 1, 12)).join('') +
    txt(160, 26, 'The numbers go up to 36; 0 is green', 12) +
    [['Red', RED], ['Black', DARK], ['Odd', FELT], ['Even', FELT]].map(([name, fill], i) => box(4 + i * 79, 100, 75, 34, fill) + txt(41 + i * 79, 122, name, 13)).join('') +
    txt(160, 162, 'Outside bets like these win the same again', 12, GOLD) + txt(160, 180, 'A single number wins 35 times your stake', 12, GOLD));
  const track = drawing(150, ['Comet', 'Biscuit', 'Thunder'].map((name, i) => box(4, 10 + i * 44, 312, 38, '#1d5a40') +
    txt(14, 34 + i * 44, name, 13, '#f4f1e8', 'start') + txt([250, 200, 160][i], 37 + i * 44, '♞&#xFE0E;', 28, GOLD)).join('') +
    `<path d="M284 8 v134" stroke="#fff" stroke-width="3" stroke-dasharray="6 5"/>`);

  const BOOKS = {
    poker: PAGES,
    blackjack: [
      ['What is blackjack?', picture_(['You: 19', 'Ts 9h'], ['Dealer: 17', 'Kd 7c']), ['You play against the dealer, not the other players.',
        'Beat the dealer by getting closer to 21 without going over.', 'Going over 21 is called bust, and you lose at once.']],
      ['Card values', picture_(['Worth their number', '2s 5h 9d'], ['Worth 10', 'Th Jc Qs Kd'], ['Ace: 1 or 11', 'As']),
        ['An ace counts as 11 unless that would take you over 21. Then it counts as 1.', 'An ace and a 10-value card from the start is “blackjack”, the best hand. It usually pays one and a half times your bet.']],
      ['Your choices', picture_(['You have 11: a good time to double', '6s 5h'], ['The dealer shows one card', 'Th']), ['Hit: take another card.', 'Stand: stop with what you have.',
        'Double: double your bet and take exactly one more card.', 'Split: two cards of the same rank can become two hands, each with its own bet.',
        'The dealer goes last, takes cards until reaching at least 17, then stops.', 'If you tie, you get your bet back.']],
      ['Have a go', ask([['You have a 10 and a 9. What would you do?', ['Hit', 'Stand'], 1, '19 is strong, and only an ace or a 2 would not bust you.'],
        ['You have a 5 and a 4. What would you do?', ['Hit', 'Stand'], 0, '9 cannot go bust with one more card.'],
        ['What is an ace and a 6 and a 9 worth?', ['16', '26'], 0, 'The ace counts as 1, because 11 would take you over 21.']]), []],
    ],
    roulette: [
      ['What is roulette?', '', ['A ball spins round a wheel and drops into a numbered pocket.', 'Before it lands, you bet chips on where it will stop.',
        'Our wheel has the numbers 0 to 36, with one zero.']],
      ['Where to bet', table, ['Pick a single number, or a whole group such as red, odd or 1 to 18.', 'The more numbers you cover, the more often you win and the less you get.']],
      ['The zero', '', ['0 is green. It is not red, black, odd or even.', 'If the ball lands on 0, those outside bets all lose.', 'That zero is why the house comes out ahead over time.',
        'No spin remembers the last one. Five reds in a row do not make black more likely.']],
      ['Have a go', ask([['You bet 10 on red and the ball lands on a red number. What comes back?', ['20', '360'], 0, 'Your 10 back, plus 10 won.'],
        ['After five reds in a row, is black now more likely?', ['Yes', 'No'], 1, 'Every spin is the same as the first.'],
        ['The ball lands on 0. Does a bet on “even” win?', ['Yes', 'No'], 1, 'Zero loses every outside bet.']]), []],
    ],
    higher: [
      ['What is Higher or Lower?', picture_(['This card is showing', '7h'], ['What comes next?', '2s Qd']), ['One card is face up.', 'Guess whether the next card will be higher or lower.',
        'Guess right and you win. Guess wrong and you lose your bet.']],
      ['The order of cards', deck, ['From lowest to highest: 2 up to 10, then jack, queen, king, ace.', 'Ace is high. Suits do not matter.']],
      ['Playing smart', picture_(['Very likely to go higher', '3c'], ['A real gamble', '8d'], ['Very likely to go lower', 'Kc']),
        ['Look at how many ranks are above and below the card.', 'A safe guess wins less than a risky one.']],
      ['Have a go', ask([['The card is a 3. What is the better guess?', ['Higher', 'Lower'], 0, 'Almost every card beats a 3.'],
        ['The card is a queen. What is the better guess?', ['Higher', 'Lower'], 1, 'Only kings and aces are higher.'],
        ['Which counts as higher?', ['King', 'Ace'], 1, 'Ace is the top card here.']]), []],
    ],
    horses: [
      ['What is horse racing?', track, ['Several horses race to the finish line.', 'Before the start, you pick one and bet chips on it.', 'This is a game for two or more people.']],
      ['Who wins', '', ['Every horse here has the same chance, whatever its name.', 'So no horse is a better pick than another.', 'How much you win depends on what everyone else bet.']],
      ['The pot', '', ['In our family game, everyone’s bets go into one pot.', 'The people who picked the winner share it. If nobody did, everyone gets their bet back.', 'Once the race starts, bets cannot be changed. The horse does the rest.']],
      ['Have a go', ask([['Two of you picked the winner and you bet twice as much. Who gets more?', ['You', 'The other person'], 0, 'The pot is shared by how much each winner bet.'],
        ['Can you change your bet during the race?', ['Yes', 'No'], 1, 'Bets close when the race starts.']]), []],
    ],
    chess: [
      ['What is chess?', chessboard, ['Two players, white and black, take turns moving one piece.', 'White goes first.',
        'You win by checkmate: the enemy king is attacked and cannot escape.']],
      ['How pieces move', '', ['King: one square any way.', 'Queen: any distance, straight or diagonal.', 'Rook: any distance, straight.',
        'Bishop: any distance, diagonally.', 'Knight: an L shape, two one way and one sideways. It can jump.',
        'Pawn: one square forward (two on its first move), but captures diagonally.']],
      ['Special rules', '', ['Castling: the king moves two squares towards a rook, and the rook jumps over it. Neither may have moved, and the king cannot castle out of or through check.',
        'Promotion: a pawn reaching the far end becomes a queen, rook, bishop or knight.', 'En passant: a pawn can capture an enemy pawn that has just moved two squares past it.',
        'Stalemate: no legal move but not in check. It is a draw.']],
      ['Have a go', ask([['Which piece can jump over others?', ['Bishop', 'Knight'], 1, 'Only the knight jumps (apart from the rook when castling).'],
        ['Your king is not in check, but you have no legal move. What is it?', ['A draw', 'A loss'], 0, 'That is stalemate.'],
        ['How does a pawn capture?', ['Straight ahead', 'Diagonally forward'], 1, 'It moves straight but captures diagonally.']]), []],
    ],
    battleships: [
      ['What is Battleships?', fleet, ['Each player hides a fleet of ships on their own grid.', 'You take turns calling out a square on the other grid.',
        'The first to sink every enemy ship wins.']],
      ['Setting up', '', ['Ships go straight across or down, never diagonally.', 'They cannot overlap or hang off the grid.', 'Here your ships are placed for you. Press shuffle until you like the layout.',
        'A usual fleet has ships 5, 4, 3, 3 and 2 squares long.', 'Keep your grid secret.']],
      ['Taking a turn', '', ['Name a square, such as C5: column C, row 5.', 'A hit means part of a ship is there. A miss means water.',
        'A ship sinks when every one of its squares is hit.', 'After a hit, try the squares next to it.']],
      ['Have a go', ask([['You get a hit. Where do you aim next?', ['A square next to it', 'The far corner'], 0, 'The rest of the ship must be beside it.'],
        ['Can a ship be placed diagonally?', ['Yes', 'No'], 1, 'Only across or down.']]), []],
    ],
  };

  const dialog = el('dialog', 'tutorial');
  const title = el('h2'), picture = el('div'), words = el('ul'), count = el('span', 'muted');
  const back = el('button', '', 'Back'), next = el('button', 'primary', 'Next'), close = el('button', 'x', '×');
  close.type = 'button'; close.setAttribute('aria-label', 'Close');
  const top = el('header'), nav = el('div', 'row');
  top.append(count, close); nav.append(back, next);
  dialog.append(top, title, picture, words, nav);
  document.body.append(dialog);
  let page = 0, pages = PAGES;
  function show(n) {
    page = n;
    const [name, art, lines] = pages[n];
    title.textContent = name;
    if (typeof art === 'function') picture.replaceChildren(art());
    else picture.innerHTML = art || ''; // fixed diagrams written above, never user text
    words.replaceChildren(...lines.map(s => el('li', '', s)));
    count.textContent = (n + 1) + ' of ' + pages.length;
    back.disabled = n === 0;
    next.textContent = n === pages.length - 1 ? 'Done' : 'Next';
    dialog.scrollTop = 0;
  }
  back.onclick = () => show(page - 1);
  next.onclick = () => page === pages.length - 1 ? dialog.close() : show(page + 1);
  close.onclick = () => dialog.close();
  document.addEventListener('click', e => {
    const from = e.target.closest('[data-help]');
    if (!from) return;
    const game = BOOKS[from.dataset.help] ? from.dataset.help : 'poker'; // the button at the poker table names none
    pages = BOOKS[game];
    dialog.dataset.game = game;
    show(0); dialog.showModal();
  });
})();
