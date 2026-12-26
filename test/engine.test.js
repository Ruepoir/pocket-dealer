const test = require('node:test');
const assert = require('node:assert');
const P = require('../engine.js');

const table = (...chips) => {
  const g = P.createGame();
  chips.forEach((c, i) => { const p = P.addPlayer(g, 'id' + i, 'P' + i); p.chips = c; g.bank['n:p' + i].chips = g.bank['n:p' + i].boughtIn = c; });
  return g;
};
const sum = g => g.players.reduce((s, p) => s + p.chips + (P.betting(g) ? p.total : 0), 0);
/* holes[i] are player i's cards; board is five cards. */
const stack = (holes, board) => {
  const order = [];
  for (let r = 0; r < 2; r++) holes.forEach(h => order.push(h[r]));
  order.push('2c', board[0], board[1], board[2], '2d', board[3], '2h', board[4]);
  return order.reverse();
};

test('hand ranking', () => {
  const s = c => P.handName(P.evaluate(c.split(' ')));
  assert.equal(s('As Ks Qs Js Ts 2d 3c'), 'Royal flush');
  assert.equal(s('As 2d 3c 4h 5s 9d Jc'), 'Straight');
  assert.equal(s('As Ad Ac Kh Ks Kd 2c'), 'Full house');
  assert.equal(s('2s 7s 9s Js Ks Ad Ac'), 'Flush');
  assert.ok(P.compare(P.evaluate('6s 2d 3c 4h 5s'.split(' ')), P.evaluate('As 2d 3c 4h 5s'.split(' '))) > 0);
});

test('big blind gets the option, then the flop', () => {
  const g = table(1000, 1000, 1000);
  P.startHand(g);
  assert.equal(g.turnSeat, 0);
  P.act(g, 0, 'call'); P.act(g, 1, 'call');
  assert.equal(g.turnSeat, 2);
  assert.equal(P.options(g, 2).canCheck, true);
  P.act(g, 2, 'check');
  assert.equal(g.phase, 'flop');
  assert.equal(g.board.length, 3);
  assert.equal(g.turnSeat, 1);
});

test('heads up: dealer is small blind and acts first before the flop only', () => {
  const g = table(1000, 1000);
  P.startHand(g);
  assert.equal(g.turnSeat, g.dealerSeat);
  P.act(g, 0, 'call'); P.act(g, 1, 'check');
  assert.equal(g.turnSeat, 1);
});

test('everyone folds: big blind wins without showing', () => {
  const g = table(1000, 1000, 1000);
  P.startHand(g);
  P.act(g, 0, 'fold'); P.act(g, 1, 'fold');
  assert.equal(g.phase, 'showdown');
  assert.equal(g.players[2].chips, 1005);
  assert.equal(P.view(g, null).players[2].cards, null);
});

test('side pots with unequal all-ins', () => {
  const g = table(100, 300, 500);
  P.startHand(g, stack([['As', 'Ad'], ['Ks', 'Kd'], ['Qs', 'Qd']], ['3s', '7d', '8c', '9h', 'Jd']));
  P.act(g, 0, 'raise', 100); P.act(g, 1, 'raise', 300); P.act(g, 2, 'call');
  assert.equal(g.phase, 'showdown');
  assert.deepEqual(g.players.map(p => p.chips), [300, 400, 200]);
});

test('uncalled chips come back and are not announced as a win', () => {
  const g = table(1000, 100);
  P.startHand(g, stack([['2s', '7d'], ['As', 'Ad']], ['3s', '8d', '9c', 'Jh', 'Kd']));
  P.act(g, 0, 'raise', 1000); P.act(g, 1, 'call');
  assert.deepEqual(g.players.map(p => p.chips), [900, 200]);
  assert.deepEqual(g.results.map(r => r.seat), [1]);
});

test('short all-in does not reopen raising', () => {
  const g = table(1000, 1000, 150);
  P.startHand(g);
  P.act(g, 0, 'raise', 100); P.act(g, 1, 'call'); P.act(g, 2, 'raise', 150);
  assert.equal(P.options(g, 0).canRaise, false);
  assert.equal(P.options(g, 0).toCall, 50);
});

