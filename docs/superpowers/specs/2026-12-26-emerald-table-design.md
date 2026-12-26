# Emerald Table: design (draft for approval)

Items marked *(proposed)* were filled in by Claude and need your yes or a change.

## Intent
A family game centre built on Pocket Dealer. Everyone has one chip balance that follows them everywhere. The main
event is poker around the iPad; during the week each person can earn on their own device.

## Goals
- One balance per person, kept online, carried between nights, devices and games. No new-lobby reset.
- Family poker with the iPad as dealer.
- Solo play: poker against AIs and roulette, both locked to low bets.
- A daily earning cap on weekdays.
- A weekly top-up for anyone who has run out.
- Room to add more games, such as chess with bets, without changing the bank.

## Not goals
- No real money: chips are never bought, sold or cashed out.
- Not for strangers or public sign-up.
- No cheat-proof casino server in this version.

## Approaches considered
- **A. Online bank (chosen).** Balances, history, cap and top-up live in a free database. Games run on devices.
  Little rework; a technical person could fake a solo win, up to the cap on weekdays.
- **B. Online bank and referee.** The server also deals solo games. Much harder to cheat, much more work.
- **C. No server.** Balances on phones, synced at the iPad. Clearing a browser could wipe or change chips.

A was chosen: it keeps chips safe without building a game server. Solo games can move to B later.

## Accounts
- One family "house" with a join code, entered once per device.
- Each person has a name and a 4-digit PIN. The dealer can reset a forgotten PIN.
- The dealer account runs the iPad. It has no balance and does not play.

## Chip rules *(all numbers proposed)*
| Rule | Value |
|---|---|
| Starting balance | 1,000 |
| Weekday cap (Mon to Fri, UK time) | up to 200 net gain from solo games per day |
| Weekends | no cap |
| Weekly top-up | Monday: anyone under 50 is raised to 500 |
| Solo poker | blinds 5/10, buy-in up to 200 |
| Roulette | up to 25 per spin in total, single zero |

- The cap counts net result, so losses earlier in the day can be won back. A win that crosses the cap is trimmed,
  and solo games then close until the next day.
- Family poker is never capped. A table with any AI seated counts as solo play (low limits, cap applies), so the
  dealer's AI seats cannot be used to get round the cap.
- Balances cannot go below zero.

## Family poker
- Players sit with their balance, up to 1,000 at once, and can rebuy from the rest between hands.
- Chips on the table are reserved, so they cannot also be used in a solo game.
- The bank is updated after every hand. A closed tab or flat battery loses at most the hand in progress.
- Dealer top-ups and penalties are still allowed, but each is recorded and visible to everyone.
- Sit out, miss hands, messages, hints, blinds and timer stay as they are. "Carry on with old chips" and
  "Reset scores" go.

## Screens
- Home: your balance, today's earnings against the cap, and a card per game.
- History: every change to your balance, with when and why.
- Leaderboard: the family's balances.
- Dealer home: open the poker table, manage people.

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
2. Solo poker with limits, the weekday cap and the Monday top-up.
3. Roulette.
4. Later, each with its own design: chess bets and other games.

The web address stays as it is for now, so existing home-screen icons keep working.

## Testing
Chip rules tested directly against the database functions (cap, top-up, repeats, two devices at once), the
existing poker tests, and simulated devices end to end, then a real family hand before relying on it.

## Left to the builder
Table layout, how PINs are stored (hashed), and how screens look within the current green style.
