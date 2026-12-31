# VeilVote for Cardano

A secret ballot that counts ADA. You sign in with a Cardano wallet and vote on Midnight. Everyone can check the result, and nobody sees how you voted.

Cardano's governance votes are public, so anyone can see how somebody voted and pressure them for it. This app keeps the part that should be public (who may vote, how much ADA they have, the totals) and hides the part that shouldn't be.

## Try it

Open the [page](https://midnight.kshot.tech/tools/veil-vote-cardano/). It runs the compiled contract in your browser, with your own Cardano wallet or a practice one. Your wallet signs a short text and can't move funds by doing so. No proof is made and nothing is sent.

## How it works

| Step | What everyone sees | What stays private |
| --- | --- | --- |
| Sign in | Your stake address, its ADA, a sealed ticket | The ticket's secret |
| Vote | One more encrypted ballot and a one-time marker | Your choice, your ADA, which ticket was yours |
| Count | The three totals, checked by the contract | Every single vote |

- **Your wallet is the key.** The contract checks the wallet's own Ed25519 signature ([CIP-8](https://cips.cardano.org/cip/CIP-8), [CIP-30](https://cips.cardano.org/cip/CIP-30)). Cardano addresses hold a BLAKE2b hash of the key. Compact has no BLAKE2b, so the contract does it bit by bit.
- **Your ADA comes from Cardano.** The contract holds the root of a list of everyone who had ADA staked in one epoch. `npm run snapshot -- preprod 333` rebuilds that list from public data, so anyone can check it.
- **Votes are added up while locked.** Each ballot holds three encrypted amounts (yes, no, abstain), and two of them are zero. The contract adds the encrypted amounts together. Two of three keepers unlock only the sums, and the contract refuses a wrong total.
- **The heavy work holds no secrets.** The two sign-in proofs are large, but everything in them becomes public anyway, so another computer can make them for you. The proof that knows your vote is small.

| Circuit | Rows | Size |
| --- | --- | --- |
| Prove a stake key (BLAKE2b) | 253,843 | 2^18 |
| Sign in (Ed25519, snapshot) | 232,811, or 237,301 for Lace | 2^18 |
| Vote | 12,157 | 2^14 |
| Everything else | under 2,500 | up to 2^12 |

## What it doesn't protect against

- Everyone can see that you took part and with how much ADA.
- Two keepers working together could unlock single ballots early. A ballot doesn't name its ticket, but an unusual amount could point to its owner.
- You can prove how you voted by giving away your ticket's secret, so votes can be sold.
- Voting right after signing in, or from the same connection, can hint at which ballot is yours.
- Whoever starts a vote picks the question, the list and the keepers. Check the list's root and the question's fingerprint before you sign in.
- If two keepers disappear, the totals can never be opened.
- Only key-based stake addresses can sign in, not scripts. The contract knows the two envelopes that common wallets use, the usual one and Lace's. Lace's was taken from its published code. No released wallet has been tried yet, and neither have hardware wallets.
- No outside security audit. Test networks only.

## Build and test

Needs Node 24 and compactc 0.37.0.

```sh
npm ci
npm run compile:quick
npm test
npm run build && npm run test:browser
```

The tests sign with [Emurgo's CIP-8 library](https://www.npmjs.com/package/@emurgo/cardano-message-signing-nodejs) and check the same signature with the [Cardano Foundation's verifier](https://www.npmjs.com/package/@cardano-foundation/cardano-verify-datasignature), so the contract is not only tested against code of our own.

## Run on a real node

RUNTEXT

It needs a proof server and about 16 GB of memory. The full compile also downloads Midnight's public proving parameters and writes about 1 GB of keys.

```sh
docker run -d --network host midnightntwrk/proof-server:9.0.2
compactc contract/veil-vote-cardano.compact live/managed/veil-vote-cardano
cd live && npm ci
VEILVOTE_NETWORK=preview VEILVOTE_SEED_FILE=/path/to/seed.json node run.mjs
```

The seed file holds `{"seed": "<64 hex characters>"}` for a wallet with test NIGHT. Keep it outside this repository. Without `VEILVOTE_NETWORK` it uses a private network on this computer.

## Support

Cardano (ADA): `addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v`

Midnight (shielded): `mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q`

Bitcoin: `3GnR7TWBXAB3pPztBWpNF4LMNEX5yX8vZK` · USDC on Base: `0xf7ce20703C9dA8AEAF62D5f7F15C68eEEd2E72d0`

@kshot9000 · Independent builder — not affiliated with the Midnight Foundation or IOG.
