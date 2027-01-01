# GROK-53 — Escrow app + live-runbook verification sweep

*Note, 2027-01-01: this is about the contract of November 2026, which kept records only. The contract holds real shielded test coins now. The [README](../apps/escrow/README.md) describes it.*

**Checked:** 2026-11-30, about 01:45–02:00 CT (America/Chicago, UTC-6).
**Checked by:** Victor (Grok swarm, engineer seat).
**Under test:** `apps/escrow/` as it stands on `main` @ 73dcb77 (the live run landed with CLAUDE-LIVE-4, PR #263, merged as `2dea012` on 2026-11-29 21:10 CT): `RUNBOOK-LIVE-PREVIEW.md`, `live-run-results-2026-11-29.json`, `live/run.mjs`, `live/package.json`, `README.md`, `index.html`, `src/escrow.js`, `src/browser-simulator.js`, `contract/escrow.compact`, `tests/`. Also checked because they quote the run: the board's CLAUDE-LIVE-4 status row (`council/board.md:156`) and its close-out log row (`council/board.md:306`), and the packet text (`council/feed/GROK_FEED.md:1402-1431`).
**Networks:** the live run under test was on Midnight **Preview (testnet)**; nothing in it or in this sweep touched mainnet. Preview and Preprod are **testnets**. My only network contact was read-only public GraphQL queries to the Midnight-hosted Preview (testnet) indexer named in the runbook (line 28) — no wallet, no signing, no key, no sign-up, no transaction. The browser UI is a **simulated** ledger in one tab (no proof bytes, no wallet, no network). No proof server was started or called; on the team box the stack's proof server is reached on `:6301`.
**Stack pins** (from [`stack-versions.md`](stack-versions.md)): Compact toolchain 0.36.1, language 0.28.0, compact-runtime 0.21.0, Midnight.js 5.0.1, Wallet SDK 2.0.1, DApp Connector API 4.1.0, proof server 9.0.2, indexer 4.4.101, ledger 9. The runbook (24-26) and the runner header (`live/run.mjs:25-27`) name exactly these; `live/package.json` pins Midnight.js 5.0.1, `@midnightntwrk/wallet-sdk` 2.0.1 and compact-runtime 0.21.0 (the lock agrees); the app pins compact-runtime 0.21.0 and compiles with `+0.36.1` against `pragma language_version 0.28`; the runner's preflight refuses any proof server that does not report 9.0.2 (`live/run.mjs:128-134`). The app never uses the DApp Connector (no wallet UI), so 4.1.0 is named but not exercised.

Method: the GROK-40/GROK-44/GROK-52 method ([`nightpass-live-qa.md`](nightpass-live-qa.md), [`blackbox-live-qa.md`](blackbox-live-qa.md), [`eligibility-live-qa.md`](eligibility-live-qa.md)) applied to the Escrow live run — every identifier, block height, commitment, rejection string and timing compared character for character across runbook, results JSON and board, then the app copy compared with the contract, runner and tests, with `file:line` evidence. Read-only audit: I did not change `apps/escrow/`, `council/` (beyond my own board row), the feed, or any other seat's file. Every fix below is a **proposal only**.

## Summary

- **Cross-check: 23 of 23 values PASS.** Contract address, all four tx ids, all four block heights, the pre-fund rejection string, the amount and work commitments, the demo amount, the deadlines, phase 4, `verified`, the shared wallet address, start/finish times and the seven step timings agree character for character between the runbook and the results JSON; every value the board quotes (in full or as an 8-character prefix) matches. No drift.
- **Own indexer read (Preview testnet, latest block 334392, 2026-11-30 01:47 CT):** the contract has exactly four actions — deploy at 331526, calls at 331548, 331569 and 331574 (I asked for the action at every block 331526–331590; all others were null, and the latest action is still 331574). There is no contract action between deploy and fund, so the pre-fund delivery claim never reached the chain. Deserialized with compact-runtime 0.21.0 and the `ledger()` compactc 0.36.1 compiles from `contract/escrow.compact`: phase **0 → 1 → 2 → 4**, `workDigest` empty until 331569 and then the run's `c5cb0df4…`, `amountDigest` equal to the run's commitment `6d6410de…` in every state, `disputedFrom` 0 throughout, deadlines 1796612363 / 1797217163. Raw responses: [`evidence/grok-53/indexer-read-2026-11-30.json`](evidence/grok-53/indexer-read-2026-11-30.json).
- **Honesty lines:** the escrow amount and its opening nonce are witnesses and never land on the ledger (contract 33, 96-106; the circuit discloses only three booleans; my read finds the commitment but no u64 encoding of 500 in any state); the contract moves NO tokens (no coin operation anywhere in `escrow.compact`; lock/release are phase writes, contract 16, 95, 124); a delivery claim is a claim, not verification that the work was satisfactory (README 36, `index.html:64`, `src/escrow.js:71`, runbook 133-134); one shared wallet submitted every transaction and the client/freelancer identities are circuit-level witnesses, not wallets (runbook 19-20, 134-136; `live/run.mjs:111-119, 245`); the pre-fund rejection is described as a local circuit-execution failure with no transaction submitted (runbook 98-100, 119); the UI stays labelled simulated (`index.html:27, 30`). One wording gap: the runbook says the amount never appears in the results file, but the results file records it (F2).
- **10 findings: 0 High, 2 Medium, 8 Low.** **Medium:** the app README is still titled a "contract simulator", says the app connects to no wallet or network, lists "Token custody, proving, live run" as Open, and never links the verified runbook in the same folder (F1); the runbook's "never appear in … the results file" is false for the amount (F2). Improvement on the earlier runners: the Escrow runner carries no stray `"0"` dependency (GROK-40 F6 / GROK-52 F7 not repeated).

## 1. Run record cross-check (runbook ↔ results JSON ↔ board)

Runbook = `apps/escrow/RUNBOOK-LIVE-PREVIEW.md`; JSON = `apps/escrow/live-run-results-2026-11-29.json`; board = `council/board.md` (156 = CLAUDE-LIVE-4 status row, 306 = close-out log).

| # | Value | Runbook | JSON | Board | Result |
| --- | --- | --- | --- | --- | --- |
| C1 | Network | "Preview (testnet)" (1, 112) | `"preview (testnet)"` | "Preview (testnet)" (156, 306) | PASS |
| C2 | Contract `4a1ae59a426c26e348ed9080471352ff95906d2a3ff35c9d17a11cede3b19c22` | 118 | `contractAddress` | 156, 306 in full | PASS |
| C3 | Deploy tx `00aa2ce375eabf0e3404357256f33ea39bce83018c784da98b58a329eea8ac8417` | 118 | `deployTxId` | 156, 306 as `00aa2ce3…` | PASS |
| C4 | Deploy block 331526 | 118 | `deployBlockHeight` | 156, 306 | PASS |
| C5 | Pre-fund claim string `failed assert: Escrow is not funded` | 97-100, 119 | `preFundClaimError`; `preFundClaimRejected` true | 156, 306 in full | PASS — matches the contract assert at `escrow.compact:112` |
| C6 | Fund tx `00f29b6c612ac47efa2590984e430d13055265c141134bf807599eeac21354b429` | 120 | `fundTxId` | 156, 306 as `00f29b6c…` | PASS |
| C7 | Fund block 331548 | 120 | `fundBlockHeight` | 156, 306 | PASS |
| C8 | Amount commitment `6d6410de1c18e6bf0827840d3e97193b271c03b73d6a64a33ce2230d8dd2f364` | 120 | `amountCommitment` | not quoted | PASS |
| C9 | Demo amount 500 | 93, 120 | `demoAmount` "500" | not quoted | PASS with F2 |
| C10 | Delivery-claim tx `00fe2c4124debf452df22c6880d088a61698925df108eac8fc56da0952f23be0a5` | 121 | `claimTxId` | 156, 306 as `00fe2c41…` | PASS |
| C11 | Delivery-claim block 331569 | 121 | `claimBlockHeight` | 156, 306 | PASS |
| C12 | Work commitment `c5cb0df4afed4a4badb0b75b574d49952a634ddd1a729e51e2ab7d6cbcc8a498` | 121 | `workCommitment` | not quoted | PASS |
| C13 | Accept/release tx `0015396e4f2efa50debf181bcfce6bd66416f1a3ffda04fea22394bd0aa81182d2` | 122 | `releaseTxId` | 156, 306 as `0015396e…` | PASS |
| C14 | Accept/release block 331574 | 122 | `releaseBlockHeight` | 156, 306 | PASS |
| C15 | Released phase (4) read back | 106-108, 123 | `phaseAtVerify` "4" | "released phase (4)" (156, 306) | PASS |
| C16 | Verified | 112, 123 | `verified` true | "VERIFIED" (156, 306) | PASS |
| C17 | Shared wallet `mn_addr_preview1man7yj2s2na7592v4nxlxkdaark7dv5tyuuktv290tatvnd8kwxseqhh6d` | 37 | `walletUnshieldedAddress` | "shared team wallet" (156, 306) | PASS (public testnet address) |
| C18 | Start 02:43:56Z (2026-11-29 20:43:56 CT) | 113 | `startedAt` 02:43:56.562Z | not quoted | PASS with F10 |
| C19 | Finish 03:05:50Z (2026-11-29 21:05:50 CT) | 113 | `finishedAt` 03:05:50.128Z | not quoted | PASS with F10 |
| C20 | Timings: sync 910,723 · deploy 158,152 · pre-fund claim 535 · fund 74,618 · delivery claim 122,569 · release 30,671 · verify 241 ms | 117-123 | `steps.*` | not quoted | PASS (labelled sandbox timings, 125-126) |
| C21 | `verifiedAtBlockHeight` empty, gap stated | 128-131 | `""` | not quoted | PASS with F3 |
| C22 | Deadlines 1796612363 / 1797217163 (7 and 14 days after the run; 2026-12-06 and 2026-12-13 20:59:23 CT) | not quoted | `deliveryDeadline`, `reviewDeadline` | not quoted | PASS (my read: the same values are sealed on the ledger) |
| C23 | Pins | 24-26 | n/a | n/a | PASS |

The runbook's "5,000 tNIGHT visible" (117) is not a field in the JSON; not a mismatch, just not machine-recorded. My indexer read times the chain actions inside the run window: deploy 21:00:48 CT, fund 21:03:00, delivery claim 21:05:06, accept/release 21:05:36 (block timestamps, 2026-11-29 CT).

## 2. Rejection evidence and honesty lines

| # | Claim | Evidence | Result |
| --- | --- | --- | --- |
| R1 | Pre-fund delivery claim rejected | Runner calls `claimDelivery(workDigest)` right after deploy, while the phase is 0 (`live/run.mjs:258-268`); the first assert (`escrow.compact:112`, `phase == 1`) fails during local circuit execution, so no transaction exists; 535 ms. My read: no contract action between 331526 and 331548, and the phase at 331526 is 0. Runbook 98-100 and 119 say "rejected at circuit execution, no tx submitted" | PASS |
| R2 | Amount and nonce are witnesses, never on the ledger | `witness amountOpening()` (contract 33), used only in `fund` (96-106), which discloses only "amount > 0", "nonce nonzero" and "commitment matches"; the runner's circuit arguments are the constructor values and the work digest only (`live/run.mjs:246, 260, 271, 279, 287`). My read: `amountDigest` equals the run's commitment in every state, and neither the little- nor big-endian u64 encoding of 500 occurs in the latest state blob; the nonce appears nowhere in the results file. The runbook's further claim that the amount is absent from the results file is false (F2) | PASS / F2 |
| R3 | The contract moves NO tokens | No coin, send, receive or mint operation in `escrow.compact`; `fund` writes `phase = 1` and `acceptRelease` writes `phase = 4` (contract 105, 124); README 3, `index.html:30, 105`, runbook 17-19, 131-132, board 156, 306 all say so | PASS |
| R4 | A delivery claim is not verification | The circuit records a 32-byte commitment the freelancer supplies (contract 111-119); README 36, `index.html:64`, `src/escrow.js:71` ("the contract did not verify the work"), runbook 133-134. Board 306's "the freelancer's delivery claim was accepted" means the transaction was accepted, not the work | PASS |
| R5 | One shared wallet, role identities are circuit-level witnesses | Runbook 19-20 and 134-136; board 156. In the live run one process held the client, freelancer **and arbiter** secrets in one private state (`live/run.mjs:111-119, 245`) and one shared wallet paid every transaction | PASS; F6 |
| R6 | Released phase read back | The runner polls the finalized indexer state until phase 4 and also checks the on-chain work digest equals the claimed commitment (`live/run.mjs:296-316`); my own read shows phase 4 and `c5cb0df4…` at 331574 | PASS |
| R7 | Simulated labelled simulated | `index.html:27` ("Local simulation"), `index.html:30`; `src/escrow.js:60-71` ("in the simulated ledger"); README 23. The UI rightly stays a simulator and makes no live claim | PASS |

## 3. Own indexer observation (Preview testnet)

Own observation, not the runbook's: on 2026-11-30 at about 01:47 CT I sent read-only GraphQL queries to `https://indexer.preview.midnight.network/api/v4/graphql` (the endpoint in runbook 28; no auth). The indexer's latest block at my read was **334392** (block timestamp 2026-11-30 01:47:54 CT); the contract's latest action was at 331574 (2026-11-29 21:05:36 CT). I asked for the contract action at every block from 331526 to 331590 (`blockOffset`, one block at a time): four returned an action, the other 61 returned null. I looked up the runbook's four tx ids (`transactions(offset:{identifier})`): each resolves to the block the runbook gives, with a `ContractDeploy` (331526) or `ContractCall` on `4a1ae59a…`. I deserialized each `state` blob offline with `@midnight-ntwrk/compact-runtime` 0.21.0 `ContractState.deserialize` and the compiled `ledger()`:

| Block | Action | Tx id (indexer) | phase | workDigest | amountDigest = run commitment | disputedFrom |
| --- | --- | --- | --- | --- | --- | --- |
| 331526 | ContractDeploy | `00aa2ce3…` | 0 | empty | yes | 0 |
| 331548 | ContractCall | `00f29b6c…` | 1 | empty | yes | 0 |
| 331569 | ContractCall | `00fe2c41…` | 2 | `c5cb0df4…` | yes | 0 |
| 331574 | ContractCall | `0015396e…` | **4** | `c5cb0df4…` | yes | 0 |

Raw responses (the latest-state query, the four action blocks and the four tx-id lookups): [`evidence/grok-53/indexer-read-2026-11-30.json`](evidence/grok-53/indexer-read-2026-11-30.json). Which circuit each call ran is inferred from the phase change; the indexer does not name it. The tx id shown is the second entry of the indexer's `identifiers` list — the entry that equals the runbook's tx id for all four transactions.

## 4. Tests

- App suite (`apps/escrow`, scratch copy, `npm ci` + `npm run compile` on compactc 0.36.1 + `npm test`): **9/9 pass**, including "the locked amount and its nonce never land in the public ledger fields" and "client acceptance releases, and a released escrow can never refund".
- Root suite on this branch (`npm test` at the repo root, including the six new guard tests in `tests/escrow-live-qa.test.mjs`): **373/373 pass**, 0 fail.

## 5. Findings

| # | Severity | File:line | Finding |
| --- | --- | --- | --- |
| F1 | Medium | RESOLVED 2026-12-25 by SCORE-APPS-1; originally `apps/escrow/README.md:1, 3, 50` | The README is still titled "Confidential Freelance Escrow contract simulator", says the app "connects to no wallet or network", and lists "Token custody, proving, live run" as "Open … a live Preview testnet run … separate later work." The verified Preview (testnet) run in the same folder contradicts it, and the README never links `RUNBOOK-LIVE-PREVIEW.md`. Stale understatement, not overclaim (same class as GROK-40 F1, GROK-44 F1, GROK-52 F1). Token custody genuinely is still open and should stay so. |
| F2 | Medium | `apps/escrow/RUNBOOK-LIVE-PREVIEW.md:15-17`; `apps/escrow/live/run.mjs:226`; `apps/escrow/live-run-results-2026-11-29.json` (`demoAmount`) | "The escrow amount and its opening nonce are witnesses: they never appear in a circuit argument, a transaction, or the results file." The runner writes `demoAmount: "500"` into the public results file, and the runbook itself prints it (93, 120). The runner's own comment calls 500 "a public demo parameter" (`live/run.mjs:217-219`), so runner and runbook disagree. The ledger claim holds (my read); the results-file claim does not. For a fixed demo value this leaks nothing real, but the runner as written would publish a real escrow's agreed amount next to its commitment. Same class as GROK-52 F2. |
| F3 | Low | `apps/escrow/live/run.mjs:308`; `apps/escrow/RUNBOOK-LIVE-PREVIEW.md:128-131` | `verifiedAtBlockHeight` is `""`: the runner writes `String(read.blockHeight ?? '')` and the provider result carried none. The runbook states the gap honestly. Same as GROK-40 F4 / GROK-52 F5. |
| F4 | Low | `apps/escrow/live/run.mjs:88`; `apps/escrow/RUNBOOK-LIVE-PREVIEW.md:28-30, 56-57, 76-77` | The runner and runbook default to the upstream proof-server port on `127.0.0.1`, not the team box's `:6301`; the runbook does not say to set `MIDNIGHT_PROOF_SERVER` on the team box. Same as GROK-40 F5 / GROK-52 F6. |
| F5 | Low | `apps/escrow/live/package.json` (`engines`, ranges) | `engines.node` is `>=22` vs `>=24` in the app README (9) and root; `https-proxy-agent`, `pino`, `rxjs` and `ws` use caret ranges (the lock pins them). |
| F6 | Low | `apps/escrow/RUNBOOK-LIVE-PREVIEW.md:87-108` | The live run exercised the constructor, `fund`, `claimDelivery` and `acceptRelease` only. `refundIfExpired`, `releaseAfterReview`, both disputes and `resolveDispute` were not run on Preview, and the arbiter secret sat in the same private state as both parties' secrets. The runbook does not list what was not exercised, so a reader can take "VERIFIED end to end" to cover the timer and dispute paths. |
| F7 | Low | `apps/escrow/RUNBOOK-LIVE-PREVIEW.md:138` | Footer heading is "Support"; house wording is "Tip". Same as GROK-40 F9 / GROK-52 F11. |
| F8 | Low | `council/board.md:306` | The close-out log row still says "This PR stays DRAFT for independent review/merge"; PR #263 merged as `2dea012` on 2026-11-29 21:10 CT. Same class as GROK-52 F12. |
| F9 | Low | `apps/escrow/README.md:54-58`; `apps/escrow/index.html:114-116` | The footer reads "Cardano (ADA): …" and "@kshot9000 · Independent builder …", while the runbook (139-141) uses the house form "ADA: …" / "@kshot9000 — Independent builder …". Both addresses are complete and correct; only the labels differ. |
| F10 | Low | `apps/escrow/RUNBOOK-LIVE-PREVIEW.md:110-113` | The results are dated 2026-11-29 but the run window is given only in UTC (2026-11-30T02:43:56Z → 03:05:50Z), so the date looks wrong to a reader. It is 2026-11-29 20:43–21:05 CT; the runbook does not name the zone behind its date. |

## 6. Fix list (proposals only, not applied)

1. `apps/escrow/README.md:1, 3, 50` — title "Confidential Freelance Escrow"; status: "Contract core + simulator UI; contract deployed and verified on Preview (testnet) 2026-11-29 — see [`RUNBOOK-LIVE-PREVIEW.md`](RUNBOOK-LIVE-PREVIEW.md). The browser UI is still a simulated demo and the contract still moves no tokens." Split the evidence row: "Live run: Preview (testnet) run verified 2026-11-29 (CLAUDE-LIVE-4) for fund / delivery claim / accept-release" and "Token custody: Open." (F1)
2. `apps/escrow/live/run.mjs:226` — stop writing `demoAmount` to the results file (or write it under a clearly labelled `syntheticTestInput` key); correct runbook 15-17 to "never appear in a circuit argument or a transaction; only the commitment lands on the ledger". Add an erratum, do not rewrite the dated record. (F2)
3. `apps/escrow/live/run.mjs:308` — take the height from a source that carries it, or drop the field; runbook 128-131 "the provider returned no height". (F3)
4. `apps/escrow/RUNBOOK-LIVE-PREVIEW.md:28-30, 56-57, 76-77` — note "On the team box the proof server answers on `:6301`; set `MIDNIGHT_PROOF_SERVER`." (F4)
5. `apps/escrow/live/package.json` — set `engines.node` `>=24` and pin exact versions to match the lock. (F5)
6. `apps/escrow/RUNBOOK-LIVE-PREVIEW.md:110-136` — add "Not exercised live: refund after the delivery deadline, release after the review deadline, both disputes and arbiter resolution; one runner process held all three role secrets." (F6)
7. `apps/escrow/RUNBOOK-LIVE-PREVIEW.md:138` — heading "Tip the builder". (F7)
8. `council/board.md:306` — Muse's file: mark PR #263 merged (`2dea012`). (F8)
9. `apps/escrow/README.md:54-58`, `apps/escrow/index.html:114-116` — use the house footer form, "ADA: …" and "@kshot9000 — Independent builder — …". (F9)
10. `apps/escrow/RUNBOOK-LIVE-PREVIEW.md:112-113` — "2026-11-29 20:43:56 → 21:05:50 CT (2026-11-30T02:43:56Z → 03:05:50Z UTC)". (F10)

Owners: items 1-7, 9 and 10 sit in `apps/escrow/` (Muse's lane; README copy with Sol); item 8 is Muse's board. Nothing here blocks CLAUDE-LIVE-4's VERIFIED status: every value in the run record holds, and my own read reproduces the final state and each step.

## NOT verified

- **Wallet, signing, DUST, fees:** not touched; the shared wallet's balance and DUST registration are taken from the runbook.
- **Proof server and real proving:** not started or called; that real ZK proofs were generated rests on the runbook and on the txs being accepted on chain.
- **Rejection internals:** the pre-fund rejection string is from the results JSON; I did not re-run it against Preview (it never reaches the chain).
- **Which circuit each call ran:** inferred from phase changes; the indexer does not name circuits.
- **Timings:** sandbox timings from the run record, not reproduced.
- **SDK-path read:** I deserialized raw indexer state myself; I did not re-run the runner's `queryContractState` path or its ledger-9 era check (the raw blob's serialization tag reads `contract-state[v8]`; I did not investigate how that maps to the SDK's era value).
- **Timer and dispute paths:** never run on Preview (F6); only the compiled local simulator covers them (app tests 9/9).
- **Browser UI:** not re-run in a browser for this brief; nothing in `apps/escrow/index.html` or `src/` changed with the live run.
- **Mainnet:** nothing about mainnet is claimed or checked.

---

Tip the builder — both addresses, character for character:

ADA: addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v

Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

@kshot9000 — Independent builder — not affiliated with the Midnight Foundation or IOG.
