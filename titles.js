/* Titles: what each is called, how it is earned and its badge. The bank decides who has earned one. */
const TITLES = (() => {
  const ladder = (key, mark, what, needs, names, reward) => names.map((name, i) =>
    ({ id: key + '-' + (i + 1), name, mark, tier: i + 1, ladder: key, need: needs[i], how: what(needs[i]), reward: i === 2 ? reward : '' }));
  const wins = game => n => n === 1 ? 'Win a game of ' + game : 'Win ' + n + ' games of ' + game;
  const list = [
    ...ladder('shop', '♛', n => n ? (n === 1 ? 'Buy a shop item' : 'Buy ' + n + ' shop items') : 'Own a whole shop category', [1, 5, 0], ['Window Shopper', 'Regular', 'Favourite Customer'], 'Gilded patron nameplate'),
    ...ladder('poker', '♠', n => 'Win ' + n + ' poker hands', [5, 25, 100], ['Poker Beginner', 'Card Shark', 'Poker Master'], 'Master’s chips'),
    ...ladder('blackjack', '21', n => 'Win ' + n + ' blackjack rounds', [5, 25, 100], ['Hit Me', 'Card Counter', 'Blackjack Master'], 'Natural twenty-one nameplate'),
    ...ladder('roulette', '◉', n => 'Finish ahead in ' + n + ' spins', [5, 25, 100], ['Lucky Spinner', 'Wheel Watcher', 'Roulette Master'], 'Wheel of fortune ball'),
    ...ladder('horses', '♘', n => 'Win ' + n + ' races', [3, 10, 30], ['Stable Hand', 'Tipster', 'Derby Master'], 'Derby champion horse'),
    ...ladder('chess', '♚', wins('chess for a stake'), [1, 10, 30], ['Pawn Pusher', 'Tactician', 'Grandmaster'], 'Grandmaster chess set'),
    ...ladder('battleships', '⚓', wins('Battleships for a stake'), [1, 10, 30], ['Deckhand', 'Captain', 'Admiral'], 'Admiral’s fleet'),
    { id: 'squeezer', name: 'Squeezer', mark: '✊', tier: 0, how: 'Leave a poker table after taking every chip everyone else had on it' },
    { id: 'high-roller', name: 'High Roller', mark: '◆', tier: 0, how: 'Bet over 1,000 on a single roulette number' },
    { id: 'cash-cow', name: 'Cash Cow', mark: '🐄', tier: 0, how: 'Join a game with over 2,000 chips and walk out with none' },
  ];
  const find = id => list.find(t => t.id === id);
  /* A round badge: bronze, silver and gold up a ladder, violet for the one-offs. */
  function badge(t) {
    const b = el('span', 'badge tier-' + t.tier, t.mark + '\uFE0E');
    b.setAttribute('aria-hidden', 'true');
    return b;
  }
  return { list, find, badge };
})();
