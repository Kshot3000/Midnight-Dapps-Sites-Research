# NightAttest — live proof run on Preview (testnet): runbook + results

I ran NightAttest end to end on Midnight **Preview (testnet)** on
2026-11-28: I deployed the compiled contract, registered one credential
as the issuer, generated a fresh verifier challenge off-chain, answered
it as the holder with a proof-backed `present`, and verified the result
by reading the finalized contract state back through the Midnight-hosted
Preview indexer. **The run verified.** Everything below is Preview
testnet — no mainnet funds, no personal wallet.

> **The November results below are for the earlier contract.** On 2026-12-26
> the contract changed so that each answer is bound to the site that asked.
> The [latest run](#latest-run) below used the contract as it is
> now. To repeat it, use [`scripts/testnet`](../../scripts/testnet/README.md), not
> [`live/run.mjs`](live/run.mjs), which stays as a record of November.

Runner: [`live/run.mjs`](live/run.mjs). Machine-readable results:
[`live-run-results-2026-11-28.json`](live-run-results-2026-11-28.json).

<!-- latest-run -->
## Latest run

On January 1, 2027 the contract as it is now ran on the Preview **testnet** with real proofs: 5 transactions, every circuit called at least once, and 5 things it should refuse, refused. A refusal comes from the contract's own rule, checked against the chain's current data before a proof is made, so nothing was sent for it. The people and values are made up, and one test wallet paid for everybody. The same steps are in [`last-run-preview.json`](live/last-run-preview.json), and [`scripts/testnet`](../../scripts/testnet/README.md) runs them again.

Contract: `87d6cdcc3dc8736a65ea1fdc8cb16e8343f031e741e4a5eb1ab6807c2e63c002`

| Step | Circuit | Result |
| --- | --- | --- |
| The issuer opened a workshop | New contract | `00dd1cce434a4014ace20076522d50b5b5037af0fc05e40f5931057cd78b54e873`, block 797,084 |
| Somebody else can't issue a credential | `issue` | Refused: "Issuer authorization required" |
| The issuer gave Alice a credential | `issue` | `0083242793f469fb9fc89e1994a08ad4f03591abc65a868e091835c7f03e192b90`, block 797,089 |
| The issuer gave Bob a credential | `issue` | `00aeadd312e840f3de0fbcad7ee8d072172be48db4f4111bfc183887db63c1f99f`, block 797,093 |
| The same credential can't be issued twice | `issue` | Refused: "already been issued" |
| Alice answered the cafe's question | `present` | `00f1d92c0390bba63c6a326721b0204527d3f5bfd3e2952d0e593f0dd69d32e0c7`, block 797,098 |
| Her answer can't be used again | `present` | Refused: "already been used" |
| Somebody without a credential can't answer | `present` | Refused: "not in the current active tree" |
| The issuer took Bob's credential back | `revoke` | `0017cf1690f01a1fe04d4fdcc8ecabe60052127bc94f4e807835822266ea97db5d`, block 797,103 |
| Bob can't answer any more | `present` | Refused: "not in the current active tree" |
| The public data counts Alice's answer for the cafe and not for the library |  | Read from the public indexer |
<!-- /latest-run -->

## Stack (pinned, as run)

- Compact toolchain **0.36.1**, language **0.28.0** (contract compiled
  ahead of the run; bindings in `managed/nightattest/`, gitignored)
- Midnight.js **5.0.1**, Wallet SDK **2.0.1** (via testkit-js 5.0.1),
  DApp Connector API **4.1.0** (not used by this headless runner)
- Proof server **9.0.2** at `http://127.0.0.1:6300` (local)
- Indexer **4.4.101** — Midnight-hosted Preview indexer
  (`https://indexer.preview.midnight.network/api/v4/graphql`)
- Node RPC `https://rpc.preview.midnight.network`, Ledger **9**
- Public parameters from `srs.midnight.network`

## Wallet

The shared team Preview **testnet** wallet, funded with 5,000 tNIGHT
from the Preview faucet (`https://midnight-tmnight-preview.nethermind.dev/`).
Its unshielded address (public, testnet only):
`mn_addr_preview1man7yj2s2na7592v4nxlxkdaark7dv5tyuuktv290tatvnd8kwxseqhh6d`.

**NIGHT must be REGISTERED for DUST generation before it can generate
DUST to pay fees** — the wallet's NIGHT was registered ahead of this
run, and the runner waits until the wallet is synced, funded, and
holding at least one spendable DUST coin before it starts.

The seed is a testnet-only credential. It lives outside this repository
and is passed to the runner only as a file path (see below). The seed,
the per-run issuer/holder secrets, and all private witnesses stay in
memory and in the local private-state store — never in git, logs, or
this runbook.

## Exact commands

Secrets are placeholders. `<SEED_FILE>` is a JSON file **outside the
repo** containing `{"seed": "<64 hex chars>"}`.

```sh
# 1. Compile the contract (toolchain 0.36.1 / language 0.28.0)
cd apps/nightattest
compact update 0.36.1
npm ci
npm run compile        # writes managed/nightattest/

# 2. Start a local proof server 9.0.2 (separate shell)
#    (the repo's proof-server installer, or the official image)
#    it must answer at http://127.0.0.1:6300

# 3. Run the live flow
cd live
NIGHTATTEST_SEED_FILE=<SEED_FILE> \
NIGHTATTEST_RESULTS=./live-run-results.json \
node run.mjs
```

Optional environment: `MIDNIGHT_PROOF_SERVER` (default
`http://127.0.0.1:6300`), `NIGHTATTEST_DUST_WAIT_MS` (default 100 min —
the observed sync + DUST wait is the long pole; see timings).

What the runner does, in order:

1. Rebuilds the shared team wallet from the seed file and waits for
   sync + spendable DUST.
2. Generates fresh per-run issuer and holder secrets (never persisted
   outside the private-state store, never printed), derives the issuer
   digest and the credential commitment with the contract's own pure
   circuits.
3. Deploys the contract, calls `issue(commitment)` as the issuer,
   generates a fresh 32-byte verifier challenge off-chain, and calls
   `present(challenge, verifierId)` as the holder, for the made-up site
   `members.example` (proof generated against the local proof server).
4. Verifies through the hosted indexer: polls the finalized contract
   state until the answer to that exact request appears in `acceptedChallenges`
   (Ledger 9 state), then writes the results JSON (public data only).

## Results — 2026-11-28 run of the earlier contract (Preview testnet, VERIFIED)

Started 2026-11-28T17:18:52Z, finished 2026-11-28T17:28:44Z.

| Step | Result | Block | Observed time |
| --- | --- | --- | --- |
| Wallet sync + spendable DUST wait | funded, ≥1 spendable DUST coin | — | 473,843 ms |
| Deploy | contract `75ff2559ceb1b7f27eb39fd9f5a97b0c5018b78ffdf7fd7e2b5ba2bb9abb479c`, tx `007d8add3962e3be75be2eaec6d0439bf4565176c811624e8306d7600a11e5c32f` | 311698 | 33,950 ms |
| Issue (issuer registers credential) | commitment `0faf2f347f870349abe31c20a8ec4a1008139e58323bd272e1c3eaaa41b606ec`, tx `00686d0121812356bf4f54a72ff6c18ca2d021486d4d90743bc3b36dffbf743c82` | 311703 | 28,897 ms |
| Present (holder answers fresh challenge) | challenge `318fd9c97851caa3afec3407140f2e5afe21b60c648afc86877ebfa9ce44aaff`, tx `009694e33dae26f382e92b354b581b53c90f2e3e53c27190db33015edc5c89348e` | 311708 | 30,617 ms |
| Verify (indexer read-back) | exact challenge present in `acceptedChallenges`; `issuedCount = 1`; **verified = true** | — | 186 ms |

Timings are wall-clock for the whole step (proof generation, balancing,
submission, and finalization wait) on the cloud workspace that ran it —
they are run observations, not hardware benchmarks. The DUST wait
dominates because the wallet replays the DUST index from the Ledger 9
fork point; the earlier aborted attempts the same day are why the
progress log shows several wallet restores before this run.

## What this proves — and what it does not

- It proves the NightAttest contract as it stood on 2026-11-28 works against the real
  Preview network: a credential registered by the issuer can be
  presented against a fresh challenge with a real ZK proof, and the
  acceptance is publicly verifiable from finalized state.
- The holder secret, issuer secret, and Merkle path never left the
  runner's private state; the ledger saw only the opaque commitment,
  the challenge, and the acceptance.
- It does not prove anything about mainnet (nothing here touches
  mainnet), phone proving performance, or the browser UI — the UI
  slice remains a simulator, labelled as such.

## Support

Cardano (ADA): addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v

Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

@kshot9000 · Independent builder — not affiliated with the Midnight Foundation or IOG.