test('split pot keeps every chip', () => {
  const g = table(1000, 1000, 1000);
  P.startHand(g, stack([['2s', '3d'], ['4s', '5d'], ['6s', '7d']], ['As', 'Ks', 'Qd', 'Jc', 'Th']));
  P.act(g, 0, 'call'); P.act(g, 1, 'fold'); P.act(g, 2, 'check');
  while (P.betting(g)) P.act(g, g.turnSeat, 'check');
  assert.equal(sum(g), 3000);
  assert.equal(g.results.length, 2);
});

test('a player view hides other hands, ids and the deck', () => {
  const g = table(1000, 1000);
  P.startHand(g);
  const json = JSON.stringify(P.view(g, 0));
  assert.ok(!json.includes('id1') && !json.includes('deck'));
  assert.equal(P.view(g, 0).you.cards.length, 2);
  assert.ok(P.view(g, 0).players.every(p => p.cards === null));
});

test('leaving mid-hand, including out of turn', () => {
  const g = table(1000, 1000, 1000);
  P.startHand(g);
  P.removePlayer(g, 2);
  P.act(g, 0, 'call'); P.act(g, 1, 'call');
  assert.equal(g.phase, 'flop');
  while (P.betting(g)) P.act(g, g.turnSeat, 'check');
  P.startHand(g);
  assert.equal(g.players.length, 2);
});

test('5000 random hands never lose chips or get stuck', () => {
  for (let h = 0; h < 5000; h++) {
    const n = 2 + (h % 7);
    const g = table(...Array.from({ length: n }, () => 1 + Math.floor(Math.random() * 600)));
    const before = sum(g);
    P.startHand(g);
    let steps = 0;
    while (P.betting(g)) {
      assert.ok(++steps < 500, 'stuck');
      const seat = g.turnSeat, o = P.options(g, seat), r = Math.random();
      if (r < 0.05) P.forceFold(g, Math.floor(Math.random() * n));
      else if (r < 0.2) P.act(g, seat, 'fold');
      else if (r < 0.6 || !o.canRaise) P.act(g, seat, 'call');
      else P.act(g, seat, 'raise', Math.random() < 0.3 ? o.maxTo : o.minTo);
    }
    assert.equal(sum(g), before);
  }
});

test('chips stay with the username after leaving and after a save and reload', () => {
  let g = table(1000, 1000);
  P.startHand(g); P.act(g, 0, 'fold');
  P.removePlayer(g, 0);
  g = JSON.parse(JSON.stringify(g));
  assert.equal(P.addPlayer(g, 'newdevice', 'p0').chips, 995);
  assert.deepEqual(P.scores(g).map(r => [r.name, r.net, r.wins, r.hands]), [['P1', 5, 1, 1], ['P0', -5, 0, 1]]);
});

test('a connected name cannot be taken, a disconnected one moves to the new device', () => {
  const g = table(1000);
  assert.throws(() => P.addPlayer(g, 'other', 'P0', () => true), /already/);
  assert.equal(P.addPlayer(g, 'other', 'P0', () => false).seat, 0);
  assert.equal(g.players.length, 1);
});

test('starting chips changed before the first hand, and top ups are not counted as winnings', () => {
  const g = P.createGame();
  P.addPlayer(g, 'a', 'Ana');
  P.setStartChips(g, 5000);
  assert.equal(g.players[0].chips, 5000);
  P.addChips(g, 0, 5000);
  assert.equal(P.scores(g)[0].net, 0);
});

test('both blinds leaving early still pays out their chips', () => {
  const g = table(1000, 1000, 1000);
  P.startHand(g);
  P.forceFold(g, 1); P.forceFold(g, 2);
  assert.equal(g.players[0].chips, 1015);
});

