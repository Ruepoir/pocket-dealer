const test = require('node:test');
const assert = require('node:assert');
const P = require('../engine.js');
const H = require('../hints.js');

const view = (hole, board, extra) => Object.assign({ board, pot: 60, currentBet: 20,
  players: [{ seat: 0, chips: 1000, bet: 0, inHand: true }, { seat: 1, chips: 900, bet: 20, inHand: true }],
  you: { seat: 0, cards: hole, options: { toCall: 20, canCheck: false, canRaise: true, minTo: 40, maxTo: 1000 } } }, extra);

test('a strong hand is told to raise a share of the stack', () => {
  const h = H.hint(view(['As', 'Ad'], []));
  assert.equal(h.strength, 'strong');
  assert.match(h.reason, /pair of aces/);
  assert.match(h.suggestion, /putting in \d+ of your 1000 chips/);
});
test('a weak hand facing a big bet is told to fold', () => {
  const v = view(['7s', '2d'], ['Ah', 'Kc', 'Qd']);
  v.you.options.toCall = 500;
  assert.match(H.hint(v).suggestion, /fold/i);
});
test('hands are explained', () => {
  assert.match(H.describe(['As', 'Ks'], ['2s', '7s', '9d']), /one card off a flush/);
  assert.match(H.describe(['3s', '4d'], ['Kh', 'Kc', '9d']), /everyone has it/);
});

test('blinds go up and empty stacks are topped up when the dealer asks', () => {
  const g = P.createGame({ blindsEvery: 2, topUp: true });
  P.addPlayer(g, 'a', 'Ana'); P.addPlayer(g, 'b', 'Ben');
  g.players[0].chips = 0; g.bank['n:ana'].chips = 0;
  for (let i = 0; i < 3; i++) { P.startHand(g); P.act(g, g.turnSeat, 'fold'); }
  assert.equal(g.settings.bb, 20);
  assert.ok(g.players[0].chips > 900);
});
