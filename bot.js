/* Computer players. A bot decides from its own view only, so it never sees anyone else's cards or the deck. */
(function (root) {
  'use strict';
  const P = typeof module !== 'undefined' ? require('./engine.js') : root.Poker;
  const NAMES = ['Pippa', 'Rafe', 'Mags', 'Bruno', 'Tilly', 'Ozzie', 'Nell', 'Hector', 'Juno', 'Dex', 'Marnie', 'Sol', 'Imogen', 'Kofi', 'Ravi', 'Freya'];
  const isBot = id => id.startsWith('bot:');

  /* Share of the pot this hand wins on average against `others` random hands. */
  function equity(hole, board, others, runs = 250, rnd = Math.random) {
    const known = new Set(hole.concat(board));
    const rest = [];
    for (const r of '23456789TJQKA') for (const s of 'shdc') if (!known.has(r + s)) rest.push(r + s);
    let total = 0;
    for (let run = 0; run < runs; run++) {
      const need = 5 - board.length + others * 2;
      for (let i = 0; i < need; i++) { const j = i + Math.floor(rnd() * (rest.length - i)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
      let at = 0;
      const full = board.slice();
      while (full.length < 5) full.push(rest[at++]);
      const mine = P.evaluate(hole.concat(full));
      let ties = 1, lost = false;
      for (let o = 0; o < others && !lost; o++) {
        const d = P.compare(P.evaluate([rest[at++], rest[at++], ...full]), mine);
        if (d > 0) lost = true; else if (d === 0) ties++;
      }
      if (!lost) total += 1 / ties;
    }
    return total / runs;
  }

  function decide(view, rnd = Math.random) {
    const o = view.you.options;
    const others = view.players.filter(p => p.inHand && !p.folded && p.seat !== view.you.seat).length;
    const me = view.players.find(p => p.seat === view.you.seat);
    const eq = equity(view.you.cards, view.board, others, 250, rnd);
    const strength = eq * (others + 1); // 1 is an average hand for this many players
    const nerve = 0.85 + rnd() * 0.3;
    const raiseTo = share => ({ action: 'raise',
      amount: Math.max(o.minTo, Math.min(o.maxTo, Math.round(view.currentBet + (view.pot + o.toCall) * share))) });
    if (o.canCheck) {
      if (o.canRaise && (strength * nerve > 1.45 || rnd() < 0.07)) return raiseTo(0.4 + rnd() * 0.4);
      return { action: 'check' };
    }
    if (o.canRaise && strength * nerve > 1.9 && rnd() < 0.6) return raiseTo(0.5 + rnd() * 0.5);
    const price = o.toCall / (view.pot + o.toCall);
    const big = o.toCall > me.chips * 0.4; // needs a better hand to risk most of the stack
    const cheap = o.toCall <= view.settings.bb && rnd() < 0.6;
    if (cheap || eq * nerve > price + (big ? 0.2 : 0.03)) return { action: 'call' };
    return { action: 'fold' };
  }

  function addBot(game) {
    const free = NAMES.filter(n => !game.players.some(p => p.name === n + ' (AI)'));
    const name = free[Math.floor(Math.random() * free.length)] + ' (AI)';
    delete game.bank['n:' + name.toLowerCase()]; // a new bot starts with a fresh stack
    return P.addPlayer(game, 'bot:' + name, name);
  }
  /* Bots that have run out buy back in before the next hand. */
  function rebuy(game) {
    for (const p of game.players) if (isBot(p.id) && !p.leaving && p.chips < game.settings.bb) P.addChips(game, p.seat, game.settings.startChips);
  }
  const botToAct = game => P.betting(game) ? game.players.find(p => p.seat === game.turnSeat && isBot(p.id)) || null : null;
  function playTurn(game) {
    const p = botToAct(game);
    if (!p) return false;
    const d = decide(P.view(game, p.seat));
    P.act(game, p.seat, d.action, d.amount);
    return true;
  }

  const api = { isBot, equity, decide, addBot, rebuy, botToAct, playTurn };
  if (typeof module !== 'undefined') module.exports = api; else root.Bot = api;
})(typeof window !== 'undefined' ? window : globalThis);
