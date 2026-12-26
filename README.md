# Emerald Table

Texas Hold'em with the iPad as dealer and table, and each player's phone as their hand. Play chips only.

## Play
1. Open the site and sign in with the family house code, your name and a 4-digit PIN. A new name makes a new player.
   Use Share > Add to Home Screen for an app icon, and sign in from the icon.
2. Dealer (the iPad): sign in with the dealer's name and PIN, tap Poker, then New lobby. Deal once two players have joined.
3. Players: tap Poker, then Join lobby, and scan the QR code or type the table code.

## Chips
Each player starts with 1000, kept in the family bank, and brings up to 1000 to the table. Every finished hand is saved;
if the bank can't be reached, no chips move and the next deal waits. The dealer has no chips and can top up or penalise
players. Home shows the leaderboard and history, and the dealer can set a new PIN from the leaderboard.

## Practice
A lobby with AI players, and Practise with AI on a phone, use practice chips that don't count.

## Setting up
See `supabase/SETUP.md`.

## How it works
Static files only. The iPad runs the game (`engine.js`) and phones connect to it with WebRTC via PeerJS;
the public PeerJS server only introduces the devices. Each phone is sent only its own cards.
It needs to be served over https. Some guest or school Wi-Fi blocks device-to-device connections.

## Test
    npm install
    npm test          # rules, bank database and bank client
    npm run e2e       # the whole app in Chrome
