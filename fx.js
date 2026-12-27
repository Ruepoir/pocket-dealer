/* Animations that survive a redraw. The game screens are rebuilt on every update, so each animation
   remembers when it began and picks up from there: CSS reads --d as its delay. */
const Fx = (() => {
  const began = new Map();
  function play(node, key, cls, time, delay = 0) {
    if (!motion()) return node;
    const now = performance.now();
    if (!began.has(key)) began.set(key, now);
    const at = now - began.get(key);
    if (at >= delay + time) return node;
    node.classList.add(...cls.split(' '));
    node.style.setProperty('--d', Math.round(delay - at) + 'ms');
    return node;
  }
  /* A repeating animation keeps its place too. */
  function loop(node, cls, period) {
    if (!motion()) return node;
    node.classList.add(...cls.split(' '));
    node.style.setProperty('--d', -Math.round(performance.now() % period) + 'ms');
    return node;
  }
  /* Milliseconds until the thing that began under `key`, lasting `time`, is over. */
  const left = (key, time) => began.has(key) ? Math.max(0, Math.round(began.get(key) + time - performance.now())) : 0;

  const COLOURS = ['#f2c14e', '#ff5d73', '#5fd38a', '#5fa8ff', '#c084fc', '#fff6d8'];
  function confetti(delay = 0) {
    if (!motion()) return;
    const box = document.createElement('div');
    box.className = 'confetti';
    for (let i = 0; i < 80; i++) {
      const bit = document.createElement('i');
      bit.style.cssText = `left:${Math.random() * 100}%;background:${COLOURS[i % COLOURS.length]};--x:${Math.round(Math.random() * 160 - 80)}px;--t:${Math.round(360 + Math.random() * 900)}deg;animation-delay:${Math.round(delay + Math.random() * 500)}ms;animation-duration:${Math.round(1600 + Math.random() * 1200)}ms`;
      box.append(bit);
    }
    document.body.append(box);
    setTimeout(() => box.remove(), delay + 3600);
  }
  /* A figure that rolls up or down to its new value. */
  function count(node, to) {
    const from = Number(node.textContent);
    if (!motion() || !Number.isFinite(from) || from === to) { node.textContent = to; return; }
    const start = performance.now();
    const step = now => {
      const k = Math.min(1, (now - start) / 700);
      node.textContent = Math.round(from + (to - from) * (1 - (1 - k) ** 3));
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    setTimeout(() => { node.textContent = to; }, 900); // hidden tabs get no frames
  }
  return { play, loop, left, confetti, count };
})();
if (typeof module !== 'undefined') module.exports = Fx;
