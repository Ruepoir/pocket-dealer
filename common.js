/* Helpers shared by the table and player screens. */
const $ = id => document.getElementById(id);
/* Builds elements with textContent only, so player names can never inject HTML. */
function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined && text !== null) e.textContent = text;
  return e;
}
function cardEl(card, back) {
  if (!card || back) return el('div', 'card ' + (card || back ? 'back' : 'empty'));
  const c = el('div', 'card s-' + card[1] + ('hd'.includes(card[1]) ? ' red' : ''));
  c.append(el('span', 'rank', card[0] === 'T' ? '10' : card[0]), el('span', 'suit', { s: '♠', h: '♥', d: '♦', c: '♣' }[card[1]] + '\uFE0E'));
  return c;
}
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
};
function randomCode(n) {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', a = crypto.getRandomValues(new Uint32Array(n));
  return [...a].map(x => chars[x % chars.length]).join('');
}
const peerId = room => 'pocket-dealer-' + room;
function newPeer(id) {
  const opts = window.PEER_OPTIONS || {};
  return id ? new Peer(id, opts) : new Peer(opts);
}
/* Stops the screen sleeping, which would drop the connection. */
let wakeLock = null;
async function keepAwake() {
  try { if (navigator.wakeLock && !wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.onrelease = () => wakeLock = null; } }
  catch (e) { /* not allowed yet: retried on the next tap */ }
}
document.addEventListener('click', keepAwake);
document.addEventListener('visibilitychange', () => { if (!document.hidden) keepAwake(); });

/* ---- Account and settings, saved on this device ---- */
const getAccount = () => {
  const a = store.get('pd-account');
  return a && a.name && a.token && (a.role === 'dealer' || a.role === 'player') ? a : null;
};
/* Forgets who is on this device. The bank keeps their chips; a saved table stays put. */
function signOut() {
  for (const k of ['pd-account', 'pd-chips', 'pd-last', 'pd-id', 'pd-dealer', 'pd-solo', 'pd-wearing', 'pd-pay']) try { localStorage.removeItem(k); } catch (e) { /* private mode */ }
  location.replace('index.html');
}
const getPrefs = () => Object.assign({ sound: true, animations: true, fourColour: false }, store.get('pd-prefs'));
/* Looks earned by opening the app several days in a row. */
const LOOKS = [
  { id: 'sunfire', kind: 'back', name: 'Sunfire cards (one week)', days: 7 }, { id: 'aurora', kind: 'felt', name: 'Aurora table (one month)', days: 30 },
  { id: 'diamond', kind: 'back', name: 'Diamond cards (one year)', days: 365 },
];
/* The dealer's secret controls. Set to false before this app goes to anyone outside the family. */
const RIGGING = true;
/* What this player has on from the shop, as the bank last said. */
function wear(wearing) {
  store.set('pd-wearing', wearing || {});
  applyPrefs();
}
function applyPrefs() {
  const p = getPrefs();
  for (const l of LOOKS) document.body.classList.toggle(l.kind + '-' + l.id, p[l.kind] === l.id);
  document.body.classList.toggle('four', p.fourColour);
  document.body.classList.toggle('still', !motion());
}
/* Only the switch in Settings turns movement off: a device-wide setting had been silently stopping it on some phones. */
const motion = () => getPrefs().animations;

/* ---- Chips ---- */
const DENOMS = [1, 5, 25, 100, 500, 1000];
/* Splits an amount into a mix of chips, keeping some small ones so it looks like a real pile. Always adds up exactly. */
function breakChips(amount) {
  let rest = Math.max(0, Math.floor(amount));
  const out = [];
  for (let i = 0; i < DENOMS.length; i++) {
    const d = DENOMS[i], next = DENOMS[i + 1];
    let n;
    if (!next) n = Math.floor(rest / d);
    else {
      n = (rest % next) / d;
      if (rest - n * d >= next) n += next / d;
    }
    rest -= n * d;
    if (n) out.push([d, n]);
  }
  return out.reverse();
}
/* `set` is the look of whoever the chips belong to; left out, it is this device's own. '' is the house set. */
const ownLook = kind => (store.get('pd-wearing') || {})[kind] || '';
function chipEl(value, set = ownLook('chips')) {
  const c = el('div', 'chip c' + value);
  if (/^chips-[a-z0-9]+$/.test(set)) c.classList.add(set);
  c.append(el('span', '', value >= 1000 ? value / 1000 + 'k' : value));
  return c;
}
/* A small chip to show which set someone uses. No figure, so it never reads as an amount. */
function miniChip(set) {
  const c = chipEl(100, set);
  c.classList.add('mini');
  c.textContent = '';
  return c;
}
function chipStacks(amount, set) {
  const wrap = el('div', 'stacks');
  wrap.setAttribute('aria-label', amount + ' in chips');
  for (const [value, count] of breakChips(amount)) {
    const col = el('div', 'stack-col'), pile = el('div', 'pile');
    for (let i = 0; i < Math.min(count, 10); i++) pile.append(chipEl(value, set));
    col.append(pile, el('div', 'count', '×' + count));
    wrap.append(col);
  }
  return wrap;
}

/* ---- Effects ---- */
let audio = null;
document.addEventListener('pointerdown', () => {
  try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); if (audio.state !== 'running') audio.resume(); } catch (e) { /* no sound */ }
});
function sound(kind, delay = 0) {
  if (!audio || audio.state !== 'running' || !getPrefs().sound) return;
  const notes = { card: [[180, .05, 'triangle']], chip: [[2100, .04, 'sine'], [2700, .05, 'sine']], turn: [[660, .12, 'sine'], [880, .18, 'sine']], win: [[523, .12, 'sine'], [659, .12, 'sine'], [784, .25, 'sine']] }[kind];
  let t = audio.currentTime + delay / 1000;
  for (const [freq, len, type] of notes) {
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(.12, t); g.gain.exponentialRampToValueAtTime(.001, t + len);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + len);
    t += kind === 'chip' ? .03 : len * .8;
  }
}
/* Sends a throwaway copy of a card or chip from one element to another. */
function fly(from, to, node, delay = 0, time = 420) {
  if (!motion() || !from || !to || !node.animate || !from.getClientRects().length || !to.getClientRects().length) return; // hidden parts
  const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
  node.classList.add('flying');
  document.body.append(node);
  const at = r => `translate(${r.left + r.width / 2 - node.offsetWidth / 2}px, ${r.top + r.height / 2 - node.offsetHeight / 2}px)`;
  const anim = node.animate([{ transform: at(a) + ' rotate(-25deg)', opacity: 1 }, { transform: at(b) + ' rotate(0deg)', opacity: 1 }],
    { duration: time, delay, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'both' });
  anim.onfinish = anim.oncancel = () => node.remove();
  setTimeout(() => node.remove(), delay + time + 500); // background tabs may never finish
}
/* Adds an entrance animation to an element that has just appeared. */
function enter(node, cls, delay = 0) {
  if (!motion()) return node;
  node.classList.add(cls);
  node.style.animationDelay = delay + 'ms';
  return node;
}

/* The cross at the top of a pop-up. */
if (typeof document !== 'undefined') document.addEventListener('click', e => {
  const x = e.target.closest && e.target.closest('[data-x]');
  if (x) x.closest('dialog').close('cancel');
});
