/* A private table inside the player's own device: you against computer players.
   With a bank, each hand's stack is bought with your own chips and paid back when the hand ends. */
function createSolo(count, name, emit, bank) {
  const game = Poker.createGame({ hints: true, maxBet: 50 });
  const me = Poker.addPlayer(game, 'me', name);
  const BUY = 200, PRACTICE = 1000;
  let free = false; // past today's limit: practice chips that are never saved
  let stack = (store.get('pd-solo') || {}).chips || BUY, round = null, busy = false, timer = null;
  me.chips = game.bank['n:' + me.name.toLowerCase()].chips = Math.min(stack, BUY);
  for (let i = 0; i < count; i++) Bot.addBot(game);
  const owed = () => store.get('pd-pay'); // winnings the bank has not heard about yet

  function practise() {
    if (free) return;
    free = true;
    Poker.buyIn(game, me.seat, PRACTICE);
    emit({ type: 'error', message: 'You have reached today’s winnings limit. These are practice chips: nothing counts.' });
  }
  async function settleUp() {
    const due = owed();
    if (!bank || !due || due.token !== bank.token) return;
    try {
      const r = await bank.call('solo_pay', { p_round: due.round, p_payout: due.payout });
      store.set('pd-pay', null);
      if (r.won >= r.cap && !Poker.betting(game)) { practise(); push(); }
    } catch (e) { if (e.code !== 'offline') store.set('pd-pay', null); throw e; }
  }
  function push() {
    if (!Poker.betting(game)) {
      if (!free) { stack = me.chips; store.set('pd-solo', { chips: stack }); }
      if (round) {
        store.set('pd-pay', { token: bank.token, round, payout: me.chips });
        round = null;
        settleUp().catch(e => emit({ type: 'error', message: e.message }));
      }
    }
    emit({ type: 'state', view: Poker.view(game, me.seat), banked: !free });
    clearTimeout(timer);
    if (Bot.botToAct(game)) timer = setTimeout(() => { Bot.playTurn(game); push(); }, 900);
  }
  async function deal() {
    if (busy || Poker.betting(game)) return;
    busy = true;
    try {
      let buy = Math.min(BUY, stack >= game.settings.bb ? stack : BUY);
      if (bank && !free) {
        await settleUp();
        const today = await bank.call('daily');
        if (today.won >= today.cap) practise();
      }
      if (free) buy = me.chips >= game.settings.bb ? me.chips : PRACTICE;
      else if (bank) {
        buy = Math.min(buy, (await bank.call('daily')).available);
        if (buy < game.settings.bb) throw new Error('You need at least ' + game.settings.bb + ' chips to play.');
        const id = crypto.randomUUID();
        await bank.call('solo_start', { p_game: 'poker', p_stake: buy, p_round: id, p_ref: crypto.randomUUID() });
        round = id;
      }
      Poker.buyIn(game, me.seat, buy);
      Bot.rebuy(game);
      Poker.startHand(game);
    } catch (e) { emit({ type: 'error', message: e.message }); }
    busy = false;
    push();
  }
  return {
    start() {
      push();
      if (bank) bank.call('daily').then(r => { if (r.won >= r.cap && !Poker.betting(game)) { practise(); push(); } }).catch(() => {});
    },
    send(msg) {
      if (msg.type === 'deal') return deal();
      try {
        if (msg.type !== 'act') return;
        Poker.act(game, me.seat, msg.action, msg.amount);
      } catch (e) { emit({ type: 'error', message: e.message }); }
      push();
    },
  };
}
