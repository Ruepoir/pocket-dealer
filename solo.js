/* A private table inside the player's own device: you against computer players. No network needed. */
function createSolo(count, name, emit) {
  const game = Poker.createGame({ hints: true });
  const me = Poker.addPlayer(game, 'me', name);
  const saved = (store.get('pd-solo') || {}).chips;
  if (saved >= game.settings.bb) me.chips = game.bank['n:' + me.name.toLowerCase()].chips = saved;
  for (let i = 0; i < count; i++) Bot.addBot(game);
  let timer = null;

  function push() {
    if (!Poker.betting(game)) store.set('pd-solo', { chips: me.chips });
    emit({ type: 'state', view: Poker.view(game, me.seat) });
    clearTimeout(timer);
    if (Bot.botToAct(game)) timer = setTimeout(() => { Bot.playTurn(game); push(); }, 900);
  }
  return {
    start: push,
    send(msg) {
      try {
        if (msg.type === 'deal') {
          Bot.rebuy(game);
          if (me.chips < game.settings.bb) Poker.addChips(game, me.seat, game.settings.startChips);
          Poker.startHand(game);
        } else if (msg.type === 'act') Poker.act(game, me.seat, msg.action, msg.amount);
        else return;
      } catch (e) { emit({ type: 'error', message: e.message }); }
      push();
    },
  };
}
