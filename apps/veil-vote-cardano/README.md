# VeilVote for Cardano

A secret ballot that counts ADA. You sign in with a Cardano wallet and vote on Midnight. Everyone can check the result, and nobody sees how you voted.

Cardano's governance votes are public, so anyone can see how somebody voted and pressure them for it. This app keeps the part that should be public (who may vote, how much ADA they have, the totals) and hides the part that shouldn't be.

## Try it

Open the [page](https://midnight.kshot.tech/tools/veil-vote-cardano/). There are two ways to vote.

- **Practice.** The compiled contract runs in your browser, with your own Cardano wallet or a practice one. Your wallet signs a short text and can't move funds by doing so. No proof is made and nothing is sent.
- **For real, on a test network.** A vote is open on Midnight's Preview network. You need a Midnight wallet set to Preview, such as 1AM or Lace. See [the open vote](#the-open-vote).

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
| Vote | 11,197 | 2^14 |
| Everything else | under 2,500 | up to 2^12 |

## Why it takes two keepers

With the keepers' public keys A, B and C and a random number r that only the voter knows, each amount is locked as

- `hint = r·G`
- `spare = r·(A + B + C)`
- `body = amount·G + r·(A + 2B + 3C)`

A keeper can turn the hint into their own share, r·A, r·B or r·C. The spare and two shares give the mask on the body: `3·spare − 2rA − rB`, `2·spare − rA + rC` or `spare + rB + 2rC`. With one share, say r·A, the keeper is left with r·(B + C) and r·(2B + 3C). Working out one from the other is as hard as the decisional Diffie-Hellman problem on Jubjub, the same assumption ElGamal encryption rests on. Each keeper proves they hold their key before voting opens, so nobody can pick a key that cancels out the others.

**Fixed on 2027-01-01.** The first version locked each amount once per pair of keepers, all three with the same r. That was wrong. One keeper could take their share off two of the locks, add those, subtract the third, and read the ballot. We found it in our own review. Every keeper key in those test votes was ours, and no real vote used that version. `tests/contract.test.mjs` now tries every small mix of a ballot's parts with one keeper's share. It reads a ballot of the first version, and nothing in this one.

This is our own design built from standard parts, and nobody outside the project has reviewed it.

## The open vote

[data/standing-vote.json](data/standing-vote.json) names a vote that anyone can take part in until its end date. Your browser makes the vote's proof itself (src/prover.worker.mjs, 9 MB of proving files), so your choice never reaches the wallet. The wallet adds the test fee and sends the finished transaction. The page remembers your ballot's public marker and never your choice.

It is a demonstration, and differs from a real vote in two ways.

- **You borrow a ticket.** The two sign-in proofs take a strong computer a few minutes, so we signed practice wallets in ahead of time and the page hands out their tickets. The ticket secrets come from a public number. So everyone can work out which practice ticket a ballot used, and a prankster could use them all up. In a real vote you make your own ticket and tell nobody.
- **We hold all three keepers' keys.** That means we could open single ballots. In a real vote three separate people would hold them.

On 2027-01-01 the Chrome release of 1AM (6.4.37), newly installed and empty, voted from the page in 64 seconds: 43 for the proof on four processor cores, the rest for the approval and the network. 1AM paid the test fee. Earlier that day the Chrome release of Lace (2.5.3) voted in 75 seconds on the contract's first version, through the same page, and paid the fee from its own test DUST. It hasn't been tried on the new contract yet. A new Lace wallet needs test NIGHT, and then about two minutes before it has enough DUST to register for more. [live/page.mjs](live/page.mjs) votes with a stand-in wallet.

[live/standing.mjs](live/standing.mjs) runs it. `VEILVOTE_SECRETS` names the file for the keepers' keys, which must stay outside this repository.

```sh
node standing.mjs open 2027-01-31T20:00:00Z
node standing.mjs sign-in 5
node standing.mjs count
```

## Check a count yourself

The page can check the finished test network count in your browser ([src/check.mjs](src/check.mjs)). It needs no key and opens no ballot.

1. It adds all the locked ballots together and compares the result with the sum in the contract.
2. It locks the published totals again with two keepers' parts. Only the right totals give that sum.
3. It hashes the whole list of wallets and compares the result with the root in the contract, then looks up every voter's ADA in the list.

Afterwards you can add 1 ADA to a total and watch the check refuse it.

It doesn't check everything. It reads the record from Midnight's public indexer, and it takes the network's word for the proofs: that each ballot is well formed and came from a signed-in wallet, and that the keepers used their real keys. The list is the one in [data](data/preprod-333.json), which `npm run snapshot -- preprod 333` builds again from Cardano's public data, plus the run's five practice wallets.

## What it doesn't protect against

- Everyone can see that you took part and with how much ADA.
- Two keepers working together could unlock single ballots early. A ballot doesn't name its ticket, but an unusual amount could point to its owner.
- You can prove how you voted by giving away your ballot's secrets, so votes can be sold.
- Whoever deploys the contract keeps the right to update it, as is normal on Midnight, and could change its rules. A real vote should hand that right to several people or give it up. See [Keyholders](../keyholders/).
- Voting right after signing in, or from the same connection, can hint at which ballot is yours.
- Whoever starts a vote picks the question, the list and the keepers. Check the list's root and the question's fingerprint before you sign in.
- If two keepers disappear, the totals can never be opened.
- Only key-based stake addresses can sign in, not scripts. The contract knows the two envelopes that common wallets use, the usual one and Lace's. The released Lace wallet has been tried (see below). Hardware wallets haven't.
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

`npm run keys` makes the proving files for the vote circuit alone and puts them in `public/keys`.

The tests sign with [Emurgo's CIP-8 library](https://www.npmjs.com/package/@emurgo/cardano-message-signing-nodejs) and check the same signature with the [Cardano Foundation's verifier](https://www.npmjs.com/package/@cardano-foundation/cardano-verify-datasignature), so the contract is not only tested against code of our own.

### With released wallets

On 2027-01-01 the Chrome release of Lace (2.5.3), holding an empty throwaway wallet on Cardano Preprod, connected to the page, signed in, voted and saw the count. A second vote with the same ticket was refused. Its signature is kept in [tests/lace-answer.json](tests/lace-answer.json). Lace's own servers can't be reached from the build machine, so a local stand-in gave it the answers an unused wallet gets.

Eternl (2.4.3.3) and Typhon (3.2.38) were set up too, but neither gives a site its address until it has reached its own servers, so neither has signed in from start to finish. The contract accepts an envelope made by running Eternl's released signing code with a test key. Typhon's code was only read, and builds the same envelope as Lace.

## Run on a real node

On 2027-01-01 `live/run.mjs` ran a whole vote with real proofs on Midnight's public Preview testnet, in 27 transactions, with contract `f47925e7bcba8824bd15ba0f6a87d66a20b7207338e551d87b32371f4e4202c3` ([record](live/last-run-preview.json)). Five voters signed in and voted, two of them signing the way Lace does, and the contract accepted 2,401,560 yes, 48,000 no and 75,500 abstain. Claiming extra ADA, reusing a signature for another ticket, voting twice and publishing a wrong total were refused on the computer, before anything was sent.

The list held 26,161 real wallets with test ADA staked on Cardano Preprod in epoch 333, plus five practice wallets the script made and voted with. One test wallet paid for every step, so the run shows the contract working, not people being hidden from each other. Signing in took about two proofs of a minute each on four processor cores. A first attempt stopped when the proof server ran out of memory. `VEILVOTE_RESTART_PROOF_SERVER` now restarts it between the big proofs.

It needs a proof server and about 16 GB of memory. The full compile also downloads Midnight's public proving parameters and writes about 1 GB of keys.

```sh
docker run -d --name proof-server --network host midnightntwrk/proof-server:9.0.2
compactc contract/veil-vote-cardano.compact live/managed/veil-vote-cardano
cd live && npm ci
VEILVOTE_RESTART_PROOF_SERVER="docker restart proof-server" \
  VEILVOTE_NETWORK=preview VEILVOTE_SEED_FILE=/path/to/seed.json node run.mjs
```

The seed file holds `{"seed": "<64 hex characters>"}` for a wallet with test NIGHT. Keep it outside this repository. Without `VEILVOTE_NETWORK` it uses a private network on this computer.

## Support

Cardano (ADA): `addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v`

Midnight (shielded): `mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q`

Bitcoin: `3GnR7TWBXAB3pPztBWpNF4LMNEX5yX8vZK` · USDC on Base: `0xf7ce20703C9dA8AEAF62D5f7F15C68eEEd2E72d0`

@kshot9000 · Independent builder — not affiliated with the Midnight Foundation or IOG.
