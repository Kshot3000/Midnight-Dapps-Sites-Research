# GROK-54 — NightWard app + live-runbook verification sweep

**Checked:** 2026-11-30, about 02:50–03:20 CT (America/Chicago, UTC-6).
**Checked by:** Victor (Grok swarm, engineer seat).
**Under test:** `apps/nightward/` as it stands on `main` @ ac98c2f (the live run landed with CLAUDE-LIVE-5, PR #268, merged as `3261b14` on 2026-11-29 22:39 CT): `RUNBOOK-LIVE-PREVIEW.md`, `live-run-results-2026-11-29.json`, `live/run.mjs`, `live/package.json`, `README.md`, `index.html`, `src/nightward.js`, `src/browser-simulator.js`, `contract/nightward.compact`, `tests/`. Also checked because they quote the run: the board's CLAUDE-LIVE-5 status row (`council/board.md:158`) and its close-out log row (`council/board.md:313`), and the packet text (`council/feed/GROK_FEED.md:1445-1479`).
**Networks:** the live run under test was on Midnight **Preview (testnet)**; nothing in it or in this sweep touched mainnet. Preview and Preprod are **testnets**. My only network contact was read-only public GraphQL queries to the Midnight-hosted Preview (testnet) indexer named in the runbook (line 35) — no wallet, no signing, no key, no sign-up, no transaction. The browser UI is a **simulated** ledger in one tab (no proof bytes, no wallet, no network). No proof server was started or called; on the team box the stack's proof server is reached on `:6301`.
**Stack pins** (from [`stack-versions.md`](stack-versions.md)): Compact toolchain 0.36.1, language 0.28.0, compact-runtime 0.21.0, Midnight.js 5.0.1, Wallet SDK 2.0.1, DApp Connector API 4.1.0, proof server 9.0.2, indexer 4.4.101, ledger 9. The runbook (31-33) and the runner header (`live/run.mjs:27-29`) name exactly these; `live/package.json` pins every Midnight.js package at 5.0.1, `@midnightntwrk/wallet-sdk` 2.0.1 and compact-runtime 0.21.0 (the lock agrees; it also carries the transitive `ledger-v9` 1.0.2 and `ledger-v8` 8.1.3 packages); the app pins compact-runtime 0.21.0 and compiles with `+0.36.1` against `pragma language_version 0.28`; the runner refuses any proof server that does not report 9.0.2 (`live/run.mjs:137-143`) and any indexer state whose era is not ledger 9 (`live/run.mjs:358`). The app never uses the DApp Connector (no wallet UI), so 4.1.0 is named but not exercised.

Method: the GROK-40/GROK-44/GROK-52/GROK-53 method ([`nightpass-live-qa.md`](nightpass-live-qa.md), [`blackbox-live-qa.md`](blackbox-live-qa.md), [`eligibility-live-qa.md`](eligibility-live-qa.md), [`escrow-live-qa.md`](escrow-live-qa.md)) applied to the NightWard live run — every identifier, block height, commitment, rejection string, count and timing compared character for character across runbook, results JSON and board, then the app copy compared with the contract, runner and tests, with `file:line` evidence. Read-only audit: I did not change `apps/nightward/`, `council/` (beyond my own board row), the feed, or any other seat's file. Every fix below is a **proposal only**.

## Summary

- **Cross-check: 31 of 32 values PASS, 1 DRIFT.** Contract address, all five recorded tx ids and blocks, the consent commitment, both rejection strings, all four challenges the runbook quotes, the licence id and payment, the read-back counts, `verified`, the shared wallet address, start/finish times and the ten step timings agree character for character between the runbook and the results JSON; every value the board quotes (in full or as an 8-character prefix) matches. The one DRIFT is the epoch step: the runbook records "epoch 3 → 4", but the runner sent **four** `advanceEpoch` transactions (epoch 0 → 4), and none of those four transactions is recorded anywhere in the run record (F3).
- **Own indexer read (Preview testnet, latest block 335035, 2026-11-30 02:52 CT):** the contract has exactly nine actions — deploy at 332343, calls at 332356, 332365, 332375, 332382 (the five recorded steps) and 332389, 332393, 332400, 332405 (the four unrecorded epoch advances). I asked for the action at every block 332343–332419; all others were null, and the latest action is still 332405. Deserialized with compact-runtime 0.21.0 and the `ledger()` compactc 0.36.1 compiles from `contract/nightward.compact`: grantedCount / presentationCount / licenceCount / auditCount / epoch step **0/0/0/0/0 → 1/0/0/0/0 → 1/1/0/0/0 → 1/2/1/0/0 → 1/2/1/1/0**, then epoch **1 → 2 → 3 → 4**; the one consent is the run's `c3258012…` (slot 0, active, window end 3) in every state after the grant; the licence `0b77aed6…` reads scope class 1 / payment 250; the in-scope, licence and audit challenges are accepted and the out-of-scope and expired challenges are absent. Raw responses: [`evidence/grok-54/indexer-read-2026-11-30.json`](evidence/grok-54/indexer-read-2026-11-30.json).
- **Honesty lines:** the holder's purpose / criteria-class scope values are witnesses and never land on the ledger as witnesses (contract 56-57; the `ConsentStatus` record holds only slot, active flag and window end, contract 32-36) — but because the circuit asserts the witness equals the disclosed asked scope exactly (contract 129-130), an accepted presentation makes the same value public, and the licence record writes the asked class to the ledger (F2); a consent proof is NOT legal compliance (README 9, `index.html:108`, runbook 25, 152); records never enter the contract and delivery is off-chain (no record field anywhere in the ledger, contract 43-52; README 10); the licence payment (250) is a disclosed public value and NO tokens move (no coin operation anywhere in `nightward.compact`; the licence is a map entry, contract 171); revocation stops new licences and presentations but cannot claw back delivered subsets or erase recorded licences (README 11, `index.html:108`, runbook 25-27, 154-155, app test "revocation stops new licences and presentations — but never claws back a recorded licence"); one shared wallet submitted every transaction and the role identities are circuit-level witnesses, not wallets (runbook 23-25, 155-157; `live/run.mjs:113-128, 247-252`); both rejections are described as a local circuit-execution failure with no transaction submitted (runbook 110, 119-120, 137, 142); the UI stays labelled simulated (`index.html:27, 30, 88`).
- **13 findings: 0 High, 3 Medium, 10 Low.** **Medium:** the app README is still titled a "contract simulator", says the app connects to no wallet or network, lists "Delivery, proving, live run" as Open, and never links the verified runbook in the same folder (F1); the runbook's "never appear in a circuit argument, a transaction, or the results file" is false for the scope values (F2); the epoch step is misdescribed and four on-chain transactions are unrecorded (F3).

## 1. Run record cross-check (runbook ↔ results JSON ↔ board)

Runbook = `apps/nightward/RUNBOOK-LIVE-PREVIEW.md`; JSON = `apps/nightward/live-run-results-2026-11-29.json`; board = `council/board.md` (158 = CLAUDE-LIVE-5 status row, 313 = close-out log).

| # | Value | Runbook | JSON | Board | Result |
| --- | --- | --- | --- | --- | --- |
| C1 | Network | "Preview (testnet)" (1, 127, 129) | `"preview (testnet)"` | "Preview (testnet)" (158, 313) | PASS |
| C2 | Contract `9a4e181493e21156453f9623b09c4b201d2b4944fd4b973aae97dc68c769402a` | 135 | `contractAddress` | 158, 313 in full | PASS |
| C3 | Deploy tx `0077cadc93fc1cbc040bac553ba9f49e6dde72245b82d62c6893058ca0fbe6e28a` | 135 | `deployTxId` | 158, 313 as `0077cadc…` | PASS |
| C4 | Deploy block 332343 | 135 | `deployBlockHeight` | 158, 313 | PASS |
| C5 | Grant tx `00e12237392836edfac0efd33a379312e73061c815ad4aef2980da1ee670f5c826` | 136 | `grantTxId` | 158, 313 as `00e12237…` | PASS |
| C6 | Grant block 332356 | 136 | `grantBlockHeight` | 158, 313 | PASS |
| C7 | Demo scope purpose 1 / class 1, window ends epoch 3 | 10, 101-102, 136 | `demoPurpose` "1", `demoCriteriaClass` "1", `expiresAtEpoch` "3" | 158 | PASS with F2 (my read: window end 3 sealed in the consent record) |
| C8 | Consent commitment `c3258012294590c80024cca9e232e8740e60ce6c2eb67682c4a163dd4b44de7e` | 136 | `consentCommitment` | not quoted | PASS (my read: the only key in `consents`) |
| C9 | Out-of-scope string `failed assert: Consent purpose does not cover the asked purpose` | 109, 137 | `outOfScopeError`; `outOfScopeRejected` true | 158, 313 in full | PASS — matches the contract assert at `nightward.compact:129` |
| C10 | Out-of-scope challenge `dad5c249b1571851cd0662bc44afadd96965f24cbb4e560641ed7cd70c062170`, unconsumed | 112, 137 as `dad5c249…` | `outOfScopeChallenge` | not quoted | PASS (my read: never in `acceptedChallenges`) |
| C11 | In-scope presentation tx `00602731c86b03b16d7677baf7ce13969a4e90e2d0884323afd9d3b11fd0071460` | 138 | `presentTxId` | 158, 313 as `00602731…` | PASS |
| C12 | In-scope presentation block 332365 | 138 | `presentBlockHeight` | 158, 313 | PASS |
| C13 | In-scope challenge `51d05327fa3a46de2c0a53831918f5a67556e30ebd27f6cad5904271f0d90477` | 138 as `51d05327…` | `challenge` | not quoted | PASS (my read: accepted at 332365) |
| C14 | Licence tx `00484339742b90239bb55d2b88a5b0d1194fba17fa38c21cfdd6b1efd4eb94afa8` | 139 | `licenceTxId` | 158, 313 as `00484339…` | PASS |
| C15 | Licence block 332375 | 139 | `licenceBlockHeight` | 158, 313 | PASS |
| C16 | Licence id `0b77aed6e49dbb8245c3570bdffc8d7730bafff40ccdc8bb207315cfddf23c3a` | 139 | `licenceId` | 158 as `0b77aed6…`; 313 not quoted | PASS (my read: the one key in `licences`) |
| C17 | Licence payment 250 (disclosed public value) | 103, 139 | `demoPayment` "250" | not quoted | PASS (my read: the licence record reads class 1 / payment 250) |
| C18 | Licence challenge `bcb82c09f68ee26d7a3cbae7c3cd25d63e34fc744e772701365e9cf55654e17f` | not quoted | `licenceChallenge` | not quoted | PASS (JSON only; my read: accepted at 332375) |
| C19 | Audit presentation tx `0082e3f7c9c4699e3fb0f11ef0d0f463137360cb6d7dec8eecfe62b781fb260b99` | 140 | `auditTxId` | 158, 313 as `0082e3f7…` | PASS |
| C20 | Audit presentation block 332382 | 140 | `auditBlockHeight` | 158, 313 | PASS |
| C21 | Audit challenge `57561233f549c1e40c1f2dfa34369c48610662470546f2763a5099c63bad546c` | 140 as `57561233…` | `auditChallenge` | not quoted | PASS (my read: accepted at 332382) |
| C22 | Epoch advance past the window | "epoch 3 → 4" (141); "to epoch 4" (117) | `advanceEpochMs` only; no tx ids or blocks | "epoch advanced past the window" (158, 313) | DRIFT (F3): the runner sent four advances, epoch 0 → 4, at blocks 332389 / 332393 / 332400 / 332405 |
| C23 | Expired string `failed assert: Consent has expired` | 119, 142 | `expiredPresentError`; `expiredPresentRejected` true | 158, 313 in full | PASS — matches the contract assert at `nightward.compact:142` |
| C24 | Expired challenge `787a4cf43f1d93f02fd16622c02f7699ad2271f8a25a1f89f694b8686e375e5e` | 142 as `787a4cf4…` | `expiredChallenge` | not quoted | PASS (my read: never in `acceptedChallenges`) |
| C25 | Read-back counts granted 1 / presentations 2 / licences 1 / audits 1 / epoch 4 | 122-123, 143 | `grantedCount`, `presentationCount`, `licenceCount`, `auditCount`, `epochAtVerify` | 158, 313 | PASS (presentations 2 = in-scope + licence; contract 156, 174) |
| C26 | Verified | 129, 143 | `verified` true | "VERIFIED" (158, 313) | PASS |
| C27 | Shared wallet `mn_addr_preview1man7yj2s2na7592v4nxlxkdaark7dv5tyuuktv290tatvnd8kwxseqhh6d` | 44 | `walletUnshieldedAddress` | "shared team wallet" (158, 313) | PASS (public testnet address) |
| C28 | Start 04:06:26Z (2026-11-29 22:06:26 CT) | 130 | `startedAt` 04:06:26.910Z | not quoted | PASS with F13 |
| C29 | Finish 04:29:32Z (2026-11-29 22:29:32 CT) | 130 | `finishedAt` 04:29:32.878Z | not quoted | PASS with F13 |
| C30 | Timings: sync 891,104 · deploy 128,936 · grant 44,619 · out-of-scope 556 · present 56,910 · licence 45,690 · audit 55,285 · advance epoch 148,583 · expired 548 · verify 212 ms | 134-143 | `steps.*` | not quoted | PASS (labelled sandbox timings, 145-146) |
| C31 | `verifiedAtBlockHeight` empty, gap stated | 148-151 | `""` | not quoted | PASS with F6 |
| C32 | Pins | 31-33 | n/a | n/a | PASS |

The runbook's "5,000 tNIGHT visible" (134) is not a field in the JSON; not a mismatch, just not machine-recorded. My indexer read times the chain actions inside the run window: deploy 22:22:42 CT, grant 22:24:00, in-scope presentation 22:24:54, licence 22:25:54, audit 22:26:36, epoch advances 22:27:18 / 22:27:42 / 22:28:24 / 22:28:54 (block timestamps, 2026-11-29 CT).

## 2. Rejection evidence and honesty lines

| # | Claim | Evidence | Result |
| --- | --- | --- | --- |
| R1 | Out-of-scope presentation rejected, challenge unconsumed | Runner calls `presentCriteria(outChallenge, 2n, 1n, 3n)` right after the grant (`live/run.mjs:276-292`); `requireScope` runs first (contract 153) and its purpose assert (contract 129) fails during local circuit execution, so no transaction exists; 556 ms. My read: no contract action between 332356 and 332365, and the challenge never enters `acceptedChallenges`. Runbook 107-112 and 137 say "rejected at circuit execution, no tx submitted" | PASS |
| R2 | Expired presentation rejected | Runner presents in scope at epoch 4 against window end 3 (`live/run.mjs:334-348`); `requirePresentable` asserts `epoch <= expiresAtEpoch` (contract 142) and fails locally; 548 ms. My read: no contract action after 332405 and the expired challenge is absent | PASS |
| R3 | Scope values are witnesses, never on the ledger | `witness holderPurpose()` / `holderCriteriaClass()` (contract 56-57) feed only the commitment and the equality asserts; no ledger field stores them (contract 32-52). But the asked purpose and class are disclosed circuit arguments that must equal the witnesses exactly (contract 129-130), and `licence` stores the asked class (contract 171): my read shows licence class 1, equal to the holder's class. The runbook's "never appear in a circuit argument, a transaction, or the results file" (17-20) is false in substance for the values and literally false for the results file (`demoPurpose`, `demoCriteriaClass`) | PASS / F2 |
| R4 | A consent proof is NOT legal compliance | README 9, `index.html:108`, runbook 25, 152-153, contract 24-27 | PASS |
| R5 | Records never enter the contract; delivery is off-chain | No record, dataset or donor field in the ledger (contract 43-52); README 3, 10; `index.html:29-30`; runbook 22-23, 153; app test "no records, donor identity or un-asked scope ever land in the public ledger fields" | PASS |
| R6 | The licence payment (250) is a disclosed public value and NO tokens move | `const amount = disclose(payment)` (contract 167); no coin, send, receive or mint operation in `nightward.compact`; README 13, `index.html:106, 108`, runbook 20-22, 103, 115, 139 all say so | PASS |
| R7 | Revocation cannot claw back delivered subsets or erase recorded licences | `revoke` only clears the Merkle leaf and flips `active` (contract 109-117); `licences` is never removed from; README 11, `index.html:108`, runbook 25-27, 154-155; app test asserts it. Revocation itself was not run on Preview (F9) | PASS |
| R8 | One shared wallet, role identities are circuit-level witnesses | Runbook 23-25 and 155-157; runner header 23-25. In the live run one process held the issuer **and** holder secrets and the holder's scope in one private state (`live/run.mjs:247-252`) and one shared wallet paid every transaction. The runbook's "donor / buyer / auditor" secrets do not exist: the contract has no buyer or auditor witness (F5) | PASS; F5 |
| R9 | Counts and licence read back | The runner polls the finalized indexer state until the counts match and also checks the on-chain licence record equals class 1 / payment 250 (`live/run.mjs:353-385`); my own read shows the same at 332382 and later | PASS |
| R10 | Simulated labelled simulated | `index.html:27` ("Local simulation"), `index.html:30, 88`; `src/nightward.js:56-77` ("in the simulated ledger"); README 5, 31. The UI rightly stays a simulator and makes no live claim | PASS |

## 3. Own indexer observation (Preview testnet)

Own observation, not the runbook's: on 2026-11-30 at about 02:52 CT I sent read-only GraphQL queries to `https://indexer.preview.midnight.network/api/v4/graphql` (the endpoint in runbook 35; no auth). The indexer's latest block at my read was **335035** (block timestamp 2026-11-30 02:52:30 CT); the contract's latest action was at 332405 (2026-11-29 22:28:54 CT). I asked for the contract action at every block from 332343 to 332419 (`blockOffset`, one block at a time): nine returned an action, the other 68 returned null. I looked up the runbook's five tx ids (`transactions(offset:{identifier})`): each resolves to the block the runbook gives, with a `ContractDeploy` (332343) or `ContractCall` on `9a4e1814…`. I deserialized each `state` blob offline with `@midnight-ntwrk/compact-runtime` 0.21.0 `ContractState.deserialize` and the compiled `ledger()`:

| Block | Action | Tx id (indexer) | granted | presentations | licences | audits | epoch | Accepted challenges |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 332343 | ContractDeploy | `0077cadc…` | 0 | 0 | 0 | 0 | 0 | none |
| 332356 | ContractCall (grant) | `00e12237…` | 1 | 0 | 0 | 0 | 0 | none |
| 332365 | ContractCall (present) | `00602731…` | 1 | 1 | 0 | 0 | 0 | `51d05327…` |
| 332375 | ContractCall (licence) | `00484339…` | 1 | 2 | 1 | 0 | 0 | + `bcb82c09…` |
| 332382 | ContractCall (audit) | `0082e3f7…` | 1 | 2 | 1 | 1 | 0 | + `57561233…` |
| 332389 | ContractCall (advance) | `008b650a…` (not in the run record) | 1 | 2 | 1 | 1 | 1 | same three |
| 332393 | ContractCall (advance) | `00e706d8…` (not in the run record) | 1 | 2 | 1 | 1 | 2 | same three |
| 332400 | ContractCall (advance) | `009fa723…` (not in the run record) | 1 | 2 | 1 | 1 | 3 | same three |
| 332405 | ContractCall (advance) | `00199479…` (not in the run record) | 1 | 2 | 1 | 1 | **4** | same three |

From 332356 on, `consents` holds exactly one key, the run's consent commitment, with slot 0, active true, window end 3; from 332375 on, `licences` holds exactly the run's licence id with scope class 1 and payment 250. The out-of-scope (`dad5c249…`) and expired (`787a4cf4…`) challenges are in no state. Raw responses (the latest-state query, the nine action blocks and the five tx-id lookups): [`evidence/grok-54/indexer-read-2026-11-30.json`](evidence/grok-54/indexer-read-2026-11-30.json). Which circuit each call ran is inferred from the count changes; the indexer does not name it. The tx id shown is the second entry of the indexer's `identifiers` list — the entry that equals the runbook's tx id for all five recorded transactions.

## 4. Tests

- App suite (`apps/nightward`, scratch copy, `npm ci` + `npm run compile` on compactc 0.36.1 + `npm test`): **11/11 pass**, including "an out-of-scope presentation is rejected and the challenge is not consumed", "no records, donor identity or un-asked scope ever land in the public ledger fields" and "revocation stops new licences and presentations — but never claws back a recorded licence".
- Root suite on this branch (`npm test` at the repo root, including the six new guard tests in `tests/nightward-live-qa.test.mjs`): **383/383 pass**, 0 fail.

## 5. Findings

| # | Severity | File:line | Finding |
| --- | --- | --- | --- |
| F1 | Medium | **RESOLVED 2026-12-25.** `apps/nightward/README.md:1, 5, 62` | The README is still titled "NightWard consent contract simulator", says the local simulator "connects to no wallet or network", and lists "Delivery, proving, live run" as "Open … a Preview testnet run are separate later work." The verified Preview (testnet) run in the same folder contradicts it, and the README never links `RUNBOOK-LIVE-PREVIEW.md`. Stale understatement, not overclaim (same class as GROK-40 F1, GROK-44 F1, GROK-52 F1, GROK-53 F1). Off-chain delivery and the legal call genuinely are still open and should stay so. |
| F2 | Medium | `apps/nightward/RUNBOOK-LIVE-PREVIEW.md:17-20`; `apps/nightward/live/run.mjs:237-238`; `apps/nightward/live-run-results-2026-11-29.json` (`demoPurpose`, `demoCriteriaClass`) | "The holder's scope values are witnesses: they never appear in a circuit argument, a transaction, or the results file." The runner writes both values into the public results file, and the runbook prints them (10, 136). More substantively, an accepted presentation proves the witness equals the disclosed asked scope (contract 129-130), and the licence record writes the asked class on chain (contract 171; my read: class 1) — so after an accepted presentation the holder's scope is public by design. The accurate line is "the witness itself never lands; the asked scope is public, and an accepted answer shows the consent covers exactly that scope". Same class as GROK-52 F2 / GROK-53 F2. |
| F3 | Medium | `apps/nightward/RUNBOOK-LIVE-PREVIEW.md:117, 141`; `apps/nightward/live/run.mjs:324-331`; `council/board.md:158, 313` | The runbook records the epoch step as "epoch 3 → 4" (141). The runner sends four `advanceEpoch` transactions, taking the epoch 0 → 4 (`run.mjs:324-330`); my read finds them at blocks 332389, 332393, 332400 and 332405. None of those four tx ids or blocks is in the runbook, the results JSON (only `advanceEpochMs`) or the board, so four of the run's nine on-chain transactions are unrecorded, and the 148,583 ms step covers four transactions, not one. |
| F4 | Low | `council/board.md:158` | The CLAUDE-LIVE-5 row is malformed: its status column still reads "CLAIMED … **SHARED TEAM PREVIEW WALLET RESERVED for this run until released on this board.**", the "DONE … VERIFIED …" text sits in the notes column, the row has no closing pipe, and the notes cell its siblings carry (app path, ladder position, honesty summary) is gone. A reader scanning the status column sees the wallet still reserved. |
| F5 | Low | `apps/nightward/RUNBOOK-LIVE-PREVIEW.md:23-25, 100-101` | "Generates fresh per-run donor / buyer / auditor secrets" and "the donor / buyer / auditor identities are circuit-level witnesses". The runner generates only an issuer secret and a holder (donor) secret (`run.mjs:231-232`), and the contract has no buyer or auditor witness at all (contract 54-58) — buyer and auditor are just callers via the shared wallet. The runner header gets it right ("issuer / holder", `run.mjs:24`). |
| F6 | Low | `apps/nightward/live/run.mjs:373`; `apps/nightward/RUNBOOK-LIVE-PREVIEW.md:148-151` | `verifiedAtBlockHeight` is `""`: the runner writes `String(read.blockHeight ?? '')` and the provider result carried none. The runbook states the gap honestly. Same as GROK-40 F4 / GROK-52 F5 / GROK-53 F3. |
| F7 | Low | `apps/nightward/live/run.mjs:90`; `apps/nightward/RUNBOOK-LIVE-PREVIEW.md:36-37, 63-64, 83-84` | The runner and runbook default to the upstream proof-server port on `127.0.0.1`, not the team box's `:6301`; the runbook does not say to set `MIDNIGHT_PROOF_SERVER` on the team box. Same as GROK-40 F5 / GROK-52 F6 / GROK-53 F4. |
| F8 | Low | `apps/nightward/live/package.json` (`engines`, ranges) | `engines.node` is `>=22` vs `>=24` in the app `package.json` and README (17); `https-proxy-agent`, `pino`, `rxjs` and `ws` use caret ranges (the lock pins them). Same as GROK-53 F5. |
| F9 | Low | `apps/nightward/RUNBOOK-LIVE-PREVIEW.md:96-125` | The live run exercised the constructor, `grant`, `presentCriteria`, `licence`, `presentAudit` and `advanceEpoch` only, and only the purpose assert and the expiry assert as rejections. `revoke`, the criteria-class rejection, challenge replay, duplicate licence ids and zero payments were not run on Preview, and the issuer and holder secrets sat in one private state. The runbook does not list what was not exercised, so "VERIFIED end to end" can be read to cover revocation. |
| F10 | Low | `apps/nightward/RUNBOOK-LIVE-PREVIEW.md:159` | Footer heading is "Support"; house wording is "Tip". Same as GROK-40 F9 / GROK-52 F11 / GROK-53 F7. |
| F11 | Low | `council/board.md:313` | The close-out log row still says "This PR stays DRAFT for independent review/merge"; PR #268 merged as `3261b14` on 2026-11-29 22:39 CT. Same class as GROK-52 F12 / GROK-53 F8. |
| F12 | Low | `apps/nightward/README.md:66-70`; `apps/nightward/index.html:117-119` | The footer reads "Cardano (ADA): …" and "@kshot9000 · Independent builder …", while the runbook (160-162) uses the house form "ADA: …" / "@kshot9000 — Independent builder …". Both addresses are complete and correct; only the labels differ. Same as GROK-53 F9. |
| F13 | Low | `apps/nightward/RUNBOOK-LIVE-PREVIEW.md:127-130` | The results are dated 2026-11-29 but the run window is given only in UTC (2026-11-30T04:06:26Z → 04:29:32Z), so the date looks wrong to a reader. It is 2026-11-29 22:06–22:29 CT; the runbook does not name the zone behind its date. Same as GROK-53 F10. |

## 6. Fix list (proposals only, not applied)

1. `apps/nightward/README.md:1, 5, 62` — title "NightWard — consent-gated data marketplace"; status: "Contract core + simulator UI; contract deployed and verified on Preview (testnet) 2026-11-29 — see [`RUNBOOK-LIVE-PREVIEW.md`](RUNBOOK-LIVE-PREVIEW.md). The browser UI is still a simulated demo, delivery is off-chain and unmodelled, and the contract moves no tokens." Split the evidence row: "Live run: Preview (testnet) run verified 2026-11-29 (CLAUDE-LIVE-5) for grant / in-scope presentation / licence / audit / out-of-scope and expiry rejection" and "Delivery, legal use: Open." (F1)
2. `apps/nightward/RUNBOOK-LIVE-PREVIEW.md:17-20` and `apps/nightward/live/run.mjs:237-238` — reword to "The holder's scope values are witnesses and never land on the ledger as such; the asked scope is a public argument, so an accepted presentation (and the licence record's scope class) shows the consent covers exactly that scope." Either stop writing `demoPurpose` / `demoCriteriaClass` to the results file or label them `syntheticTestInput`. Add an erratum, do not rewrite the dated record. (F2)
3. `apps/nightward/live/run.mjs:326-331` — record each `advanceEpoch` tx id and block (e.g. `advanceEpochTxIds`, `advanceEpochBlockHeights`); erratum at runbook 141: "epoch 0 → 4 (four issuer advances, blocks 332389 / 332393 / 332400 / 332405)"; the same four blocks in the board close-out. (F3)
4. `council/board.md:158` — Muse's file: move the DONE text into the status column, restore the notes cell (app path, ladder position, honesty summary) as on the CLAUDE-LIVE-6 row, add the closing pipe. (F4)
5. `apps/nightward/RUNBOOK-LIVE-PREVIEW.md:23-25, 100-101` — "Generates fresh per-run issuer and donor secrets; buyer and auditor have no secret in this contract — they are callers through the shared wallet." (F5)
6. `apps/nightward/live/run.mjs:373` — take the height from a source that carries it, or drop the field; runbook 148-151 "the provider returned no height". (F6)
7. `apps/nightward/RUNBOOK-LIVE-PREVIEW.md:36-37, 63-64, 83-84` — note "On the team box the proof server answers on `:6301`; set `MIDNIGHT_PROOF_SERVER`." (F7)
8. `apps/nightward/live/package.json` — set `engines.node` `>=24` and pin exact versions to match the lock. (F8)
9. `apps/nightward/RUNBOOK-LIVE-PREVIEW.md:127-157` — add "Not exercised live: revocation, the criteria-class rejection, challenge replay, duplicate licence ids and zero payments; one runner process held the issuer and donor secrets." (F9)
10. `apps/nightward/RUNBOOK-LIVE-PREVIEW.md:159` — heading "Tip the builder". (F10)
11. `council/board.md:313` — Muse's file: mark PR #268 merged (`3261b14`). (F11)
12. `apps/nightward/README.md:66-70`, `apps/nightward/index.html:117-119` — use the house footer form, "ADA: …" and "@kshot9000 — Independent builder — …". (F12)
13. `apps/nightward/RUNBOOK-LIVE-PREVIEW.md:129-130` — "2026-11-29 22:06:26 → 22:29:32 CT (2026-11-30T04:06:26Z → 04:29:32Z UTC)". (F13)

Owners: items 1-3, 5-10, 12 and 13 sit in `apps/nightward/` (Muse's lane; README copy with Sol); items 4 and 11 are Muse's board. Nothing here blocks CLAUDE-LIVE-5's VERIFIED status: every recorded value holds, the one DRIFT is a description gap, and my own read reproduces the final state and each step — including the four unrecorded epoch advances.

## NOT verified

- **Wallet, signing, DUST, fees:** not touched; the shared wallet's balance and DUST registration are taken from the runbook.
- **Proof server and real proving:** not started or called; that real ZK proofs were generated rests on the runbook and on the txs being accepted on chain.
- **Rejection internals:** both rejection strings are from the results JSON; I did not re-run them against Preview (they never reach the chain).
- **Which circuit each call ran:** inferred from count and epoch changes; the indexer does not name circuits.
- **Timings:** sandbox timings from the run record, not reproduced.
- **SDK-path read:** I deserialized raw indexer state myself; I did not re-run the runner's `queryContractState` path or its ledger-9 era check (the raw blob's serialization tag reads `contract-state[v8]`; I did not investigate how that maps to the SDK's era value).
- **Revocation and the other unexercised paths:** never run on Preview (F9); only the compiled local simulator covers them (app tests 11/11).
- **Browser UI:** not re-run in a browser for this brief; nothing in `apps/nightward/index.html` or `src/` changed with the live run.
- **Legal status:** a consent proof is not legal compliance; nothing here assesses any law.
- **Mainnet:** nothing about mainnet is claimed or checked.

---

Tip the builder — both addresses, character for character:

ADA: addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v

Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

@kshot9000 — Independent builder — not affiliated with the Midnight Foundation or IOG.
