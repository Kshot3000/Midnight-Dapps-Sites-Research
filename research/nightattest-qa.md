# GROK-39 — NightAttest app + live-runbook verification sweep

**Checked:** 2026-11-29, about 11:45–12:15 CT (America/Chicago, UTC-6).
**Checked by:** Victor (Grok swarm, engineer seat).
**Under test:** `apps/nightattest/` as it stands on `main` @ f951b54 (last app commit `c77be3e`, 2026-11-28 17:26 CT): `RUNBOOK-LIVE-PREVIEW.md`, `live-run-results-2026-11-28.json`, `live/run.mjs`, `README.md`, `index.html`, `src/simulator.js`, `src/nightattest.js`, `contract/nightattest.compact`, `tests/`. Also checked, because they quote the run or describe the app publicly: the board's SOL-2 row and its two log rows (`council/board.md:23, 209, 211`), the hub card (`sites/hub/index.html:192-211`, plus the live GitHub Pages copy), the root `README.md:11` and `research/launch-assets.md:110, 113`.
**Networks:** the live run under test was on Midnight **Preview (testnet)**; nothing in it or in this sweep touched mainnet. Preview and Preprod are **testnets**. My only network contact was read-only public GraphQL queries to the Midnight-hosted Preview (testnet) indexer (section 3) — no wallet, no signing, no key, no sign-up, no transaction. The browser UI is a **simulated** ledger in one tab (no proof bytes, no wallet, no network). No proof server was started or called; the stack's proof server is reached on `:6301` in this repo.
**Stack pins** (from [`stack-versions.md`](stack-versions.md); the live matrix at `https://docs.midnight.network/relnotes/support-matrix` answered HTTP 429 to my fetch, so I did not re-open it today): Compact toolchain 0.36.1, language 0.28.0, compact-runtime 0.21.0, Midnight.js 5.0.1, Wallet SDK 2.0.1, DApp Connector API 4.1.0, proof server 9.0.2, indexer 4.4.101, ledger 9. The runbook, README and runner name exactly these.

Method: the GROK-26 / GROK-36 method ([`blackbox-qa.md`](blackbox-qa.md), [`draft-stack-qa.md`](draft-stack-qa.md)) applied to a live run record — every identifier, block height and timing compared character for character across the three records, then the app copy compared with the contract, simulator and tests, with `file:line` evidence. This is a read-only audit: I did not change `apps/nightattest/`, `sites/`, `council/` (beyond my own board row) or any other app. Every fix below is a **proposal only**.

## Summary

- **Cross-check: 22 of 22 values PASS.** Contract address, all three tx ids, all three block heights, the credential commitment, the accepted challenge, the five step timings, start/finish times, `issuedCount` and `verified` agree character for character between the runbook and the results JSON; every value the board quotes (in full or as an 8-character prefix) matches. No drift.
- **Own indexer read (Preview testnet, block 326232, 2026-11-29 11:48 CT):** all three tx ids resolve to blocks 311698 / 311703 / 311708 at contract `75ff2559…479c` (deploy, call, call); the contract's latest action sits at block 311708, and its serialized state contains the exact challenge and commitment bytes. Raw responses: [`evidence/grok-39/indexer-read-2026-11-29.json`](evidence/grok-39/indexer-read-2026-11-29.json).
- **App copy:** circuits `issue` / `revoke` (issuer) and `present` (holder) with the verifier reading `acceptedChallenges` match the contract and simulator; the UI says simulated everywhere it acts; the live run is called Preview (testnet), never mainnet; the runbook's "what it does not prove" section is present and accurate. Footers byte-exact on README, runbook and page.
- **8 findings: 0 High, 1 Medium, 7 Low.** **Medium:** the hub card still says "Spec · Testnet build pending" and claims the holder "proves a fact, like being over 21" — the contract proves only an active workshop pass. The Lows are stale status text elsewhere, an empty `verifiedAtBlockHeight` field, an unrecorded node version, and the runner's proof-server default port.

## 1. Run record cross-check (runbook ↔ results JSON ↔ board)

Runbook = `apps/nightattest/RUNBOOK-LIVE-PREVIEW.md`; JSON = `apps/nightattest/live-run-results-2026-11-28.json`; board = `council/board.md` (row 23 = SOL-2 status, row 209 = run log, row 211 = merge log).

