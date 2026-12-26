# Emerald Table, Stage 1 (bank and family poker) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Family poker where each person's chips are held in an online bank and carry over between nights and devices.

**Architecture:** The static site stays on GitHub Pages and phones still connect to the iPad with PeerJS. A Supabase
database holds people, balances and a ledger; devices change them only through database functions. The iPad, signed
in as dealer, seats players using a one-use ticket from their phone and reports each hand's result.

**Tech Stack:** Plain HTML/JavaScript (no build step), Supabase REST RPC with a publishable key, PostgreSQL with
pgcrypto, `node --test`, PGlite and Playwright for tests only.

**Spec:** docs/superpowers/specs/2026-12-26-emerald-table-design.md

## Global Constraints
- App name "Emerald Table". The web address, repo name and `pd-` storage keys do not change.
- Home Screen web app only. No build step, no runtime libraries beyond those in `vendor/`.
- The repo is public: no secret key, PINs or family data. Only the project URL and publishable key, sent as `apikey`.
- Devices never write tables directly: row level security on, no policies, all access by `security definer` functions.
- Starting balance 1000. At most 1000 on the table per person. Balances never below 0. PIN is exactly 4 digits.
- 5 wrong PINs lock that name for 15 minutes.
- If the bank cannot be reached, no chips move and the screen says so.
- A table with AI seats is practice in this stage: 1000 practice chips each, nothing sent to the bank. Stage 2 adds
  the capped version. Solo play against AI also stays practice until then.
- The dealer has no balance, gets no tutorials and sees multiplayer games only.
- Work on branch `emerald-table`. `main` (the live site) changes only in Task 9.

## Review Focus
1. The bank saves a hand but the reply is lost: the retry must not pay twice (Task 1, Task 6).
2. The iPad closes mid-hand and a new lobby opens: reserved chips come back, none are lost (Task 1).
3. One person on two devices or two tables: they hold one seat and cannot bring the same chips twice (Task 1).
4. Someone guesses a sibling's PIN: locked after 5 tries (Task 1).
5. A penalty bigger than the stack: takes what is there, never goes negative (Task 1).

---

### Task 1: Database
**Files:** Create `supabase/schema.sql`, `test/bank-sql.test.js`, `test/pg.js`, `package.json` (devDependencies only).

**Interfaces:**
- Produces: `test/pg.js` exports `openDb(): Promise<{rpc(fn, args): Promise<object>, sql(text): Promise<rows>}>`
  (PGlite with pgcrypto in schema `extensions`, roles `anon`, `authenticated`, then `schema.sql`).
- Tables: `houses, people, sessions, tickets, lobbies, seats, hands, ledger`. A person's `balance` includes chips on
  the table; `seats.stack` is the reserved part; `seats.person_id` is unique.
- Functions, all returning `jsonb`; failures are returned as `{"error": code}` (never raised, so PIN counts persist):

| Function | Returns |
|---|---|
| `setup_house(p_code, p_dealer_name, p_dealer_pin)` | `{ok}`; not executable by `anon` |
| `join_house(p_code, p_name, p_pin)` | `{token, name, role}`; creates a player on first use of a name |
| `me(p_token)` | `{name, role, balance, available}` |
| `history(p_token, p_limit)` | `{rows:[{at, name, delta, balance, reason}]}`: your own changes, plus everyone's top ups and penalties |
| `leaderboard(p_token)` | `{rows:[{person, name, balance}]}` players only, richest first |
| `reset_pin(p_token, p_person, p_pin)` | `{ok}`; dealer only, also clears the lock |
| `open_table(p_token, p_table)` | `{table}`; `p_table` null starts a new one and releases all other seats of the house |
| `ticket(p_token)` | `{ticket}`; one use, 2 minutes |
| `sit(p_token, p_table, p_ticket)` | `{person, name, stack}`; stack is `min(balance, 1000)`; a seated person keeps their stack unless it is lower than that and no hand is running (the caller only asks between hands) |
| `leave_table(p_token, p_table, p_person)` | `{ok}` |
| `settle(p_token, p_table, p_hand, p_deltas)` | `{stacks:{person: n}}`; `p_deltas` is `[{person, delta}]` |
| `adjust(p_token, p_person, p_amount)` | `{balance, stack, applied}`; positive is a top up, negative a penalty |

