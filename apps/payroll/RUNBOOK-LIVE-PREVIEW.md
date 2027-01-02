# Private Payroll Proof — live Preview (testnet) runbook (CLAUDE-LIVE-6)

Preview is a **testnet**. tNIGHT there is valueless faucet money. Nothing
in this runbook touches mainnet, and no seed or signing material is in
this repository — secrets below are placeholders.

> **The November results below are for the earlier contract.** On 2026-12-24
> the contract changed so that each answer is bound to the verifier, the
> fact and the threshold it asked about, and on 2026-12-27 so that
> credentials are made from a holder key instead of the holder's secret.
> The [latest run](#latest-run) below used the contract as it is
> now. To repeat it, use [`scripts/testnet`](../../scripts/testnet/README.md), not
> [`live/run.mjs`](live/run.mjs), which stays as a record of November.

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

<!-- latest-run -->
## Latest run

On January 1, 2027 the contract as it is now ran on the Preview **testnet** with real proofs: 8 transactions, every circuit called at least once, and 7 things it should refuse, refused. A refusal comes from the contract's own rule, checked against the chain's current data before a proof is made, so nothing was sent for it. The people and values are made up, and one test wallet paid for everybody. The same steps are in [`last-run-preview.json`](live/last-run-preview.json), and [`scripts/testnet`](../../scripts/testnet/README.md) runs them again.

Contract: `ded08e3a85444350979ec2ad233270604a7c9eb31892e5b7032f84173536c5c1`

| Step | Circuit | Result |
| --- | --- | --- |
| The payroll office opened the contract | New contract | `00878a0e59fddb38333b5937d8f98635c9686712d8f6cc314be35038d8e0b27b49`, block 797,084 |
| Somebody else can't vouch for pay | `issue` | Refused: "Issuer authorization required" |
| The office vouched for Alice's pay and months, without publishing them | `issue` | `00cbd925d2bdd2d93e7367b1479d71cd79b6dea438f1a2552fce2b50c1d38d7938`, block 797,089 |
| The office vouched for Bob's | `issue` | `00aef71fa9ca9217708250e908c35c85b12d12c71e1ef45b1f00a58b21b9dae583`, block 797,094 |
| Alice proved she earns at least 60,000 | `presentCompensation` | `00545c33282ce16e884672b705ffa6e006fbebacbc0ef62d673fafc00e721e962c`, block 797,099 |
| Her answer can't be used again | `presentCompensation` | Refused: "already been answered" |
| Alice proved at least 24 months in the job | `presentTenure` | `002e2f38935470403e4b66d51f14c8b0d3d2801accfb81424d74ae89a429f249a8`, block 797,104 |
| Bob can't prove he earns 60,000 | `presentCompensation` | Refused: "Salary does not meet the threshold" |
| Bob can't lie about his pay either | `presentCompensation` | Refused: "not in the current active tree" |
| Bob can't prove 24 months | `presentTenure` | Refused: "Tenure does not meet the threshold" |
| The office took Bob's credential back | `revoke` | `0098931ff6ec5573e18bc0856ca0c3f5a920707ade7a3268abcd631c6ca8393709`, block 797,109 |
| Bob can't use it any more | `presentTenure` | Refused: "not in the current active tree" |
| A period passed | `advanceEpoch` | `0062f0f260d75139c3fcf220f5ae479985adaa92374318e85cb2eb348d2f833005`, block 797,113 |
| Another period passed | `advanceEpoch` | `0081cea09e9cf95e7da5e9f94e0306feffa6974651d82c08cfc547359e4bac0422`, block 797,118 |
| Alice's credential has expired | `presentTenure` | Refused: "Credential has expired" |
| The public data shows a yes to 60,000, and not to any other number |  | Read from the public indexer |
<!-- /latest-run -->

The page's "Hold a real payday" part uses a second contract, [`payday.compact`](contract/payday.compact). It moves real coins of the test network, so the page's own sender ran it.

<!-- payday-run -->
## Latest payday run

On January 1, 2027 the contract as it is now ran on the Preview **testnet** with real proofs: 5 transactions, every circuit called at least once, and 9 things it should refuse, refused. A refusal comes from the contract's own rule, checked against the chain's current data before a proof is made, so nothing was sent for it. The people and values are made up, and one test wallet paid for everybody. The same steps are in [`payday-run-preview.json`](live/payday-run-preview.json), and [`scripts/testnet`](../../scripts/testnet/README.md) runs them again.

Contract: `0927b7f66ac2aa088418b36aff0164451694f662df7a32caefd58553b222d282`

| Step | Circuit | Result |
| --- | --- | --- |
| Took 10,000 test dollars | `take` | `37f0fae0f9f1f923ea5704991ef7dc6a68006cb38011e74b85d739623295a177`, block 801,553 |
| Moonrise Bakery opened a payroll | New contract | `a2724909a64b99eb95c42613f481872862dbbb7f25004298c24c14e5ddb94e09`, block 801,557 |
| It is this page's contract, and nobody can change it |  | Read from the public indexer |
| Somebody else can't pay from it | `pay` | Refused: "Only the employer can pay" |
| A payday can't be backdated | `pay` | Refused: "more than fifteen minutes ago" |
| Payday: four people were paid in one transaction | `pay` | `265a149ef8e6ea831b641439eefac8aaac3888891b3b357137e081eebc71d863`, block 801,568 |
| Sam got a bonus | `pay` | `b9343e7a08267f2cc2720bb361dd8e5e026d67f5a033d5e133951d4d5a3cea96`, block 801,574 |
| Sam's browser found his two payslips, and Ada's only found hers |  | Read from the public indexer |
| One payslip isn't enough for 500 | `prove` | Refused: "don't add up to that much" |
| The same payslip can't count twice | `prove` | Refused: "A payslip counts only once" |
| Somebody else's payslip doesn't count | `prove` | Refused: "That payslip isn't yours" |
| Nobody can write a higher amount on a payslip | `prove` | Refused: "That payslip isn't yours" |
| A friend can't answer in Sam's name | `prove` | Refused: "That payslip isn't yours" |
| A payslip from before the date doesn't count | `prove` | Refused: "too old for this question" |
| Sam proved he was paid at least 500 in the last 30 days, with two payslips | `prove` | `54acad68e8fda15a399abcd08ae1177cbc1fdf0b36932599f128e4e4be22630e`, block 801,579 |
| The answer can't be used again | `prove` | Refused: "already been answered" |
| The landlord finds a yes to exactly that question, and to no other amount or name |  | Read from the public indexer |
| Every test dollar that was paid out arrived |  | Read from the public indexer |
<!-- /payday-run -->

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