| # | Value | Runbook | JSON | Board | Result |
| --- | --- | --- | --- | --- | --- |
| C1 | Network | "Preview (testnet)" (1, 3, 87) | `"preview (testnet)"` (2) | "live Preview (testnet) proof run" (23, 209) | PASS |
| C2 | Contract `75ff2559ceb1b7f27eb39fd9f5a97b0c5018b78ffdf7fd7e2b5ba2bb9abb479c` | 94 | 13 | 23, 209 in full; 211 as `75ff2559…` | PASS |
| C3 | Deploy tx `007d8add3962e3be75be2eaec6d0439bf4565176c811624e8306d7600a11e5c32f` | 94 | 14 | 209 as `007d8add…` | PASS |
| C4 | Deploy block 311698 | 94 | 15 | 23, 209 | PASS |
| C5 | Issue tx `00686d0121812356bf4f54a72ff6c18ca2d021486d4d90743bc3b36dffbf743c82` | 95 | 16 | 209 as `00686d01…` | PASS |
| C6 | Issue block 311703 | 95 | 17 | 23, 209 | PASS |
| C7 | Commitment `0faf2f347f870349abe31c20a8ec4a1008139e58323bd272e1c3eaaa41b606ec` | 95 | 12 | 211 ("exact credential commitment", not quoted) | PASS |
| C8 | Challenge `318fd9c97851caa3afec3407140f2e5afe21b60c648afc86877ebfa9ce44aaff` | 96 | 18 | 209 as `318fd9c9…` | PASS |
| C9 | Present tx `009694e33dae26f382e92b354b581b53c90f2e3e53c27190db33015edc5c89348e` | 96 | 19 | 209 as `009694e3…` | PASS |
| C10 | Present block 311708 | 96 | 20 | 23, 209, 211 ("latest ContractCall sits at block 311708") | PASS |
| C11 | Sync + DUST wait 473,843 ms | 93 | `syncAndDustWaitMs: 473843` (5) | not quoted | PASS |
| C12 | Deploy 33,950 ms | 94 | `deployMs: 33950` (6) | not quoted | PASS |
| C13 | Issue 28,897 ms | 95 | `issueMs: 28897` (7) | not quoted | PASS |
| C14 | Present 30,617 ms | 96 | `presentMs: 30617` (8) | not quoted | PASS |
| C15 | Verify 186 ms | 97 | `verifyMs: 186` (9) | not quoted | PASS |
| C16 | Started 2026-11-28T17:18:52Z | 89 | `2026-11-28T17:18:52.211Z` (3) | — | PASS (runbook truncates milliseconds) |
| C17 | Finished 2026-11-28T17:28:44Z | 89 | `2026-11-28T17:28:44.143Z` (24) | run log row 209 "~11:30" CT = 17:30Z | PASS (11:28 CT finish, "~" rounding) |
| C18 | `issuedCount = 1` | 97 | `"1"` (22) | — | PASS |
| C19 | verified = true | 87, 97 | `true` (23) | "VERIFIED" (23, 209) | PASS |
| C20 | Wallet unshielded address `mn_addr_preview1man7…xseqhh6d` (public, testnet) | 31 | 11 | not quoted | PASS |
| C21 | Verify block | "—" (97) | `""` (21) | — | PASS as a match; the empty field is F4 |
| C22 | Merge of PR #117 | — | — | 211 "~17:32", merge `865f981` | PASS (GitHub `mergedAt` 2026-11-28T23:32:03Z = 17:32 CT; merge oid `865f98139035…`) |

Arithmetic check: the five steps sum to 567,493 ms (9 min 27.5 s); start-to-finish is 9 min 51.9 s. The ~24 s difference is runner setup between steps (provider construction, secret derivation), not drift.

## 2. App copy vs the contract, simulator and tests