Error codes: `bad_code, bad_pin, locked, not_dealer, not_signed_in, bad_ticket, no_chips, not_seated, unbalanced, short`.

- [ ] **Step 1: Write the failing tests** (`test/bank-sql.test.js`; helper `family()` returns a db with house `EMERAD`,
  dealer `Robin` PIN `9999`, players `Asha` `1111` and `Ben` `2222`, their tokens and an open table)

```js
test('a new player starts with 1000', async () => assert.equal((await db.rpc('me', {p_token: asha})).balance, 1000));
test('sitting reserves chips', async () => { /* sit Asha */ assert.deepEqual([me.balance, me.available], [1000, 0]); });
test('a ticket works once', async () => assert.equal((await sitWith(sameTicket)).error, 'bad_ticket'));
test('settle moves chips and is safe to repeat', async () => {
  await settle(1, [{person: a, delta: 50}, {person: b, delta: -50}]); await settle(1, [{person: a, delta: 50}, {person: b, delta: -50}]);
  assert.deepEqual([await bal(asha), await bal(ben)], [1050, 950]);
});
test('settle refuses chips from nowhere', async () => assert.equal((await settle(2, [{person: a, delta: 10}])).error, 'unbalanced'));
test('settle refuses to overdraw a stack', async () => assert.equal((await settle(3, [{person: a, delta: 2000}, {person: b, delta: -2000}])).error, 'short'));
test('a new table releases seats without moving chips', async () => { assert.deepEqual([me.balance, me.available], [1000, 1000]); });
test('sitting twice keeps one seat', async () => { /* sit twice */ assert.equal((await db.sql('select * from seats')).length, 1); });
test('five wrong PINs lock the name', async () => { /* 5 x bad_pin */ assert.equal((await join('Asha', '1111')).error, 'locked'); });
test('a penalty stops at zero', async () => { const r = await adjust(a, -5000); assert.deepEqual([r.applied, r.balance], [-1000, 0]); });
test('everyone sees top ups and penalties', async () => { /* adjust Asha, then Ben's history has that row with name 'Asha' */ });
test('players cannot use dealer functions', async () => assert.equal((await db.rpc('adjust', {p_token: asha, p_person: a, p_amount: 100})).error, 'not_dealer'));
test('anon cannot read tables or set up a house', async () => { /* set role anon: select from people returns no rows or is denied; setup_house is denied */ });
```

- [ ] **Step 2: Run** `node --test test/bank-sql.test.js`. Expected: FAIL (no schema).
- [ ] **Step 3: Write `supabase/schema.sql`.** PINs with `extensions.crypt(pin, extensions.gen_salt('bf'))`; every
  function `set search_path = public, extensions`; `settle` locks the seat rows and records `(table, hand)` in `hands`
  in the same transaction; every balance change writes `ledger` (`Poker`, `Top up`, `Penalty`, `Joined`).
- [ ] **Step 4: Run** the tests. Expected: all PASS.
- [ ] **Step 5: Commit** "Add the chip bank database and its tests".

### Task 2: Bank client and fake bank
**Files:** Create `bank.js`, `bank-config.js`, `test/bank.test.js`, `test/fakebank.js`.

**Interfaces:**
- Consumes: `openDb()` from Task 1.
- Produces: `makeBank({url, key, fetch}) -> {ready: boolean, call(fn, args): Promise<object>}`; global
  `Bank = makeBank(window.BANK)`. `call` rejects with `Error` whose `.code` is the returned error code, or `offline`
  on network failure, timeout (8s) or non-200. `bankMessage(code): string` gives the screen wording.
