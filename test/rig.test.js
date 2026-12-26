const test = require('node:test');
const assert = require('node:assert');
const Poker = require('../engine.js');

test('a rigged seat is dealt a pair of aces, from a whole deck', () => {
  for (let n = 0; n < 20; n++) {
    const g = Poker.createGame();
    const seats = ['a', 'b', 'c'].map(x => Poker.addPlayer(g, x, x).seat);
    Poker.startHand(g, Poker.riggedDeck(g, seats[1]));
    const cards = g.players.flatMap(p => p.cards);
    assert.deepEqual(g.players[1].cards.map(c => c[0]), ['A', 'A']);
    assert.equal(new Set([...cards, ...g.deck]).size, 52);
  }
});
