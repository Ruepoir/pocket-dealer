const test = require('node:test');
const assert = require('node:assert');
const Poker = require('../engine.js');

/* Everyone calls or checks to the river, so the cards alone decide it. */
function playOut(g) {
  for (let n = 0; n < 200 && Poker.betting(g); n++) Poker.act(g, g.turnSeat, 'call');
}
const table = names => { const g = Poker.createGame(); return { g, seats: names.map(x => Poker.addPlayer(g, x, x).seat) }; };
const rank = c => c[0];

test('the favoured seat wins the whole pot, whoever it is and however many play', () => {
  for (let n = 0; n < 300; n++) {
    const { g, seats } = table('abcdefgh'.slice(0, 2 + n % 7).split(''));
    const fav = seats[n % seats.length];
    Poker.startHand(g, Poker.riggedDeck(g, fav));
    const all = g.deck.concat(g.players.flatMap(p => p.cards));
    assert.equal(new Set(all).size, 52);
    playOut(g);
    assert.deepEqual([...new Set(g.results.map(r => r.seat))], [fav], 'hand ' + n);
  }
});

test('the hand and the flop both help: at least three of a kind by the flop, using their own cards', () => {
  for (let n = 0; n < 100; n++) {
    const { g, seats } = table(['a', 'b', 'c']);
    Poker.startHand(g, Poker.riggedDeck(g, seats[1]));
    const mine = g.players[1].cards.slice();
    playOut(g);
    const flop = g.board.slice(0, 3);
    assert.ok(Poker.evaluate(mine.concat(flop))[0] >= 3, mine + ' / ' + flop);
    assert.ok(flop.some(c => mine.map(rank).includes(rank(c))) || rank(mine[0]) === rank(mine[1]), mine + ' / ' + flop);
  }
});

test('it still works when a broke player is about to be topped up into the hand', () => {
  for (let n = 0; n < 30; n++) {
    const { g, seats } = table(['a', 'b', 'c']);
    g.settings.topUp = true;
    g.players[0].chips = 0;
    Poker.startHand(g, Poker.riggedDeck(g, seats[2]));
    playOut(g);
    assert.deepEqual([...new Set(g.results.map(r => r.seat))], [seats[2]]);
  }
});
