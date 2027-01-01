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
<!-- /latest-run -->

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
