# Keyholders

Shared control for Midnight contracts. Several people each hold a key. One of them proposes a change, everyone reads it in plain words and signs on their own computer, and nothing changes until enough of them agree.

It runs as a web page and as a command. It works on **test networks only** and has had no outside security audit.

## Why

Whoever holds a contract's maintenance key can change what the contract accepts. Midnight's [updatability guide](https://docs.midnight.network/guides/updatability) recommends spreading that control across independent people, and the ledger supports it: a contract can have a committee of keys and a number of signatures it needs.

Midnight.js cannot use it. Versions 6.0.0 and 7.0.0-rc.1 (checked on 2026-12-25) add one signature to an update, always as the first key on the list. Keyholders collects the rest.

## Try it

Open the [page](https://midnight.kshot.tech/tools/keyholders/) and press **Practice with a sample contract**. You play all three keyholders. Midnight's own ledger code checks the signatures in your browser, and nothing is sent anywhere.

To run it here you need Node.js 24:

```sh
cd apps/keyholders
npm ci
npm run dev
```

## Share a contract you deployed

1. Each person makes a key and sends you the public half.
2. Bring in the signing key Midnight.js made when you deployed. It is what `providers.privateStateProvider.getSigningKey(address)` returns.
3. Look up the contract, list the new keyholders, and say how many must sign.
4. Sign that change with the old key and send it with a wallet. From then on the old key has no power.

## Change a shared contract

1. Anyone looks up the contract and proposes a change: new code, a circuit to switch off, new keyholders, or all of these at once.
2. They pass the proposal file to the others.
3. Each keyholder opens it, compiles the source themselves, and adds that folder to see whether the new keys match. Then they sign and pass the file back.
4. When enough have signed, any wallet can send it and pay the fee.

Old and new keys are swapped in one transaction, so a circuit is never left without a key in between.

## Use the command

```sh
node cli.mjs new-key ana.json
node cli.mjs show --address <contract>
node cli.mjs propose change.json --address <contract> --build ./managed/counter
node cli.mjs sign change.json --key ana.json --build ./my-own-build
node cli.mjs join change.json copy-from-ben.json
node cli.mjs transaction change.json tx.hex
```

`--help` lists everything. The command does not hold a wallet: `transaction` writes the hexadecimal that a wallet's `balanceUnsealedTransaction` takes.

## How it protects you

- The update is rebuilt from the file each time it is shown, signed or sent. What you read is what you sign.
- A signature covers the contract, the exact changes and the change number. Editing the file voids it, and it cannot be used twice.
- Changes the ledger would refuse are caught before anyone pays a fee.
- It warns about new keys that do not match your build, losing your own key, fewer signatures, one person in control, and giving up control for good.
- Keys are saved only as a file encrypted with your passphrase (PBKDF2 with SHA-256, 600,000 rounds, then AES-GCM).

## What it cannot do

- It cannot say whether new code is good. Read the source and compile it yourself.
- It believes the indexer about who controls a contract. Compare the check code with the others by phone or in person.
- A signature does not name the network. If the same contract, at the same address and change number, existed on two networks, it would count on both.
- The ledger library shows only the newest key of a circuit. If an older one is left behind, Keyholders warns you but cannot name it.
- If too many keys are lost, nobody can recover control.
- It reads ledger 9 contracts only.

## Tests

```sh
npm test
npm run build && npm run test:browser
```

The tests run every change through Midnight's ledger library. The browser tests use a stand-in for the indexer and the wallet.

## Run on a real node

`live/run.mjs` has Midnight.js deploy a contract, hands it to three keyholders, has two of them replace the code of one circuit, and calls the new code. It passed on the public Preview testnet on 2026-12-25, with contract `b35ba0208a4245169c55c5e58b31d91bc85476573eb059f3353dea9fb8f9591d`, and again on 2027-01-01, with `67204af5cc3a038cae343117076d54e73638d2c5f72d8a75c7cb524386444c5b` ([record](live/last-run-preview.json)). In December it also passed on a private network (node 2.1.300, indexer 4.4.200, proof server 9.0.2, Midnight.js 6.0.0). The same change with one signature did not go through on either. The private node's log gave the reason: too few signatures. The fee was paid by Midnight's test wallet kit, through the same wallet interface the page uses.

The page was tried the same day in Chromium with the released 1AM 6.4.37 and Lace 2.5.3 extensions, on the private network. With each wallet it handed a contract from one key to three keyholders, then replaced a circuit's code with two signatures. Refusing in the wallet sent nothing.

On 2027-01-01 the released 1AM 6.4.37, newly installed and empty, did the same on the public Preview testnet, with contract `4648a270dc01f64654337dd45cef6a1463cd24305d26474d8cee747a0ccb9ae9`. One key handed it to three keyholders. Two of them then signed new code, each in their own tab, with the proposal passed between them as a file. The chain had the change 23 seconds after the button was pressed, and 1AM paid the test fee. The first try showed that 1AM turns a second transaction down for about a minute, so the page now waits and asks again. Later that day Lace 2.5.3 sent a third change to the same contract, new code with two signatures, in 30 seconds. It asks for its password twice and pays from its own test DUST.

It needs Docker and compactc 0.37.0:

```sh
docker run -d --network host -e CFG_PRESET=dev midnightntwrk/midnight-node:2.1.300
docker run -d --network host midnightntwrk/proof-server:9.0.2
docker run -d --network host -e APP__INFRA__NODE__URL=ws://127.0.0.1:9944 \
  -e APP__INFRA__SPO_NODE__URL=ws://127.0.0.1:9944 -e APP__INFRA__SPO_NODE__BLOCKFROST_ID=unused \
  -e APP__APPLICATION__NETWORK_ID=undeployed -e APP__INFRA__STORAGE__PASSWORD=indexer \
  -e APP__INFRA__SECRET=$(openssl rand -hex 32) midnightntwrk/indexer-standalone:4.4.200
npm ci && cd live && npm ci
compactc counter-v1.compact managed/v1
compactc counter-v2.compact managed/v2
node run.mjs
```

For the Preview testnet, set `KEYHOLDERS_NETWORK=preview` and `KEYHOLDERS_SEED_FILE` to a file outside this repository that holds a test wallet's seed. The first sync takes about 10 minutes.

## Support

Cardano (ADA): `addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v`

Midnight (shielded): `mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q`

Bitcoin: `3GnR7TWBXAB3pPztBWpNF4LMNEX5yX8vZK` · USDC on Base: `0xf7ce20703C9dA8AEAF62D5f7F15C68eEEd2E72d0`

@kshot9000 · Independent builder — not affiliated with the Midnight Foundation or IOG.