- `bank-config.js`: `window.BANK = window.BANK || { url: '', key: '' };`
- `test/fakebank.js`: `startFakeBank(port): Promise<{url, db, down(bool), loseNextReply()}>` serving `POST /rest/v1/rpc/:fn`.

- [ ] **Step 1: Test**

```js
test('posts to the function with only the apikey header', ...) // url ends /rest/v1/rpc/me, headers.apikey === key, no authorization
test('turns a returned error into a rejection', ...)            // err.code === 'bad_pin'
test('a network failure is offline', ...)                       // err.code === 'offline'
test('not configured', () => assert.equal(makeBank({url: '', key: ''}).ready, false));
```

- [ ] **Step 2: Run** `node --test test/bank.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement** both files and `test/fakebank.js`. `offline` wording: "The bank can't be reached. No chips have moved."
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** "Add the bank client".

### Task 3: Rules engine
**Files:** Modify `engine.js`, `test/engine.test.js`.

**Interfaces:**
- Produces: `Poker.buyIn(g, seat, stack): void` sets the player's chips and score record to `stack` (between hands
  only, otherwise throws). After a hand, `g.deltas: [{id, seat, delta}]` for everyone dealt in, computed before
  top ups and penalties are paid and before leavers are removed.

- [ ] **Step 1: Test**

```js
test('buy in sets the stack', () => { const g = table(1000, 1000); P.buyIn(g, 0, 300); assert.equal(g.players[0].chips, 300); });
test('deltas add to zero and include a leaver', () => { /* 3 players, one removed mid-hand */ 
  assert.equal(g.deltas.reduce((s, d) => s + d.delta, 0), 0); assert.equal(g.deltas.length, 3); });
