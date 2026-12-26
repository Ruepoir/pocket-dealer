# Emerald Table: design (draft for approval)

Items marked *(proposed)* were filled in by Claude and need your yes or a change.

## Intent
A family game centre built on Pocket Dealer. Everyone has one chip balance that follows them everywhere. The main
event is poker around the iPad; during the week each person can earn on their own device.

## Goals
- One balance per person, kept online, carried between nights, devices and games. No new-lobby reset.
- Family poker with the iPad as dealer.
- Solo play: poker against AIs, blackjack, roulette and Higher or Lower, all locked to low bets.
- A daily cap on solo winnings.
- A weekly top-up for anyone who has run out.
- Room to add more games, such as chess with bets, without changing the bank.

## Not goals
- No real money: chips are never bought, sold or cashed out.
- Not for strangers or public sign-up.
- No cheat-proof casino server in this version.

## Approaches considered
- **A. Online bank (chosen).** Balances, history, cap and top-up live in a free database. Games run on devices.
  Little rework; a technical person could fake a solo win, up to the daily cap.
- **B. Online bank and referee.** The server also deals solo games. Much harder to cheat, much more work.
- **C. No server.** Balances on phones, synced at the iPad. Clearing a browser could wipe or change chips.

A was chosen: it keeps chips safe without building a game server. Solo games can move to B later.

## Accounts
- One family "house" with a join code, entered once per device.
- Each person has a name and a 4-digit PIN. The dealer can reset a forgotten PIN.
- The dealer account runs the iPad. It has no balance and does not play.

## Games
| Game | Solo | Multiplayer | Stakes |
|---|---|---|---|
| Poker | yes, against AIs | yes | Solo: blinds 5/10, buy-in up to 200 *(proposed)* |
| Blackjack | yes | yes | Solo: up to 25 a hand *(proposed)* |
| Roulette | yes | yes | Single zero. Solo: up to 25 a spin *(proposed)* |
| Higher or Lower | yes | no | Up to 25 a round, pays by the odds *(proposed)* |
| Horse racing | no | yes | Shared pot: winners split what everyone staked *(proposed)* |
| Chess | no | yes | Both players agree a stake; winner takes it, a draw returns it *(proposed)* |
| Battleships | no | yes | As chess *(proposed)* |

Multiplayer means two or more people. Maybe later: trivia with wagers. Not wanted: Liar's Dice, a daily puzzle.

## Chip rules
| Rule | Value |
|---|---|
| Starting balance | 1,000 *(proposed)* |
| Solo winnings cap, Monday to Friday (UK time) | 100 a day |
| Solo winnings cap, Saturday and Sunday | 200 a day |
| Solo losses | no limit |
| Multiplayer | no cap |
| Weekly top-up | Monday: anyone under 50 is raised to 500 *(proposed)* |

- The cap counts winnings only, not the day's net: the profit on each winning hand, spin or round, not counting
  the returned stake. Losing never gives room back. Someone can lose 300, win 200 at a weekend and end 100 down.
- A win that crosses the cap is trimmed, and solo games then close until the next day.
- A table with any AI seated counts as solo play (low limits, cap applies), even with several people at it.
- Family blackjack and roulette are uncapped, although their winnings are new chips from the house.
- Balances cannot go below zero.

## Family poker
- Players sit with their balance, up to 1,000 at once, and can rebuy from the rest between hands.
- Chips on the table are reserved, so they cannot also be used in a solo game.
- The bank is updated after every hand. A closed tab or flat battery loses at most the hand in progress.
- Dealer top-ups and penalties are still allowed, but each is recorded and visible to everyone.
- Sit out, miss hands, messages, hints, blinds and timer stay as they are. "Carry on with old chips" and
  "Reset scores" go.

## Screens
- Home: a list of games, each with its own thumbnail and a Tutorial button below it. Your balance and today's solo
  winnings against the cap sit above the list.
- Tutorials: every game has one, teaching the game itself to someone who has never played. Players get them; the
  dealer does not.
- History: every change to your balance, with when and why.
- Leaderboard: the family's balances.
- Dealer home: the same style of list with the multiplayer games only (poker, blackjack, roulette, horse racing,
  chess, Battleships), plus managing people.

## How it is built
- The site stays static on GitHub Pages; phones still connect to the iPad as now.
- Supabase (free plan) holds people, balances and a ledger of every change.
- Devices never write balances directly. They call database functions that check the PIN, the cap, the limits and
  reserved chips, and ignore a repeated report of the same hand.
- Free Supabase projects pause after a week with little activity. They can be resumed from its dashboard.
- You will need to create the free Supabase account yourself; Claude cannot.
- Needs internet. If the bank cannot be reached, no chips move and the app says so.
- The repository is public, so it holds no secret key, no PINs and no family data.

## Order of work
1. Bank, accounts, family poker using carried balances, leaderboard and history, the Emerald Table name.
2. Solo poker with limits, the winnings cap and the Monday top-up.
3. Blackjack, roulette and Higher or Lower.
4. Horse racing.
5. Chess and Battleships.

Each new game in steps 3 to 5 gets its own short design before it is built.

The app stays a Home Screen web app, not an App Store app. The web address stays as it is for now, so existing
home-screen icons keep working.

## Testing
Chip rules tested directly against the database functions (cap, top-up, repeats, two devices at once), the
existing poker tests, and simulated devices end to end, then a real family hand before relying on it.

## Left to the builder
Table layout, how PINs are stored (hashed), and how screens look within the current green style.
