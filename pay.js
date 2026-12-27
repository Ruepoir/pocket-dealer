/* Money payments go through our own payment server, which talks to Stripe. No card details ever pass through the app. */
const Pay = {
  async call(body) {
    try {
      const res = await fetch((window.BANK.url || '') + '/functions/v1/pay', { method: 'POST',
        headers: { apikey: window.BANK.key, 'content-type': 'application/json' }, body: JSON.stringify(body) });
      return await res.json();
    } catch (e) { return { error: 'offline' }; }
  },
  pounds: pence => '£' + (pence / 100).toFixed(2),
  packs: [{ id: 'pack-1', chips: 1000, pence: 100 }, { id: 'pack-5', chips: 6000, pence: 500 }, { id: 'pack-10', chips: 15000, pence: 1000 }],
};
