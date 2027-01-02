# BlackBox — live proof run on Preview (testnet): runbook + results

I ran BlackBox end to end on Midnight **Preview (testnet)** on
2026-11-29: I deployed the threshold-escrow contract, registered a demo
organisation with threshold **T = 3**, had three distinct insiders
corroborate the same incident, watched the incident unlock exactly at
the third report, confirmed a duplicate report and a non-member report
were both rejected, and verified the final state by reading it back
through the Midnight-hosted Preview indexer. **The run verified.**
Everything below is Preview testnet — no mainnet funds, no personal
wallet.

The [latest run](#latest-run) repeats this with every circuit, on the
same contract code. To run it again, use
[`scripts/testnet`](../../scripts/testnet/README.md).

November's runner: [`live/run.mjs`](live/run.mjs). Machine-readable results:
[`live-run-results-2026-11-29.json`](live-run-results-2026-11-29.json).

<!-- latest-run -->
## Latest run

On January 1, 2027 the contract as it is now ran on the Preview **testnet** with real proofs: 6 transactions, every circuit called at least once, and 5 things it should refuse, refused. A refusal comes from the contract's own rule, checked against the chain's current data before a proof is made, so nothing was sent for it. The people and values are made up, and one test wallet paid for everybody. The same steps are in [`last-run-preview.json`](live/last-run-preview.json), and [`scripts/testnet`](../../scripts/testnet/README.md) runs them again.

Contract: `c676c547f76e5fd4c6d5fe4c467a1e0945d12a638f50ff400788071f28378a0a`

| Step | Circuit | Result |
| --- | --- | --- |
| The registry opened the contract | New contract | `00362b194b6db547b99bd4e02acda2aea5728614f8810732238a960b4bbae0031c`, block 797,348 |
| Somebody else can't list a company | `registerOrg` | Refused: "Registry admin authorization required" |
| One person can't be enough to open a case | `registerOrg` | Refused: "Threshold must be at least 2" |
| The registry listed a company with four insiders, who made their own secrets | `registerOrg` | `009d11c7ca5812b3dffe883ab3e0e04d02a7ef4ccb48c6bfa4644a77aedcf89c1a`, block 797,353 |
| A company can't be listed twice | `registerOrg` | Refused: "already registered" |
| Each insider checked that the public list holds them |  | Read from the public indexer |
| The first insider reported an incident | `submitReport` | `00ea4f136df75430ea3d0190dfd8b8f8b33226c9a4ae38812049c3b887f8e135e3`, block 797,359 |
| They can't back up their own report | `submitReport` | Refused: "already reported this incident" |
| Somebody from outside can't report | `submitReport` | Refused: "not a verified insider" |
| A second insider backed it up | `submitReport` | `002ca71d9052fab1a88e07dad1cb07d47d358539350050705f66337bd875177b95`, block 797,365 |
| Two reports leave it locked |  | Read from the public indexer |
| A third insider backed it up | `submitReport` | `00d32c5737616ccb2299615a992c622b26c95e001a369c7735b5379b4865ebe688`, block 797,370 |
| Three reports unlocked it |  | Read from the public indexer |
| The first insider reported something else, and nothing links the two | `submitReport` | `0020a7f9f0dc0c0b19697ec02882445c4879d9be944e1236390c43e987c87d5c18`, block 797,377 |
| The public data shows two cases and four reports, and no insider |  | Read from the public indexer |
<!-- /latest-run -->

## A real box

`contract/real-box.compact` is a contract of its own. Everybody in a group puts in one sealed envelope, and the reports only open if enough people wrote one. Its run uses the page's own sender, envelopes and proving files (`npm run keys`).

<!-- real-box-run -->
## Latest run of a real box

On January 2, 2027 the contract as it is now ran on the Preview **testnet** with real proofs: 7 transactions, every circuit called at least once, and 5 things it should refuse, refused. A refusal comes from the contract's own rule, checked against the chain's current data before a proof is made, so nothing was sent for it. The people and values are made up, and one test wallet paid for everybody. The same steps are in [`real-box-run-preview.json`](live/real-box-run-preview.json), and [`scripts/testnet`](../../scripts/testnet/README.md) runs them again.

Contract: `02be9aa7d890cf405b6ccab969d030c4e1b327b7a59c2724e95413e6f36d5935`

| Step | Circuit | Result |
| --- | --- | --- |
| Ana started a box for four people. It takes two reports, and Mia reads them | New contract | `d13d8e796c9ec31df10dea76d2199e34e5b767232a177a686b4fe4a1209dd43e`, block 802,811 |
| It is this page's contract, and nobody can change it |  | Read from the public indexer |
| Ana took a seat | `join` | `539025e610d95f1d0ed4e33fb304f8133c10a74e45d2b7e36fab220c394b09bf`, block 802,815 |
| Ben took a seat | `join` | `35cbc9b6b8a24dcf0b0baf7b458e21c5b7540e31f0224aca5219ed33f4dec5e9`, block 802,819 |
| Cal took a seat | `join` | `6c886b2db186778e53d8c1a046cda20ef13f4518a27109e2a0f6388906150da8`, block 802,823 |
| An invitation works once | `join` | Refused: "This invitation was used already" |
| Nobody can make up an invitation | `join` | Refused: "This invitation was used already, or isn't for this box" |
| Dia has an invitation but no seat yet | `put` | Refused: "This seat isn't in the group" |
| An envelope went in. Ben wrote a report, but nobody can tell | `put` | `432dc0f371c4812f5fc015ce5a50baca59894e70543f16123f5f58c883a86226`, block 802,827 |
| Ben can't put in a second one | `put` | Refused: "This seat put its envelope in already" |
| Another one went in. It's empty, and looks the same | `put` | `3f348e12a6128523b767e787f381c58e16d3f3c92035afb9e5ab4be9d3ac8ebd`, block 802,831 |
| Mia tried her key on both. The box stayed shut, and she can't tell if there is a report in it |  | Read from the public indexer |
| A third one went in, with Ana's report | `put` | `2bf1923b07410051f9021b3dd675e913c53e8dfcf7135d4f570b87c91fb8344f`, block 802,835 |
| Mia's key opened both reports. Somebody else's key opened nothing |  | Read from the public indexer |
| After closing time nobody takes a seat | `join` | Refused: "This box is closed" |
| The box is closed. The public data shows three sealed envelopes of the same size |  | Read from the public indexer |
<!-- /real-box-run -->

## Stack (pinned, as run)

- Compact toolchain **0.36.1**, language **0.28.0** (contract compiled
  ahead of the run; bindings in `managed/`, gitignored)
- Midnight.js **5.0.1**, Wallet SDK **2.0.1**, DApp Connector API
  **4.1.0** (not used by this headless runner)
- Proof server **9.0.2** at `http://127.0.0.1:6300` (local)
- Indexer **4.4.101** — Midnight-hosted Preview indexer
  (`https://indexer.preview.midnight.network/api/v4/graphql`)
- Node RPC `https://rpc.preview.midnight.network`, Ledger **9**

## Wallet

The shared team Preview **testnet** wallet, funded with 5,000 tNIGHT
from the Preview faucet. Its unshielded address (public, testnet
only):
`mn_addr_preview1man7yj2s2na7592v4nxlxkdaark7dv5tyuuktv290tatvnd8kwxseqhh6d`.

**NIGHT must be REGISTERED for DUST generation before it can generate
DUST to pay fees** — the wallet's NIGHT was registered ahead of this
run, and the runner waits until the wallet is synced, funded, and
holding at least one spendable DUST coin before it starts.

The seed is a testnet-only credential. It lives outside this repository
and is passed to the runner only as a file path (see below). The seed,
the per-run insider secrets, and all private witnesses stay in memory
and in the local private-state store — never in git, logs, or this
runbook. One shared wallet submitted every transaction: insider
identities are circuit-level witnesses (distinct secrets → distinct
nullifiers), not separate wallets. Corroboration here means three
distinct insider **secrets**, never three proven distinct people, and
the incident evidence itself never goes on-chain.

## Exact commands

Secrets are placeholders. `<SEED_FILE>` is a JSON file **outside the
repo** containing `{"seed": "<64 hex chars>"}`.

```sh
# 1. Compile the contract (toolchain 0.36.1 / language 0.28.0)
cd apps/blackbox
compact update 0.36.1
npm ci
npm run compile        # writes managed/

# 2. Start a local proof server 9.0.2 (separate shell)
#    it must answer GET http://127.0.0.1:6300/version with 9.0.2 —
#    the runner now probes this first and aborts in seconds if the
#    server is down or the wrong version (see "Attempts" below)

# 3. Run the live flow
cd live
npm ci
BLACKBOX_SEED_FILE=<SEED_FILE> node run.mjs
# results are written to $BLACKBOX_RESULTS (default ./live-run-results.json)
```

## Results — 2026-11-29 run (Preview testnet)

**VERIFIED end to end on Preview (testnet), 2026-11-29.**
Run window: started 19:59:32Z, finished 20:24:41Z (the successful
attempt — see "Attempts" below).

| Step | Result | Time |
| --- | --- | --- |
| Wallet sync + spendable DUST wait | shared team wallet restored; 5,000 tNIGHT visible | 1,162,971 ms |
| Deploy | contract `b378f089d3ba34948e070c4866654d0d01d5c4502880470775bf83c456b79d3a`, tx `009eccd05c9e95307dda0c97eb4413e7dceafeea552d5ca7f53b49e8fceeb2be63`, block 327584 | 132,107 ms |
| Register demo org (T = 3) | org id `dbac6ccb8e1e351784d465ccce219912b78640a7bd7d47100b23fd9279fe350a`, tx `005670fc80626d6f273f1bb988e7c9171068fbfedda093ebcbdd9b19d12842a54c`, block 327592 | 51,625 ms |
| Report 1 (insider 1 of 3) | incident tag `1fcc01331f6837c48f4073c58f67990553e3e745bd44afc86d088226aef26447`, tx `00679ee4596e3761c0edfa12455095ab047c184320ddc58645fdc8f59b620c27ac`, block 327602 | 45,852 ms |
| Report 2 (insider 2 of 3) | tx `000ea77666e07e171533f5f6d9dd70118c73c1f2604d7c6105e3139690cd01f542`, block 327609 | 40,324 ms |
| Report 3 (insider 3 of 3) | tx `002cf1034e8834bfd9d58c3efda6a88907e11a809f7cbf4f028587865b7b47a703`, block 327616 | 42,059 ms |
| Duplicate report (insider 1 again) | **REJECTED as required** — `failed assert: This insider has already reported this incident` | 499 ms |
| Non-member report | **REJECTED as required** — `Error executing circuit 'submitReport'` (fails at circuit execution / proving stage on the membership witness — described as such, not as an on-chain rejection) | 500 ms |
| Indexer read-back | `reportCount` = 3, incident threshold = 3, `unlocked` = true — **verified** | 189 ms |

Timings are sandbox timings (shared CPU cloud workspace; local proof
server 9.0.2, CPU proving) — not hardware benchmarks. The results JSON
records an empty `verifiedAtBlockHeight`: the read-back confirmed the
state values above via the hosted indexer but the runner did not
capture the chain height at that moment. That gap is stated here
rather than filled in.

## Attempts before the verified run

This run took several attempts; all of them are part of the record:

1. **Sandbox cycling (runs 1–3 of the supervisor series):** the
   supervising sandbox was cycled mid-run three times; each attempt
   died during the ~16-minute DUST sync with no results file. The
   runner was relaunched detached (`setsid`/`nohup`) each time.
2. **Duplicate compact-runtime clash:** one deploy attempt failed
   because two copies of the compact runtime were loaded (the same
   clash the NightPass live run hit). Fixed with a symlink so the
   runner resolves a single runtime instance, plus a fail-fast
   preflight in `run.mjs`.
3. **Dead proof server:** three further attempts completed the full
   sync and then failed at deploy with a redacted `balanceTx`
   ProviderFailedError. Root cause: the local proof server 9.0.2 had
   died at ~16:09Z with an earlier sandbox cycle — nothing was
   listening on port 6300. The server was restarted (GET /version
   verified 9.0.2) while the final attempt was mid-sync, and that
   attempt is the verified run above. A second fail-fast preflight
   now probes the proof server's `/version` before syncing, so a dead
   server aborts a run in seconds instead of after a full sync.

## What this proves — and what it does not

- It proves the BlackBox contract, compiled with the pinned stack,
  deploys and behaves as specified on Preview testnet with real ZK
  proofs: threshold registration, three corroborating reports from
  three distinct insider secrets, unlock exactly at T = 3, and both
  rejection paths.
- It does not prove anything about mainnet (nothing here touches
  mainnet), phone proving performance, or the browser UI — the UI
  slice remains a simulator, labelled as such, until CLAUDE-BB-3 wires
  it to this deployed path.

## Support

Cardano (ADA): addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v

Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

@kshot9000 · Independent builder — not affiliated with the Midnight Foundation or IOG.
