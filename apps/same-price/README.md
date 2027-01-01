# SamePrice

Did you pay more than everyone else? SamePrice compares what people really paid for the same thing, without anyone seeing whose receipt is whose.

Shops' email servers sign the emails they send (DKIM). The contract checks that signature inside the proof, so a shop doesn't have to take part and a buyer can't make up a price.

**It works with made-up shops only.** Real shops' emails don't fit the proof yet. [EMAIL-CHECK.md](EMAIL-CHECK.md) says why and what it would take.

## Try it

Open the [page](https://midnight.kshot.tech/tools/same-price/). It runs the compiled contract in your browser with sample receipts. No proof is made and nothing is sent. Change the price on the receipt to see it refused.

With a Midnight wallet you can also do it for real, on the Preview test network. See [the open comparison](#the-open-comparison).

## How it works

| Step | What everyone sees | What stays private |
| --- | --- | --- |
| Add a receipt | The shop, a fingerprint of the signed email, a sealed entry | The price, the item, the month, the receipt number, your name |
| Compare a price | One more person in a price range, a one-time tag | Which entry it came from, the exact price |
| Join a claim | One more person who paid over the limit, a one-time tag | Which entry it came from, the exact price |

A receipt can be added once, and it answers each comparison and each claim once. Anyone can open a comparison or a claim.

Adding and answering are separate steps on purpose. A shop can work out the fingerprint of an email it sent, so it can tell that a receipt was added. It can't tell what was done with it afterwards.

The page can also check a receipt email of your own. It looks for the shop's own signature, next to any from the service that sent the email, and compares the text with the hash in it. It doesn't look up the shop's published key, so it can't tell a forged signature.

## The open comparison

[data/open-comparison.json](data/open-comparison.json) names a contract on Preview that anyone can answer. You borrow a practice receipt that is already in it, compare its price, and can join the claim if it was dear enough. Your browser makes the proof itself (src/prover.worker.mjs, 8 MB of proving files), so the wallet never sees the price. It adds the test fee and sends the finished transaction.

| Circuit | Rows | Proving file |
| --- | --- | --- |
| Compare a price | 12,295 | 23 MB, 5 MB packed |
| Join a claim | 12,241 | 23 MB, 5 MB packed |
| Add a receipt | 2^17 | 181 MB, so not from the page |

The borrowed receipts' secrets come from a public number, so that you can use one. Everyone could work out which receipt gave which answer. With your own receipt only you would know its secret.

On 2027-01-01 the Chrome release of 1AM (6.4.37), holding nothing, compared a price from the page in 53 seconds and joined the claim in 53 more. About 33 of each were the proof, on four processor cores. 1AM paid the test fees. The Chrome release of Lace (2.5.3), which pays from its own test DUST, took 59 seconds to compare and 72 to join. Trying it while others were answering turned up a bug, now fixed: a second borrowed receipt jumped back to the first.

Each receipt answers a round once. [live/open.mjs](live/open.mjs) adds receipts and opens new rounds. `SAMEPRICE_SECRETS` names the file for the organiser's secret, which must stay outside this repository.

```sh
node open.mjs deploy
node open.mjs receipts 21
node open.mjs round 2500
node open.mjs crowd
```

## What it doesn't protect against

- The organiser keeps the list of shops' keys, and could add a fake shop. Anyone can compare the list with the keys shops publish in DNS.
- With only a few people, timing can hint at who answered. The number of people is public.
- Anyone who can open the email can use the receipt.
- The page keeps your secret only while it is open. A real version would have to store it.
- No outside security audit. Test networks only.

## Build and test

Needs Node 24 and compactc 0.37.0.

```sh
npm ci
npm run compile:quick
npm run keys
npm test
npm run build && npm run test:browser
```

`npm run keys` makes the proving files for the two small circuits and puts them in `public/keys`.

`data/demo.json` holds the made-up shops' public keys and signed receipts. The private keys were thrown away when it was made. `npm run receipts` replaces everything with new keys and receipts. All receipts were also checked with [dkimpy](https://pypi.org/project/dkimpy/) 1.1.8, an independent DKIM verifier.

## Run on a real node

`live/run.mjs` deploys the contract and goes through every step with real proofs. On 2026-12-27 it added 13 signed receipts, opened two comparisons and proved two claims on the public Preview testnet, in 41 transactions, with contract `f9f28827f55e7deb20fef86f53cf6c1417e2e92a2d79925db46035db5d1f3983` ([record](live/last-run-preview.json)). Changed prices, reused receipts and people who paid too little were refused on the computer, before anything was sent. The script stopped once on a mistake of its own when reading the first comparison back, and went on with the same contract after a fix (`SAMEPRICE_CONTINUE=1`). One test wallet paid for every step, so that run shows the contract working, not people being hidden from each other.

It needs a proof server and about 16 GB of memory. The full compile also downloads Midnight's public proving parameters.

```sh
docker run -d --network host midnightntwrk/proof-server:9.0.2
compactc contract/same-price.compact live/managed/same-price
cd live && npm ci
SAMEPRICE_NETWORK=preview SAMEPRICE_SEED_FILE=/path/to/seed.json node run.mjs
```

The seed file holds `{"seed": "<64 hex characters>"}` for a wallet with test NIGHT. Keep it outside this repository. Without `SAMEPRICE_NETWORK` it uses a private network on this computer.

## Support

Cardano (ADA): `addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v`

Midnight (shielded): `mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q`

Bitcoin: `3GnR7TWBXAB3pPztBWpNF4LMNEX5yX8vZK` · USDC on Base: `0xf7ce20703C9dA8AEAF62D5f7F15C68eEEd2E72d0`

@kshot9000 · Independent builder — not affiliated with the Midnight Foundation or IOG.
