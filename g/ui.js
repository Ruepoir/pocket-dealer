/* Draws each game from its view. `send` takes a move; who is looking decides what can be pressed. */
const UI = (() => {
  let stake = 0, spot = '', picked = null; // kept between redraws
  const button = (label, onclick, cls, off) => {
    const b = el('button', cls || '', label);
    b.type = 'button'; b.onclick = onclick; b.disabled = !!off;
    return b;
  };
  const div = (cls, ...kids) => { const d = el('div', cls); d.append(...kids.filter(k => k !== null && k !== undefined && k !== false)); return d; };
  const line = text => el('p', 'say', text);
  const cards = (list, cls) => div('cards ' + (cls || ''), ...list.map(c => c ? cardEl(c) : cardEl(null, true)));
  const nameOf = (v, id) => (v.players.find(p => p.id === id) || {}).name || 'Someone';
  const mine = v => v.players.find(p => p.id === v.you);
  const plateOf = (v, id) => { const p = v.players.find(x => x.id === id); return p && p.plate ? 'plate ' + p.plate : ''; };
  const signed = n => (n > 0 ? '+' : '') + n;
  const results = v => v.result && div('results', ...v.result.map(r =>
    line((r.id === v.you ? 'You' : nameOf(v, r.id)) + (r.delta > 0 ? ' won ' + r.delta : r.delta < 0 ? ' lost ' + -r.delta : (r.id === v.you ? ' get your' : ' gets their') + ' chips back'))));
  const roster = (v, extra) => div('roster', ...v.players.map(p => div('seat', el('div', 'name ' + (p.plate ? 'plate ' + p.plate : ''), p.name), el('div', 'stack', p.chips + ' chips'), extra(p))));

  /* Only ever drawn on the dealer's iPad. */
  const rigBox = (v, label, options, choose) => {
    if (!RIGGING) return null;
    const pick = el('select');
    pick.id = 'rig';
    pick.append(...[['', 'Fair']].concat(options).map(([value, text]) => { const o = el('option', '', text); o.value = value; return o; }));
    pick.value = v.rigged === null || v.rigged === undefined ? '' : String(v.rigged);
    pick.onchange = () => choose(pick.value === '' ? null : pick.value);
    return div('rig', el('label', 'muted', label + ' '), pick);
  };
  /* The amount the next bet will be, built up from chips. */
  function stakeBox(v, redraw) {
    const top = Math.min(v.max || 1e6, mine(v).chips);
    stake = Math.max(0, Math.min(stake || Math.min(5, top), top));
    return div('stakeBox', el('div', 'muted', 'Your stake'), el('strong', 'stakeSum', String(stake)),
      div('tray', ...[1, 5, 25, 100].filter(n => n <= (v.max || 1e6)).map(n => {
        const b = button('', () => { stake = Math.min(top, stake + n); sound('chip'); redraw(); }, 'pick', stake >= top);
        b.setAttribute('aria-label', 'Add ' + n); b.append(chipEl(n));
        return b;
      }), button('Clear', () => { stake = 0; redraw(); }, 'small')));
  }

  function blackjack(v, send, host, redraw) {
    const dealer = div('zone', el('div', 'muted', v.dealer.length ? 'Dealer: ' + v.dealerTotal : 'Dealer'), cards(v.dealer));
    const hands = div('roster', ...v.hands.map((h, i) => div('seat' + (v.turn && v.turn.hand === i ? ' turn' : ''),
      el('div', 'name ' + plateOf(v, h.id), nameOf(v, h.id)), cards(h.cards, 'small-cards'),
      el('div', 'stack', h.total + (h.total > 21 ? ' bust' : '') + ' · bet ' + h.bet + (h.won === undefined ? '' : ' · ' + signed(h.won))))));
    const betting = v.phase !== 'play';
    const waiting = betting && v.players.length ? roster(v, p => el('div', 'muted', v.phase === 'bet' && v.bets[p.id] ? 'Bet ' + v.bets[p.id] : '')) : null;
    const controls = [];
    if (host) {
      if (betting) controls.push(button(v.round ? 'Deal next hand' : 'Deal', () => send({ type: 'deal' }), 'primary wide'));
      else controls.push(button('Stand for ' + nameOf(v, v.turn.id), () => send({ type: 'skip' }), 'small'));
      controls.push(rigBox(v, 'Next deal', v.players.map(p => [p.id, 'Blackjack for ' + p.name]), id => send({ type: 'rig', id })));
    } else if (mine(v)) {
      if (betting) {
        const placed = v.phase === 'bet' && v.bets[v.you];
        controls.push(stakeBox(v, redraw));
        if (v.solo) controls.push(button('Bet ' + stake + ' and deal', () => send({ type: 'deal', amount: stake }), 'primary wide', !stake));
        else controls.push(button(placed ? 'Bet ' + placed + ' placed. Change to ' + stake : 'Place bet of ' + stake, () => send({ type: 'bet', amount: stake }), 'primary wide', !stake));
      } else if (v.can) controls.push(div('row', button('Hit', () => send({ type: 'hit' }), 'primary'), button('Stand', () => send({ type: 'stand' })),
        v.can.double && button('Double', () => send({ type: 'double' })), v.can.split && button('Split', () => send({ type: 'split' }))));
      else controls.push(line('Waiting for ' + nameOf(v, v.turn.id)));
    }
    return div('game-blackjack', dealer, v.hands.length ? hands : waiting, v.phase === 'done' && results(v), ...controls);
  }

  const OUTSIDE = [['low', '1-18'], ['even', 'Even'], ['red', 'Red'], ['black', 'Black'], ['odd', 'Odd'], ['high', '19-36'],
    ['d1', '1st 12'], ['d2', '2nd 12'], ['d3', '3rd 12'], ['c1', 'Column 1'], ['c2', 'Column 2'], ['c3', 'Column 3']];
  function roulette(v, send, host, redraw) {
    const colour = Rules.roulette.colour;
    const ball = v.number === null ? null : el('div', 'ball ' + colour(v.number) + ' spun', String(v.number));
    const past = div('past', ...v.history.map(n => el('span', colour(n), String(n))));
    const mineBets = v.bets[v.you] || {}, total = Object.values(mineBets).reduce((a, b) => a + b, 0);
    const controls = [];
    const spinText = v.round ? 'Spin again' : 'Spin';
    if (host) {
      controls.push(roster(v, p => el('div', 'muted', Object.entries(v.bets[p.id] || {}).map(([on, n]) => label(on) + ' ' + n).join(', '))));
      controls.push(button(spinText, () => send({ type: 'spin' }), 'primary wide'),
        rigBox(v, 'Next spin', Array.from({ length: 37 }, (_, i) => [String(i), 'Land on ' + i]), number => send({ type: 'rig', number })));
    } else if (mine(v)) {
      const put = on => () => { if (!stake) return; sound('chip'); send({ type: 'bet', on, amount: stake }); };
      const cell = (on, text, cls) => {
        const b = button(text, put(on), 'cell ' + (cls || ''));
        const n = v.phase === 'bet' && mineBets[on];
        if (n) b.append(el('i', '', String(n)));
        return b;
      };
      controls.push(stakeBox(v, redraw),
        el('div', 'muted', 'Tap where the stake goes' + (v.max < 1e6 ? ' (up to ' + v.max + ' a spin)' : '')),
        div('numbers', cell('n0', '0', 'green zero'), ...Array.from({ length: 36 }, (_, i) => cell('n' + (i + 1), String(i + 1), colour(i + 1)))),
        div('outside', ...OUTSIDE.map(([on, text]) => cell(on, text, on))));
      if (v.phase === 'bet' && total) controls.push(div('row', button('Clear bets', () => send({ type: 'clear' }), 'small'),
        v.solo && button('Spin (' + total + ' bet)', () => send({ type: 'spin' }), 'primary')));
    }
    return div('game-roulette', ball, past, v.phase === 'done' && results(v), ...controls);
  }
  const label = on => on[0] === 'n' ? 'No. ' + on.slice(1) : (OUTSIDE.find(o => o[0] === on) || [on, on])[1];

  function higher(v, send, host, redraw) {
    const shown = v.card ? [v.card, ...(v.next ? [v.next] : [])] : [null];
    const controls = [];
    if (v.phase === 'play') controls.push(line('Stake ' + v.bet + '. Is the next card higher or lower? A tie loses.'),
      div('row', button('Higher' + (v.back.higher ? ' · pays ' + v.back.higher : ''), () => send({ type: 'guess', dir: 'higher' }), 'primary', !v.back.higher),
        button('Lower' + (v.back.lower ? ' · pays ' + v.back.lower : ''), () => send({ type: 'guess', dir: 'lower' }), 'primary', !v.back.lower)));
    else controls.push(stakeBox(v, redraw), button('Bet ' + stake + ' and turn a card', () => send({ type: 'deal', amount: stake }), 'primary wide', !stake));
    return div('game-higher', div('zone', cards(shown, 'big')), v.phase === 'done' && results(v), ...controls);
  }

  function horses(v, send, host, redraw) {
    const done = v.phase === 'done';
    const track = div('track', ...v.names.map((name, i) => {
      const place = done ? v.order.indexOf(i) : -1;
      const horse = el('span', 'horse' + (done ? ' run' : ''), '🐎');
      if (done) { horse.style.setProperty('--end', (100 - place * 9) + '%'); horse.style.animationDuration = (2 + place * 0.25) + 's'; }
      const backers = v.phase === 'bet' || done ? Object.entries(v.bets).filter(([, b]) => b.horse === i).map(([id, b]) => nameOf(v, id) + ' ' + b.amount) : [];
      const lane = div('lane' + (place === 0 ? ' first' : ''), el('b', '', name + (place === 0 ? ' wins!' : '')), div('course', horse), el('small', '', backers.join(', ')));
      if (!host && mine(v)) {
        lane.classList.add('pickable');
        if (picked === i) lane.classList.add('chosen');
        lane.onclick = () => { picked = i; redraw(); };
      }
      return lane;
    }));
    const pot = v.phase === 'bet' ? Object.values(v.bets).reduce((n, b) => n + b.amount, 0) : 0;
    const controls = [];
    if (host) controls.push(button('Start the race', () => send({ type: 'race' }), 'primary wide', done ? true : Object.keys(v.bets).length < 2),
      done && line('Ask someone to place a bet for the next race.'),
      rigBox(v, 'Next race', v.names.map((n, i) => [String(i), n + ' wins']), horse => send({ type: 'rig', horse })));
    else if (mine(v)) {
      const bet = v.phase === 'bet' && v.bets[v.you];
      controls.push(stakeBox(v, redraw), button(picked === null ? 'Tap a horse' : (bet ? 'Change to ' : 'Back ') + v.names[picked] + ' with ' + stake,
        () => send({ type: 'bet', horse: picked, amount: stake }), 'primary wide', picked === null || !stake),
        bet && line('You backed ' + v.names[bet.horse] + ' with ' + bet.amount));
    }
    return div('game-horses', pot ? line('Pot ' + pot) : null, track, done && results(v), ...controls);
  }

  /* The parts chess and Battleships share: places, the agreed stake and the result. */
  function duel(v, send, host, board, setupExtra, turnName) {
    const seated = v.seats.includes(v.you), seatNames = v.seats.map(id => nameOf(v, id));
    const out = [line(seatNames.length === 2 ? seatNames.join(' v ') + ' · stake ' + v.stake : 'Stake ' + v.stake + ' · waiting for two players')];
    if (host) {
      if (v.phase !== 'play') {
        const input = el('input'); input.type = 'number'; input.min = 0; input.value = v.stake; input.id = 'duelStake';
        input.onchange = () => send({ type: 'stake', amount: input.value });
        out.push(div('stakeBox', el('label', '', 'Stake both players must agree'), input));
      }
    } else if (mine(v) && v.phase === 'setup') {
      if (!seated) out.push(v.seats.length < 2 ? button('Take a place', () => send({ type: 'sit' }), 'primary wide') : line('Both places are taken. You are watching.'));
      else {
        const agreed = v.agreed.includes(v.you);
        out.push(agreed ? line('Waiting for the other player to agree') : button('Agree to play for ' + v.stake, () => send({ type: 'agree' }), 'primary wide'),
          !agreed && setupExtra, button('Give up my place', () => send({ type: 'stand' }), 'small'));
      }
    }
    if (v.phase === 'play') out.push(line(turnName === v.you ? 'Your turn' : nameOf(v, turnName) + "'s turn"));
    if (v.phase === 'done') {
      out.push(line(v.winner === null ? v.over + ': a draw' : (v.winner === v.you ? 'You win' : nameOf(v, v.winner) + ' wins') + ' · ' + v.over), results(v));
      if (!host && mine(v)) out.push(button('Play again', () => send({ type: 'again' }), 'primary wide'));
    }
    return out.concat(board);
  }

  const PIECE = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
  function chess(v, send, host, redraw) {
    const order = [...Array(64).keys()];
    if (v.flip) order.reverse();
    if (spot === '' || !v.legal.some(m => m[0] === spot)) spot = '';
    const board = div('chessboard', ...order.map(i => {
      const p = v.board[i], to = v.legal.find(m => m[0] === spot && m[1] === i);
      const b = button(p ? PIECE[p.toLowerCase()] + '\uFE0E' : '', () => {
        if (to) {
          let promo;
          if (to[2]) promo = (prompt('Promote to: q (queen), r (rook), b (bishop) or n (knight)', 'q') || 'q').toLowerCase()[0];
          const from = spot; spot = '';
          return send({ type: 'move', from, to: i, promo: 'qrbn'.includes(promo) ? promo : undefined });
        }
        spot = v.legal.some(m => m[0] === i) ? i : '';
        redraw();
      }, 'sq ' + ((i % 8 + (i >> 3)) % 2 ? 'dark' : 'light') + (p ? (p === p.toUpperCase() ? ' white' : ' black') : '') +
        (spot === i ? ' chosen' : '') + (to ? ' target-sq' : '') + (v.last && v.last.includes(i) ? ' last' : ''));
      b.dataset.sq = i;
      if (p) b.setAttribute('aria-label', (p === p.toUpperCase() ? 'white ' : 'black ') + p.toLowerCase());
      return b;
    }));
    const seated = v.seats.includes(v.you);
    const extra = v.phase === 'play' && seated && div('row', button(v.offer && v.offer !== v.you ? 'Accept draw' : v.offer ? 'Draw offered' : 'Offer draw', () => send({ type: 'draw' }), 'small', v.offer === v.you),
      button('Resign', () => { if (confirm('Give up this game?')) send({ type: 'resign' }); }, 'small danger'));
    const parts = duel(v, send, host, [board], null, v.seats[v.turn === 'w' ? 0 : 1]);
    return div('game-chess', ...parts, v.phase === 'play' && v.check && line('Check!'), extra);
  }

  function battleships(v, send, host) {
    const seated = v.seats.includes(v.you);
    const grid = (cls, paint, fire) => div('sea ' + cls, ...[...Array(100).keys()].map(i => {
      const b = button('', () => fire(i), 'sq ' + paint(i), !fire);
      b.dataset.sq = i;
      return b;
    }));
    const fleetGrid = shots => grid('own', i => (v.ships.some(s => s.includes(i)) ? 'ship ' : '') + mark(shots, [], i), null);
    const mark = (shots, sunk, i) => { const s = shots.find(x => x[0] === i); return !s ? '' : sunk.includes(i) ? 'sunk' : s[1] ? 'hit' : 'miss'; };
    const boards = [];
    const meSeat = v.seats.indexOf(v.you);
    if (v.phase === 'setup') {
      if (seated) boards.push(el('div', 'muted', 'Your ships'), fleetGrid([]));
    } else if (seated) {
      const me = v.seas[meSeat], them = v.seas[1 - meSeat], myTurn = v.phase === 'play' && v.turn === meSeat;
      boards.push(el('div', 'muted', 'Their sea · ' + me.left + ' ships left'),
        grid('theirs', i => mark(me.shots, me.sunk, i), myTurn ? i => { if (!me.shots.some(x => x[0] === i)) send({ type: 'fire', cell: i }); } : null),
        el('div', 'muted', 'Your ships · ' + them.left + ' left'), fleetGrid(them.shots));
    } else {
      v.seas.forEach(s => boards.push(el('div', 'muted', nameOf(v, s.id) + "'s shots"), grid('watch', i => mark(s.shots, s.sunk, i), null)));
    }
    const shuffle = button('Shuffle my ships', () => send({ type: 'shuffle' }), 'small');
    return div('game-battleships', ...duel(v, send, host, boards, shuffle, v.seats[v.turn]));
  }

  return { blackjack, roulette, higher, horses, chess, battleships, get stake() { return stake; } };
})();
