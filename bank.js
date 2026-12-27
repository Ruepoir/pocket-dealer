/* The online chip bank: one POST per database function. */
(function (root) {
  'use strict';
  const MESSAGES = {
    offline: "The bank can't be reached. No chips have moved.",
    bad_code: 'That house code is not right.',
    bad_name: 'Pick a name of up to 16 letters.',
    bad_pin: 'That password is not right.',
    locked: 'Too many wrong passwords. Try again in 15 minutes.',
    not_dealer: 'Only the dealer can do that.',
    not_signed_in: 'Please sign in again.',
    bad_ticket: 'That seat request ran out. Join again.',
    no_chips: 'You have no chips left.',
    suspended: 'This account is suspended. Ask the dealer.',
    not_seated: 'That player is no longer at the table.',
    unbalanced: 'That hand did not add up.',
    short: 'Not enough chips for that.',
    topup_only: 'Top-up chips are for betting only. You need more chips of your own for that.',
    keep_500: 'You have to keep at least 500 chips, so that is more than you can send.',
    bad_amount: 'Type how many chips to send.',
    no_player: 'That player cannot be sent chips.',
    not_owned: 'You do not own that.',
    cap_reached: 'You have won all you can on your own today.',
    over_limit: 'That bet is over the limit.',
    bad_round: 'That round has already ended.',
  };
  const bankMessage = code => MESSAGES[code] || 'The bank refused that.';

  function makeBank(cfg) {
    const url = String((cfg && cfg.url) || '').replace(/\/+$/, ''), key = (cfg && cfg.key) || '';
    const send = (cfg && cfg.fetch) || ((u, o) => root.fetch(u, o));
    const fail = code => Object.assign(new Error(bankMessage(code)), { code });
    async function call(fn, args) {
      let data;
      const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 8000);
      try {
        const res = await send(url + '/rest/v1/rpc/' + fn, { method: 'POST', signal: stop.signal,
          headers: { apikey: key, 'content-type': 'application/json' }, body: JSON.stringify(args || {}) });
        if (!res.ok) throw new Error('status ' + res.status);
        data = await res.json();
      } catch (e) {
        throw fail('offline');
      } finally { clearTimeout(timer); }
      if (data && data.error) throw Object.assign(fail(data.error), { data });
      return data;
    }
    return { ready: !!(url && key), call };
  }

  const api = { makeBank, bankMessage };
  if (typeof module !== 'undefined') module.exports = api;
  else Object.assign(root, api, { Bank: makeBank(root.BANK) });
})(typeof window !== 'undefined' ? window : globalThis);
