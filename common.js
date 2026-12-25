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
  const c = el('div', 'card ' + ('hd'.includes(card[1]) ? 'red' : ''));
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
