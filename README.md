# Pocket Dealer

Texas Hold'em with the iPad as dealer and table, and each player's phone as their hand. Play chips only.

## Play
1. Open the site and make an account: a name, and Player or Dealer. It stays on that device until you reset it in Settings.
   Use Share > Add to Home Screen for an app icon, and make the account from the icon.
2. Dealer (the iPad): tap New lobby, set chips and blinds, then Deal once two players have joined.
3. Players: tap Join lobby, then scan the QR code or type the table code.

Chips are kept by the dealer against each name. The dealer does not play; tap a player to top up or penalise them, set
their hints, sit them out, move the button, send a message, fold for them or remove them. Players have an interactive tutorial on their home screen. Everyone needs internet, and the
iPad screen must stay on.

## Table setup
Open table asks how the game should run: start everyone fresh (the default, with scores still adding up) or carry on chips, starting chips, blinds (and whether they
double), turn timer, AI players, hints, pot chips on or off, and automatic top-ups. Table settings changes most
of these later. If hints are allowed, each player chooses whether to see them.

## Chips between lobbies
Every new lobby starts everyone level. When someone who has played before joins, the dealer chooses whether they get
their old stack back. Scores show this lobby and all time. Resume last lobby reopens the previous one as it was.

## Playing with AI
Tap **Play with AI** on the home screen and pick 3 to 6 computer players. On a player's device this is a solo practice
game with its own chips, with a switch between your hand and the table. On the dealer's iPad it seats them at the table, where people can still join (8 seats in all);
the AI players row changes the number. Bots only see their own cards and the board.

## How it works
Static files only. The iPad runs the game (`engine.js`) and phones connect to it with WebRTC via PeerJS;
the public PeerJS server only introduces the devices. Each phone is sent only its own cards.
It needs to be served over https. Some guest or school Wi-Fi blocks device-to-device connections.

## Test
    node --test test/*.test.js
