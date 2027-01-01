# ROSCA / Rotating Savings Circle — live Preview (testnet) runbook (CLAUDE-LIVE-7)

Preview is a **testnet**. tNIGHT there is valueless faucet money. Nothing
in this runbook touches mainnet, and no seed or signing material is in
this repository — secrets below are placeholders.

> **Contract changed 2026-12-25.** The recorded run below used the earlier
> contract, where the highest revealed seed won, and its runner chose the
> seeds, so the receivers (slots 1, 0, 2) were known in advance. It shows that
> rule executing on Preview, not a fair draw. The contract and `live/run.mjs`
> now use the seed-total ticket draw described in `README.md`, and a
> contribution no longer shows which slot paid (it did in this run).
> The [latest run](#latest-run) below used the contract as it is
> now. To repeat it, use [`scripts/testnet`](../../scripts/testnet/README.md), not
> [`live/run.mjs`](live/run.mjs), which stays as a record of November.

The run replicates the SOL-2 / NightAttest pattern (PR #117) and the
earlier going-live ladder runs (CLAUDE-LIVE-1 through CLAUDE-LIVE-6):
deploy the ROSCA contract from the shared team Preview wallet, join
three members, start the circle (capacity 3, contribution 10 units per
member per round), then run all three rounds to completion — every
member contributes, a duplicate contribution in round 1 is rejected by
the contract's nullifier assert, the members commit and reveal draw
seeds, the draw picks a receiver among members not yet paid, and the drawn receiver claims the pot (30 units) — and read the
final state back through the Midnight-hosted Preview indexer.

Member secrets and draw salts are **witnesses**: they never appear in a
transaction or the results file. Draw seeds are committed privately, then
put on the ledger by `revealDraw`, by design. The
acting member's **slot is disclosed by design** (GROK-50 F1) — the
contribution nullifier is per-round, so the ledger records which slot
contributed, committed, revealed and claimed, never who the member is.
The contract moves **NO tokens**: contributions and pots are unit
records in contract state, not transfers. The draw is only as fair as
the commit–reveal inputs — there is no trustless on-chain randomness
and the last revealer can withhold (forfeiting that round's draw). A
ROSCA is a trust circle, not a bank: no guaranteed payout, no yield.
One shared wallet submits every transaction; the organizer / member
identities are circuit-level witnesses.

<!-- latest-run -->
<!-- /latest-run -->

## Stack (project matrix)

Compact 0.36.1 / language 0.28.0 · Midnight.js 5.0.1 · Wallet SDK 2.0.1 ·
DApp Connector 4.1.0 · proof server 9.0.2 (local) · indexer 4.4.101
(Midnight-hosted, Preview) · Ledger 9.

Endpoints: indexer `https://indexer.preview.midnight.network/api/v4/graphql`,
node `https://rpc.preview.midnight.network`, proof server
`http://127.0.0.1:6300`.

## Wallet

The shared team Preview testnet wallet (created 2026-11-28; funded with
5,000 tNIGHT from the Preview faucet; its NIGHT is registered for DUST
generation). Its unshielded address (public, testnet only):
`mn_addr_preview1man7yj2s2na7592v4nxlxkdaark7dv5tyuuktv290tatvnd8kwxseqhh6d`.

The seed is a testnet-only credential. It lives outside this repository
and is passed to the runner only as a file path. The seed, the per-run
member secrets, the draw salts, and all private witnesses stay in
memory and in the local private-state store — never in git, logs, or
this runbook.

## Exact commands

Secrets are placeholders. `<SEED_FILE>` is a JSON file **outside the
repo** containing `{"seed": "<64 hex chars>"}`.

```sh
# 1. Compile the contract (toolchain 0.36.1 / language 0.28.0)
cd apps/rosca
compact update 0.36.1
npm ci
npm run compile        # writes managed/rosca/

# 2. Start a local proof server 9.0.2 (separate shell)
#    it must answer at http://127.0.0.1:6300

# 3. Make the compiled contract and the runner share ONE
#    @midnight-ntwrk/compact-runtime copy. Two copies fail deploy with
#    "expected instance of ContractMaintenanceAuthority" — the
#    runtime's instanceof checks reject a foreign copy. Point the
#    app's copy at the runner's:
rm -rf node_modules/@midnight-ntwrk/compact-runtime
ln -s "$PWD/live/node_modules/@midnight-ntwrk/compact-runtime" \
      node_modules/@midnight-ntwrk/compact-runtime

# 4. Run the live flow
cd live
npm install
ROSCA_SEED_FILE=<SEED_FILE> \
ROSCA_RESULTS=./live-run-results.json \
node run.mjs
```

Optional environment: `MIDNIGHT_PROOF_SERVER` (default
`http://127.0.0.1:6300`), `ROSCA_DUST_WAIT_MS` (default 100 min —
the wallet sync + DUST wait is the long pole; see timings).

**Sandbox note (this run's environment):** where egress goes through
an HTTP proxy (`HTTPS_PROXY` set), the `ws` package ignores the proxy
and direct `wss://` connections die on TLS. The runner therefore
routes its WebSocket through the proxy via `https-proxy-agent` when
`HTTPS_PROXY` is set; with no proxy configured it uses the stock
behaviour. The run was supervised across sandbox cycling: the verified
attempt below is the final one (one transient RPC `wss` disconnect at
07:28Z, sync continued).

What the runner does, in order:

1. Rebuilds the shared team wallet from the seed file and waits for
   sync + spendable DUST.
2. Generates fresh per-run organizer / member secrets (never persisted
   outside the private-state store, never printed). The demo circle
   has capacity 3 and a fixed contribution of 10 units.
3. Deploys the contract.
4. Joins three members (slots 0, 1, 2); only the member commitments
   land on the ledger.
5. Starts the circle.
6. Round 1: all three members contribute; a duplicate contribution
   from member 0 is attempted and must be rejected by the contract's
   nullifier assert (`Member has already contributed this round`).
   The rejection happens when the circuit executes, so no transaction
   is submitted for it.
7. Each round: every member not yet paid commits a random draw seed,
   then reveals it; the draw turns the total of the revealed seeds into
   one ticket per slot and the highest wins; the runner reads the
   receiver from the indexer; the drawn receiver claims the pot (30 units — the three
   contributions actually recorded that round).
8. Rounds 2 and 3 repeat step 7 until every member has been paid
   exactly once and the circle completes.
9. Verifies through the hosted indexer: polls the finalized contract
   state until it reads memberCount 3, paidCount 3, totalPaidOut 90
   and completed true, then writes the results JSON (public data
   only).

## Results — 2026-11-30 run (Preview testnet)

**VERIFIED end to end on Preview (testnet), 2026-11-30**
(run window 2026-11-30T07:16:06Z → 08:02:02Z UTC).
Circle `48c112eb9b96889db811dfeeda83e90ddd7b7e2fa296511027856b22a23f1c22`,
capacity 3, contribution 10 units.

| Step | Result | Time |
| --- | --- | --- |
| Wallet sync + spendable DUST wait | shared team wallet restored; 5,000 tNIGHT visible | 1,116,898 ms |
| Deploy | contract `025080cd705b5a77d3bd8d0982103b6582cbfc120bde99e07d510a2b1d854eca`, tx `00fbe35767dfef15aa5c99308b50e40756b15026451190c36a34a12858c0b59ee6`, block 334279 | 97,409 ms |
| Join member 0 → slot 0 | tx `002bc7becf896b7f601b79127525ceaa015d8cd216c62cbea8ccc30e64e3d494f2`, block 334284 | 28,967 ms |
| Join member 1 → slot 1 | tx `008f03bc85a17e883b85b4c3aa78f64adb39e93c3e040f6bf1ac637146aecb74cb`, block 334289 | 28,356 ms |
| Join member 2 → slot 2 | tx `00c5ab0984d9ba226635799c536a138ad905de023aab33e6ad9c359b71176d2692`, block 334294 | 29,593 ms |
| Start circle | tx `009c3403d97c03fa7aaa40b59a58a5410c6734f88e5682bd9787b8f983655bf6b8`, block 334299 | 29,830 ms |
| Round 1 — contribute ×3 | blocks 334305 / 334310 / 334316 | 31,149 / 29,756 / 35,789 ms |
| Round 1 — duplicate contribution (member 0) | **REJECTED as required** — `failed assert: Member has already contributed this round` (rejected at circuit execution, no tx submitted) | 534 ms |
| Round 1 — commit draw ×3 | blocks 334323 / 334330 / 334336 | 42,179 / 41,683 / 35,979 ms |
| Round 1 — reveal draw ×3 | blocks 334343 / 334350 / 334356 | 42,427 / 41,860 / 35,820 ms |
| Round 1 — draw | winner slot 1, tx `009c642fb988661acd4888bb497b1354656fba5e8e6b6ccb8cce284210a2fcd5d0`, block 334369 | 78,773 ms |
| Round 1 — claim (slot 1) | pot 30, tx `00d0a8131a52aba99b96fb0c14d8ea499a1d7a6cc164bffe39b750a297cb69eec1`, block 334380 | 64,956 ms |
| Round 2 — contribute ×3 | blocks 334386 / 334391 / 334397 | 33,573 / 30,892 / 35,893 ms |
| Round 2 — commit draw ×3 | blocks 334404 / 334411 / 334417 | 41,241 / 41,693 / 35,942 ms |
| Round 2 — reveal draw ×3 | blocks 334424 / 334431 / 334437 | 42,882 / 40,938 / 35,968 ms |
| Round 2 — draw | winner slot 0, tx `001167a0c827064b0da2ad38bbd942c5ae2df6aa62a51787742077544dfbbcb589`, block 334446 | 55,105 ms |
| Round 2 — claim (slot 0) | pot 30, tx `007880e60dbdddca3083a6dfc2d0838412503883cfd3546cdc1dbe342d36ed8957`, block 334455 | 53,271 ms |
| Round 3 — contribute ×3 | blocks 334461 / 334466 / 334471 | 31,874 / 30,708 / 29,487 ms |
| Round 3 — commit draw ×3 | blocks 334477 / 334483 / 334490 | 35,887 / 36,850 / 40,415 ms |
| Round 3 — reveal draw ×3 | blocks 334497 / 334504 / 334511 | 42,670 / 41,474 / 43,384 ms |
| Round 3 — draw | winner slot 2, tx `004bde5193ab1de6924ba7c5c3c514ab1f6bb5d12e414d2f0d7e1634ccc00e58de`, block 334522 | 64,840 ms |
| Round 3 — claim (slot 2) | pot 30, tx `0065e46e2d5d8a4b788dbb62c431942d339af761985dc42b6cc3e2a5b454f5d26f`, block 334531 | 54,551 ms |
| Indexer read-back | memberCount = 3, paidCount = 3, totalPaidOut = 90, completed = true on the finalized contract state — **verified** | 289 ms |

Every member was paid exactly once (slots 1, 0, 2 across the three
rounds) and the circle completed. Timings are sandbox timings (shared
CPU cloud workspace; local proof server 9.0.2, CPU proving) — not
hardware benchmarks. The results are recorded here and in
`apps/rosca/live-run-results-2026-11-30.json` (public data only,
written by the runner). The results JSON's `verifiedAtBlockHeight` is
empty — a known runner gap carried from the earlier ladder runs; the
read-back itself polled the finalized state until the counts and the
completed flag were observed. Honesty notes, unchanged from the
contract slice: the contract moves NO tokens — contributions and pots
are unit records; the acting member's slot is disclosed by design
while member secrets and draw salts never land on the ledger (draw
seeds do, when revealed);
the draw is only as fair as the commit–reveal inputs (last-revealer
bias stands); a ROSCA is a trust circle, not a bank; role identities
are circuit-level witnesses under one submitting wallet, not separate
on-chain accounts.

Support — all work in this repo carries both addresses:
ADA: addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q
@kshot9000 — Independent builder — not affiliated with the Midnight Foundation or IOG.
