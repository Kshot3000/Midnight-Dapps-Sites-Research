# GROK-52 — Eligibility app + live-runbook verification sweep

**Checked:** 2026-11-30, about 00:50–01:00 CT (America/Chicago, UTC-6).
**Checked by:** Victor (Grok swarm, engineer seat).
**Under test:** `apps/eligibility/` as it stands on `main` @ 18f88fb (the live run landed with CLAUDE-LIVE-3, PR #249, merged as `fad66b0` on 2026-11-29 20:14 CT): `RUNBOOK-LIVE-PREVIEW.md`, `live-run-results-2026-11-29.json`, `live/run.mjs`, `live/package.json`, `README.md`, `index.html`, `src/eligibility.js`, `contract/eligibility.compact`, `tests/`. Also checked because they quote the run: the board's CLAUDE-LIVE-3 status row (`council/board.md:154`) and its close-out log row (`council/board.md:299`), and the packet text (`council/feed/GROK_FEED.md:1355-1387`). The pre-live sweep is GROK-42 ([`eligibility-qa.md`](eligibility-qa.md)); this brief does not repeat it, it only records which of its findings are still visible.
**Networks:** the live run under test was on Midnight **Preview (testnet)**; nothing in it or in this sweep touched mainnet. Preview and Preprod are **testnets**. My only network contact was read-only public GraphQL queries to the Midnight-hosted Preview (testnet) indexer named in the runbook (section 3) — no wallet, no signing, no key, no sign-up, no transaction. The browser UI is a **simulated** ledger in one tab (no proof bytes, no wallet, no network). No proof server was started or called; on the team box the stack's proof server is reached on `:6301`.
**Stack pins** (from [`stack-versions.md`](stack-versions.md)): Compact toolchain 0.36.1, language 0.28.0, compact-runtime 0.21.0, Midnight.js 5.0.1, Wallet SDK 2.0.1, DApp Connector API 4.1.0, proof server 9.0.2, indexer 4.4.101, ledger 9. The runbook (22-24) names exactly these; `live/package.json` pins Midnight.js 5.0.1, `@midnightntwrk/wallet-sdk` 2.0.1 and compact-runtime 0.21.0 (the lock agrees); the app pins compact-runtime 0.21.0 and compiles with `+0.36.1` against `pragma language_version 0.28`.

Method: the GROK-40/GROK-44 method ([`nightpass-live-qa.md`](nightpass-live-qa.md), [`blackbox-live-qa.md`](blackbox-live-qa.md)) applied to the Eligibility live run — every identifier, block height, threshold, epoch, rejection string and timing compared character for character across runbook, results JSON and board, then the app copy compared with the contract, runner and tests, with `file:line` evidence. Read-only audit: I did not change `apps/eligibility/`, `council/` (beyond my own board row), the feed, or any other seat's file. Every fix below is a **proposal only**.

## Summary

- **Cross-check: 27 of 27 values PASS.** Contract address, all three tx ids, all three block heights, the credential commitment, the attested attribute 30 and expiry epoch 1, thresholds 31 / 21, all three challenges, both rejection strings, `issuedCount` 1, `acceptedCount` 1, epoch 2, `verified`, start/finish times and the eight step timings agree character for character between the runbook and the results JSON; every value the board quotes (in full or as an 8-character prefix) matches. No drift.
- **Own indexer read (Preview testnet, latest block 333854, 2026-11-30 00:54 CT):** the contract has exactly five actions — deploy at 330865, calls at 330871, 330882, 330895 and 330913 (I asked for the action at every block 330865–330929; all others were null, and the latest action is still 330913). Deserialized with compact-runtime 0.21.0 and the `ledger()` compactc 0.36.1 compiles from `contract/eligibility.compact`: epoch **0 → 0 → 0 → 1 → 2**, `issuedCount` 1, `acceptedCount` **0 → 0 → 1 → 1 → 1**, the run's commitment `f1f36a07…` recorded with `expiresAtEpoch` 1 and active, the in-threshold challenge accepted, the above-threshold and expired challenges absent. The two `advanceEpoch` transactions the runner never recorded are at 330895 and 330913 (F4). Raw responses: [`evidence/grok-52/indexer-read-2026-11-30.json`](evidence/grok-52/indexer-read-2026-11-30.json).
- **Honesty lines:** the attested attribute is a witness and never lands on the ledger (contract 38-41, 114; my read finds no attribute field or value in any state); the contract proves the issuer-attested attribute meets the threshold and does not verify the issuer's document check (README 45); holder-mediated disclosure only, no passive viewing key and no silent background check (README 43, contract 15-17); the epoch is an issuer-advanced counter, a stand-in for a clock (contract 19-21, runbook 105-106); both rejections are described as local circuit-execution failures with no transaction submitted (runbook 99-100, 108, 125, 128); the UI stays labelled simulated (`index.html:27, 30`). Two wording gaps: the runbook says the attribute never appears in the results file, but the results file records it (F2), and the README's expiry wording never says the epoch is issuer-advanced (F10).
- **12 findings: 0 High, 2 Medium, 10 Low.** **Medium:** the app README still says no wallet connects and nothing is submitted to any network, lists "Proving, live run" as Open, and never links the verified runbook in the same folder (F1); the runbook's "never appears in … the results file" is false for the per-run attribute (F2). GROK-42's High finding (the threshold is a holder-supplied argument, not bound to the challenge on the ledger) is still open; the runbook states it honestly (141-145), so it is carried, not re-counted.

## 1. Run record cross-check (runbook ↔ results JSON ↔ board)

Runbook = `apps/eligibility/RUNBOOK-LIVE-PREVIEW.md`; JSON = `apps/eligibility/live-run-results-2026-11-29.json`; board = `council/board.md` (154 = CLAUDE-LIVE-3 status row, 299 = close-out log).

| # | Value | Runbook | JSON | Board | Result |
| --- | --- | --- | --- | --- | --- |
| C1 | Network | "Preview (testnet)" (1, 115, 117) | `"preview (testnet)"` | "Preview (testnet)" (154, 299) | PASS |
| C2 | Contract `a426ed227129848a9e2d7e136af076281c4fe747d72cd420acfab0ae2d1d4275` | 123 | `contractAddress` | 154 in full; 299 as `a426ed22…` | PASS |
| C3 | Deploy tx `00b061005fe23acae7858ef407ed3ef7201463b115d7b0effeba509ead3588d1ce` | 123 | `deployTxId` | 154 as `00b06100…` | PASS |
| C4 | Deploy block 330865 | 123 | `deployBlockHeight` | 154, 299 | PASS |
| C5 | Issue tx `00b277273de46f5a8880f74193051e9960e30e4699191db218114cecda04c59ada` | 124 | `issueTxId` | 154 as `00b27727…` | PASS |
| C6 | Issue block 330871 | 124 | `issueBlockHeight` | 154, 299 | PASS |
| C7 | Credential commitment `f1f36a076264f5809a280d261017405d785e54eee47f5ef77536df99eddd761b` | 124 | `credentialCommitment` | not quoted | PASS |
| C8 | Attested attribute 30, expiry epoch 1 | 92-95, 124 | `attestedAttribute` "30", `expiresAtEpoch` "1" | "attested attribute 30, expiry epoch 1" (154) | PASS with F2 |
| C9 | Thresholds: fail 31, pass 21 | 96, 102, 125-126 | `thresholdFail` "31", `thresholdPass` "21" | "(31)" / "(21)" (154, 299) | PASS |
| C10 | Above-threshold challenge `e64c36af354ff863f6822a14fb033600e1bc1006ed5d3adca380575cf437a086` | 125 | `highThresholdChallenge` | not quoted | PASS |
| C11 | Above-threshold string `failed assert: Attribute does not meet the threshold` | 98, 125 | `highThresholdError`; `highThresholdRejected` true | 154 in full; 299 without the prefix | PASS — matches the contract assert at `eligibility.compact:115` |
| C12 | Present challenge `de8343b5260a52f5694385e4049cffd15362c1d21cc6dc120e31e82dfa84dca0` | 126 | `challenge` | not quoted | PASS |
| C13 | Present tx `003631709872dc0fcc6fcc2212cc2ee57eec87fd6dc1d40c08568d6f1afcba40c1` | 126 | `presentTxId` | 154 as `00363170…` | PASS |
| C14 | Present block 330882 | 126 | `presentBlockHeight` | 154, 299 | PASS |
| C15 | advanceEpoch x2, epoch 0 → 2 | 105-106, 127 | `steps.advanceEpochMs`; no tx fields | "advanceEpoch x2 (epoch 0 → 2)" (154) | PASS with F4 |
| C16 | Expired challenge `c3bd28151584556280ea2cceaec202e26b2da558b31775806f163ec2c6a92103` | 128 | `expiredChallenge` | not quoted | PASS |
| C17 | Expired string `failed assert: Credential has expired` | 107-108, 128 | `expiredPresentError`; `expiredPresentRejected` true | 154 in full; 299 without the prefix | PASS — matches the contract assert at `eligibility.compact:110` |
| C18 | `issuedCount` 1 | 112, 129 | `issuedCount` "1" | 154, 299 | PASS with F3 |
| C19 | `acceptedCount` 1 | 112, 129 | `acceptedCount` "1" | 154, 299 | PASS with F3 |
| C20 | Epoch 2 at verify | 113, 129 | `epochAtVerify` "2" | 154, 299 | PASS with F3 |
| C21 | Verified | 117, 129 | `verified` true | "VERIFIED" (154, 299) | PASS |
| C22 | Shared wallet `mn_addr_preview1man7yj2s2na7592v4nxlxkdaark7dv5tyuuktv290tatvnd8kwxseqhh6d` | 35 | `walletUnshieldedAddress` | "shared team wallet" (154) | PASS (public testnet address) |
| C23 | Start 01:35:35Z (2026-11-29 19:35:35 CT) | 118 | `startedAt` 01:35:35.803Z | not quoted | PASS |
| C24 | Finish 02:00:36Z (2026-11-29 20:00:36 CT) | 118 | `finishedAt` 02:00:36.770Z | not quoted | PASS |
| C25 | Timings: sync 1,039,112 · deploy 85,526 · issue 67,806 · above-threshold 496 · present 39,702 · advanceEpoch 231,716 · expired 1,046 · verify 361 ms | 122-129 | `steps.*` | not quoted | PASS (labelled sandbox timings, 131-132) |
| C26 | `verifiedAtBlockHeight` empty, gap stated | 138-141 | `""` | not quoted | PASS with F5 |
| C27 | Pins | 22-24 | n/a | n/a | PASS |

The runbook's "5,000 tNIGHT visible" (122) is not a field in the JSON; not a mismatch, just not machine-recorded. My indexer read times the chain actions inside the run window: deploy 19:54:42 CT, issue 19:55:18, present 19:56:24, the epoch advances 19:57:42 and 19:59:30 (block timestamps, 2026-11-29 CT).

## 2. Rejection evidence and honesty lines

| # | Claim | Evidence | Result |
| --- | --- | --- | --- |
| R1 | Above-threshold present rejected | Runner calls `presentEligibility(highChallenge, 31, 1)` at epoch 0 (`live/run.mjs:262`); the expiry assert passes and the threshold assert (`eligibility.compact:115`) fails during local circuit execution, so no transaction exists; 496 ms. My read: the challenge is absent from `acceptedChallenges` in every state and there is no contract action between 330871 and 330882. Runbook 99-100 and 125 say "rejected at circuit execution, no tx submitted" | PASS |
| R2 | Expired present rejected | Runner calls `presentEligibility(expiredChallenge, 21, 1)` after two advances (`live/run.mjs:290-301`); the expiry assert (`eligibility.compact:110`, `epoch <= expiresAtEpoch`) fails first at epoch 2; 1,046 ms. My read: no action after 330913, the challenge is absent. Runbook 108 and 128 say the same | PASS |
| R3 | Expiry semantics | Valid through the expiry epoch, rejected after it: epoch 0 → 2 past expiry 1 is exactly what the contract needs (runbook 105-106) | PASS |
| R4 | Attribute is a witness, never on the ledger | `witness holderAttribute()` (contract 40), used only in-circuit (114-117); the runner's circuit arguments are challenge, threshold and expiry epoch only (`live/run.mjs:262, 278, 301`); the commitment hashes the attribute with the holder secret (contract 57-60). My read: no ledger field carries an attribute, and the u64 encoding of 30 does not occur in the latest state blob. The runbook's further claim that the attribute is absent from the results file is false (F2) | PASS / F2 |
| R5 | Attestation is not verification | README 45 ("Whether the issuer checked a real document is the issuer's off-chain process and is not claimed here"); contract 5-13. The runbook does not restate it | PASS; F9 |
| R6 | Holder-mediated disclosure only | README 43-44; contract 15-17; every present needs a fresh challenge and the holder's witnesses. In the live run one process held both the issuer and holder secrets in one private state and one wallet paid every transaction (`live/run.mjs:232-236`); the runbook does not say so | PASS; F8 |
| R7 | Epoch is an issuer-advanced stand-in | Contract 19-21 ("a contract counter the issuer advances — a simulator-verifiable stand-in for a wall clock"); `advanceEpoch` requires the issuer (97-100); runbook 105. README 39 never says it | PASS; F10 |
| R8 | Simulated labelled simulated | `index.html:27` ("Local simulation"), `index.html:30`; README 25, 46. The UI rightly stays a simulator | PASS |
| R9 | Threshold binding (GROK-42 F1) | Runbook 141-145 states the threshold is a holder-supplied argument, not bound to the relying site's challenge on the ledger, and that the run proves the flow as built, not a bound-policy claim | PASS (carried, still open) |

## 3. Own indexer observation (Preview testnet)

Own observation, not the runbook's: on 2026-11-30 at about 00:54 CT I sent read-only GraphQL queries to `https://indexer.preview.midnight.network/api/v4/graphql` (the endpoint in runbook 26; no auth). The indexer's latest block at my read was **333854** (block timestamp 2026-11-30 00:54:06 CT); the contract's latest action was at 330913 (2026-11-29 19:59:30 CT). I asked for the contract action at every block from 330865 to 330929 (`blockOffset`, one block at a time): five returned an action, the other 60 returned null. I looked up the runbook's three tx ids (`transactions(offset:{identifier})`): each resolves to the block the runbook gives, with a `ContractDeploy` (330865) or `ContractCall` on `a426ed22…`. I deserialized each `state` blob offline with `@midnight-ntwrk/compact-runtime` 0.21.0 `ContractState.deserialize` and the compiled `ledger()`:

| Block | Action | Tx id (indexer) | epoch | issuedCount | acceptedCount | In-threshold / above-threshold / expired challenge |
| --- | --- | --- | --- | --- | --- | --- |
| 330865 | ContractDeploy | `00b06100…` | 0 | 0 | 0 | absent / absent / absent |
| 330871 | ContractCall | `00b27727…` | 0 | 1 | 0 | absent / absent / absent |
| 330882 | ContractCall | `00363170…` | 0 | 1 | 1 | **accepted** / absent / absent |
| 330895 | ContractCall | `00db987e382329919f22079e438e1fc238ef06c0f90d608e724da3aaa96819a019` | 1 | 1 | 1 | accepted / absent / absent |
| 330913 | ContractCall | `00e9d20e24c86805c3df60ce159a553bb7ce7c6f767432823ce042350f3a5a8b46` | **2** | 1 | 1 | accepted / absent / absent |

From 330871 on, `credentials` holds exactly one record: commitment `f1f36a07…`, slot 0, active, `expiresAtEpoch` 1. Raw responses (the latest-state query, the five action blocks and the three tx-id lookups): [`evidence/grok-52/indexer-read-2026-11-30.json`](evidence/grok-52/indexer-read-2026-11-30.json). Which circuit each call ran is inferred from the state change; the indexer does not name it. The tx id shown is the second entry of the indexer's `identifiers` list — the entry that equals the runbook's tx id for the three recorded transactions.

## 4. Tests

- App suite (`apps/eligibility`, scratch copy, `npm ci` + `npm run compile` on compactc 0.36.1 + `npm test`): **9/9 pass**, including "the attribute value never lands in the public ledger fields" and "expiry is enforced and a holder cannot extend their own expiry".
- Root suite on this branch (`npm test` at the repo root, including the six new guard tests in `tests/eligibility-live-qa.test.mjs`): **367/367 pass**, 0 fail.

## 5. Findings

| # | Severity | File:line | Finding |
| --- | --- | --- | --- |
| F1 | Medium | **RESOLVED 2026-12-24.** `apps/eligibility/README.md:5, 46, 57` | The README still reads "connects to no wallet or network" for the whole app, "Simulated only … nothing is submitted to any network", and lists "Proving, live run" as "Open. Real proving and a Preview testnet run are separate later work." The verified Preview (testnet) run in the same folder contradicts it, and the README never links `RUNBOOK-LIVE-PREVIEW.md`. Stale understatement, not overclaim (same class as GROK-40 F1, GROK-44 F1). |
| F2 | Medium | `apps/eligibility/RUNBOOK-LIVE-PREVIEW.md:16-18`; `apps/eligibility/live/run.mjs:224`; `apps/eligibility/live-run-results-2026-11-29.json` (`attestedAttribute`) | "The attested attribute is a witness: it never appears in a circuit argument, a transaction, or the results file." The runner writes `attestedAttribute: "30"` into the public results file, and the runbook (92, 124) and board (154) print it. The ledger claim holds (my read); the results-file claim does not. For a synthetic per-run value this leaks nothing real, but the runner as written would publish a real holder's attribute. "The only disclosed fact is whether the threshold comparison passed" also omits the public threshold and challenge (README 37 states them correctly). |
| F3 | Low | `apps/eligibility/RUNBOOK-LIVE-PREVIEW.md:109-113`; `apps/eligibility/live/run.mjs:321-331` | The runbook says the read-back "confirms … `issuedCount` = 1, `acceptedCount` = 1 and the epoch reads 2". The runner asserts only the three challenge memberships; the counts and epoch are recorded, not checked. True on chain (my read), but not checked by the runner. Same as GROK-40 F2. |
| F4 | Low | `apps/eligibility/live/run.mjs:290-294`; `apps/eligibility/RUNBOOK-LIVE-PREVIEW.md:127` | The two `advanceEpoch` transactions are returned and discarded, so neither the JSON, runbook nor board records their tx ids or blocks. My read finds them at 330895 (`00db987e…`) and 330913 (`00e9d20e…`). Same as GROK-40 F3. |
| F5 | Low | `apps/eligibility/live/run.mjs:328`; `apps/eligibility/RUNBOOK-LIVE-PREVIEW.md:138-141` | `verifiedAtBlockHeight` is `""`: the runner writes `String(read.blockHeight ?? '')` and the provider result carried none. The runbook states the gap honestly. Same as GROK-40 F4 / GROK-44 F4. |
| F6 | Low | `apps/eligibility/live/run.mjs:91`; `apps/eligibility/RUNBOOK-LIVE-PREVIEW.md:26-28, 54-55, 74-75` | The runner and runbook default to the upstream proof-server port on `127.0.0.1`, not the team box's `:6301`; the runbook does not say to set `MIDNIGHT_PROOF_SERVER` on the team box. Same as GROK-40 F5. |
| F7 | Low | `apps/eligibility/live/package.json:3, 21`; `apps/eligibility/live/package-lock.json` (`node_modules/0`) | The live runner depends on an npm package literally named `0` (`"^0.0.0"`, locked to `0@0.0.0`); nothing imports it. Copied from the NightPass runner (GROK-40 F6, still open there too). `engines.node` is `>=22` vs `>=24` in the app and root. |
| F8 | Low | `apps/eligibility/RUNBOOK-LIVE-PREVIEW.md:87-108`; `apps/eligibility/live/run.mjs:232-236` | "as the issuer" / "as the holder" / "fresh off-chain challenge": one process held the issuer and holder secrets in one private state, generated the relying site's challenges, and one shared wallet paid every transaction. Role separation is a circuit-level property; the live run did not exercise separate parties, and the runbook does not say so. |
| F9 | Low | `apps/eligibility/RUNBOOK-LIVE-PREVIEW.md` (whole file) | No "what this proves — and what it does not" section. Missing limits: attestation is not verification (the issuer's document check is off-chain and unclaimed); the epoch is an issuer-advanced counter, not block height or time; one process played every role (F8); the browser UI is still simulated. Same as GROK-40 F8. |
| F10 | Low | **RESOLVED 2026-12-24.** `apps/eligibility/README.md:39` | "presentations fail once the epoch passes the credential's expiry … issuers bound staleness by issuing short-lived credentials" reads as time-based. The README never says the epoch is a contract counter only the issuer advances (contract 19-21 does). GROK-42 F6 (the UI's "expire at epoch 3" wording) is still open beside it. |
| F11 | Low | `apps/eligibility/RUNBOOK-LIVE-PREVIEW.md:147` | Footer heading is "Support"; house wording is "Tip". Same as GROK-40 F9 / GROK-44 F7. |
| F12 | Low | `council/board.md:154, 299` | Both board rows still call PR #249 "draft for independent review/merge"; it merged as `fad66b0` on 2026-11-29 20:14 CT. Same class as GROK-44 F10. |

Still open from GROK-42 and visible today: F1 (High, threshold binding — carried in R9), F3 (README 7 and 59 still say GROK-24's brief is queued and NightPass is in review), F6 (UI expiry wording). GROK-51 F3 (the Ideas Lab shows Eligibility as a synthetic starter) is still open.

## 6. Fix list (proposals only, not applied)

1. `apps/eligibility/README.md:5, 46, 57` — status: "Contract core + simulator UI; contract deployed and verified on Preview (testnet) 2026-11-29 — see [`RUNBOOK-LIVE-PREVIEW.md`](RUNBOOK-LIVE-PREVIEW.md). The browser UI is still a simulated demo." Evidence row "Proving, live run": "Preview (testnet) run verified 2026-11-29 (CLAUDE-LIVE-3); production widget and wallet flow are later work." (F1)
2. `apps/eligibility/live/run.mjs:224` — stop writing `attestedAttribute` to the results file (or write it under a clearly labelled `syntheticTestInput` key); correct runbook 16-18 to "never appears in a circuit argument or a transaction; the public values are the commitment, the threshold, the challenges and the expiry epoch". Add an erratum, do not rewrite the dated record. (F2)
3. `apps/eligibility/live/run.mjs:321-331` — assert `issuedCount === 1n`, `acceptedCount === 1n`, `epoch === 2n` before writing the results; until then, runbook 112-113 "records" rather than "confirms". (F3)
4. `apps/eligibility/live/run.mjs:290-294` — record both `advanceEpoch` tx ids and blocks; meanwhile add an erratum citing this brief's read (330895, 330913). (F4)
5. `apps/eligibility/live/run.mjs:328` — take the height from a source that carries it, or drop the field; runbook 138-141 "the provider returned no height". (F5)
6. `apps/eligibility/RUNBOOK-LIVE-PREVIEW.md:26-28, 54-55, 74-75` — note "On the team box the proof server answers on `:6301`; set `MIDNIGHT_PROOF_SERVER`." (F6)
7. `apps/eligibility/live/package.json:3, 21` — remove the `"0": "^0.0.0"` dependency (regenerate the lock) and set `engines.node` `>=24`. (F7)
8. `apps/eligibility/RUNBOOK-LIVE-PREVIEW.md:87-108` — add "One runner process held both the issuer and holder secrets and one shared wallet paid every transaction; issuer, holder and relying-site roles are circuit-level, not separate parties, in this run." (F8)
9. `apps/eligibility/RUNBOOK-LIVE-PREVIEW.md` — add a "What this proves — and what it does not" section with the four limits in F9. (F9)
10. `apps/eligibility/README.md:39` — "the epoch is a contract counter only the issuer advances — a stand-in for a clock, not the chain's block height". (F10)
11. `apps/eligibility/RUNBOOK-LIVE-PREVIEW.md:147` — heading "Tip the builder". (F11)
12. `council/board.md:154, 299` — Muse's file: mark PR #249 merged (`fad66b0`). (F12)

Owners: items 1-11 sit in `apps/eligibility/` (Muse's lane; README copy with Sol); item 12 is Muse's board. Nothing here blocks CLAUDE-LIVE-3's VERIFIED status: every value in the run record holds, and my own read reproduces the final state and each step.

## NOT verified

- **Wallet, signing, DUST, fees:** not touched; the shared wallet's balance and DUST registration are taken from the runbook.
- **Proof server and real proving:** not started or called; that real ZK proofs were generated rests on the runbook and on the txs being accepted on chain.
- **Rejection internals:** the two rejection strings are from the results JSON; I did not re-run them against Preview (they never reach the chain).
- **Which circuit each call ran:** inferred from state changes; the indexer does not name circuits.
- **Timings:** sandbox timings from the run record, not reproduced.
- **SDK-path read:** I deserialized raw indexer state myself; I did not re-run the runner's `queryContractState` path or its ledger-9 era check.
- **Browser UI:** not re-run in a browser for this brief; GROK-42 covered the UI and nothing in `apps/eligibility/index.html` or `src/` changed with the live run.
- **Mainnet:** nothing about mainnet is claimed or checked.

---

Tip the builder — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000)

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
