# Eligibility-Without-KYC — live Preview (testnet) runbook (CLAUDE-LIVE-3)

Preview is a **testnet**. tNIGHT there is valueless faucet money. Nothing
in this runbook touches mainnet, and no seed or signing material is in
this repository — secrets below are placeholders.

> **The November results below are for the earlier contract.** On 2026-12-24
> the contract changed so that each answer is bound to the site and the
> threshold it asked for, and on 2026-12-27 so that credentials are made from
> a holder key instead of the holder's secret.
> The [latest run](#latest-run) below used the contract as it is
> now. To repeat it, use [`scripts/testnet`](../../scripts/testnet/README.md), not
> [`live/run.mjs`](live/run.mjs), which stays as a record of November.

The run replicates the SOL-2 / NightAttest pattern (PR #117) and the
CLAUDE-LIVE-1 NightPass run: deploy the Eligibility contract from the
shared team Preview wallet, issue one credential with an attested
attribute and an expiry epoch, confirm an above-threshold presentation
is rejected, answer a fresh off-chain request at a threshold
the attribute meets, advance the epoch past the expiry, confirm a
second present is rejected as expired, and read the outcome back
through the Midnight-hosted Preview indexer.

The attested attribute is a **witness**: it never appears in a circuit
argument, a transaction, or the results file. The only disclosed fact
is whether the threshold comparison passed for a given request.

<!-- latest-run -->
## Latest run

On January 1, 2027 the contract as it is now ran on the Preview **testnet** with real proofs: 8 transactions, every circuit called at least once, and 6 things it should refuse, refused. A refusal comes from the contract's own rule, checked against the chain's current data before a proof is made, so nothing was sent for it. The people and values are made up, and one test wallet paid for everybody. The same steps are in [`last-run-preview.json`](live/last-run-preview.json), and [`scripts/testnet`](../../scripts/testnet/README.md) runs them again.

Contract: `0c2c95bf38759f7c6089dd31aaf8d54ec850b8a46ca6d75980338ced804fcda4`

| Step | Circuit | Result |
| --- | --- | --- |
| The issuer opened the contract | New contract | `00ae104d2a7c0ad953067656979c7bf12ced3b429b1ac1ccfd4a77c841b862ad96`, block 799,894 |
| Somebody else can't issue a credential | `issue` | Refused: "Issuer authorization required" |
| The issuer vouched for Alice's age, 34, without publishing it | `issue` | `00b5cc2b8c3f8f334eef79b72f24e498b125c1b219cf3af5bb7e59d92cf4d3c49b`, block 799,898 |
| The issuer vouched for Bob's age, 19 | `issue` | `0030d9941cd4b64d0ad41549cfbce15dc893fce7c3b09d67394ea9705947d40eb7`, block 799,902 |
| Alice proved she is at least 21 | `presentEligibility` | `008d0632ec176e62da63b814becb6cd07fe93e6eb39209094b8680d02c4637cb82`, block 799,906 |
| Her answer can't be used again | `presentEligibility` | Refused: "already been answered" |
| Bob can't prove he is at least 21 | `presentEligibility` | Refused: "does not meet the threshold" |
| Bob can't lie about his age either | `presentEligibility` | Refused: "not in the current active tree" |
| Bob proved he is at least 18 | `presentEligibility` | `00528369b74c4d9933c0341e97e67c43982d7d8c80f28fd5bbc0606b295812d7b5`, block 799,911 |
| The issuer took Bob's credential back | `revoke` | `00ad1ada7a77c002a5ed707d40b0d2c7de2da789f2c1fdc8e834fb62d2e5586c18`, block 799,915 |
| Bob can't use it any more | `presentEligibility` | Refused: "not in the current active tree" |
| A period passed | `advanceEpoch` | `001be15bb6879937d3995fdbdd2b57789c6b8bc294c9ff6175860f835ca3ce7882`, block 799,919 |
| Another period passed | `advanceEpoch` | `00272d919f41d2951b3027490676858283b990e34ba58ae38c94f19a26501daa35`, block 799,923 |
| Alice's credential has expired | `presentEligibility` | Refused: "Credential has expired" |
| The public data shows a yes to 21, and not to any other number |  | Read from the public indexer |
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
issuer/holder secrets, and all private witnesses stay in memory and in
the local private-state store — never in git, logs, or this runbook.

## Exact commands

Secrets are placeholders. `<SEED_FILE>` is a JSON file **outside the
repo** containing `{"seed": "<64 hex chars>"}`.

```sh
# 1. Compile the contract (toolchain 0.36.1 / language 0.28.0)
cd apps/eligibility
compact update 0.36.1
npm ci
npm run compile        # writes managed/eligibility/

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
ELIGIBILITY_SEED_FILE=<SEED_FILE> \
ELIGIBILITY_RESULTS=./live-run-results.json \
node run.mjs
```

Optional environment: `MIDNIGHT_PROOF_SERVER` (default
`http://127.0.0.1:6300`), `ELIGIBILITY_DUST_WAIT_MS` (default 100 min —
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
2. Generates fresh per-run issuer and holder secrets (never persisted
   outside the private-state store, never printed), derives the issuer
   digest and the credential commitment with the contract's own pure
   circuits. The attested attribute for this run is 30, held only as
   a witness.
3. Deploys the contract and calls `issue(commitment, 1)` as the issuer
   (expiry epoch 1, ledger epoch starts at 0).
4. Attempts a presentation at threshold 31 — above the attested
   attribute — against a fresh request. The circuit's threshold
   assert must reject it (`Attribute does not meet the threshold`).
   The rejection happens when the circuit executes, so no transaction
   is submitted; the runner records the rejection and its error text.
5. Makes a fresh request off-chain (`https://shop.example`, threshold
   21, random nonce) and calls
   `presentEligibility(siteId, 21, nonce, 1)` as the holder (proof generated
   against the local proof server) — the attribute meets threshold 21,
   so the presentation is accepted and the request key recorded.
6. Calls `advanceEpoch()` twice as the issuer (epoch 0 → 2, past the
   expiry), then attempts a present against a fresh request again —
   the contract's expiry assert must reject it (`Credential has
   expired`), again at circuit execution with no tx submitted.
7. Verifies through the hosted indexer: polls the finalized contract
   state until the in-threshold request appears in the accepted
   records (Ledger 9 state), confirms the above-threshold and expired
   requests are absent, `issuedCount` = 1, `acceptedCount` = 1 and
   the epoch reads 2, then writes the results JSON (public data only).

## Results — 2026-11-29 run of the earlier contract (Preview testnet)

**VERIFIED end to end on Preview (testnet), 2026-11-29**
(run window 2026-11-30T01:35:35Z → 02:00:36Z UTC).

| Step | Result | Time |
| --- | --- | --- |
| Wallet sync + spendable DUST wait | shared team wallet restored; 5,000 tNIGHT visible | 1,039,112 ms |
| Deploy | contract `a426ed227129848a9e2d7e136af076281c4fe747d72cd420acfab0ae2d1d4275`, tx `00b061005fe23acae7858ef407ed3ef7201463b115d7b0effeba509ead3588d1ce`, block 330865 | 85,526 ms |
| Issue (attested attribute 30 as witness, expiry epoch 1) | credential commitment `f1f36a076264f5809a280d261017405d785e54eee47f5ef77536df99eddd761b`, tx `00b277273de46f5a8880f74193051e9960e30e4699191db218114cecda04c59ada`, block 330871 | 67,806 ms |
| Above-threshold present (threshold 31) | **REJECTED as required** — `failed assert: Attribute does not meet the threshold` (challenge `e64c36af354ff863f6822a14fb033600e1bc1006ed5d3adca380575cf437a086`; rejected at circuit execution, no tx submitted) | 496 ms |
| Present (fresh challenge, threshold 21) | challenge `de8343b5260a52f5694385e4049cffd15362c1d21cc6dc120e31e82dfa84dca0`, tx `003631709872dc0fcc6fcc2212cc2ee57eec87fd6dc1d40c08568d6f1afcba40c1`, block 330882 | 39,702 ms |
| advanceEpoch x2 (epoch 0 -> 2) | past the credential's expiry epoch 1 | 231,716 ms |
| Expired present | **REJECTED as required** — `failed assert: Credential has expired` (fresh challenge `c3bd28151584556280ea2cceaec202e26b2da558b31775806f163ec2c6a92103`; rejected at circuit execution, no tx submitted) | 1,046 ms |
| Indexer read-back | in-threshold challenge accepted, above-threshold and expired challenges absent, `issuedCount` = 1, `acceptedCount` = 1, epoch = 2 — **verified** | 361 ms |

Timings are sandbox timings (shared CPU cloud workspace; local proof
server 9.0.2, CPU proving) — not hardware benchmarks. The run took
three attempts under a restart supervisor: attempt 1 wedged on
repeated `Wallet.Sync` errors mid-DUST-sync and a later attempt failed
at deploy submission; the verified attempt above is the one whose
results are recorded here and in
`apps/eligibility/live-run-results-2026-11-29.json` (public data only,
written by the runner). The results JSON's `verifiedAtBlockHeight` is
empty — a known runner gap carried from the earlier ladder runs; the
read-back itself polled the finalized state until the values above
were observed. Honesty note, unchanged from the contract slice
(GROK-42's High finding): the threshold is a holder-supplied circuit
argument, not bound to the relying site's challenge on the ledger —
the 2026-12-24 contract change fixes this in source, not in this deployment; this run proves the flow as built,
not a bound-policy claim.

Support — all work in this repo carries both addresses:
ADA: addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q
@kshot9000 — Independent builder — not affiliated with the Midnight Foundation or IOG.
