# Underpaid

Find out if you're underpaid, together with your coworkers. Everyone adds their pay, everyone sees the average, and nobody sees anyone else's salary.

**Test networks only.** It has had no outside security audit.

## Try it

Open the [page](https://midnight.kshot.tech/tools/underpaid/). The practice group runs the real contract in your browser with five made-up coworkers. No proof is made and nothing is sent. Until everyone is in, the machine shows the contract's own locked total, which is noise. **Try to cheat it** runs six ways to cheat, each on a fresh copy of the contract.

You can also start a real group on Midnight's Preview testnet. Each person needs a Midnight wallet set to Preview, with free test tokens. The page makes the proofs, and the wallet pays the fee and sends them.

## How it works

1. **Join.** Someone opens a group and shares an invite link. Each person seals their pay: the contract keeps a fingerprint of it that nobody can open, checks that it is within the group's limits, and gives the person a new public key.
2. **Check the list.** The opener closes the group. Every sealed envelope has a name made from its fingerprint, such as Quiet Penguin. People say theirs out loud, so a fake person stands out.
3. **Add your pay.** Each person adds their pay to a running sum, mixed with a lock made from everyone else's public keys.
4. **Read the average.** When the last person adds theirs, the locks cancel out and only the total is left. Anyone can read it.
5. **Speak up.** Anyone in the group can prove "I'm paid at least 10% under the average" without showing which envelope is theirs.

| Everyone can see | Only you know |
| --- | --- |
| How many people joined, and the limits on pay | Your pay |
| Which envelopes have added their pay | Which envelope is yours, unless you say so |
| The total, once everyone is in | That it was you who spoke up |

## Why nobody can open one person's pay

There is no key for that. Not the opener, not this site and not the contract has one.

Seat *i* has a secret number *x<sub>i</sub>* and the public key *x<sub>i</sub>G*. Its lock is *x<sub>i</sub>* times (the keys in lower seats, minus the keys in higher seats). Added over all seats, those locks are exactly zero, so the running sum ends as (total pay) × *G*. The page finds the total from that by counting up. Until the last person adds theirs, what is there looks random. The idea comes from Hao, Ryan and Zieliński's *Anonymous voting by two-round public discussion* (IET Information Security, 2010).

The contract adds what that paper leaves to trust:

- Everybody seals their pay before the list closes, and the proof in step 3 checks it against the seal. The last person can't change theirs after working out the sum of the others.
- Pay has to be within the group's limits, so one absurd number can't spoil the average.
- Joining proves you know your key's secret number, so nobody can pick a key that cancels someone else's.

The page makes the proofs itself, in a worker with Midnight's `zkir-v3`, so your pay never leaves the browser. The wallet only sees the finished transaction. Until January 1, 2027 the wallet made them. 1AM does that on its own server on Preview, so the number went there, and that server failed on this contract.

Everybody in a group changes the same record, so a proof only holds for the group as it was when the page read it. When two coworkers press the button in the same second, the network takes one and turns the other away. The page checks its proof against the newest record with the ledger's own code. If a coworker got in first, it makes a new proof, if it can before it asks your wallet to approve anything. `tests/network.test.mjs` has three people act at once in every step, with real proofs.

## What it can't do

- **Check honesty.** Nobody proves their salary. A wrong number makes the average wrong.
- **Protect you from everybody else at once.** If every other person in the group shares their pay, they can work yours out. That is true of any average. The contract asks for at least three people, and more is safer.
- **Finish without someone.** If one person never adds their pay, there is no average. Start again without them. Only the last person to add can work out the others' sum before everybody else, and they could stop there.
- **Hide a small change.** Repeating a finished group with one person more or fewer gives that person's pay away.
- **Keep your seat if you clear your browser.** Your pay and secrets are stored in the browser you joined with, unencrypted, and nowhere else. "Your groups" on the page lists them and can save a copy, locked with a password, that opens on another device. Nobody can reset that password, and a copy made before you joined a group doesn't hold your seat in it.
- **Hide that you use it.** The invite is needed to join, but anyone can see that a group exists and when its members act.

## Build and test

Needs Node 24 and compactc 0.37.0. The full compile downloads Midnight's public proving parameters.

```sh
npm ci
npm run compile
npm run keys
npm test
npm run build && npm run test:browser
```

`npm run keys` packs the proving files for all six circuits, and the public parameters they need, into 3.4 MB that the page serves.

## Run on a real node

`live/run.mjs` deploys the contract and takes five people from joining to their average. `live/page.mjs` does the same with three browsers on the page itself.

Both passed on Preview with contract `aa49d44abafef0a02570564b8c64fe989f8739b0fa28ac9037650c7804e32660`. [`last-run-preview.json`](live/last-run-preview.json) and [`last-page-run-preview.json`](live/last-page-run-preview.json) list each step with its date, and the first gives its transactions. A test wallet of ours stood in for the browser extension there.

On January 1, 2027 three coworkers went from joining to their average on Preview with released wallets: the Chrome release of 1AM (6.4.37) for two of them, and of Lace (2.5.3) for the third. 1AM's wallet held nothing. Each step took 23 to 30 seconds when nobody else was acting. Twice, two of them pressed the button together and one got in first. The other page noticed, made a new proof, and that one went through. Earlier that day 1AM did the same with [Moonshroud](../moonshroud/) 1.4.0 in front of it.

1AM refuses a transaction for about a minute after the last one. The page waits a minute, checks that the proof still holds, asks again, and gives up after three.

```sh
docker run -d --network host midnightntwrk/proof-server:9.0.2
compactc contract/underpaid.compact live/managed/underpaid
cd live && npm ci && npm ci --prefix ../../keyholders
UNDERPAID_NETWORK=preview UNDERPAID_SEED_FILE=/path/to/seed.json node run.mjs
```

The seed file holds `{"seed": "<64 hex characters>"}` for a wallet with test NIGHT. Keep it outside this repository. Without `UNDERPAID_NETWORK` it uses a private network on this computer.

After deploying, the script gives up the key that could change the contract, with [Keyholders](../keyholders/). Nobody can change its rules.

## Support

Cardano (ADA): `addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v`

Midnight (shielded): `mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q`

Bitcoin: `3GnR7TWBXAB3pPztBWpNF4LMNEX5yX8vZK` · USDC on Base: `0xf7ce20703C9dA8AEAF62D5f7F15C68eEEd2E72d0`

@kshot9000 · Independent builder — not affiliated with the Midnight Foundation or IOG.
