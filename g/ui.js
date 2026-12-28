/* Draws each game from its view. `send` takes a move; who is looking decides what can be pressed. */
const UI = (() => {
  let stake = 0, spot = '', picked = null, adds = 0, cleared = false; // kept between redraws
  const button = (label, onclick, cls, off) => {
    const b = el('button', cls || '', label);
    b.type = 'button'; b.onclick = onclick; b.disabled = !!off;
    return b;
  };
  const div = (cls, ...kids) => { const d = el('div', cls); d.append(...kids.filter(k => k !== null && k !== undefined && k !== false)); return d; };
  const line = text => el('p', 'say', text);
  const cards = (list, cls, key, seat = 0) => div('cards ' + (cls || ''), ...list.map((c, i) => {
    const face = c ? cardEl(c) : cardEl(null, true);
    if (!key) return face;
    const turned = i < 2 && c && seat < 0 && i === 1; // the dealer's hidden card turning over
    return Fx.play(face, key + ':' + i + ':' + JSON.stringify(c), turned ? 'fx-flip' : 'fx-deal', 550, i < 2 && !turned ? (i * 2 + Math.max(seat, 0)) * 200 : 0);
  }));
  const nameOf = (v, id) => (v.players.find(p => p.id === id) || {}).name || 'Someone';
  const mine = v => v.players.find(p => p.id === v.you);
  const signed = n => (n > 0 ? '+' : '') + n;
  const cardOf = (v, id) => { const p = v.players.find(x => x.id === id) || {}; return namePlate(p.name || 'Someone', p.plate, p.wearing && p.wearing.title); };
  const stackLine = (v, p) => el('div', 'stack', p.chips + ' chips');
  const results = (v, wait = 0) => v.result && Fx.play(div('results', ...v.result.map(r =>
    line((r.id === v.you ? 'You' : nameOf(v, r.id)) + (r.delta > 0 ? ' won ' + r.delta : r.delta < 0 ? ' lost ' + -r.delta : (r.id === v.you ? ' get your' : ' gets their') + ' chips back')))),
    'result:' + v.round, 'fx-pop', 500, wait);
  const roster = (v, extra) => div('roster', ...v.players.map(p => div('seat', cardOf(v, p.id), stackLine(v, p), extra(p))));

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
  /* The amount the next bet will be, built up from the chips you hold. `down` is what is already on the table. */
  function stakeBox(v, redraw, down = 0) {
    const total = mine(v).chips, held = myChips('bank', total), limit = v.max || 1e6;
    const fits = n => n <= total - down && Wallet.canPay(held, down + n);
    if (!stake && !cleared) stake = [5, 1, 25, 100].find(n => n <= limit && fits(n)) || 0;
    if (stake > limit || !fits(stake)) stake = 0;
    return div('stakeBox', el('div', 'muted', 'Your stake'), adds ? Fx.play(el('strong', 'stakeSum', String(stake)), 'stake:' + adds, 'fx-bump', 300) : el('strong', 'stakeSum', String(stake)),
      div('tray', ...DENOMS.filter(n => held[n] && n <= limit).map(n => {
        const b = button('', () => { cleared = false; stake += n; adds++; sound('chip'); redraw(); }, 'pick', stake + n > limit || !fits(stake + n));
        b.setAttribute('aria-label', 'Add ' + n); b.append(chipEl(n), el('small', '', '×' + held[n]));
        return b;
      }), button('Clear', () => { stake = 0; cleared = true; redraw(); }, 'small')),
      changeButton('bank', total, redraw));
  }

  /* Chips lying on the felt: a small pile with the figure under it. */
  const pot = (amount, note, set, key) => {
    const spot = div('betspot' + (amount ? ' live' : ''));
    if (amount) spot.append(Fx.play(chipStacks(amount, set), 'bet:' + key + ':' + amount, 'fx-drop', 450));
    spot.append(el('span', 'betfig', amount ? 'Bet ' + amount : note || ''));
    return spot;
  };

  function blackjack(v, send, host, redraw) {
    const dealer = div('zone', el('div', 'tag', v.dealer.length ? 'Dealer: ' + v.dealerTotal : 'Dealer'),
      v.dealer.length ? cards(v.dealer, '', 'bj:' + v.round + ':d', -1) : div('cards', cardEl(), cardEl()));
    const rules = div('felt-print', el('span', '', 'Blackjack pays 3 to 2'), el('small', '', 'Dealer stands on 17'));
    const hands = div('roster', ...v.hands.map((h, i) => div('seat hand' + (v.turn && v.turn.hand === i ? ' turn' : '') + (h.total > 21 ? ' bust' : ''),
      cardOf(v, h.id), cards(h.cards, 'small-cards', 'bj:' + v.round + ':' + i, i),
      el('div', 'stack', h.total + (h.total > 21 ? ' bust' : '') + ' · bet ' + h.bet + (h.won === undefined ? '' : ' · ' + signed(h.won))))));
    const betting = v.phase !== 'play';
    const waiting = betting && v.players.length ? roster(v, p => pot(v.phase === 'bet' && v.bets[p.id], 'no bet', lookOf(v, p.id, 'chips'), v.round + ':' + p.id)) : null;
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
      } else if (v.can) {
        /* Doubling and splitting put the same again on the table, so your chips must cover both. */
        const total = mine(v).chips, down = v.hands.filter(h => h.id === v.you).reduce((n, h) => n + h.bet, 0);
        const more = v.turn && v.hands[v.turn.hand] ? v.hands[v.turn.hand].bet : 0, short = !Wallet.canPay(myChips('bank', total), down + more);
        controls.push(div('row moves', button('Hit', () => send({ type: 'hit' }), 'primary'), button('Stand', () => send({ type: 'stand' })),
          v.can.double && button('Double', () => send({ type: 'double' }), '', short), v.can.split && button('Split', () => send({ type: 'split' }), '', short)),
          short && (v.can.double || v.can.split) && changeButton('bank', total, redraw));
      }
      else controls.push(line('Waiting for ' + nameOf(v, v.turn.id)));
    }
    const table = div('felt-table bj', dealer, rules, v.hands.length ? hands : waiting, v.phase === 'done' && results(v, 500));
    return div('game-blackjack', table, ...controls);
  }

  const OUTSIDE = [['low', '1-18'], ['even', 'Even'], ['red', 'Red'], ['black', 'Black'], ['odd', 'Odd'], ['high', '19-36'],
    ['d1', '1st 12'], ['d2', '2nd 12'], ['d3', '3rd 12'], ['c1', '2 to 1'], ['c2', '2 to 1'], ['c3', '2 to 1']];
  /* A shop look: your own is what this phone last heard from the bank, anyone else's comes with the table. */
  function lookOf(v, id, kind) {
    const p = v.players.find(x => x.id === id);
    const worn = id === v.you ? (store.get('pd-wearing') || {})[kind] : p && p.wearing && p.wearing[kind];
    return new RegExp('^' + kind + '-[a-z0-9]+$').test(worn) ? worn : '';
  }
  const SPIN = 4600;
  let stopped = null; // redraws the table once the wheel is still
  function roulette(v, send, host, redraw) {
    const colour = Rules.roulette.colour;
    const spin = Art.node('spin', Art.wheel()), done = v.number !== null;
    if (done) {
      const end = Art.turnTo(v.number) + 'deg';
      spin.style.setProperty('--end', end);
      Fx.play(spin, 'spin:' + v.round, 'going', SPIN);
    } else Fx.loop(spin, 'idle', 30000);
    /* Until the wheel is still, chips read as they did before the spin and nobody can bet. */
    const turning = done ? Fx.left('spin:' + v.round, SPIN) : 0;
    clearTimeout(stopped);
    if (turning) {
      stopped = setTimeout(redraw, turning + 30);
      const won = Object.fromEntries((v.result || []).map(r => [r.id, r.delta]));
      v = Object.assign({}, v, { players: v.players.map(p => Object.assign({}, p, { chips: p.chips - (won[p.id] || 0) })) });
    }
    /* One wheel, one ball: those who have bet take turns to lend theirs. */
    const bettors = v.players.map(p => p.id).filter(id => Object.keys(v.bets[id] || {}).length);
    const ballOf = bettors.length ? bettors[(done ? v.round - 1 : v.round) % bettors.length] : v.you;
    /* The ball ends at the top, in the pocket the wheel has turned there. */
    const orbit = Art.node('orbit' + (done ? '' : ' waiting'), Art.ball(lookOf(v, ballOf, 'ball')));
    if (done) Fx.play(orbit, 'orbit:' + v.round, 'going', SPIN);
    else Fx.loop(orbit, 'idle', 3000);
    const wheel = div('wheel', spin, orbit, el('i', 'marker'), done && Fx.play(el('div', 'ball ' + colour(v.number), String(v.number)), 'ball:' + v.round, 'fx-land', 500, SPIN));
    const past = div('past', ...v.history.map((n, i) => i || !done ? el('span', colour(n), String(n)) : Fx.play(el('span', colour(n), String(n)), 'past:' + v.round, 'fx-pop', 400, SPIN)));
    const mineBets = v.bets[v.you] || {}, total = Object.values(mineBets).reduce((a, b) => a + b, 0);
    const controls = [];
    const spinText = v.round ? 'Spin again' : 'Spin';
    if (host) {
      controls.push(roster(v, p => el('div', 'muted', Object.entries(v.bets[p.id] || {}).map(([on, n]) => label(on) + ' ' + n).join(', '))));
      controls.push(button(spinText, () => send({ type: 'spin' }), 'primary wide', !!turning),
        rigBox(v, 'Next spin', Array.from({ length: 37 }, (_, i) => [String(i), 'Land on ' + i]), number => send({ type: 'rig', number })));
    } else if (mine(v)) {
      const down = v.phase === 'bet' ? total : 0;
      const put = on => () => { if (!stake || !Wallet.canPay(myChips('bank', mine(v).chips), down + stake)) return; sound('chip'); send({ type: 'bet', on, amount: stake }); };
      const cell = (on, text, cls) => {
        const b = button(text, put(on), 'cell ' + (cls || ''), !!turning);
        const n = v.phase === 'bet' && mineBets[on];
        if (n) b.append(Fx.play(el('i', '', String(n)), 'cell:' + v.round + ':' + on + ':' + n, 'fx-drop', 450));
        return b;
      };
      const outside = (from, to, cls) => div('outside ' + cls, ...OUTSIDE.slice(from, to).map(([on, text]) => cell(on, text, on)));
      controls.push(stakeBox(v, redraw, v.phase === 'bet' ? total : 0),
        el('div', 'muted', 'Tap where the stake goes' + (v.max < 1e6 ? ' (up to ' + v.max + ' a spin)' : '')),
        div('layout', div('numbers', cell('n0', '0', 'green zero'), ...Array.from({ length: 36 }, (_, i) => cell('n' + (i + 1), String(i + 1), colour(i + 1)))),
          outside(9, 12, 'columns'), outside(6, 9, 'dozens'), outside(0, 6, 'evens')));
      if (v.phase === 'bet' && total) controls.push(div('row', button('Clear bets', () => send({ type: 'clear' }), 'small'),
        v.solo && button('Spin (' + total + ' bet)', () => send({ type: 'spin' }), 'primary')));
    }
    return div('game-roulette', wheel, !v.solo && bettors.length && line((ballOf === v.you ? 'Your' : nameOf(v, ballOf) + '\u2019s') + ' ball'), past, v.phase === 'done' && results(v, SPIN), ...controls);
  }
  const label = on => on[0] === 'n' ? 'No. ' + on.slice(1) : on[0] === 'c' ? 'Column ' + on[1] : (OUTSIDE.find(o => o[0] === on) || [on, on])[1];

  function higher(v, send, host, redraw) {
    const card = v.card ? Fx.play(cardEl(v.card), 'hl:' + JSON.stringify(v.card), 'fx-deal', 500) : cardEl(null, true);
    const next = v.next ? Fx.play(cardEl(v.next), 'hln:' + JSON.stringify([v.card, v.next]), 'fx-flip', 600) : el('div', 'card empty', '?');
    const arrow = v.next ? (v.result && v.result[0].delta > 0 ? 'win' : 'lose') : '';
    const table = div('felt-table hl ' + arrow, div('pile-deck', cardEl(null, true)),
      div('duo', div('slot', el('div', 'tag', 'This card'), card), el('div', 'arrows ' + arrow, '⇅'), div('slot', el('div', 'tag', 'Next card'), next)),
      v.phase === 'done' && results(v, 600));
    const controls = [];
    if (v.phase === 'play') {
      const call = (dir, word, mark) => button('', () => send({ type: 'guess', dir }), 'call-' + dir, !v.back[dir]);
      const up = call('higher', 'Higher'), down = call('lower', 'Lower');
      up.append(el('b', '', '▲ Higher'), el('small', '', v.back.higher ? 'pays ' + v.back.higher : 'no card is higher'));
      down.append(el('b', '', '▼ Lower'), el('small', '', v.back.lower ? 'pays ' + v.back.lower : 'no card is lower'));
      controls.push(line('Stake ' + v.bet + '. A tie loses.'), div('row calls', up, down));
    } else controls.push(stakeBox(v, redraw), button('Bet ' + stake + ' and turn a card', () => send({ type: 'deal', amount: stake }), 'primary wide', !stake));
    return div('game-higher', table, ...controls);
  }

  const RACE = 6000;
  function horses(v, send, host, redraw) {
    const done = v.phase === 'done';
    const track = div('track', ...v.names.map((name, i) => {
      const place = done ? v.order.indexOf(i) : -1;
      /* A horse wears the look of whoever backed it: yours first, then the first backer's. */
      const on = Object.entries(v.bets).filter(([, b]) => b.horse === i).map(([id]) => id);
      if (!host && picked === i && v.phase === 'bet') on.push(v.you);
      const owner = on.includes(v.you) ? v.you : on[0];
      const horse = Art.node('horse' + (done ? ' home' : ''), Art.horse(i, owner === undefined ? '' : lookOf(v, owner, 'horse')));
      if (done) {
        /* Each horse has its own pace, so the lead changes on the way; the finishing order is what was decided. */
        const time = RACE - 1100 + place * 220, surge = k => (v.round * 7 + i * 13 + k * 5) % 11;
        horse.style.setProperty('--end', (100 - place * 8) + '%');
        horse.style.setProperty('--a', (.14 + surge(1) * .012).toFixed(3));
        horse.style.setProperty('--b', (.45 + surge(2) * .022).toFixed(3));
        horse.style.setProperty('--t', time + 'ms');
        horse.style.setProperty('--steps', Math.round(time / 260));
        Fx.play(horse, 'race:' + v.round + ':' + i, 'run', time, 700);
      } else Fx.loop(horse, 'ready', 900);
      const backers = v.phase === 'bet' || done ? Object.entries(v.bets).filter(([, b]) => b.horse === i).map(([id, b]) => nameOf(v, id) + ' ' + b.amount) : [];
      /* Nothing marks the winner until it is past the post. */
      const title = el('b', '', name);
      if (place === 0) title.append(Fx.play(el('span', 'win', ' wins!'), 'won:' + v.round, 'fx-pop', 500, RACE - 500));
      const lane = div('lane' + (place === 0 ? ' first' : ''), title, el('small', '', backers.join(', ')), div('course', horse));
      if (place === 0) Fx.play(lane, 'first:' + v.round, 'fx-first', 300, RACE - 500);
      if (!host && mine(v)) {
        lane.classList.add('pickable');
        if (picked === i) lane.classList.add('chosen');
        lane.onclick = () => { picked = i; redraw(); };
      }
      return lane;
    }));
    const pool = v.phase === 'bet' ? Object.values(v.bets).reduce((n, b) => n + b.amount, 0) : 0;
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
    return div('game-horses', el('div', 'marquee', pool ? 'Pot ' + pool : 'The Emerald Stakes'), done && Fx.play(el('div', 'off', 'They\u2019re off!'), 'off:' + v.round, 'fx-shout', 1200), track, done && results(v, RACE - 500), ...controls);
  }

  /* The parts chess and Battleships share: places, the agreed stake and the result. */
  function duel(v, send, host, board, setupExtra, turnName) {
    const seated = v.seats.includes(v.you), seatNames = v.seats.map(id => nameOf(v, id));
    const out = [line(seatNames.length === 2 ? seatNames.join(' v ') + ' · stake ' + v.stake : 'Stake ' + v.stake + ' · waiting for two players'),
      v.seats.length && div('versus', ...v.seats.map(id => div('who', cardOf(v, id))))];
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
          !agreed && setupExtra, !v.challenge && button('Give up my place', () => send({ type: 'stand' }), 'small'));
      }
    }
    if (v.phase === 'play') out.push(line(turnName === v.you ? 'Your turn' : nameOf(v, turnName) + "'s turn"));
    if (v.phase === 'done') {
      out.push(Fx.play(line(v.winner === null ? v.over + ': a draw' : (v.winner === v.you ? 'You win' : nameOf(v, v.winner) + ' wins') + ' · ' + v.over), 'over:' + v.round + v.over, 'fx-shout-in', 700, 400), results(v, 900));
      if (v.challenge) out.push(button('Back to home', () => { location.href = 'index.html'; }, 'primary wide'));
      else if (!host && mine(v)) out.push(button('Play again', () => send({ type: 'again' }), 'primary wide'));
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
      /* Each side is drawn in its own player's set; without one, the usual symbols. */
      const white = !!p && p === p.toUpperCase();
      const art = p && Art.piece(lookOf(v, v.seats[white ? 0 : 1], 'chess'), p.toLowerCase(), white);
      const b = button('', () => {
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
      const man = art ? Art.node('piece', art) : p ? el('span', 'glyph', PIECE[p.toLowerCase()] + '\uFE0E') : null;
      if (man) {
        b.append(man);
        if (v.last && v.last[1] === i) {
          const from = order.indexOf(v.last[0]), here = order.indexOf(i);
          man.style.setProperty('--dx', (from % 8 - here % 8) * 100 + '%');
          man.style.setProperty('--dy', ((from >> 3) - (here >> 3)) * 100 + '%');
          Fx.play(b, 'move:' + v.board.join(), 'moving', 450);
        } else if (!v.last) Fx.play(man, 'line:' + i + ':' + v.seats.join(), 'fx-drop', 450, (i % 8) * 60);
      }
      if (p) b.setAttribute('aria-label', (p === p.toUpperCase() ? 'white ' : 'black ') + p.toLowerCase());
      return b;
    }));
    const seated = v.seats.includes(v.you);
    const extra = v.phase === 'play' && seated && div('row', button(v.offer && v.offer !== v.you ? 'Accept draw' : v.offer ? 'Draw offered' : 'Offer draw', () => send({ type: 'draw' }), 'small', v.offer === v.you),
      button('Resign', () => { if (confirm('Give up this game?')) send({ type: 'resign' }); }, 'small danger'));
    const parts = duel(v, send, host, [board], null, v.seats[v.turn === 'w' ? 0 : 1]);
    if (v.check && v.phase === 'play') Fx.play(board, 'check:' + v.board.join(), 'fx-shake', 500, 400);
    return div('game-chess', ...parts, v.phase === 'play' && v.check && Fx.play(line('Check!'), 'said:' + v.board.join(), 'fx-shout-in', 700), extra);
  }

  /* Ships are straight runs of squares, so each can be drawn as one picture laid over them. */
  function hull(cells, set, cls) {
    const c = [...cells].sort((a, b) => a - b), down = c.length > 1 && c[1] - c[0] === 10;
    const d = Art.node('hull ' + (cls || ''), Art.ship(set, c.length, down));
    d.style.gridArea = `${Math.floor(c[0] / 10) + 1} / ${c[0] % 10 + 1} / span ${down ? c.length : 1} / span ${down ? 1 : c.length}`;
    return d;
  }
  /* The sunk squares arrive in one list; split it back into ships, longest first. */
  function runs(list) {
    const left = new Set(list), out = [];
    for (const c of [...list].sort((a, b) => a - b)) {
      if (!left.has(c)) continue;
      const step = c % 10 < 9 && left.has(c + 1) ? 1 : 10, run = [];
      for (let x = c; left.has(x) && run.length < 5; x += step) { run.push(x); left.delete(x); if (step === 1 && x % 10 === 9) break; }
      out.push(run);
    }
    return out;
  }
  function battleships(v, send, host) {
    const seated = v.seats.includes(v.you), set = lookOf(v, v.you, 'fleet');
    /* Each sea takes its owner's water, and their ships are drawn in their fleet. */
    const grid = (cls, paint, fire, ships, owner) => {
      const whose = owner + ':' + cls + ':';
      const sea = div('sea ' + cls + ' ' + lookOf(v, owner, 'fleet'), ...[...Array(100).keys()].map(i => {
        const b = button('', () => fire(i), 'sq ' + paint(i), !fire);
        b.dataset.sq = i;
        b.style.gridArea = `${Math.floor(i / 10) + 1} / ${i % 10 + 1}`;
        const shot = ['hit', 'miss', 'sunk'].find(k => paint(i).endsWith(k));
        if (shot) Fx.play(b, whose + i + shot, 'fx-' + shot, 900);
        return b;
      }));
      for (const [n, ship] of (ships || []).entries()) Fx.play(ship, whose + 'ship' + ship.style.gridArea, ship.classList.contains('wreck') ? 'fx-sink' : 'fx-sail', 900, ship.classList.contains('wreck') ? 300 : n * 120);
      sea.append(...(ships || []));
      return sea;
    };
    const fleetGrid = shots => grid('own', i => (v.ships.some(s => s.includes(i)) ? 'ship ' : '') + mark(shots, [], i), null, v.ships.map(s => hull(s, set)), v.you);
    const mark = (shots, sunk, i) => { const s = shots.find(x => x[0] === i); return !s ? '' : sunk.includes(i) ? 'sunk' : s[1] ? 'hit' : 'miss'; };
    const wrecks = (sunk, owner) => runs(sunk).map(r => hull(r, lookOf(v, owner, 'fleet'), 'wreck'));
    const title = (text, owner) => {
      const t = el('div', 'sea-title', text);
      if (owner !== undefined) t.append(Art.node('w-ship', Art.ship(lookOf(v, owner, 'fleet'), 3)));
      return t;
    };
    const boards = [];
    const meSeat = v.seats.indexOf(v.you);
    if (v.phase === 'setup') {
      if (seated) boards.push(title('Your ships'), fleetGrid([]));
      for (const id of v.seats) if (id !== v.you) boards.push(title(nameOf(v, id) + '\u2019s fleet', id));
    } else if (seated) {
      const me = v.seas[meSeat], them = v.seas[1 - meSeat], myTurn = v.phase === 'play' && v.turn === meSeat;
      boards.push(title('Their sea · ' + me.left + ' ships left', them.id),
        grid('theirs' + (myTurn ? ' aiming' : ''), i => mark(me.shots, me.sunk, i), myTurn ? i => { if (!me.shots.some(x => x[0] === i)) send({ type: 'fire', cell: i }); } : null, wrecks(me.sunk, them.id), them.id),
        title('Your ships · ' + them.left + ' left'), fleetGrid(them.shots));
    } else {
      v.seas.forEach((s, n) => { const other = v.seats[1 - n]; boards.push(title(nameOf(v, s.id) + "'s shots", s.id), grid('watch', i => mark(s.shots, s.sunk, i), null, wrecks(s.sunk, other), other)); });
    }
    const shuffle = button('Shuffle my ships', () => send({ type: 'shuffle' }), 'small');
    const resign = v.challenge && v.phase === 'play' && button('Resign', () => { if (confirm('Give up this game?')) send({ type: 'resign' }); }, 'small danger');
    return div('game-battleships', ...duel(v, send, host, boards, shuffle, v.seats[v.turn]), resign);
  }

  return { blackjack, roulette, higher, horses, chess, battleships, get stake() { return stake; } };
})();
