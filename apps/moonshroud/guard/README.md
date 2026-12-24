# Moonshroud guard

A Chrome extension (Edge and Brave too) that stands between websites and your
Midnight wallet. When a site asks the wallet for something, Moonshroud shows
what will happen, what looks wrong and what the site gets. Nothing reaches the
wallet until you approve.

This is the working product. The older [review simulator](../README.md) in the
parent folder is the prototype it grew from.

## What it checks

- **Every standard request.** It guards all wallets on `window.midnight`
  (DApp Connector API 4.1.0). Permissions are per site, and money or signature
  requests are never remembered.
- **What a transaction does.** Midnight's own ledger library opens it on your
  computer and shows what it takes from your wallet, which contracts it runs
  and who gets paid publicly. If it cannot be opened, you are warned.
- **Tricks.** Copycat sites and addresses, wrong networks, trades that return
  nothing, redirected DUST, hidden characters, messages meant for another
  site, and requests from embedded pages.
- **Swaps after review.** The wallet gets the exact copy you reviewed, even if
  the page changes its request afterwards.

## What it cannot do

- It cannot promise that a site is safe. No warning means no check found a
  problem.
- Wallets and pages share one JavaScript world. A page written to use one
  wallet's private messaging, instead of `window.midnight`, could go around
  Moonshroud. The wallet's own prompt still applies.
- It cannot see inside private payments, judge a contract's code, see what you
  type into a page, or undo a transaction.
- It has been tested with a practice wallet, **not yet with a released Lace,
  1AM, Gero or Ctrl wallet**, and it has had no outside security audit.

## Look

The theme follows Midnight's published brand: black `#0A0A0A`, white, blue
`#0000FE` and the Outfit typeface. The shroud covers more of the moon as risk
rises, and the sky turns red for a warning. NIGHT amounts sit beside a coin.
Site names and addresses use a monospace face, because Outfit draws capital I
and small l alike. Moonshroud keeps its own mark and is not an official
Midnight product.

## Privacy

No server, account or tracking, and no network requests. Site permissions,
activity and paid addresses stay in the browser and can be erased in Settings.
Moonshroud never handles a recovery phrase or key. Chrome says it can "read
and change data on all websites" because it must load before any page that
could contact a wallet.

## Install a build

1. Run `npm ci && npm run build` here, or unzip a finished build.
2. Open `chrome://extensions` and turn on Developer mode.
3. Choose **Load unpacked** and pick the `dist` folder.
4. Reload any open tabs.

To try it without a real wallet, run `npm run demo`, then open
`http://localhost:4173`.

## Tests

`npm test` covers the rules and opens real ledger transactions. `npm run
test:browser` installs the build in Chromium and attacks it from a page. Set
`CHROMIUM_PATH` to use an existing Chromium.

## How it is built

| File | Job |
| --- | --- |
| `src/inpage.js` | Runs in the page before its scripts, and wraps each wallet |
| `src/bridge.js` | Relays messages, and refuses if the extension is unreachable |
| `src/worker.mjs` | Holds permissions and waiting requests, using the site address Chrome reports |
| `src/review.js` | The approval window |
| `src/lib/` | Rules, transaction reading, address and site checks |

## Support

Moonshroud is free. Tips are welcome:

- Cardano (ADA): `addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v`
- Midnight (shielded): `mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q`
- Bitcoin: `3GnR7TWBXAB3pPztBWpNF4LMNEX5yX8vZK`
- USDC, on Base only: `0xf7ce20703C9dA8AEAF62D5f7F15C68eEEd2E72d0`

Made by @kshot9000. Independent builder — not affiliated with the Midnight Foundation or IOG.
