const test = require('node:test'), assert = require('node:assert');
let clock = 0, moving = true;
global.performance = { now: () => clock };
global.motion = () => moving;
const Fx = require('../fx.js');
const node = () => ({ classes: [], vars: {}, classList: { add(...c) { this.owner.classes.push(...c); } }, style: { setProperty(k, v) { this.owner.vars[k] = v; } } });
const make = () => { const n = node(); n.classList.owner = n; n.style.owner = n; return n; };

test('an animation carries on from where it was after a redraw', () => {
  clock = 1000;
  assert.equal(Fx.play(make(), 'spin1', 'going', 4000).vars['--d'], '0ms');
  clock = 2500;
  const again = Fx.play(make(), 'spin1', 'going', 4000);
  assert.deepEqual(again.classes, ['going']);
  assert.equal(again.vars['--d'], '-1500ms');
});
test('once finished it does not play again', () => {
  clock = 9000;
  assert.deepEqual(Fx.play(make(), 'spin1', 'going', 4000).classes, []);
});
test('a delayed one waits out what is left of its delay, and says how long remains', () => {
  clock = 100;
  Fx.play(make(), 'res', 'pop', 500, 4000);
  clock = 1100;
  assert.equal(Fx.play(make(), 'res', 'pop', 500, 4000).vars['--d'], '3000ms');
  assert.equal(Fx.left('res', 4000), 3000);
  assert.equal(Fx.left('never', 4000), 0);
});
test('nothing moves when animations are off', () => {
  moving = false;
  assert.deepEqual(Fx.play(make(), 'other', 'going', 4000).classes, []);
  moving = true;
});