test('chips given during a hand arrive when it ends and are not winnings', () => {
  const g = table(1000, 1000);
  P.startHand(g);
  P.addChips(g, 0, 500);
  assert.equal(g.players[0].chips, 995);
  assert.equal(P.view(g, null).players[0].pending, 500);
  P.act(g, 0, 'fold');
  assert.equal(g.players[0].chips, 1495);
  assert.equal(P.scores(g).find(r => r.name === 'P0').net, -5);
});

test('dealer controls: penalty, sitting out, missed hands, button and hints', () => {
  const g = table(1000, 1000, 1000);
  P.takeChips(g, 0, 200);
  assert.equal(g.players[0].chips, 800);
  assert.equal(P.scores(g).find(r => r.name === 'P0').net, -200);
  P.sitOut(g, 1, true);
  P.startHand(g);
  assert.equal(g.players[1].inHand, false);
  assert.equal(g.players[1].cards.length, 0);
  P.takeChips(g, 0, 100);
  assert.equal(g.bank['n:p0'].fine, 100); // waits for the hand to end
  P.act(g, g.turnSeat, 'fold');
  assert.equal(g.bank['n:p0'].fine, 0);
  assert.equal(sum(g), 2700);
  P.sitOut(g, 1, false); P.missHands(g, 2, 1); P.buttonTo(g, 1);
  P.startHand(g);
  assert.equal(g.dealerSeat, 1);
  assert.equal(g.players[2].inHand, false);
  P.act(g, g.turnSeat, 'fold');
  P.startHand(g);
  assert.equal(g.players[2].inHand, true);
  g.players[0].hints = true;
  assert.equal(P.view(g, 0).settings.hints, true);
  assert.equal(P.view(g, 1).settings.hints, false);
});

test('a new lobby starts level and offers returning players their old stack', () => {
  const g = table(1000, 1000);
  P.startHand(g); P.act(g, g.turnSeat, 'fold');
  const next = P.newLobby(g);
  const back = P.addPlayer(next, 'new-id-1', 'P0');
  assert.equal(back.chips, 1000);
  assert.equal(P.view(next, null).players[0].offer, 995);
  assert.equal(P.view(next, back.seat).players[0].offer, 0); // only the dealer is asked
  P.carryOn(next, back.seat, true);
  assert.equal(back.chips, 995);
  P.setStartChips(next, 2000);
  assert.equal(back.chips, 995);
  assert.equal(P.scores(next)[0].allTime, -5);
  const other = P.addPlayer(next, 'new-id-2', 'P1');
  P.carryOn(next, other.seat, false);
  assert.equal(other.chips, 2000);
});

test('buy in sets the stack and only between hands', () => {
  const g = table(1000, 1000);
  P.buyIn(g, 0, 300);
  assert.equal(g.players[0].chips, 300);
  assert.equal(g.bank['n:p0'].chips, 300);
  P.startHand(g);
  assert.throws(() => P.buyIn(g, 0, 900));
});
test('hand deltas add to zero and include a leaver', () => {
  const g = table(1000, 1000, 1000);
  P.startHand(g);
  P.removePlayer(g, 1);
  while (P.betting(g)) P.act(g, g.turnSeat, 'fold');
  assert.equal(g.players.length, 2);
  assert.deepEqual(g.deltas.map(d => d.id).sort(), ['id0', 'id1', 'id2']);
  assert.equal(g.deltas.reduce((s, d) => s + d.delta, 0), 0);
  assert.equal(g.deltas.find(d => d.id === 'id1').delta, -5);
});
test('a pending top up is not part of the delta', () => {
  const g = table(1000, 1000);
  P.startHand(g);
  P.addChips(g, 0, 500);
  P.act(g, 0, 'fold');
  assert.deepEqual(g.deltas.map(d => d.delta), [-5, 5]);
  assert.equal(g.players[0].chips, 1495);
});
test('a 16 letter name is kept whole', () => {
  const g = P.createGame();
  assert.equal(P.addPlayer(g, 'x', 'Abcdefghijklmnop').name, 'Abcdefghijklmnop');
});