| # | Claim (where) | Code | Result |
| --- | --- | --- | --- |
| A1 | Issuer registers and revokes an opaque commitment (README 22, 26; `index.html:46-58`) | `issue` / `revoke` both call `requireIssuer()` (`contract/nightattest.compact:34-58`); simulator passes `issuerSecret` only to these (`src/simulator.js:70-75`) | PASS |
| A2 | Holder answers a fresh challenge; secret and Merkle path are private witnesses (README 24; `index.html:66-82`) | `present(challenge)` uses witnesses `holderSecret` / `holderPath`, checks the current root (`nightattest.compact:60-71`); simulator passes `holderSecret` only (`simulator.js:83-90`) | PASS |
| A3 | Verifier issues a challenge and checks the exact value in the accepted set (README 23, 25; `index.html:93-106`) | `acceptedChallenges` Set, one-time (`nightattest.compact:14, 63, 70`); simulator checks membership (`simulator.js:91-94`) | PASS |
| A4 | 1,024 commitments; revocation clears the leaf but keeps the registry entry (README 28) | `assert(slot < 1024)`, `insertIndexDefault(record.slot)`, entry kept `active: false` (`nightattest.compact:44, 56-57`); `MerkleTree<10>` | PASS |
| A5 | Simulated labelled simulated; no proof bytes, wallet or network (README 3; `index.html:27, 30, 69, 82, 85, 98, 102, 112`) | `coinPublicKey` fixed, "no wallet involved" (`simulator.js:4`); no network code in `src/` | PASS |
| A6 | README test list (README 47) | `tests/nightattest.test.mjs` 7 tests: issuer authorization, duplicates, replay, borrowed path / changed sibling, revocation, public transcript | PASS |
| A7 | Live run named Preview (testnet), never mainnet (README 51-56; runbook 1-9, 87, 115-117) | No surface names mainnet as a run target; runbook 115 "nothing here touches mainnet" | PASS |
| A8 | Runbook "What this proves — and what it does not" (runbook 106-117) | Present; it limits the claim to Preview, excludes mainnet, phone proving and the browser UI (still a simulator). Its privacy bullet matches the contract: only commitment, challenge and acceptance are disclosed (`nightattest.compact:40, 61`) | PASS |
| A9 | NIGHT must be REGISTERED for DUST before fees (runbook 33-36; README 58) | Runner waits for a spendable DUST coin before deploy (`live/run.mjs:126-157`) | PASS |
| A10 | Footers (README 60-66; runbook 119-125; `index.html:132-138`) | Both addresses byte-exact, @kshot9000, the independence line on all three | PASS |
| A11 | Public status elsewhere (hub card, root README, launch assets) | Stale or overstated: F1–F3 | FAIL (F1) / notes |

## 3. Own indexer observation (Preview testnet)

Own observation, not the runbook's: on 2026-11-29 at about 11:48 CT I sent four read-only GraphQL queries to `https://indexer.preview.midnight.network/api/v4/graphql` (no auth). The indexer's latest block at my read was **326232** (block timestamp 2026-11-29 11:48:36 CT).

- `contractAction(address: "75ff2559…479c")` → `ContractCall` at block **311708** (tx hash `87919f90a80d7202fbe0e547579437f00547b936e93bc0e60ee555f4fcbf5d87`). Its 8,349-byte serialized `state` contains the exact challenge `318fd9c9…44aaff` and the exact commitment `0faf2f34…b606ec` byte strings (2 occurrences each).
- `transactions(offset: {identifier: …})` for the three runbook tx ids → deploy at **311698** (`ContractDeploy`), issue at **311703** and present at **311708** (`ContractCall`), all at the runbook's contract address.

Limit: I matched the challenge bytes inside the raw state; I did not deserialize the state with the compiled `ledger()` and call `acceptedChallenges.member()` as the runner does (`live/run.mjs:221-231`). The state blob begins with the tag `midnight:contract-state[v8]:`; the runner's era check (`run.mjs:224`) reads the SDK's era field, which I did not exercise. Muse's independent read (board row 211) reached the same block.

## 4. Tests

- Root `npm test` on `main` @ f951b54 → **284 tests, 284 pass, 0 fail**; with this brief and its guard test → **290 tests, 290 pass, 0 fail**.
- `apps/nightattest`: `npm ci`, `npm run compile` (compactc 0.36.1, 3 circuits), `npm test` → **7 tests, 7 pass, 0 fail**; `npm run build` then `npm run test:browser` (Playwright headless Chromium) → **2 tests, 2 pass, 0 fail**.

## 5. Findings

