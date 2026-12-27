# Private Payroll Proof — live Preview (testnet) runbook (CLAUDE-LIVE-6)

Preview is a **testnet**. tNIGHT there is valueless faucet money. Nothing
in this runbook touches mainnet, and no seed or signing material is in
this repository — secrets below are placeholders.

> **The recorded results below are for the earlier contract.** On 2026-12-24
> the contract changed so that each answer is bound to the verifier, the
> fact and the threshold it asked about, and on 2026-12-27 so that
> credentials are made from a holder key instead of the holder's secret.
> That contract needs a new deployment. The runner and the steps below match the new contract, but
> **have not been run**.

The run replicates the SOL-2 / NightAttest pattern (PR #117) and the
earlier going-live ladder runs (CLAUDE-LIVE-1 through CLAUDE-LIVE-5):
deploy the Payroll contract from the shared team Preview wallet, issue
one payroll credential (attested salary 85000 and tenure 36 months,
expiry epoch 1), confirm an above-threshold compensation presentation
(threshold 90000) is rejected, accept an in-threshold compensation
presentation (threshold 80000) and a tenure presentation (threshold 24
months) against fresh requests, advance the epoch past expiry,
confirm an expired presentation is rejected, and read the final counts
back through the Midnight-hosted Preview indexer.

The attested salary and tenure are **witnesses**: they never appear in
a circuit argument or a transaction. The runner does write its two
made-up values to the results file. Only commitments, request keys and
counts land on the ledger. Each presentation recomputes the full
commitment, so the un-asked fact stays private. One shared wallet
submits every transaction; the issuer / holder identities are
circuit-level witnesses. A proof shows the issuer **attested** the
fact — it does not show the underlying payroll record was honest.
Disclosure is holder-mediated only: there is no passive employer feed
and no viewing key.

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
role secrets, and all private witnesses stay in memory and in the local
private-state store — never in git, logs, or this runbook.

## Exact commands

Secrets are placeholders. `<SEED_FILE>` is a JSON file **outside the
repo** containing `{"seed": "<64 hex chars>"}`.

```sh
# 1. Compile the contract (toolchain 0.36.1 / language 0.28.0)
cd apps/payroll
compact update 0.36.1
npm ci
npm run compile        # writes managed/payroll/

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
PAYROLL_SEED_FILE=<SEED_FILE> \
PAYROLL_RESULTS=./live-run-results.json \
node run.mjs
```

Optional environment: `MIDNIGHT_PROOF_SERVER` (default
`http://127.0.0.1:6300`), `PAYROLL_DUST_WAIT_MS` (default 100 min —
the wallet sync + DUST wait is the long pole; see timings).

**Sandbox note (this run's environment):** where egress goes through
an HTTP proxy (`HTTPS_PROXY` set), the `ws` package ignores the proxy
and direct `wss://` connections die on TLS. The runner therefore
routes its WebSocket through the proxy via `https-proxy-agent` when
`HTTPS_PROXY` is set; with no proxy configured it uses the stock
behaviour. This run needed several supervisor attempts across
2026-11-29/30: sandbox cycling killed early attempts mid-DUST-sync and
the local proof server died with one of them (relaunched, preflight
`/version` = 9.0.2, `/ready` ok); the verified attempt below is the
final one.

What the runner does, in order:

1. Rebuilds the shared team wallet from the seed file and waits for
   sync + spendable DUST.
2. Generates fresh per-run issuer / holder secrets (never persisted
   outside the private-state store, never printed). The demo credential
   attests salary 85000 and tenure 36 months, expiring at epoch 1.
3. Deploys the contract.
4. Issues the credential as the employer/payroll-provider issuer; only
   the credential commitment lands on the ledger.
5. Attempts a compensation presentation against a threshold of 90000 —
   the contract's threshold assert must reject it
   (`Salary does not meet the threshold`). The rejection happens when
   the circuit executes, so no transaction is submitted; the runner
   records the rejection and its error text, and the request stays
   open.
6. Presents compensation against a threshold of 80000 — accepted.
7. Presents tenure against a threshold of 24 months — accepted.
8. Advances the epoch past the credential expiry (to epoch 2) and
   attempts the compensation presentation again — the contract's
   expiry assert must reject it (`Credential has expired`), again at
   circuit execution with no transaction submitted.
9. Verifies through the hosted indexer: polls the finalized contract
   state until the counts read issued 1, accepted 2 at epoch 2, the
   accepted requests are present and the rejected requests absent,
   then writes the results JSON (public data only).

## Results — 2026-11-30 run of the earlier contract (Preview testnet)

**VERIFIED end to end on Preview (testnet), 2026-11-30**
(run window 2026-11-30T06:06:58Z → 06:27:50Z UTC).

| Step | Result | Time |
| --- | --- | --- |
| Wallet sync + spendable DUST wait | shared team wallet restored; 5,000 tNIGHT visible | 968,154 ms |
| Deploy | contract `9c55e00f093cc15ea09f15d9506a63f95f67e626dd8efb531e7c0bd3e14d95fe`, tx `00873d182dfcff6bacd8973364bfb4ee02039dca4b07766e7f4215d84d5cdd218b`, block 333560 | 94,394 ms |
| Issue credential (salary 85000 / tenure 36 months as witnesses, expiry epoch 1) | credential commitment `010543636d122583ab24ad53f5846ef2f3e17b3698cbcee17f7a9e1d38bb5d03`, tx `0092142d667bf65f4e8235504257a43855699dd5f5d76f436e4d1ca1371deaeca5`, block 333566 | 35,790 ms |
| Above-threshold compensation presentation (threshold 90000) | **REJECTED as required** — `failed assert: Salary does not meet the threshold` (rejected at circuit execution, no tx submitted; challenge `8c17fee6…` unconsumed) | 464 ms |
| In-threshold compensation presentation (threshold 80000) | challenge `f6c50836…`, tx `006a5092fe288a4c402e06173a58f61727c96627b6d21e49a130810a67dbcdaea3`, block 333573 | 40,795 ms |
| Tenure presentation (threshold 24 months) | challenge `79d5410f…`, tx `00062821cd18869885e191e79161b5b9d3a727664cd76b052c8afd0309a00c1a07`, block 333580 | 42,689 ms |
| Advance epoch x2 (past the credential expiry) | epoch 0 → 2 | 53,555 ms |
| Expired compensation presentation | **REJECTED as required** — `failed assert: Credential has expired` (rejected at circuit execution, no tx submitted; challenge `835c81ab…`) | 556 ms |
| Indexer read-back | issued = 1, accepted = 2, epoch = 2 on the finalized contract state, accepted challenges present, rejected challenges absent — **verified** | 243 ms |

Timings are sandbox timings (shared CPU cloud workspace; local proof
server 9.0.2, CPU proving) — not hardware benchmarks. The results are
recorded here and in `apps/payroll/live-run-results-2026-11-30.json`
(public data only, written by the runner). The results JSON's
`verifiedAtBlockHeight` is empty — a known runner gap carried from the
earlier ladder runs; the read-back itself polled the finalized state
until the counts and challenges were observed. Honesty notes,
unchanged from the contract slice: a proof shows the issuer attested
the fact, not that the payroll record was honest; the salary and
tenure witnesses never land on the ledger; disclosure is
holder-mediated only; role identities are circuit-level witnesses
under one submitting wallet, not separate on-chain accounts. In this
deployment the holder supplied the threshold and nothing tied it to the
verifier's challenge; the 2026-12-24 change fixes that in source, not in
this deployment.

Support — all work in this repo carries both addresses:
ADA: addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q
@kshot9000 — Independent builder — not affiliated with the Midnight Foundation or IOG.
