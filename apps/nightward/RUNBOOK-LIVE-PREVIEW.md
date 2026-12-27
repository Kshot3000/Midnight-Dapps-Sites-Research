# NightWard — live Preview (testnet) runbook (CLAUDE-LIVE-5)

Preview is a **testnet**. tNIGHT there is valueless faucet money. Nothing
in this runbook touches mainnet, and no seed or signing material is in
this repository — secrets below are placeholders.

> **The recorded results below are for the earlier contract.** On 2026-12-25
> the contract changed so that each answer is bound to the asker, the scope
> and the kind of answer it asked for, and on 2026-12-26 it gained a donor
> `withdraw` circuit, which the runner does not exercise, and on 2026-12-27 donor keys. That contract needs a new deployment.
> The runner and the steps below match the new contract, but **have not been
> run**.

The run replicates the SOL-2 / NightAttest pattern (PR #117) and the
earlier going-live ladder runs (CLAUDE-LIVE-1/2/3/4): deploy the
NightWard contract from the shared team Preview wallet, grant a consent
(purpose 1 / criteria class 1, window ending at epoch 3), confirm an
out-of-scope presentation is rejected, accept an in-scope presentation
against a fresh request, record a licence, accept an audit
presentation, advance the epoch past the consent window, confirm the
expired presentation is rejected, and read the final counts back
through the Midnight-hosted Preview indexer.

The holder's scope values are **witnesses**, compared with the asked
scope inside the circuit. The runner does write its made-up scope to the
results file. Commitments, request keys, counts and licence records land
on the ledger; a licence record publishes its purpose and class, a check
or audit does not. The licence payment (250) is a disclosed public
value and the contract moves **NO tokens**: the licence record is a
contract state entry only, not a payment. Raw records and donor
identity never enter the contract. One shared wallet submits every
transaction; the donor / buyer / auditor identities are circuit-level
witnesses. A consent proof is not legal compliance, and revocation or
expiry cannot claw back subsets already delivered or erase recorded
licences.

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
cd apps/nightward
compact update 0.36.1
npm ci
npm run compile        # writes managed/nightward/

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
NIGHTWARD_SEED_FILE=<SEED_FILE> \
NIGHTWARD_RESULTS=./live-run-results.json \
node run.mjs
```

Optional environment: `MIDNIGHT_PROOF_SERVER` (default
`http://127.0.0.1:6300`), `NIGHTWARD_DUST_WAIT_MS` (default 100 min —
the wallet sync + DUST wait is the long pole; see timings).

