# Pocket Dealer

Texas Hold'em with the iPad as dealer and table, and each player's phone as their hand. Play chips only.

## Play
1. Open the site on the iPad, choose Dealer and enter a name (Share > Add to Home Screen for full screen).
2. Players scan the QR code, type a name and join.
3. Tap Deal. Everyone needs internet; the iPad screen must stay on with the app open.

Chips are kept against each username, even after closing the app. Set starting chips before the first deal,
see totals under Scores, and reset them in Table settings. On both devices use Share > Add to Home Screen.
Add the iPad icon before the first game: the icon and Safari keep separate scores.

The dealer does not play. Tap a player's box to give chips (they arrive after the current hand), fold for them or remove them.

Players can tap How to play for an interactive guide.

## How it works
Static files only. The iPad runs the game (`engine.js`) and phones connect to it with WebRTC via PeerJS;
the public PeerJS server only introduces the devices. Each phone is sent only its own cards.
It needs to be served over https. Some guest or school Wi-Fi blocks device-to-device connections.

## Test
    node --test test/engine.test.js