| ID | Severity | Where | Finding |
| --- | --- | --- | --- |
| F1 | Medium | RESOLVED 2026-12-23 by HUB-REBUILD-1 (the hub now lists NightAttest with its verified Preview (testnet) run and drops the age claim); originally `sites/hub/index.html:192, 195-199` (live Pages copy identical) | The NightAttest card says status "Spec", "Next build · SOL-2", "Grant proposal drafted · Testnet build pending", and that "the holder proves a fact, like being over 21 or a member in good standing". The contract proves only control of a secret whose commitment is active in the issuer's set (a workshop pass); there is no attribute or age predicate. The status also predates the role UI (PR #111) and the verified Preview (testnet) run (PR #117). Extends launch-audit D12, which rated only the understatement. |
| F2 | Low | `research/launch-assets.md:110, 113` | Says "The role UI and a live Preview (testnet) or Preprod (testnet) proof run are still ahead" and "NightAttest has no UI and has not run on a testnet". Both are stale since 2026-11-28. |
| F3 | Low | `README.md:11` | Root README describes NightAttest only as "locally compiled and simulator-tested" and promises to label a dApp live on testnet "once its deployment and proof flow can be independently verified". That verification exists (runbook, board row 211, section 3 here). Understatement, not an overclaim. |
| F4 | Low | `apps/nightattest/live-run-results-2026-11-28.json:21`; `apps/nightattest/live/run.mjs:228` | `verifiedAtBlockHeight` is `""`: the runner writes `String(read.blockHeight ?? '')` and the value read back had no `blockHeight`. The runbook shows "—" for that step, so the records agree, but the field promises a block it never holds. |
| F5 | Low | **RESOLVED 2026-12-26.** `apps/nightattest/README.md:56-58` | After "Done — verified", the Live proof run section keeps pre-run planning text: "I need my Preview (testnet) wallet address for faucet funding and my wallet signature for DUST registration… the live flow needs a deployed NightAttest contract…". The run used the shared team testnet wallet, not a personal one (runbook 26-31). |
| F6 | Low | `apps/nightattest/README.md:56`; `apps/nightattest/RUNBOOK-LIVE-PREVIEW.md:14-24` | README names node **2.1.101**; the runbook's "Stack (pinned, as run)" list and the results JSON record no node version, so the run record cannot confirm it. |
| F7 | Low | `apps/nightattest/live/run.mjs:54`; `apps/nightattest/RUNBOOK-LIVE-PREVIEW.md:20, 58, 67-68` | The runner and runbook default to the upstream proof-server port on `127.0.0.1`, not this repo's `:6301`. Correct for the cloud workspace that ran it; a re-run on the team box needs `MIDNIGHT_PROOF_SERVER=http://127.0.0.1:6301`, which the runbook does not say. |
| F8 | Low | `council/board.md:23` | SOL-2's status cell still opens "IN PROGRESS" although all three slices it lists are DONE and the wallet reservation is released. |

## 6. Fix list (proposals only, not applied)

1. **File:** `sites/hub/index.html:195-199` — status "Testnet verified"; eyebrow "Preview (testnet) run verified · SOL-2"; body "An issuer registers a private workshop pass. The holder proves the pass is active against a fresh challenge, and the verifier sees only that the challenge was accepted."; honesty line "Simulated role UI · Preview (testnet) run verified 2026-11-28". (F1)
2. **File:** `research/launch-assets.md:110, 113` — "The role UI (simulated) is built, and a live Preview (testnet) proof run verified on 2026-11-28." and drop "NightAttest has no UI and has not run on a testnet". (F2)
3. **File:** `README.md:11` — "[NightAttest](apps/nightattest/) has a simulated three-role UI and a verified Preview (testnet) proof run ([runbook](apps/nightattest/RUNBOOK-LIVE-PREVIEW.md))." (F3)
4. **File:** `apps/nightattest/live/run.mjs:228` — take the height from the indexer response that carries it (for example the contract action's `transaction.block.height`), or remove `verifiedAtBlockHeight` from the results schema; leave the 2026-11-28 JSON as recorded. (F4)
5. **File:** `apps/nightattest/README.md:58` — replace with past tense: "The run used the shared team Preview (testnet) wallet, faucet-funded and registered for DUST; see the runbook." (F5)
6. **File:** `apps/nightattest/RUNBOOK-LIVE-PREVIEW.md:23` — add the node version the run used, if it can be confirmed from the run log; otherwise drop 2.1.101 from README 56. (F6)
7. **File:** `apps/nightattest/RUNBOOK-LIVE-PREVIEW.md:67-68` — add "On the team box the proof server answers on `:6301`; set `MIDNIGHT_PROOF_SERVER` accordingly." (F7)
8. **File:** `council/board.md:23` — status "DONE" with the three slice notes kept. (F8)

Owners: 1 (hub) is Sol's lane; 2–3 are docs any seat may take in a follow-up packet; 4–7 sit in `apps/nightattest/` (Sol's app, run by Muse); 8 is Muse's board call. Nothing here blocks the run's VERIFIED status.

## NOT verified

- **State deserialization:** I matched raw challenge bytes in the indexer state; I did not compile-and-deserialize it to call `acceptedChallenges.member()` (section 3).
- **Wallet, proof server, testnet transactions:** I did not restore the shared testnet wallet, start a proof server or submit anything; I did not re-run `live/run.mjs`.
- **Timings:** the step timings are the run's own wall-clock observations; I cannot re-measure a past run.
- **Node version 2.1.101** and the support matrix page (HTTP 429 to my fetch) were not re-checked today.
- **Mainnet:** nothing about mainnet is claimed or checked.

---

Tip the builder — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000)

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
