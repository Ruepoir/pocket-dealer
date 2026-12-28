/* Which chips a total is made of. Each value divides the next, so taking the largest first always finds
   an exact payment when one exists. No DOM. */
(function (root) {
  'use strict';
  const DENOMS = [1, 5, 25, 100, 500, 1000];
  const sum = mix => DENOMS.reduce((s, d) => s + d * (mix[d] || 0), 0);
  const clean = mix => Object.fromEntries(DENOMS.filter(d => mix[d] > 0).map(d => [d, mix[d]]));
  /* The automatic mix: keeps some small ones, so most bets can be made. */
  function auto(amount) {
    let rest = Math.max(0, Math.floor(amount));
    const out = {};
    DENOMS.forEach((d, i) => {
      const next = DENOMS[i + 1];
      let n;
      if (!next) n = Math.floor(rest / d);
      else {
        n = (rest % next) / d;
        if (rest - n * d >= next) n += next / d;
      }
      rest -= n * d;
      if (n) out[d] = n;
    });
    return out;
  }
  /* The biggest payment, up to `amount`, these chips can make, and what is left. */
  function take(mix, amount) {
    const left = Object.assign({}, mix);
    let paid = 0;
    for (const d of [...DENOMS].reverse()) {
      const n = Math.min(left[d] || 0, Math.floor((amount - paid) / d));
      if (n > 0) { left[d] -= n; paid += n * d; }
    }
    return { paid, left };
  }
  const most = (mix, amount) => take(mix, amount).paid;
  const canPay = (mix, amount) => most(mix, amount) === amount;
  const merge = (a, b) => clean(Object.fromEntries(DENOMS.map(d => [d, (a[d] || 0) + (b[d] || 0)])));
  /* Removes a value, breaking a bigger chip if the small ones will not cover it. */
  function remove(mix, amount) {
    let { paid, left } = take(mix, amount);
    const short = amount - paid;
    if (!short) return clean(left);
    const big = DENOMS.find(d => d > short && left[d] > 0);
    if (!big) return auto(Math.max(0, sum(mix) - amount));
    left[big]--;
    return merge(left, auto(big - short));
  }
  /* The chosen mix brought up or down to the total there is now. No choice means automatic. */
  function pile(mix, total) {
    if (!mix) return auto(total);
    const have = sum(mix);
    return have < total ? merge(mix, auto(total - have)) : have > total ? remove(mix, have - total) : clean(mix);
  }
  /* As many of one value as fit, the rest automatic. */
  const all = (total, d) => merge({ [d]: Math.floor(total / d) }, auto(total % d));
  /* One more of a value, paid for out of the other chips. Null if they cannot cover it. */
  function add(mix, d) {
    const others = Object.assign({}, mix);
    delete others[d];
    if (sum(others) < d) return null;
    return merge(remove(others, d), { [d]: (mix[d] || 0) + 1 });
  }
  /* One chip of a value becomes chips of the next value down. */
  function split(mix, d) {
    const smaller = DENOMS[DENOMS.indexOf(d) - 1];
    if (!smaller || !mix[d]) return null;
    return merge(Object.assign({}, mix, { [d]: mix[d] - 1 }), { [smaller]: d / smaller });
  }
  /* Takes exactly the chips that were put forward. */
  function spend(mix, chips) {
    const out = Object.assign({}, mix);
    for (const d of chips) out[d] = (out[d] || 0) - 1;
    return clean(out);
  }
  const api = { DENOMS, sum, auto, take, most, canPay, pile, all, add, split, spend };
  if (typeof module !== 'undefined') module.exports = api; else root.Wallet = api;
})(typeof window !== 'undefined' ? window : globalThis);