**Sandbox note (this run's environment):** where egress goes through
an HTTP proxy (`HTTPS_PROXY` set), the `ws` package ignores the proxy
and direct `wss://` connections die on TLS. The runner therefore
routes its WebSocket through the proxy via `https-proxy-agent` when
`HTTPS_PROXY` is set; with no proxy configured it uses the stock
behaviour. This run's supervisor was restarted once after sandbox
cycling killed the first attempt mid-DUST-sync; the verified attempt
below is the restarted one.

What the runner does, in order:

1. Rebuilds the shared team wallet from the seed file and waits for
   sync + spendable DUST.
2. Generates fresh per-run donor / buyer / auditor secrets (never
   persisted outside the private-state store, never printed). The demo
   grant is purpose 1, criteria class 1, window ending at epoch 3; the
   demo licence payment is the disclosed public value 250.
3. Deploys the contract.
4. Grants the consent as the donor; only the consent commitment lands
   on the ledger.
5. Attempts a presentation asking a purpose the consent does not
   cover — the contract's scope assert must reject it
   (`Consent purpose does not cover the asked purpose`). The rejection
   happens when the circuit executes, so no transaction is submitted;
   the runner records the rejection and its error text, and the
   request stays open.
6. Presents in scope against a fresh request — accepted.
7. Records the licence for the presented scope (stored under its
   request key; payment is the disclosed public value, no tokens move).
8. Presents for audit against a fresh request — accepted.
9. Advances the epoch past the consent window (to epoch 4) and
   attempts the presentation again — the contract's expiry assert
   must reject it (`Consent has expired`), again at circuit execution
   with no transaction submitted.
10. Verifies through the hosted indexer: polls the finalized contract
    state until the counts read granted 1, presentations 2, licences 1,
    audits 1 at epoch 4 and the licence record matches this run's
    purpose, scope class and payment, with the answered requests present
    and the rejected ones absent, then writes the results JSON (public
    data only).

## Results — 2026-11-29 run of the earlier contract (Preview testnet)

**VERIFIED end to end on Preview (testnet), 2026-11-29**
(run window 2026-11-30T04:06:26Z → 04:29:32Z UTC).

| Step | Result | Time |
| --- | --- | --- |
| Wallet sync + spendable DUST wait | shared team wallet restored; 5,000 tNIGHT visible | 891,104 ms |
| Deploy | contract `9a4e181493e21156453f9623b09c4b201d2b4944fd4b973aae97dc68c769402a`, tx `0077cadc93fc1cbc040bac553ba9f49e6dde72245b82d62c6893058ca0fbe6e28a`, block 332343 | 128,936 ms |
| Grant consent (purpose 1 / class 1, ends epoch 3) | consent commitment `c3258012294590c80024cca9e232e8740e60ce6c2eb67682c4a163dd4b44de7e`, tx `00e12237392836edfac0efd33a379312e73061c815ad4aef2980da1ee670f5c826`, block 332356 | 44,619 ms |
| Out-of-scope presentation | **REJECTED as required** — `failed assert: Consent purpose does not cover the asked purpose` (rejected at circuit execution, no tx submitted; challenge `dad5c249…` unconsumed) | 556 ms |
| In-scope presentation | challenge `51d05327…`, tx `00602731c86b03b16d7677baf7ce13969a4e90e2d0884323afd9d3b11fd0071460`, block 332365 | 56,910 ms |
| Licence recorded (payment 250, disclosed public value) | licence `0b77aed6e49dbb8245c3570bdffc8d7730bafff40ccdc8bb207315cfddf23c3a`, tx `00484339742b90239bb55d2b88a5b0d1194fba17fa38c21cfdd6b1efd4eb94afa8`, block 332375 | 45,690 ms |
| Audit presentation | challenge `57561233…`, tx `0082e3f7c9c4699e3fb0f11ef0d0f463137360cb6d7dec8eecfe62b781fb260b99`, block 332382 | 55,285 ms |
| Advance epoch (past the consent window) | epoch 3 → 4 | 148,583 ms |
| Expired presentation | **REJECTED as required** — `failed assert: Consent has expired` (rejected at circuit execution, no tx submitted; challenge `787a4cf4…`) | 548 ms |
| Indexer read-back | granted = 1, presentations = 2, licences = 1, audits = 1, epoch = 4 on the finalized contract state, licence record matching this run — **verified** | 212 ms |

Timings are sandbox timings (shared CPU cloud workspace; local proof
server 9.0.2, CPU proving) — not hardware benchmarks. The results are
recorded here and in `apps/nightward/live-run-results-2026-11-29.json`
(public data only, written by the runner). The results JSON's
`verifiedAtBlockHeight` is empty — a known runner gap carried from the
earlier ladder runs; the read-back itself polled the finalized state
until the counts and licence record were observed. Honesty notes,
unchanged from the contract slice: a consent proof is not legal
compliance; records and donor identity never enter the contract;
expiry/revocation cannot claw back delivered subsets or erase recorded
licences; disclosure is holder-mediated only; role identities are
circuit-level witnesses under one submitting wallet, not separate
on-chain accounts. In this deployment nothing tied the answered scope to
the asker's challenge; the 2026-12-25 change fixes that in source, not in
this deployment.

Support — all work in this repo carries both addresses:
ADA: addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q
@kshot9000 — Independent builder — not affiliated with the Midnight Foundation or IOG.
