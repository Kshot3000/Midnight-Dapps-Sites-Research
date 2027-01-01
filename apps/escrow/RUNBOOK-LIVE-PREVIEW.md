# Confidential Freelance Escrow — live Preview (testnet) runbook (CLAUDE-LIVE-4)

Preview is a **testnet**. tNIGHT there is valueless faucet money. Nothing
in this runbook touches mainnet, and no seed or signing material is in
this repository — secrets below are placeholders.

The run replicates the SOL-2 / NightAttest pattern (PR #117) and the
earlier going-live ladder runs (CLAUDE-LIVE-1/2/3, CLAUDE-BB-2): deploy
the Escrow contract from the shared team Preview wallet, confirm a
delivery claim before funding is rejected, fund the escrow with a
sealed amount opening, have the freelancer claim delivery, have the
client accept and release, and read the released phase back through
the Midnight-hosted Preview indexer.

The escrow amount and its opening nonce are **witnesses**: they never
appear in a circuit argument, a transaction, or the results file —
only their commitment lands on the ledger. The contract moves **NO
tokens**: fund / release are contract state transitions only, not
payments. One shared wallet submits every transaction; the client and
freelancer identities are circuit-level witnesses.

**Contract changed since November.** On 2026-12-26 the contract gained
an arbiter deadline, limits on when a dispute can be opened, ways for
either side to end one early, and splits both sides agree. On 2027-01-01
Preview refused that version: its 14 circuits made the deployment too
large for one block. Seven of them became three, and the 10 that are
left fit. The [latest run](#latest-run) used that contract;
the November results further down are for the first one. To repeat it, use
[`scripts/testnet`](../../scripts/testnet/README.md), not
[`live/run.mjs`](live/run.mjs), which stays as a record of November.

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
client/freelancer secrets, and all private witnesses stay in memory and
in the local private-state store — never in git, logs, or this runbook.

## Exact commands

Secrets are placeholders. `<SEED_FILE>` is a JSON file **outside the
repo** containing `{"seed": "<64 hex chars>"}`.

```sh
# 1. Compile the contract (toolchain 0.36.1 / language 0.28.0)
cd apps/escrow
compact update 0.36.1
npm ci
npm run compile        # writes managed/escrow/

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
ESCROW_SEED_FILE=<SEED_FILE> \
ESCROW_RESULTS=./live-run-results.json \
node run.mjs
```

Optional environment: `MIDNIGHT_PROOF_SERVER` (default
`http://127.0.0.1:6300`), `ESCROW_DUST_WAIT_MS` (default 100 min —
the wallet sync + DUST wait is the long pole; see timings).

**Sandbox note (this run's environment):** where egress goes through
an HTTP proxy (`HTTPS_PROXY` set), the `ws` package ignores the proxy
and direct `wss://` connections die on TLS. The runner therefore
routes its WebSocket through the proxy via `https-proxy-agent` when
`HTTPS_PROXY` is set; with no proxy configured it uses the stock
behaviour.

What the runner does, in order:

1. Rebuilds the shared team wallet from the seed file and waits for
   sync + spendable DUST.
2. Generates fresh per-run client and freelancer secrets (never
   persisted outside the private-state store, never printed) and the
   sealed amount opening: the demo amount is 500, held only as a
   witness with its nonce; only the amount commitment is public.
3. Deploys the contract with the work commitment and the delivery /
   review deadlines.
4. Attempts a delivery claim before funding — the contract's phase
   assert must reject it (`Escrow is not funded`). The rejection
   happens when the circuit executes, so no transaction is submitted;
   the runner records the rejection and its error text.
5. Funds the escrow as the client, opening the sealed amount against
   the commitment (proof generated against the local proof server).
6. Claims delivery as the freelancer, bound to the work commitment.
7. Accepts and releases as the client, moving the contract to the
   released phase.
8. Verifies through the hosted indexer: polls the finalized contract
   state until the phase reads 4 (released), then writes the results
   JSON (public data only).

## Results — 2026-11-29 run (Preview testnet)

**VERIFIED end to end on Preview (testnet), 2026-11-29**
(run window 2026-11-30T02:43:56Z → 03:05:50Z UTC).

| Step | Result | Time |
| --- | --- | --- |
| Wallet sync + spendable DUST wait | shared team wallet restored; 5,000 tNIGHT visible | 910,723 ms |
| Deploy | contract `4a1ae59a426c26e348ed9080471352ff95906d2a3ff35c9d17a11cede3b19c22`, tx `00aa2ce375eabf0e3404357256f33ea39bce83018c784da98b58a329eea8ac8417`, block 331526 | 158,152 ms |
| Pre-fund delivery claim | **REJECTED as required** — `failed assert: Escrow is not funded` (rejected at circuit execution, no tx submitted) | 535 ms |
| Fund (sealed amount 500, witness-only opening) | amount commitment `6d6410de1c18e6bf0827840d3e97193b271c03b73d6a64a33ce2230d8dd2f364`, tx `00f29b6c612ac47efa2590984e430d13055265c141134bf807599eeac21354b429`, block 331548 | 74,618 ms |
| Delivery claim (freelancer, work commitment) | work commitment `c5cb0df4afed4a4badb0b75b574d49952a634ddd1a729e51e2ab7d6cbcc8a498`, tx `00fe2c4124debf452df22c6880d088a61698925df108eac8fc56da0952f23be0a5`, block 331569 | 122,569 ms |
| Accept / release (client) | tx `0015396e4f2efa50debf181bcfce6bd66416f1a3ffda04fea22394bd0aa81182d2`, block 331574 | 30,671 ms |
| Indexer read-back | phase = 4 (released) on the finalized contract state — **verified** | 241 ms |

Timings are sandbox timings (shared CPU cloud workspace; local proof
server 9.0.2, CPU proving) — not hardware benchmarks. The results are
recorded here and in `apps/escrow/live-run-results-2026-11-29.json`
(public data only, written by the runner). The results JSON's
`verifiedAtBlockHeight` is empty — a known runner gap carried from the
earlier ladder runs; the read-back itself polled the finalized state
until the released phase was observed. Honesty notes, unchanged from
the contract slice: the contract moves no tokens (fund/release are
state only); following the escrow rules is not proof the delivered
work is satisfactory — a delivery claim is a claim, not verification;
role identities are circuit-level witnesses under one submitting
wallet, not separate on-chain accounts.

Support — all work in this repo carries both addresses:
ADA: addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q
@kshot9000 — Independent builder — not affiliated with the Midnight Foundation or IOG.
