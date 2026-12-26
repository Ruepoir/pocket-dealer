const test = require('node:test');
const assert = require('node:assert');
const P = require('../engine.js');
const Bot = require('../bot.js');

test('a bot knows a strong hand from a weak one', () => {
  assert.ok(Bot.equity(['As', 'Ad'], [], 3, 600) > 0.55);
  assert.ok(Bot.equity(['7s', '2d'], [], 3, 600) < 0.25);
  assert.equal(Bot.equity(['As', 'Ks'], ['Qs', 'Js', 'Ts'], 5, 50), 1);
});

test('tables of 3 to 6 bots play many hands legally without losing chips', () => {
  for (let count = 3; count <= 6; count++) {
    const g = P.createGame();
    for (let i = 0; i < count; i++) Bot.addBot(g);
    assert.equal(new Set(g.players.map(p => p.name)).size, count);
    let raises = 0, calls = 0;
    for (let hand = 0; hand < 40; hand++) {
      Bot.rebuy(g);
      const before = g.players.reduce((s, p) => s + p.chips, 0);
      P.startHand(g);
      let steps = 0;
      while (P.betting(g)) {
        assert.ok(Bot.playTurn(g)); // throws on an illegal move
        for (const p of g.players) { if (p.last === 'Raise' || p.last === 'Bet') raises++; if (p.last === 'Call') calls++; }
        assert.ok(++steps < 200);
      }
      assert.equal(g.players.reduce((s, p) => s + p.chips, 0), before);
    }
    assert.ok(raises > 0 && calls > 0);
  }
});
