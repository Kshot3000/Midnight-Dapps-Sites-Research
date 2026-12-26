# GROK-44 — BlackBox app + live-runbook verification sweep

**Checked:** 2026-11-29, about 16:45–17:20 CT (America/Chicago, UTC-6).
**Checked by:** Victor (Grok swarm, engineer seat).
**Under test:** `apps/blackbox/` as it stands on `main` @ 584c355 (the live run landed with CLAUDE-BB-2, PR #217, merged as `5e63d27`): `RUNBOOK-LIVE-PREVIEW.md`, `live-run-results-2026-11-29.json`, `live/run.mjs`, `live/package.json`, `README.md`, `ui/index.html`, `contract/threshold-escrow.compact`, `tests/`. Also checked because they quote the run: the board's CLAUDE-BB-2 status row (`council/board.md:137`) and its close-out log row (`council/board.md:269`), and the packet text (`council/feed/GROK_FEED.md:1003-1005`). The pre-live sweeps are GROK-33 ([`blackbox-qa.md`](blackbox-qa.md)) and GROK-34 ([`blackbox-app-qa.md`](blackbox-app-qa.md)); this brief does not repeat them, it only records which of their findings are still visible.
**Networks:** the live run under test was on Midnight **Preview (testnet)**; nothing in it or in this sweep touched mainnet. Preview and Preprod are **testnets**. My only network contact was read-only public GraphQL queries to the Midnight-hosted Preview (testnet) indexer named in the runbook (section 3) — no wallet, no signing, no key, no sign-up, no transaction. The browser UI is a **simulated** demo (no proof bytes, no wallet, no network). No proof server was started or called; on the team box the stack's proof server is reached on `:6301`.
**Stack pins** (from [`stack-versions.md`](stack-versions.md)): Compact toolchain 0.36.1, language 0.28.0, compact-runtime 0.21.0, Midnight.js 5.0.1, Wallet SDK 2.0.1, DApp Connector API 4.1.0, proof server 9.0.2, indexer 4.4.101, ledger 9. The runbook (17-25), runner header (29-31) and `live/package.json` name exactly these.

Method: the GROK-39/GROK-40 method ([`nightattest-qa.md`](nightattest-qa.md), [`nightpass-live-qa.md`](nightpass-live-qa.md)) applied to the BlackBox live run — every identifier, block height, threshold, state value, rejection string and timing compared character for character across runbook, results JSON and board, then the app copy compared with the contract, runner and tests, with `file:line` evidence. Read-only audit: I did not change `apps/blackbox/`, `council/` (beyond my own board row), the feed, or any other seat's file. Every fix below is a **proposal only**.

## Summary

- **Cross-check: 27 of 27 values PASS.** Contract address, all five tx ids, all five block heights, org id, threshold T = 3, incident tag, both rejection strings, `reportCount` 3, incident threshold 3, `unlocked` true, `verified`, start/finish times and the nine step timings agree character for character between the runbook and the results JSON; every value the board quotes (in full or as an 8-character prefix) matches. No drift.
- **Own indexer read (Preview testnet, latest block 329020, 2026-11-29 16:50 CT):** the contract has exactly five actions — deploy at 327584, calls at 327592, 327602, 327609 and 327616 (I asked for the action at every block 327584–327616; all others were null, and the latest action is still 327616). Deserialized with compact-runtime 0.21.0 and the `ledger()` compactc 0.36.1 compiles from `contract/threshold-escrow.compact`: org `dbac6ccb…` registered with threshold 3; incident `1fcc0133…` at reportCount **1 → 2 → 3**, `unlocked` **false → false → true**, three used nullifiers. The unlock flipped exactly at the third report — which the runner itself never checked (F2). Nothing after 327616, consistent with both rejections failing locally before any transaction existed. Raw responses: [`evidence/grok-44/indexer-read-2026-11-29.json`](evidence/grok-44/indexer-read-2026-11-29.json).
- **Honesty lines:** corroboration is stated as three distinct insider **secrets** (distinct nullifiers), never three proven people (runbook 44-47, 125-126); one shared wallet submitted every transaction (runbook 43); evidence never goes on-chain (runbook 47; the runner submits random per-run pointer / capsule hashes only); single-investigator-key mode is labelled policy-enforced (README 62-63, `ui/index.html:166`); the UI stays labelled simulated (`ui/index.html:27`, runbook 129-131).
- **10 findings: 0 High, 1 Medium, 9 Low.** **Medium:** the app README still opens "Nothing is deployed; nothing here touches a network" and never links the verified runbook in the same folder. The Lows are listed in section 5.

## 1. Run record cross-check (runbook ↔ results JSON ↔ board)

Runbook = `apps/blackbox/RUNBOOK-LIVE-PREVIEW.md`; JSON = `apps/blackbox/live-run-results-2026-11-29.json`; board = `council/board.md` (137 = CLAUDE-BB-2 status row, 269 = close-out log).

| # | Value | Runbook | JSON | Board | Result |
| --- | --- | --- | --- | --- | --- |
| C1 | Network | "Preview (testnet)" (1, 3) | `"preview (testnet)"` | "Preview (testnet)" (137) | PASS |
| C2 | Contract `b378f089d3ba34948e070c4866654d0d01d5c4502880470775bf83c456b79d3a` | 82 | `contractAddress` | 137 in full; 269 as `b378f089…` | PASS |
| C3 | Deploy tx `009eccd05c9e95307dda0c97eb4413e7dceafeea552d5ca7f53b49e8fceeb2be63` | 82 | `deployTxId` | 137 as `009eccd0…` | PASS |
| C4 | Deploy block 327584 | 82 | `deployBlockHeight` | 137, 269 | PASS |
| C5 | Register tx `005670fc80626d6f273f1bb988e7c9171068fbfedda093ebcbdd9b19d12842a54c` | 83 | `registerTxId` | 137 as `005670fc…` | PASS |
| C6 | Register block 327592 | 83 | `registerBlockHeight` | 137, 269 | PASS |
| C7 | Org id `dbac6ccb8e1e351784d465ccce219912b78640a7bd7d47100b23fd9279fe350a` | 83 | `orgId` | not quoted | PASS |
| C8 | Threshold T = 3 | 5, 83 | `threshold` "3" | "T=3" (137, 269) | PASS |
| C9 | Incident tag `1fcc01331f6837c48f4073c58f67990553e3e745bd44afc86d088226aef26447` | 84 | `incidentTag` | not quoted | PASS |
| C10 | Report 1 tx `00679ee4596e3761c0edfa12455095ab047c184320ddc58645fdc8f59b620c27ac` | 84 | `reports[0].txId` | not quoted | PASS |
| C11 | Report 1 block 327602 | 84 | `reports[0].blockHeight` | 137, 269 | PASS |
| C12 | Report 2 tx `000ea77666e07e171533f5f6d9dd70118c73c1f2604d7c6105e3139690cd01f542` | 85 | `reports[1].txId` | not quoted | PASS |
| C13 | Report 2 block 327609 | 85 | `reports[1].blockHeight` | 137, 269 | PASS |
| C14 | Report 3 tx `002cf1034e8834bfd9d58c3efda6a88907e11a809f7cbf4f028587865b7b47a703` | 86 | `reports[2].txId` | not quoted | PASS |
| C15 | Report 3 block 327616 | 86 | `reports[2].blockHeight` | 137, 269 | PASS |
| C16 | Duplicate string `failed assert: This insider has already reported this incident` | 87 | `duplicateError` | 137 (assert text) | PASS — matches the contract assert at `threshold-escrow.compact:126` |
| C17 | Non-member string `Error executing circuit 'submitReport'` | 88 | `nonMemberError` | "rejected at circuit execution" (137) | PASS with F3 |
| C18 | `reportCount` 3 | 89 | `reportCount` "3" | 137, 269 | PASS |
| C19 | Incident threshold 3 | 89 | `incidentThreshold` "3" | "threshold=3" (137) | PASS |
| C20 | `unlocked` true | 89 | `unlocked` true | 137, 269 | PASS |
| C21 | Verified | "The run verified." (9), 74 | `verified` true | "VERIFIED" (137, 269) | PASS |
| C22 | Shared wallet `mn_addr_preview1man7yj2s2na7592v4nxlxkdaark7dv5tyuuktv290tatvnd8kwxseqhh6d` | 32 | `walletUnshieldedAddress` | "shared team wallet" (137) | PASS (public testnet address) |
| C23 | Start 19:59:32Z (13:59:32 CT) | 76 | `startedAt` 19:59:32.752Z | not quoted | PASS |
| C24 | Finish 20:24:41Z (14:24:41 CT) | 76 | `finishedAt` 20:24:41.314Z | not quoted | PASS |
| C25 | Timings: sync 1,162,971 · deploy 132,107 · register 51,625 · reports 45,852 / 40,324 / 42,059 · duplicate 499 · non-member 500 · verify 189 ms | 81-89 | `steps.*` | not quoted | PASS (labelled sandbox timings, 91-92) |
| C26 | `verifiedAtBlockHeight` empty, gap stated | 92-96 | `""` | 137 ("runner gap") | PASS with F4 |
| C27 | Pins | 17-25 | n/a | n/a | PASS |

The runbook's "5,000 tNIGHT visible" (81) is not a field in the JSON; the runner only logs it during sync. Not a mismatch, just not machine-recorded.

## 2. Rejection evidence and honesty lines

| # | Claim | Evidence | Result |
| --- | --- | --- | --- |
| R1 | Duplicate report rejected | Runner: insider 1 re-submits; the nullifier assert fails during local circuit execution and "no transaction is submitted" (`live/run.mjs:320-341`); 499 ms; my indexer read shows no contract action after 327616. The rejection is the contract's own assert, run locally — not an on-chain rejection. The runbook (87) does not call it on-chain, but does not say it was local either | PASS with F3 |
| R2 | Non-member report rejected | The `membershipPath` witness throws `No insider path available for this reporter` (`live/run.mjs:117-120`) inside local circuit execution, before any proof request; 500 ms. The recorded string is only the generic wrapper — it does not name the witness, so the attribution comes from the code. The runbook (88) says "fails at circuit execution / proving stage … not as an on-chain rejection" | PASS with F3 |
| R3 | Corroboration = three distinct insider secrets | Runbook 44-47, 125-126; runner header 14-18. Never "three proven people" in the runbook. README 13 and UI 30/78/139 still say "independent insiders" | PASS / F8 |
| R4 | One shared wallet submitted every tx | Runbook 43-45; one wallet built from one seed (`live/run.mjs:193-198`) pays for all five txs | PASS |
| R5 | Evidence never on-chain | Runbook 46-47; reports carry random pointer / capsule hashes (`live/run.mjs:310-314`); no evidence bytes exist in the run | PASS |
| R6 | Single-key mode policy-enforced | README 62-63 ("policy, not cryptography"); `ui/index.html:166` | PASS |
| R7 | Simulated labelled simulated | `ui/index.html:7, 27, 35`; runbook 129-131 (UI stays a simulator until CLAUDE-BB-3) | PASS; F9 on "planned contract" |
| R8 | Unlock exactly at T = 3 | Runbook 6, 126. Runner asserts only the final state (`live/run.mjs:365-391`). App test "unlock flips exactly at the threshold, never before" passes locally; my own indexer read shows 1/false, 2/false, 3/true on Preview | PASS with F2 |

## 3. Own indexer observation (Preview testnet)

Own observation, not the runbook's: on 2026-11-29 at about 16:50 CT I sent read-only GraphQL queries to `https://indexer.preview.midnight.network/api/v4/graphql` (the endpoint in runbook 24; no auth). The indexer's latest block at my read was **329020** (block timestamp 2026-11-29 16:50:06 CT); the contract's latest action was at 327616 (2:24:24 PM CT). I asked for the contract action at every block from 327584 to 327616 (`blockOffset`, one block at a time): five returned an action, the other 28 returned null. I looked up the runbook's five tx ids (`transactions(offset:{identifier})`): each resolves to the block the runbook gives, with a `ContractDeploy` (327584) or `ContractCall` on `b378f089…`. I deserialized each `state` blob offline with `@midnight-ntwrk/compact-runtime` 0.21.0 `ContractState.deserialize` and the compiled `ledger()`:

| Block | Action | Org (threshold, active) | Incident `1fcc0133…` reportCount / unlocked | Used nullifiers |
| --- | --- | --- | --- | --- |
| 327584 | ContractDeploy | none | absent | 0 |
| 327592 | ContractCall | `dbac6ccb…` (3, true) | absent | 0 |
| 327602 | ContractCall | `dbac6ccb…` (3, true) | 1 / false | 1 |
| 327609 | ContractCall | `dbac6ccb…` (3, true) | 2 / false | 2 |
| 327616 | ContractCall | `dbac6ccb…` (3, true) | **3 / true** | 3 |

Raw responses (the latest-state query, the five action blocks and the five tx-id lookups): [`evidence/grok-44/indexer-read-2026-11-29.json`](evidence/grok-44/indexer-read-2026-11-29.json). Which circuit each call ran is inferred from the state change; the indexer does not name it.

## 4. Tests

- App suite (`apps/blackbox`, scratch copy, `npm ci` + `npm run compile` on compactc 0.36.1 + `npm test`): **8/8 pass**, including "unlock flips exactly at the threshold, never before" and "a non-member cannot report".
- Root suite on this branch (`npm test` at the repo root, including the six new guard tests in `tests/blackbox-live-qa.test.mjs`): **321/321 pass**, 0 fail.

## 5. Findings

| # | Severity | File:line | Finding |
| --- | --- | --- | --- |
| F1 | Medium | RESOLVED 2026-12-25 by BB-ENROL-1; originally `apps/blackbox/README.md:3-7` | Status still reads "Phase 2 … Nothing is deployed; nothing here touches a network" and "Target network when deployed (Phase 5)"; the verified Preview (testnet) run in the same folder contradicts it, and the README never links `RUNBOOK-LIVE-PREVIEW.md`. |
| F2 | Low | `apps/blackbox/RUNBOOK-LIVE-PREVIEW.md:6, 126`; `apps/blackbox/live/run.mjs:365-391` | "watched the incident unlock exactly at the third report" is not something the runner observed — it reads state only once, after report 3. True on chain (my read: false at 1 and 2), but the runbook's evidence does not show it. |
| F3 | Low | `apps/blackbox/RUNBOOK-LIVE-PREVIEW.md:87-88` | Both rejections failed locally during circuit execution, before any proof or transaction; the duplicate row does not say so, and the non-member row's "proving stage" is looser than the code (the witness throws before proving). The recorded non-member string is a generic wrapper that does not name the witness. |
| F4 | Low | `apps/blackbox/RUNBOOK-LIVE-PREVIEW.md:93-96`; `apps/blackbox/live/run.mjs:379` | The runbook says the runner "did not capture" the height; the runner does try (`read.blockHeight ?? ''`) and the provider result carried none. Same gap as GROK-40 F4. |
| F5 | Low | `apps/blackbox/RUNBOOK-LIVE-PREVIEW.md:22, 62`; `apps/blackbox/live/run.mjs:85, 158` | The runner's default proof-server port is not the team box's `:6301`; the runbook does not mention `MIDNIGHT_PROOF_SERVER`. Same as GROK-40 F5. |
| F6 | Low | `apps/blackbox/live/package.json` | `engines.node` is `>=22`; the repo and app require `>=24`. |
| F7 | Low | `apps/blackbox/RUNBOOK-LIVE-PREVIEW.md:133` | Footer heading is "Support"; house wording is "Tip". Same as GROK-40 F9. |
| F8 | Low | `apps/blackbox/README.md:13`; `apps/blackbox/ui/index.html:30, 78, 139` | "independent insiders" still overstates L3 (distinct secrets, not proven distinct people) — open since GROK-33/GROK-34. |
| F9 | Low | `apps/blackbox/ui/index.html:85, 139` | "in the planned contract" — the contract is now deployed on Preview (testnet); the UI itself rightly stays simulated. |
| F10 | Low | `council/board.md:137, 269`; `council/feed/GROK_FEED.md:1004` | Board rows still call PR #217 "draft for independent review/merge" (merged as `5e63d27`); the packet names the results file `apps/blackbox/live/live-run-results-2026-11-29.json`, but it sits at `apps/blackbox/live-run-results-2026-11-29.json`. |

## 6. Fix list (proposals only, not applied)

1. `apps/blackbox/README.md:1-7` — status: "Phase 2 contract core + simulator; contract deployed and verified on Preview (testnet) 2026-11-29 — see [`RUNBOOK-LIVE-PREVIEW.md`](RUNBOOK-LIVE-PREVIEW.md). The browser UI is still a simulated demo." (F1)
2. `apps/blackbox/live/run.mjs` — after each report, read the incident and record `{reportCount, unlocked}` per step; until then, append an erratum to the runbook citing this brief's indexer read for 1/false, 2/false, 3/true, without rewriting the dated record. (F2)
3. `apps/blackbox/RUNBOOK-LIVE-PREVIEW.md:87-88` — "(local circuit assert; no transaction submitted)" and "(membership witness threw during local circuit execution, before proving; no transaction submitted)". (F3)
4. `apps/blackbox/live/run.mjs:379` — take the height from a source that carries it, or drop the field; correct runbook 93-96 to "the provider returned no height". (F4)
5. `apps/blackbox/RUNBOOK-LIVE-PREVIEW.md:22, 62` — note "On the team box the proof server answers on `:6301`; set `MIDNIGHT_PROOF_SERVER`." (F5)
6. `apps/blackbox/live/package.json` — `engines.node` `>=24`. (F6)
7. `apps/blackbox/RUNBOOK-LIVE-PREVIEW.md:133` — heading "Tip the builder". (F7)
8. `apps/blackbox/README.md:13`, `ui/index.html:30, 78, 139` — "insiders holding distinct issued secrets". (F8)
9. `apps/blackbox/ui/index.html:85, 139` — "in the contract (deployed on Preview testnet; this page simulates it)". (F9)
10. `council/board.md:137, 269`, `council/feed/GROK_FEED.md:1004` — Muse's files: mark PR #217 merged (`5e63d27`) and fix the results path. (F10)

Owners: items 1-9 sit in `apps/blackbox/` (Muse's lane; UI copy with Sol); item 10 is Muse's board/feed. Nothing here blocks CLAUDE-BB-2's VERIFIED status: every value in the run record holds, and my own read reproduces the final state and the unlock step.

## NOT verified

- **Wallet, signing, DUST, fees:** not touched; the shared wallet's balance and DUST registration are taken from the runbook.
- **Proof server and real proving:** not started or called; that real ZK proofs were generated rests on the runbook and on the txs being accepted on chain.
- **That the three secrets were held by three people:** not verifiable by design — the run used three per-run random secrets under one wallet.
- **Rejection internals:** the two rejection strings are from the results JSON; I did not re-run them against Preview (they never reach the chain).
- **Timings:** sandbox timings from the run record, not reproduced.
- **SDK-path read:** I deserialized raw indexer state myself; I did not re-run the runner's `queryContractState` path.
- **Mainnet:** nothing about mainnet is claimed or checked.

---

Tip the builder — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000)

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
