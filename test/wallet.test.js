const test = require('node:test'), assert = require('node:assert');
const W = require('../wallet.js');

test('automatic chips add up to the total', () => {
  for (const n of [0, 7, 999, 1000, 12345]) assert.equal(W.sum(W.pile(null, n)), n);
});
test('a thousand can be two 500s or a thousand 1s', () => {
  assert.deepEqual(W.all(1000, 500), { 500: 2 });
  assert.deepEqual(W.all(1000, 1), { 1: 1000 });
});
test('the chips held limit what can be bet', () => {
  const two = { 500: 2 };
  assert.equal(W.canPay(two, 500), true);
  assert.equal(W.canPay(two, 1000), true);
  assert.equal(W.canPay(two, 10), false);
  assert.equal(W.most(two, 700), 500);
});
test('adding one chip takes its value from the others, at no cost', () => {
  const mix = W.add({ 500: 2 }, 100);
  assert.equal(W.sum(mix), 1000);
  assert.ok(mix[100] >= 1);
  assert.equal(W.add({ 1: 4 }, 5), null); // not enough to make one
});
test('breaking a chip turns it into smaller ones', () => {
  assert.deepEqual(W.split({ 500: 2 }, 500), { 500: 1, 100: 5 });
  assert.equal(W.split({ 1: 3 }, 1), null);
});
test('winnings are added and losses removed from a chosen mix', () => {
  assert.equal(W.sum(W.pile({ 500: 2 }, 1035)), 1035);
  assert.equal(W.pile({ 500: 2 }, 1035)[500], 2);
  assert.deepEqual(W.pile({ 500: 2 }, 500), { 500: 1 });
  const change = W.pile({ 500: 2 }, 990); // a forced blind: change is made
  assert.equal(W.sum(change), 990);
  assert.equal(change[500], 1);
});
test('spending takes exactly the chips picked', () => {
  assert.deepEqual(W.spend({ 500: 1, 100: 5 }, [100, 100]), { 500: 1, 100: 3 });
});