test('a pending top up is not part of the delta', ...)
```

- [ ] **Step 2: Run** `node --test test/engine.test.js`. Expected: FAIL. **Step 3: Implement** (remember `p.start`
  in `startHand`). **Step 4: Run**, expected PASS. **Step 5: Commit** "Engine: buy in and hand results".

### Task 4: Sign in
**Files:** Modify `index.html`, `start.js`, `common.js`, `style.css`.

**Interfaces:**
- Consumes: `Bank.call('join_house', ...)`.
- Produces: `pd-account = {name, role, token}`; `getAccount()` returns null without a `token`; `signOut()`.

- [ ] **Step 1:** Start `test/e2e.js` (Playwright, fake bank, local PeerServer; `window.BANK` and
  `window.PEER_OPTIONS` injected): signing in as a new player shows balance 1000; a wrong PIN shows
  "That PIN is not right."; the dealer's name and PIN give the dealer home. Run: expected FAIL.
- [ ] **Step 2:** Replace account creation with fields house code, name, PIN (no role choice: the bank says which).
  Old accounts see this screen with the name filled in. "Reset account" becomes "Sign out". Balance and chip
  stacks come from `me`. A QR link still joins straight after signing in.
- [ ] **Step 3: Run** `node test/e2e.js`, expected PASS. **Step 4: Commit** "Sign in with the family bank".

### Task 5: Home as a game list, and the new name
**Files:** Create `games.js`. Modify `index.html`, `start.js`, `style.css`, `tutorial.js`, `table.html`, `play.html`,
`player.webmanifest`, `table.webmanifest`, `README.md`.

**Interfaces:**
- Produces: `GAMES: [{id, name, thumb, multi, solo, ready}]` with ids `poker, blackjack, roulette, higher, horses,
  chess, battleships`; `thumb` is an inline SVG string drawn in the app's green and gold.

- [ ] **Step 1:** Extend `test/e2e.js`: a player sees 7 cards, `poker` has a "Tutorial" button directly below its
  thumbnail, the other six say "Coming soon"; a dealer sees 6 (no `higher`) and no tutorial buttons; the title is
  "Emerald Table". Run: expected FAIL.
- [ ] **Step 2:** Render the list from `GAMES`. Tapping the poker thumbnail offers Join lobby and Practise with AI
  (player) or New lobby and Resume (dealer). The existing tutorial opens from the button.
- [ ] **Step 3: Run**, expected PASS. **Step 4: Commit** "Home is the game list; rename to Emerald Table".

### Task 6: The table uses the bank
**Files:** Modify `table.js`, `table.html`, `start.js`, `index.html`.

**Interfaces:**
- Consumes: `open_table, sit, leave_table, settle, adjust`; `Poker.buyIn`, `g.deltas`.
- Produces: player messages `{type:'join', id, name, ticket}` and `{type:'rebuy', ticket}`; state messages gain
  `banked: boolean`. `pd-table` gains `{table, people: {id: person}, unsaved: [{hand, deltas}], waiting: [{person, amount}]}`.

- [ ] **Step 1:** Extend `test/e2e.js`:
  - two players sit with 1000, play a hand, and both balances in the bank match their seats;
  - with `loseNextReply()`, the hand is saved once and Deal re-enables;
  - with `down(true)`, "The bank can't be reached" shows and Deal stays disabled until `down(false)`;
  - reloading the iPad mid-save still saves that hand;
  - "Top up 100" during a hand reaches the bank only after the hand;
  - a lobby with AI seats shows "Practice: chips don't count" and leaves balances unchanged.
  Run: expected FAIL.
- [ ] **Step 2:** Implement. Join seats only after `sit` succeeds, using the bank's name. Each finished hand is added
  to `unsaved` and sent until accepted; Deal is disabled while `unsaved` is not empty. A new lobby first sends what
  is unsaved. Dealer top ups and penalties wait in `waiting` until the person is out of the hand. Remove from lobby
  setup: starting chips, automatic top ups, "carry on with old chips", "Reset scores". AI seats are fixed when the
  lobby is made.
- [ ] **Step 3: Run**, expected PASS. **Step 4: Commit** "Family poker plays with banked chips".

### Task 7: The player's side
**Files:** Modify `play.js`, `play.html`.

**Interfaces:**
- Consumes: `ticket`, and the messages from Task 6.

- [ ] **Step 1:** Extend `test/e2e.js`: joining fetches a ticket; a player below the big blind with chips left in
  the bank sees "Add chips" between hands and is topped up to at most 1000; a player with balance 0 sees
  "You have no chips left."; leaving returns reserved chips. Run: expected FAIL.
- [ ] **Step 2:** Implement; a fresh ticket for every join, including reconnects.
- [ ] **Step 3: Run**, expected PASS. **Step 4: Commit** "Players bring their own chips".

### Task 8: Leaderboard, history, PIN reset
**Files:** Modify `index.html`, `start.js`, `style.css`.

- [ ] **Step 1:** Extend `test/e2e.js`: after a hand, a player's History shows a "Poker" line with the right amount;
  Leaderboard lists both players, richest first; the dealer can reset a PIN and the player signs in with the new
  one. Run: expected FAIL.
- [ ] **Step 2:** Implement with `history`, `leaderboard`, `reset_pin`. Names are set with `textContent` only.
- [ ] **Step 3: Run**, expected PASS. **Step 4: Commit** "Add leaderboard, history and PIN reset".

### Task 9: Connect the real bank and release
**Files:** Create `supabase/SETUP.md`. Modify `bank-config.js`.

- [ ] **Step 1:** Write `SETUP.md`: create a free project; run `schema.sql` in the SQL editor; run
  `select setup_house('CODE', 'Dealer name', 'PIN');`; copy the project URL and publishable key.
- [ ] **Step 2 (family):** The account holder does those steps and sends the URL and publishable key only.
  Never the secret key, the database password or a PIN.
- [ ] **Step 3:** Fill `bank-config.js`. With a throwaway house, check sign in, sit, settle and leave against the real
  project, and that reading `people` with the publishable key returns nothing.
- [ ] **Step 4:** Run `node --test test/*.test.js && node test/e2e.js`. Expected: all PASS.
- [ ] **Step 5:** Merge `emerald-table` into `main`, push, check the live site signs in, then copy to the PC folder.
