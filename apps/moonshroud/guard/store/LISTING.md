# Chrome Web Store listing

Text to paste into the developer dashboard. Keep it in step with what the
extension does and with the
[privacy policy](https://midnight.kshot.tech/moonshroud/privacy/).

## Store listing tab

**Description**

```
Moonshroud shows what a website is really asking your Midnight wallet for, and waits for your answer before the wallet hears about it.

When a site wants to connect, see a balance, get a signature or take a payment, a window opens and tells you in plain words what will happen, what looks wrong and what the site gets. If you reject, nothing reaches your wallet.

WHAT IT CHECKS
• What a transaction takes from you, by opening it on your own computer
• Payments a site tries to hide, and coins it picks to spend itself
• Requests that would take nearly everything you hold
• A site that starts using a different contract
• Copycat site names and look-alike addresses
• Messages meant to sign you in somewhere else
• Wrong networks, one-sided trades and hidden characters

PRIVATE BY DESIGN
Everything stays in your browser. There is no account, server or tracking, and Moonshroud makes no network requests. It never asks for a recovery phrase, password or key. The code is open source.

WHAT IT CANNOT DO
It cannot promise a site is safe, judge a contract's code, see inside private payments or undo a transaction. It has not had an outside security audit. Always read your wallet's own prompt too.

WORKS WITH
Tested with the 1AM and Lace wallets, using test tokens. You need a Midnight wallet extension to use it.

Moonshroud is made by an independent builder. It is not affiliated with the Midnight Foundation, IOG or any wallet.
```

**Category:** Privacy & Security. **Language:** English.

**Homepage URL:** https://github.com/Kshot3000/Midnight-Dapps-Sites-Research/tree/main/apps/moonshroud/guard

**Support URL:** https://github.com/Kshot3000/Midnight-Dapps-Sites-Research/issues

**Mature content:** no.

## Privacy tab

**Single purpose**

```
Shows people what a website is asking their Midnight wallet for, and blocks the request until they approve it.
```

**Why it needs "storage"**

```
Saves the person's site permissions, activity list, approved addresses and contracts, and settings in their own browser, and holds waiting requests while they decide. Nothing is sent anywhere.
```

**Why it runs on all sites (host permission)**

```
Any website can send a request to a wallet extension, and scam sites appear at new addresses all the time, so a fixed list would leave people unprotected. The scripts must be in place before the page's own code runs. They only handle requests made to a Midnight wallet. They do not read page content or what people type.
```

**Remote code:** No, I am not using remote code. All code, including the
WebAssembly transaction reader, is in the package.

**Data usage.** Google counts data that never leaves the computer, so tick:

- Financial and payment information (payment requests and balances)
- Web history (addresses of sites that contact a wallet)
- Website content (messages and transactions sites send to a wallet)

Then tick all three statements: no sale or transfer to third parties, no use
beyond the single purpose, and no use for creditworthiness or lending.

**Privacy policy URL:** https://midnight.kshot.tech/moonshroud/privacy/

## Notes for the reviewer

```
No account is needed. After installing, press "Agree and turn on" in the tab that opens. To see it work without a wallet, run "npm ci" and "npm run demo" in apps/moonshroud/guard of the linked repository, then open http://localhost:4173. That page has a pretend wallet holding nothing and buttons for ordinary and hostile requests.
```

## Project

Not part of the listing.

- Cardano (ADA): `addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v`
- Midnight (shielded): `mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q`
- Bitcoin: `3GnR7TWBXAB3pPztBWpNF4LMNEX5yX8vZK`
- USDC, on Base only: `0xf7ce20703C9dA8AEAF62D5f7F15C68eEEd2E72d0`

Made by @kshot9000. Independent builder — not affiliated with the Midnight Foundation or IOG.
