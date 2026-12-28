# Setting up the family bank (once)

1. At https://supabase.com make a free account and a new project. Pick a database password and keep it to yourself;
   the app never needs it.
2. In the project open **SQL Editor**, paste all of `supabase/schema.sql` and press **Run**. Then do the same with `supabase/002-suspend.sql`, `supabase/003-games.sql`, `supabase/004-ai-poker.sql` and `supabase/005-more-cosmetics.sql`.
3. In a new query, run this with your own values. The house code is what the family types to sign in, and the PIN
   must be 4 digits. Keep the house code to 12 characters and the name to 16, and pick a code
   that is hard to guess:

       select setup_house('CODE', 'Dealer name', '0000');

4. Press **Connect** at the top of the project (or Project Settings > API Keys) and copy the **Project URL** and the
   **publishable key** (it starts `sb_publishable_`). Those two go in `bank-config.js` and are safe to publish.
   Never share the **secret** key, the database password or a PIN.

## If the app says the bank can't be reached
Supabase pauses a free project that has had very little use for 7 days. Open the Supabase dashboard and restore
the project; chips and accounts are kept.

6. Run `006-social.sql` (online status, challenges, notification sign-up).
7. Deploy `functions/notify` with JWT verification off (it checks the caller itself), then run `007-reminders.sql` for the daily streak reminder.
8. Run `008-third-cosmetics.sql` for the third set of shop looks.
9. Run `009-store.sql`.
10. Run `010-tab.sql`, then redeploy `functions/notify`.
11. Run `011-champion.sql`.
12. Run `012-send.sql`.

## Money
There are no card payments. Anything bought with money goes on the player's tab, shown on their home screen.
When they pay you, open Players on the dealer account, Manage them, and mark it as paid. Phones with
notifications switched on are reminded after a week, then weekly.

13. Run `013-topup.sql` in the SQL editor. It keeps weekly top-up chips apart: they can be bet, but not spent in the shop or sent.
14. Run `014-titles.sql` in the SQL editor. It adds titles and the unobtainable looks, and counts wins and purchases already made.
