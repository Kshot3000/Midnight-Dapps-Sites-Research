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
- **Hidden costs.** Coins a site picked for your wallet to sign away, gains that
  can fail while you still pay, and misleading action names.
- **Drains and swapped contracts.** It warns when a request takes 90% or more
  of the balance your wallet last showed that site, when a site uses a contract
  you have not approved there before, and when a payment to an address rides
  along with a contract call.
- **Swaps after review.** The wallet gets the exact copy you reviewed, even if
  the page changes its request afterwards.

## What it cannot do

- It cannot promise that a site is safe. No warning means no check found a
  problem.
- Wallets and pages share one JavaScript world, and a page can copy a wallet's
  private messages to its extension. Moonshroud stops that for 1AM (6.4.37) and
  Lace (2.5.3). With another wallet, or after a wallet changes its messages, a
  page could still go around Moonshroud. The wallet's own prompt still applies.
- It cannot see inside private payments, judge a contract's code, see what you
  type into a page, or undo a transaction.
- It has had no outside security audit.

## Tested with real wallets

On 25 December 2026 the released 1AM 6.4.37 and Lace 2.5.3 extensions each ran
beside Moonshroud in Chromium, with new throwaway wallets.

- **Works in both:** connecting, status, configuration, addresses, public
  balances, signing a message, handing over the proof service, paying 1 test
  NIGHT, paying a private test token, and contract calls that take public and
  private tokens. A rejected request never reached the wallet, and messages posted
  straight to the wallet were stopped.
- **Payments and contract calls** ran on a private Midnight network (node 2.1.300, indexer
  4.4.200, proof server 9.0.2) with test tokens, and were confirmed on its
  chain. The test machine could not sync with the public Preview network, so
  only connecting, the shielded address and signing were run there in both.
- **Found and fixed:** two kinds of transaction were shown as costing nothing
  while both wallets paid. One hid a private payment (up to 1.2.0). The other
  had the wallet sign away coins the site had picked (up to 1.3.0). Use 1.4.0 or
  later.
- **Not tested:** real money, and contracts from other projects. Lace does not offer transaction history. Gero and Ctrl were not tried.

## Chrome Web Store

`npm run build`, then `node scripts/pack-store.mjs out.zip`. The store refuses
the manifest's `key`, so the script removes it. The first upload also needs
`--key` with the private key, or the store picks its own ID. Listing text is in
[store/LISTING.md](store/LISTING.md), and the
[privacy policy](https://midnight.kshot.tech/moonshroud/privacy/) is on the hub.

## Look

The theme follows Midnight's published brand: black `#0A0A0A`, white, blue
`#0000FE` and the Outfit typeface. The shroud covers more of the moon as risk
rises, and the sky turns red for a warning. NIGHT amounts sit beside a coin.
Site names and addresses use a monospace face, because Outfit draws capital I
and small l alike. Moonshroud keeps its own mark and is not an official
Midnight product.

## Privacy

No server, account or tracking, and no network requests. Site permissions,
activity, paid addresses and approved contracts stay in the browser and can be erased in Settings.
Moonshroud never handles a recovery phrase or key. Chrome says it can "read
and change data on all websites" because it must load before any page that
could contact a wallet.

## Install a build

1. Run `npm ci && npm run build` here, or unzip a finished build.
2. Open `chrome://extensions` and turn on Developer mode.
3. Choose **Load unpacked** and pick the `dist` folder.
4. Agree to what Moonshroud handles in the tab that opens. Until then it refuses
   every wallet request.
5. Reload any open tabs.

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
| `src/manifest.json` | Its `key` fixes the extension ID. Chrome runs page scripts in ID order, and Moonshroud must run before the wallets, so a store release has to keep an ID that sorts before theirs |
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
