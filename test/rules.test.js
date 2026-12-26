const test = require('node:test');
const assert = require('node:assert');
const BJ = require('../g/blackjack.js'), RL = require('../g/roulette.js'), HL = require('../g/higher.js'),
  HR = require('../g/horses.js'), CH = require('../g/chess.js'), BS = require('../g/battleships.js');

const table = (G, opts, chips = [1000, 1000]) => {
  const s = G.create(opts);
  chips.forEach((c, i) => G.join(s, 'p' + i, 'P' + i, c));
  return s;
};
const delta = (s, id) => (s.result.find(r => r.id === id) || {}).delta;
/* Cards in the order they are dealt. */
const bj = (cards, bets = [10], chips) => {
  const s = table(BJ, { deck: cards.split(' ') }, chips);
  bets.forEach((b, i) => BJ.act(s, 'p' + i, { type: 'bet', amount: b }));
  BJ.act(s, null, { type: 'deal' });
  return s;
};

test('blackjack pays three to two, and a tie returns the bet', () => {
  assert.equal(delta(bj('As 9h Kd 7c'), 'p0'), 15);
  const s = bj('Ts Th 9d 9c'); BJ.act(s, 'p0', { type: 'stand' });
  assert.equal(delta(s, 'p0'), 0);
});
test('blackjack: the dealer draws to 17 and bust hands lose', () => {
  const s = bj('Ts 5h 6h 9d Th 8c Kc 4s', [10, 10]); // p0 T,9  p1 5,T  dealer 6,8
  BJ.act(s, 'p0', { type: 'stand' });
  assert.throws(() => BJ.act(s, 'p0', { type: 'hit' }), /not your turn/i);
  BJ.act(s, 'p1', { type: 'hit' }); // K: bust
  assert.deepEqual([delta(s, 'p0'), delta(s, 'p1'), s.dealer.length], [10, -10, 3]); // dealer 6,8,4
});
test('blackjack: double and split, and never more than the player holds', () => {
  const d = bj('6s Th 5d 7c Kh'); BJ.act(d, 'p0', { type: 'double' });
  assert.equal(delta(d, 'p0'), 20);
  const s = bj('8s Th 8d 7c Th 9c'); BJ.act(s, 'p0', { type: 'split' });
  assert.equal(BJ.staked(s, 'p0'), 20);
  BJ.act(s, 'p0', { type: 'stand' }); BJ.act(s, 'p0', { type: 'stand' });
  assert.equal(delta(s, 'p0'), 10); // 18 beats 17, 17 ties
  const poor = bj('6s Th 5d 7c Kh', [10], [15]);
  assert.throws(() => BJ.act(poor, 'p0', { type: 'double' }), /not enough/i);
  assert.throws(() => BJ.act(table(BJ, { max: 25 }), 'p0', { type: 'bet', amount: 26 }), /limit/i);
});
test('blackjack: a table for the family needs two, and a leaver stands', () => {
  const s = table(BJ, { min: 2 }, [100]);
  BJ.act(s, 'p0', { type: 'bet', amount: 5 });
  assert.throws(() => BJ.act(s, null, { type: 'deal' }), /two/i);
  const t = bj('Ts 9h 9d 8c 9s 7h', [10, 10]);
  assert.equal(BJ.leave(t, 'p0'), false);
  assert.equal(t.turn.id, 'p1');
  assert.ok(!BJ.view(t, 'p1').dealer[1], 'the hole card stays hidden');
});

test('roulette pays 35, 2 and 1 to one, and zero beats the outside bets', () => {
  const spin = n => {
    const s = table(RL, { rand: () => n });
    for (const [on, amount] of [['n7', 1], ['red', 10], ['d1', 10], ['c1', 10], ['even', 10]]) RL.act(s, 'p0', { type: 'bet', on, amount });
    RL.act(s, null, { type: 'spin' });
    return delta(s, 'p0');
  };
  assert.equal(spin(7), 35 + 10 + 20 + 20 - 10);
  assert.equal(spin(0), -41);
  assert.throws(() => RL.act(table(RL, { max: 25 }), 'p0', { type: 'bet', on: 'red', amount: 26 }), /limit/i);
  assert.throws(() => RL.act(table(RL), 'p0', { type: 'bet', on: 'n37', amount: 1 }), /bet/i);
});

test('higher or lower pays by the odds and a tie loses', () => {
  const play = (first, next, dir) => {
    const s = table(HL, { deck: [first, next], max: 25 }, [100]);
    HL.act(s, 'p0', { type: 'deal', amount: 10 });
    HL.act(s, 'p0', { type: 'guess', dir });
    return delta(s, 'p0');
  };
  assert.equal(play('Qs', 'Kh', 'higher'), 53);  // 4 of 51: 127 back
  assert.equal(play('2s', '3h', 'higher'), 0);   // 48 of 51: 10 back
  assert.equal(play('8s', '8h', 'lower'), -10);
  const s = table(HL, { deck: ['As', '2d'] }, [100]);
  HL.act(s, 'p0', { type: 'deal', amount: 10 });
  assert.throws(() => HL.act(s, 'p0', { type: 'guess', dir: 'higher' }), /nothing/i);
});

