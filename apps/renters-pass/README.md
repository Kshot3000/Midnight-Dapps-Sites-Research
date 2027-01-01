# Renter's Pass

Show a landlord that you qualify for a home without handing over payslips, bank statements or your Social Security number.

A rental application usually gives a stranger everything needed to steal your identity, before they have even decided. Here a landlord learns two things first: this household earns enough, and nobody in it has a recent eviction. They learn a name only after they invite the household, and only if the renter agrees.

## Try it

Open the [page](https://midnight.kshot.tech/tools/renters-pass/). In **Practice** you play both sides with made-up people, and the compiled contract runs in your browser. Nothing is sent.

In **Midnight test network** you can post a home and apply for it with your own wallet on Preview. The proof is made in your browser, so your records never leave your computer, and the wallet only adds the fee. The payslips are still made up.

**Your homes** lists every home you posted or applied for there, and what each one is waiting for. You can save the keys behind them to a file locked with a password (PBKDF2 and AES-GCM, in your browser) and open it on another device.

## How it works

| Step | Who | What everyone sees | What stays private |
| --- | --- | --- | --- |
| Post a home | Landlord | The rent and the rules | The address of the home |
| Apply | Renter | That one more person qualifies, their share of the rent, and their household's number | Name, pay, employer, birthday, any older eviction |
| Invite | Landlord | Which household was invited | |
| Introduce | Renter | A locked note | A name and a phone number or email, readable only by that landlord |

- **Companies sign, the contract checks.** A payroll company signs what you earn and a screening company signs what it found. The contract checks both signatures inside the proof, against the list of companies the landlord accepts.
- **Records can't be borrowed.** Each one is tied to a secret in your pass, and to your name and birthday. The name you send later has to be the one on your records.
- **Pay adds up.** Up to three jobs count together, and the same job can't count twice.
- **Roommates each cover a share.** Each person proves three times their own share. A landlord can invite only a household whose shares add up to the whole rent.
- **Homes can't be compared.** You have a different number for every home, so two landlords can't tell that the same person applied to both.
- **Nobody can change the rules.** The contract is deployed with no owner and nobody able to update it.

| Circuit | Rows | Size |
| --- | --- | --- |
| Apply | 7,602 | 2^13 |
| Introduce | 1,291 | 2^11 |
| Post a home | 791 | 2^10 |
| Invite | 457 | 2^9 |
| Withdraw | 305 | 2^9 |

## What it doesn't do

- No payroll or screening company signs records for it. The companies here are made up and their keys are published, so anyone can sign anything with them. Real use needs real companies to take part.
- It doesn't check that a landlord owns the home. The page names the home only through its link, and the contract holds a fingerprint of that text.
- Everyone can see each roommate's share of the rent, so they know that person earns at least three times that amount.
- The name is checked against the records. The phone number or email is whatever the renter typed.
- A landlord picks which companies count. A list with a single payroll company on it would show who pays you.
- Applying twice from the same connection, or with an unusual share, can hint that two applications are yours.
- The pass and the landlord's key are kept in this browser, unlocked. Clearing its data loses them unless you saved a copy. Nobody can reset the password on a copy.
- What a landlord may ask, and which evictions they may count, differs from place to place. This is not legal advice.
- The released Lace and 1AM have gone through the whole page on public Preview. 1AM paid the test fees itself, from an empty wallet. Lace needs test NIGHT, with DUST generation turned on. 1AM can take a minute to settle after each transaction, and the page waits for it.
- When a wallet, the proof or the network stops something, the page says which one it was and whether anything was sent. Those messages were tried with stand-in wallets, not yet with the released Lace and 1AM.
- No outside security audit. Test networks only.

## Build and test

Needs Node 24 and compactc 0.37.0. The full compile downloads Midnight's public proving parameters, and `npm run keys` puts the proving files next to the page (15 MB).

```sh
npm ci
npm run compile && npm run keys
npm test
npm run build && npm run test:browser
```

## Run on a real node

`live/run.mjs` posts two homes and plays everyone in them with real proofs: a renter with two jobs and an old eviction, a second renter who changes their mind, and three roommates. On 2026-12-31 it ran on Midnight's public Preview testnet in 15 transactions, with contract `0d279b6eef2ccf058541374f7d0d57b35405c327450466a4b1fe0a41d4b0a1dd` ([record](live/last-run-preview.json)). Too little pay, a recent eviction, a changed payslip, applying twice and introducing yourself before an invitation were all refused on the computer, before anything was sent.

The same day `live/page.mjs` drove the page itself against that contract, in Chromium: a home was posted, too little pay was refused, and a renter applied, was invited and introduced themselves, with a reload in between. The proofs were made in the page. A test wallet stood in for the browser extension.

On 2027-01-01 the released Lace 2.5.3 and 1AM 6.4.37 each went through the page in Chromium on a private network with real proofs: posting a home, applying, inviting, introducing, then applying for a second home and taking that back. That run showed that 1AM refuses a new transaction while it is still settling the last one, so the page now asks again until it can.

The same day both wallets did the same seven transactions each on public Preview, against the contract above, from a local copy of this page. Each step took 26 to 85 seconds with 1AM and 28 to 48 seconds with Lace. Lace 2.5.3 has a built-in Preview address that has been shut down, and normally fetches the new one from its settings service. The test machine couldn't reach that service, so Lace was given Midnight's own public Preview addresses by hand.

Later that day 1AM did the seven transactions on Preview again, with [Moonshroud](../moonshroud/README.md) 1.4.0 standing in front of it. A transaction rejected in Moonshroud never reached 1AM. It also showed that the page asked a busy 1AM every five seconds, and each time the person had to approve the same transaction again, up to ten times. The page now waits a minute before it asks again.

It needs a proof server for the wallet's fees. The app's own proofs are made in the script.

```sh
docker run -d --network host midnightntwrk/proof-server:9.0.2
cd live && npm ci
RENTERSPASS_NETWORK=preview RENTERSPASS_SEED_FILE=/path/to/seed.json node run.mjs
```

The seed file holds `{"seed": "<64 hex characters>"}` for a wallet with test NIGHT. Keep it outside this repository. The first sync takes about 10 minutes. Without `RENTERSPASS_NETWORK` it uses a private network on this computer.

## Support

Cardano (ADA): `addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v`

Midnight (shielded): `mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q`

Bitcoin: `3GnR7TWBXAB3pPztBWpNF4LMNEX5yX8vZK` · USDC on Base: `0xf7ce20703C9dA8AEAF62D5f7F15C68eEEd2E72d0`

@kshot9000 · Independent builder — not affiliated with the Midnight Foundation or IOG.
