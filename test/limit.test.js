const test = require('node:test');
const assert = require('node:assert');
const Poker = require('../engine.js');

test('a table with a bet limit never lets anyone put in more than that per betting round', () => {
  const g = Poker.createGame({ maxBet: 50 });
  for (const n of ['a', 'b', 'c']) Poker.addPlayer(g, n, n);
  Poker.startHand(g);
  let seat = g.turnSeat;
  assert.equal(Poker.view(g, seat).you.options.maxTo, 50);
  assert.throws(() => Poker.act(g, seat, 'raise', 51), /not allowed/);
  Poker.act(g, seat, 'raise', 50);
  const next = Poker.view(g, g.turnSeat).you.options;
  assert.equal(next.canRaise, false);
});