test('horses: winners share the whole pot, and it always adds up', () => {
  const s = table(HR, { rand: n => n - 1 }, [1000, 1000, 1000]); // fixed dice: the first horse wins
  HR.act(s, 'p0', { type: 'bet', horse: 0, amount: 10 });
  assert.throws(() => HR.act(s, null, { type: 'race' }), /two/i);
  HR.act(s, 'p1', { type: 'bet', horse: 0, amount: 20 });
  HR.act(s, 'p2', { type: 'bet', horse: 3, amount: 11 });
  HR.act(s, null, { type: 'race' });
  assert.equal(s.order[0], 0);
  assert.deepEqual([delta(s, 'p0'), delta(s, 'p1'), delta(s, 'p2')], [3, 8, -11]);
  const t = table(HR, { rand: n => n - 1 });
  HR.act(t, 'p0', { type: 'bet', horse: 2, amount: 5 }); HR.act(t, 'p1', { type: 'bet', horse: 3, amount: 5 });
  HR.act(t, null, { type: 'race' });
  assert.deepEqual(t.result.map(r => r.delta), [0, 0]);
});

const perft = (p, d) => d ? CH.moves(p).reduce((n, m) => n + perft(CH.apply(p, m), d - 1), 0) : 1;
test('chess move generation is exact', () => {
  assert.equal(perft(CH.position(), 3), 8902);
  assert.equal(perft(CH.position('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1'), 2), 2039);
  assert.equal(perft(CH.position('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1'), 3), 2812);
  assert.equal(perft(CH.position('rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8'), 2), 1486);
});
const duel = (G, stake = 50, chips) => {
  const s = table(G, {}, chips);
  G.act(s, null, { type: 'stake', amount: stake });
  for (const id of ['p0', 'p1']) G.act(s, id, { type: 'sit' });
  for (const id of ['p0', 'p1']) G.act(s, id, { type: 'agree' });
  return s;
};
test('chess: checkmate takes the stake, both must agree it first', () => {
  const s = duel(CH), at = q => 'abcdefgh'.indexOf(q[0]) + (8 - q[1]) * 8;
  for (const [id, a, b] of [['p0', 'f2', 'f3'], ['p1', 'e7', 'e5'], ['p0', 'g2', 'g4'], ['p1', 'd8', 'h4']]) CH.act(s, id, { type: 'move', from: at(a), to: at(b) });
  assert.deepEqual([delta(s, 'p0'), delta(s, 'p1'), s.over], [-50, 50, 'Checkmate']);
  const poor = table(CH, {}, [1000, 10]);
  CH.act(poor, null, { type: 'stake', amount: 50 });
  CH.act(poor, 'p1', { type: 'sit' });
  assert.throws(() => CH.act(poor, 'p1', { type: 'agree' }), /not enough/i);
});
test('chess: a draw returns the stake, leaving forfeits, moves must be legal and in turn', () => {
  const s = duel(CH);
  assert.throws(() => CH.act(s, 'p1', { type: 'move', from: 12, to: 28 }), /turn/i);
  assert.throws(() => CH.act(s, 'p0', { type: 'move', from: 52, to: 28 }), /move/i);
  CH.act(s, 'p0', { type: 'draw' }); CH.act(s, 'p1', { type: 'draw' });
  assert.deepEqual(s.result.map(r => r.delta), [0, 0]);
  const t = duel(CH);
  assert.equal(CH.leave(t, 'p0'), false);
  assert.equal(delta(t, 'p1'), 50);
});
test('battleships: ships stay secret and sinking them all wins', () => {
  const s = duel(BS, 20);
  const theirs = s.fleets.p1.flat();
  assert.equal(theirs.length, 17);
  assert.equal(new Set(theirs).size, 17);
  assert.ok(!JSON.stringify(BS.view(s, 'p0')).includes(JSON.stringify(s.fleets.p1[0])));
  assert.equal(BS.view(s, null).ships, null);
  const mine = s.fleets.p0.flat(), water = [...Array(100).keys()].filter(c => !mine.includes(c));
  theirs.forEach((cell, i) => {
    BS.act(s, 'p0', { type: 'fire', cell });
    if (i < theirs.length - 1) BS.act(s, 'p1', { type: 'fire', cell: water[i] });
  });
  assert.deepEqual([delta(s, 'p0'), delta(s, 'p1')], [20, -20]);
});

test('rigging: the dealer can fix the next round only, and players never see it', () => {
  const b = table(BJ, {}, [1000, 1000]);
  BJ.act(b, 'p0', { type: 'bet', amount: 10 }); BJ.act(b, 'p1', { type: 'bet', amount: 10 });
  BJ.act(b, null, { type: 'rig', id: 'p1' });
  assert.ok(!('rig' in BJ.view(b, 'p1')));
  assert.throws(() => BJ.act(b, 'p0', { type: 'rig', id: 'p0' }));
  BJ.act(b, null, { type: 'deal' });
  const hand = b.hands.find(h => h.id === 'p1');
  assert.equal(BJ.total(hand.cards), 21);
  assert.equal(new Set([...b.deck, ...b.dealer, ...b.hands.flatMap(h => h.cards)]).size, 52);
  assert.equal(b.rig, null);
  const r = table(RL, {});
  RL.act(r, 'p0', { type: 'bet', on: 'n17', amount: 1 });
  RL.act(r, null, { type: 'rig', number: 17 }); RL.act(r, null, { type: 'spin' });
  assert.deepEqual([r.number, r.rig], [17, null]);
  for (let i = 0; i < 20; i++) {
    const h = table(HR, {});
    HR.act(h, 'p0', { type: 'bet', horse: 4, amount: 5 }); HR.act(h, 'p1', { type: 'bet', horse: 1, amount: 5 });
    HR.act(h, null, { type: 'rig', horse: 4 }); HR.act(h, null, { type: 'race' });
    assert.deepEqual([h.order[0], new Set(h.order).size, h.rig], [4, 6, null]);
  }
});
