# Upgrade Check

Recompiling a Midnight contract can change its verifier keys. When that happens, an app using the new build can no longer call the contract that is already deployed. Upgrade Check compares the two before you switch and answers four questions:

1. Which circuits need a new key?
2. Can anyone still install one, or is the contract locked?
3. Does the new build store its data differently, so that new keys would misread it?
4. What are the steps, in order?

It runs as a web page and as a command for build pipelines. It never asks for a signing key and never submits a transaction.

## Why now

Midnight.js 6.0.0 accepts only builds from Compact toolchain 0.37.0, so [projects have to recompile](https://midnight.network/blog/state-of-the-network-december-2026). Midnight's [ledger 9 notes](https://docs.midnight.network/relnotes/ledger-9) describe the key replacement by hand: remove the old key, then insert the new one, with the circuit unusable in between. They do not name a tool that works out which circuits are affected.

## Use the page

Needs Node.js 24.

```sh
cd apps/upgrade-check
npm ci
npm run dev
```

Choose the folder that `compact compile` wrote for the new build. Then add the build that was deployed, the contract on chain, or both. Giving both is best: the chain shows the real keys and who controls them, and the old build shows the data layout.

If keys must change and the data layout could not be compared, the answer is "Check the stored data first" and no code is given. That happens when the deployed build is missing, has no `contract-info.json`, or is not the build on chain. If you no longer have it, compile the source you deployed again with the same toolchain.

## Use the command

```sh
node cli.mjs --new ./managed/counter --old ./deployed/counter --address <contract address>
```

Add `--code` for the Midnight.js calls, or `--json` for the full result.

| Exit code | Meaning |
| --- | --- |
| 0 | No key changes needed |
| 1 | Key changes needed |
| 2 | Do not upgrade in place: the contract is locked or its data layout changed |
| 3 | Not certain: keys are missing, a build is damaged, or keys must change and the stored data could not be compared |
| 4 | The check could not run |

The public indexer covers the Preview testnet. For the Preprod testnet or Mainnet, use a provider. [Blockfrost documents](https://docs.blockfrost.io/midnight) these addresses and this header:

```sh
INDEXER_HEADERS='{"project_id":"<your project ID>"}' node cli.mjs --new ./managed/counter \
  --indexer https://midnight-mainnet.blockfrost.io/api/v0 --address <contract address>
```

Behind a proxy, also set `NODE_USE_ENV_PROXY=1`.

## Who controls a contract

Before you trust someone else's contract with money or data, look at who can change it. This needs no build. Pick where to read the contract and press "Only show who controls it", or run:

```sh
node cli.mjs --who --address <contract address>
```

It says whether nobody, one key, several keys together or anyone can replace the contract's rules, how often that has happened, and which circuits can be called now. `--who` exits 0 whenever it could read the contract, whatever the answer.

**Send somebody the answer.** Add `#contract=<contract address>` to the page's address, or copy "Link to this answer" under a result. Opening such a link looks the contract up on Preview right away. A link can't pick another indexer, since that one could lie.

**Has it changed since?** On the page, press "Save to check for changes later". The next time you visit, "Check for changes" looks up every contract you saved and says which ones changed. The list stays in that browser, and nothing is looked up until you press the button. The command can do it on a schedule:

```sh
node cli.mjs --who --address <contract address> --save saved.json
node cli.mjs --who --address <contract address> --since saved.json
```

`--since` exits 0 if nothing changed, 1 if the contract changed or is not the one you saved, and 4 if it could not check. Give both options with the same file to move on to the newest look after each run. Saved looks hold public data only. This follows the rules and who controls them, not the data or balances the contract holds, and it shows that rules were replaced, not whether the new ones are safe.

- The [ledger's own check](https://github.com/midnightntwrk/midnight-ledger/blob/main/ledger/src/verify.rs) counts places on the committee, not different keys. A key listed twice can sign twice, so the tool reports how many different keys are really needed.
- It shows keys, not people. One person may hold several.
- It does not look at powers written into the contract's own code, such as an admin.

## What it relies on

- A key matches only if its bytes match, compared by SHA-256. Files that disagree with `contract-manifest.json` are reported.
- If key files are missing, it compares each circuit's ZKIR and says "probably". Toolchains 0.36.1 and 0.37.0 ship the same `zkir-v3` program, and all 42 circuits of this project's nine deployed contracts gave identical keys with both. Other toolchain pairs may differ.
- Contract state is decoded by Midnight's own runtime, `@midnightntwrk/onchain-runtime-v4` 4.0.2. The runtime shows one key per circuit, the latest. A contract holding keys for several versions needs one removal per version, so check again after each round.
- The generated code follows the Midnight.js 6.0.0 source. It has not been run against a network.
- It does not judge whether the new code is safe or does what you want.

## Checked on Preview

On 2026-12-23 the command read all nine of this project's contracts on the Preview testnet. All 42 keys on chain matched a fresh 0.37.0 build, so none of them needs a key change. The language pragma had to be widened first, because 0.37.0 refuses `language_version 0.28`.

On 2026-12-27 `--since` compared NightPass on Preview with its state saved on 2026-12-23 and found no change. Two other contracts of this project were correctly told apart from it. A real contract that changed between two looks has not been tried yet; that case is tested with states assembled locally.

## Tests

```sh
npm test
npm run build && npm run test:browser
```

The tests use [real compiler output](fixtures/README.md) and the real runtime. One test uses a saved copy of a contract on Preview. The others assemble a contract locally, and the indexer is simulated.

## Support

Cardano (ADA): `addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v`

Midnight (shielded): `mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q`

@kshot9000 · Independent builder — not affiliated with the Midnight Foundation or IOG.
