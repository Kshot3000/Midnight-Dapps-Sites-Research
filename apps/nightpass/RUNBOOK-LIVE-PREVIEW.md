# NightPass — live Preview (testnet) runbook (CLAUDE-LIVE-1)

Preview is a **testnet**. tNIGHT there is valueless faucet money. Nothing
in this runbook touches mainnet, and no seed or signing material is in
this repository — secrets below are placeholders.

> **The November results below are for the earlier contract.** On 2026-12-26
> the contract changed so that each answer is bound to the site that asked.
> The [latest run](#latest-run) below used the contract as it is
> now. To repeat it, use [`scripts/testnet`](../../scripts/testnet/README.md), not
> [`live/run.mjs`](live/run.mjs), which stays as a record of November.

The run replicates the SOL-2 / NightAttest pattern (PR #117): deploy the
NightPass contract from the shared team Preview wallet, issue one
credential with an expiry epoch, present against a fresh off-chain
challenge, advance the epoch past the expiry, confirm a second present
is rejected, and read the outcome back through the Midnight-hosted
Preview indexer.

<!-- latest-run -->
## Latest run

On January 1, 2027 the contract as it is now ran on the Preview **testnet** with real proofs: 9 transactions, every circuit called at least once, and 5 things it should refuse, refused. A refusal comes from the contract's own rule, checked against the chain's current data before a proof is made, so nothing was sent for it. The people and values are made up, and one test wallet paid for everybody. The same steps are in [`last-run-preview.json`](live/last-run-preview.json), and [`scripts/testnet`](../../scripts/testnet/README.md) runs them again.

Contract: `e55c33450ea69def5b6eb0f05ddba266722b74a618040fca046d4d49d48c04b8`

| Step | Circuit | Result |
| --- | --- | --- |
| The issuer opened a passport office | New contract | `001991ac91531a56f8055993de4360d1e96939edc01eb8e1bb4a20e203f6a07863`, block 797,107 |
| Somebody else can't issue a passport | `issue` | Refused: "Issuer authorization required" |
| The issuer gave Alice a passport for one period | `issue` | `00cc3d734a3d75a7273aa419c9c2c7890409fbda6dac55ae6087838f0dd9f6daa9`, block 797,112 |
| The issuer gave Bob a passport for five periods | `issue` | `005b76ff08ee56e7b2053d0301b0f6e9331ddffe17d7c6a618e374cafb5c0a54d7`, block 797,118 |
| Alice answered the shop's question | `present` | `009434c445b96ba0bee6b0db9ed0a9139a96223c4930581a5f370b5e972b234c4a`, block 797,123 |
| Her answer can't be used again | `present` | Refused: "already been used" |
| The same passport answered the club | `present` | `000c7b78a6415408b17468fb6e6cc9ad554633c0b2d51c1f0decdea8009613ad5a`, block 797,128 |
| She can't claim a later expiry date | `present` | Refused: "not in the current active tree" |
| A period passed | `advanceEpoch` | `008c1f2578981ec048252ff2f33eb58e20ea3731ab5eb8f8840fd3af2a7c867f0a`, block 797,132 |
| Another period passed | `advanceEpoch` | `005f5fea5bfa90ea52bfefb9290afc9c647fda18079ed6323dc097bf98f9d1bae4`, block 797,137 |
| Alice's passport has expired | `present` | Refused: "Credential has expired" |
| Bob's passport still works | `present` | `00f623cbe1a4f5cbc8c9478f659ffb137a32f1afbde2c4dff8045aae2f449aab16`, block 797,142 |
| The issuer took Bob's passport back | `revoke` | `007179a2ca7aa7845697d6e4d6fe38016131e22f30ecb1d587f218762bfdd834c9`, block 797,146 |
| Bob can't use it any more | `present` | Refused: "not in the current active tree" |
| The public data shows three answers, each tied to the site that asked |  | Read from the public indexer |
<!-- /latest-run -->

## A real guest list

`contract/guest-list.compact` is a contract of its own. Guests swap an invitation for a pass, and the door learns that one of the passes came in, not whose. Its run uses the page's own sender and proving files (`npm run keys`).

<!-- guest-list-run -->
## Latest run of a real guest list

On January 2, 2027 the contract as it is now ran on the Preview **testnet** with real proofs: 5 transactions, every circuit called at least once, and 6 things it should refuse, refused. A refusal comes from the contract's own rule, checked against the chain's current data before a proof is made, so nothing was sent for it. The people and values are made up, and one test wallet paid for everybody. The same steps are in [`guest-list-run-preview.json`](live/guest-list-run-preview.json), and [`scripts/testnet`](../../scripts/testnet/README.md) runs them again.

Contract: `81f34d28c144655a05fe98b47a4d8b8e205f19fce87842bab3a468f61e329666`

| Step | Circuit | Result |
| --- | --- | --- |
| Ada made a list for three guests | New contract | `9ae387beb73bd0d822fb352f51997ff81a92f0fef31b2e07019fff2e5acf1e7f`, block 802,729 |
| It is this page's contract, and nobody can change it |  | Read from the public indexer |
| Ben swapped his invitation for a pass | `take` | `615fa666d4c91747b860ccee9aac6a8c0a339a38b8580a70affe16034f57f041`, block 802,733 |
| Cleo swapped hers | `take` | `3ba0ff0e53a2d6e54e31be53add8034188498806573bbad11a4fc9e3acbc60fb`, block 802,737 |
| An invitation works once | `take` | Refused: "This invitation was used already" |
| Nobody can make up an invitation | `take` | Refused: "This invitation was used already, or isn't on the list" |
| Dev has an invitation but no pass yet | `enter` | Refused: "This pass isn't on the list" |
| Somebody came in. It was Cleo, but the door can't tell | `enter` | `c1fdec060996da531bc309cada27ef12d78a5cbdfa79a6e4c8db0e74300fe4fb`, block 802,741 |
| The door sees that its code was answered by a pass that hadn't come in before |  | Read from the public indexer |
| A pass works once | `enter` | Refused: "This pass came in already" |
| A code works once | `enter` | Refused: "Somebody came in on this code already" |
| Somebody else came in on the next code | `enter` | `c6d07ac0b2e57c1968730abd6b1785e125b6177b8d6c2e8761d3d2d86de53dfe`, block 802,745 |
| Two of three passes were picked up, and two came in |  | Read from the public indexer |
| After closing time nobody gets a pass | `take` | Refused: "This list is closed" |
| The list is closed, and the public data says how many came in, but not who |  | Read from the public indexer |
<!-- /guest-list-run -->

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
cd apps/nightpass
compact update 0.36.1
npm ci
npm run compile        # writes managed/nightpass/

# 2. Start a local proof server 9.0.2 (separate shell)
#    it must answer at http://127.0.0.1:6300

# 3. Make the compiled contract and the runner share ONE
#    @midnight-ntwrk/compact-runtime copy. Two copies (one under
#    apps/nightpass/node_modules, one under live/node_modules) fail
#    deploy with "Failed to set the maintenance authority on the
#    given contract state" — the runtime's instanceof checks reject
#    a foreign copy. Point the app's copy at the runner's:
rm -rf node_modules/@midnight-ntwrk/compact-runtime
ln -s "$PWD/live/node_modules/@midnight-ntwrk/compact-runtime" \
      node_modules/@midnight-ntwrk/compact-runtime

# 4. Run the live flow
cd live
npm install
NIGHTPASS_SEED_FILE=<SEED_FILE> \
NIGHTPASS_RESULTS=./live-run-results.json \
node run.mjs
```

Optional environment: `MIDNIGHT_PROOF_SERVER` (default
`http://127.0.0.1:6300`), `NIGHTPASS_DUST_WAIT_MS` (default 100 min —
the wallet sync + DUST wait is the long pole; see timings).

**Sandbox note (this run's environment):** where egress goes through
an HTTP proxy (`HTTPS_PROXY` set), the `ws` package ignores the proxy
and direct `wss://` connections die on TLS. The runner therefore
routes its WebSocket through the proxy via `https-proxy-agent` when
`HTTPS_PROXY` is set; with no proxy configured it uses the stock
behaviour. (The node RPC subscription used by the wallet SDK for
transaction submission goes through the same global WebSocket.)

What the runner does, in order:

1. Rebuilds the shared team wallet from the seed file and waits for
   sync + spendable DUST.
2. Generates fresh per-run issuer and holder secrets (never persisted
   outside the private-state store, never printed), derives the issuer
   digest and the credential commitment with the contract's own pure
   circuits.
3. Deploys the contract, calls `issue(commitment, 1)` as the issuer
   (expiry epoch 1, ledger epoch starts at 0), generates a fresh
   32-byte verifier challenge off-chain, and calls
   `present(challenge, 1, verifierId)` as the holder, for the made-up
   site `members.example` (proof generated against the local proof
   server).
4. Calls `advanceEpoch()` twice as the issuer (epoch 0 → 2, past the
   expiry), then attempts `present(freshChallenge, 1, verifierId)` again — the
   contract's expiry assert must reject it. The rejection happens when
   the circuit executes, so no transaction is submitted for it; the
   runner records the rejection and its error text.
5. Verifies through the hosted indexer: polls the finalized contract
   state until the answer to the first request appears in
   `acceptedChallenges` (Ledger 9 state), confirms the expired request
   has none and the
   epoch reads 2, then writes the results JSON (public data only).

## Results — 2026-11-29 run of the earlier contract (Preview testnet)

**VERIFIED end to end on Preview (testnet), 2026-11-29.**

| Step | Result | Time |
| --- | --- | --- |
| Wallet sync + spendable DUST wait | shared team wallet restored; 5,000 tNIGHT visible | 1,047,723 ms |
| Deploy | contract `168c0957fe188b537b0c8be849191fea3abfad7b251d2e7de8a59a679a2869e2`, tx `00be8d8e06795d415e8720e8c5839bf792102b2324201cb6f1dfe06cdda3340cb1`, block 325090 | 66,485 ms |
| Issue (expiry epoch 1) | credential commitment `30dd33ad7a1bfa6c6974026a83cf1acc949d4fde461f36c2069319fcf145f0e5`, tx `00f65d06990f04ecf528e2c930d52f0db1e75b7b618b5e3849607bcde1709f560e`, block 325096 | 35,409 ms |
| Present (fresh challenge) | challenge `a533aeeae03c0a73a8ab7dade643f9abe4c188c7623a6b4ef5ce5d069a1f1327`, tx `0015a0ab6627cf7947c34371862e565e1382a4818cbd9aa3a8aa86a91c23fd1411`, block 325102 | 36,215 ms |
| advanceEpoch x2 (epoch 0 -> 2) | past the credential's expiry epoch 1 | 60,177 ms |
| Expired present | **REJECTED as required** — `failed assert: Credential has expired` (fresh challenge `97dafd462cd6a6408951048a8b75c2e572280b24ab05c975251e262c3f03d894`; rejected at circuit execution, no tx submitted) | 560 ms |
| Indexer read-back | first challenge present in `acceptedChallenges`, expired challenge absent, `issuedCount` = 1, epoch = 2 — **verified** | 244 ms |

Timings are sandbox timings (shared CPU cloud workspace; local proof
server 9.0.2, CPU proving) — not hardware benchmarks. The first
attempt of this run failed before deploy: the runner's local
private-state storage password did not meet the provider's complexity
policy (needs 3 of upper/lower/digit/special); the password was
changed to a compliant local-only value and the run above is the
successful attempt. Full machine-readable results (public data only)
were written by the runner to its results JSON and are transcribed
above.

Support — all work in this repo carries both addresses:
ADA: addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q
@kshot9000 — Independent builder — not affiliated with the Midnight Foundation or IOG.
