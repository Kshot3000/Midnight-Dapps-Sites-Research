# GROK-46 — Privacy Score Directory app docs and copy-accuracy sweep

**Checked:** 2026-11-29, about 18:50–19:30 CT (America/Chicago, UTC-6).
**Checked by:** Victor (Grok swarm, engineer seat).
**Under test:** `apps/privacy-score/` as it stands on `main` @ 879b01b: `README.md`, `index.html`, `directory-ui.js`, `src/score.mjs`, `src/directory.mjs`, `package.json`, `tests/score.test.mjs`, `tests/ui.test.mjs` and `tests/directory.browser.mjs` (backlog idea #8 — scoring core + repo-only dataset CLAUDE-SCORE-1 and web page CLAUDE-SCORE-2). Each of the seven entries was read against the README it names as evidence. Also checked, because they describe the app publicly: the hub card (`sites/hub/index.html:314-330`), the Ideas page entry (`apps/idea-lab/projects.mjs:138-155`; `scripts/build-idea-pages.mjs:19`) and backlog row #8 (`ideas/backlog.md:16`).
**Networks:** nothing in this sweep touched a chain, wallet, indexer or proof server (the stack's proof server is reached on `:6301` in this repo; nothing here calls it). The app itself has no contract, no simulator and no network code: it is a hand-written dataset plus a scoring function and a static page. No live Preview (testnet) run exists for it and none is claimed. Preview and Preprod are **testnets**; entries name them only as "Preview testnet".
**Compared against:** the scorer and dataset source, the evidence READMEs, the app tests and my own read-only probes (section 3). Pins from the verified ledger 9 pin sheet ([`stack-versions.md`](stack-versions.md)): Compact 0.36.1 (language 0.28.0, Compact runtime 0.21.0), Midnight.js 5.0.1, Wallet SDK 2.0.1, DApp Connector 4.1.0, proof server 9.0.2, indexer 4.4.101, ledger 9. The only pin any app surface names is proof server 9.0.2 (the Android prover entry, `src/directory.mjs:106`), which matches.

Method: the GROK-10 / GROK-14 / GROK-26 / GROK-45 method ([`blackbox-qa.md`](blackbox-qa.md), [`eligibility-qa.md`](eligibility-qa.md), [`dapp-auditor-qa.md`](dapp-auditor-qa.md)): every claim and label checked against the code it rests on, with `file:line` evidence. This is a read-only audit: I did not change `apps/privacy-score/`, the evidence READMEs, `sites/`, `scripts/`, `apps/idea-lab/` or `ideas/`. Every fix below is a **proposal only**.

**Packet wording, noted rather than assumed.** The packet asks what signals the score is computed from "(disclosed fields, witness use, network calls)". In the code the score reads none of them: `scoreEntry` (`src/score.mjs:71-93`) counts the items in an entry's hand-written `shares` and `collectsOffChain` arrays. The signals are editorial declarations, self-assessed from each app's README. So "simulated labelled simulated" has nothing of its own to apply to; it applies to how entries describe simulator-stage apps (F4).

## Summary

- **11 findings: 1 High, 4 Medium, 6 Low.** No footer, pin, Tip-wording or personal-information defect. Both footers are byte-exact with @kshot9000 and the independence line.
- **A score is never sold as a verified privacy property.** "Deliberately crude … not to pretend a single number is an audit" (README 46-47; `index.html:68`), "Self-assessed from each app's README — not a third-party audit" (`index.html:7, 36`), "Nothing here is a third-party audit" (README 58-60) and the per-card evidence line (`directory-ui.js:60`). A score is an editorial summary of declared signals. PASS (notes: no surface says in so many words that an A is not evidence an app is private or safe; fix 2).
- **High (F1):** README 48-51 says Proof Station's caveat (the database URI Docker retains in its local container config) "is scored, not hidden". It is not scored: the entry has no `shares` and no `collectsOffChain` items (`src/directory.mjs:78-81`), so Proof Station scores 100 / A, tied with the two local-only tools, and the caveat is only summary text. The page (`index.html:78`) has already swapped that example for the Android prover; the README has not. A scoring tool misstating its own scoring is the worst way for it to be wrong.
- **Medium (F2):** README 3-4 ("rated by what data they actually collect, share and prove") and backlog row #8 ("actually collect and prove") describe a measurement. The code reads no app code and no evidence file content; the tests check only that each evidence file exists (`tests/score.test.mjs:64-71`). The page's wording ("self-assessed", "the entry's own declarations", `index.html:36, 48`) is the honest one.
- **Medium (F3):** NightAttest's entry states "The issuer's eligibility check happens off-chain" (`src/directory.mjs:61`) but declares no `collectsOffChain` item (68), so the stated caveat costs nothing: 90 / A instead of 75 / B (P2).
- **Medium (F4):** every card heads its ZK list "Proves without revealing" (`directory-ui.js:49`; `index.html:34`), including NightPass and Silent Gavel, which are local simulators whose READMEs say they generate no proofs. **Medium (F5):** the hub card still says "Idea" / "Scoring rubric pending" for a built page with a published rubric.
- **Catalogue entries:** all seven entries are this repository's own apps; none is a sample or placeholder, and the only synthetic entry is the test fixture, labelled "Synthetic scoring fixture." (`tests/score.test.mjs:17`). No external dApp is endorsed or condemned (`index.html:40`). Each entry's summary matches its evidence README except where the findings say otherwise.
- **Live status:** honest. The directory itself makes no live or chain claim ("No wallet, no network, no chain", `index.html:38`), and the browser test enforces no off-origin requests (`tests/directory.browser.mjs`). NightAttest's "verified live run on Preview (testnet) on 2026-11-28" matches `apps/nightattest/README.md:49-56`.

## 1. Scoring surface vs the code

| # | Claim (where) | Code | Tests | Result |
| --- | --- | --- | --- | --- |
| S1 | Rubric: start 100, −15 per off-chain item, −10 sensitive share, −5 other share, 0 for proves / keeps-private, floor 0, A ≥ 90 / B ≥ 75 / C ≥ 60 / D ≥ 40 / F < 40 (README 32-44; `index.html:70-76`) | constants `src/score.mjs:33-35`; `gradeFor` 63-69; `scoreEntry` 71-93 | `score.test.mjs:25-55` | PASS |
| S2 | "rated by what data they actually collect, share and prove" (README 3-4) | the score reads only the entry's declared arrays; no code, disclosed field, witness or network call is inspected | — | FAIL (F2) |
| S3 | "the entry names the file its claims were read from, and the tests fail if that file disappears" (README 10-11) | `evidence` field, shape-checked in `validateEntry` 41-61 | `score.test.mjs:64-71` (existence only) | PASS (notes: F2) |
| S4 | "the caveat is scored, not hidden" — Silent Gavel's finalizer and Proof Station's database URI (README 48-51) | Silent Gavel `collectsOffChain` `src/directory.mjs:97` (−15); Proof Station none (81) | — | FAIL (F1; F3 is the same gap for NightAttest) |
| S5 | the same line with the Android prover instead of Proof Station (`index.html:78`) | `src/directory.mjs:97, 110` (−15 each) | — | PASS |
| S6 | "anyone can recompute a score by hand from the entry's own declarations"; findings show where the points went (`index.html:48`) | `scoreEntry` pushes one finding per deduction 75-83 | `score.test.mjs:31-44` | PASS (notes: F8) |
| S7 | Not an audit; self-assessed evidence level on every entry (README 46-47, 58-60; `index.html:7, 36, 68`) | `directory-ui.js:60` prints "Self-assessed from <evidence>" | `ui.test.mjs:114-120` | PASS |
| S8 | Page imports the same modules, runs in the browser, no network requests (README 19-21; `index.html:37-38`) | `directory-ui.js:1-10`; no fetch / XHR / WebSocket | `ui.test.mjs:122-131`; `directory.browser.mjs` | PASS |
| S9 | Sorted best score first, network filter (README 18-19; `index.html:48`) | `scoreDirectory` 95-106 (score desc, then name); filter `directory-ui.js:64-81` | `ui.test.mjs:139-161` | PASS |
| S10 | Entries carry the network the app actually runs on; testnets labelled testnet (README 55-57; `index.html:40`) | `NETWORKS` 25-31; entries `src/directory.mjs:16, 29, 42, 59, 75, 88, 104` | `ui.test.mjs:147-150` (tautological, F11) | PASS (notes: F6, F7) |
| S11 | "Proves without revealing" list on every card (`directory-ui.js:49`; `index.html:34`) | renders `entry.proves` verbatim | — | PASS (notes: F4) |

## 2. Honesty labels, entries, pins, footers

| # | Check (where) | Result |
| --- | --- | --- |
| H1 | A score is not a verified privacy property or safety guarantee: README 46-47, 58-60; `index.html:7, 36, 68`; `directory-ui.js:60` | PASS (notes: fix 2) |
| H2 | Entries trace to their evidence: DUST Planner (`apps/dust-planner/README.md:3-5`), Ideas Lab (`apps/idea-lab/README.md:28`), NightPass (`apps/nightpass/README.md:12-15`), NightAttest (`apps/nightattest/README.md:3, 22, 32-33, 49-56`), Proof Station (`apps/proof-station/README.md:3, 12, 20, 35`), Silent Gavel (`apps/silent-gavel/README.md:3, 23-26`), Android prover (`apps/android-prover/README.md:3-6, 42-59`) | PASS (notes: F1, F3, F6, F7, F9) |
| H3 | Samples labelled as samples: no sample or placeholder entries; test fixture labelled "Synthetic scoring fixture." | PASS |
| H4 | No dApp endorsed or condemned beyond the check; no external dApp rated (`index.html:40`; README 12-13) | PASS |
| H5 | Live status: the directory claims no deployment, Preview (testnet) run or live data | PASS |
| H6 | Simulated / testnet labels: simulator-stage entries say "local simulator" and their summaries say no proofs / no wallet / no network; testnet entries say "Preview testnet" | PASS (notes: F4, F6, F7) |
| H7 | Pins: proof server 9.0.2 named once (`src/directory.mjs:106`); no other version named | PASS |
| H8 | README footer (README 74-80) and page footer (`index.html:85-88`): both addresses byte-exact, @kshot9000, independence line; "Support this work" wording, no forbidden donation wording | PASS |
| H9 | Personal information: none; the hero credits "kshot" only (`index.html:32`) | PASS |
| H10 | Hub card, Ideas page and backlog describe the built directory | FAIL (F5, F10) |

## 3. My probes (own observation, not committed)

Run with `node` against `src/score.mjs` and `src/directory.mjs` on `main` @ 879b01b. Entries cloned in memory; nothing written.

| # | Probe | Output |
| --- | --- | --- |
| P1 | `scoreDirectory(DIRECTORY)` | dust-planner 100 A, idea-lab 100 A, proof-station 100 A, nightattest 90 A, android-prover 85 B, nightpass 85 B, silent-gavel 75 B |
| P2 | Score the two unscored caveats as one `collectsOffChain` item each | proof-station 85 B; nightattest 75 B |
| P3 | DUST Planner entry with an arbitrary `proves` item added | still 100 — `validateEntry` checks shape only, nothing ties an entry's text to its evidence file |
| P4 | NightPass's three public-by-design `shares` merged into one item | 95 A (from 85 B) — the score depends on how finely an entry splits its items (F8) |

## 4. Tests

- `apps/privacy-score`: `npm test` → **13 tests, 13 pass, 0 fail** (node v24.22.1); `npm ci` then `npm run test:browser` (Playwright 1.62.1, Chromium) → **3 tests, 3 pass, 0 fail**.
- Root `npm test` with the claim commit only → **327 tests, 327 pass**; with this brief and `tests/privacy-score-qa.test.mjs` → **332 tests, 332 pass, 0 fail**.
- Note: `.github/workflows/privacy-score.yml` runs only on changes under `apps/privacy-score/**`, so CI on this docs-only PR does not re-run the app tests. The app counts above are my local runs.

## 5. Findings

| # | Severity | Where | Finding |
| --- | --- | --- | --- |
| F1 | High | RESOLVED 2026-12-25 by SCORE-CAVEAT-1; originally `apps/privacy-score/README.md:48-51`; `apps/privacy-score/src/directory.mjs:77-81` | README says Proof Station's database-URI caveat "is scored, not hidden". The entry declares no `shares` and no `collectsOffChain`, so the caveat costs 0 points and Proof Station scores 100 / A, level with two tools that touch nothing (P1). The page already uses a different, true example (`index.html:78`). |
| F2 | Medium | RESOLVED 2026-12-25 by SCORE-CAVEAT-1; originally `apps/privacy-score/README.md:3-4`; `ideas/backlog.md:16`; `apps/privacy-score/src/score.mjs:71-93`; `apps/privacy-score/tests/score.test.mjs:64-71` | "Rated by what data they actually collect, share and prove" reads as measured. The score is computed only from hand-written declarations; no code, disclosed field, witness or network call is inspected, and the tests check only that each evidence file exists, not that the entry matches it (P3). |
| F3 | Medium | RESOLVED 2026-12-25 by SCORE-CAVEAT-1; originally `apps/privacy-score/src/directory.mjs:61, 68`; `apps/nightattest/README.md:22` | NightAttest's own summary says the issuer's eligibility check happens off-chain, but no `collectsOffChain` item is declared, so a stated caveat is unscored: 90 / A instead of 75 / B (P2). |
| F4 | Medium | RESOLVED 2026-12-25 by SCORE-CAVEAT-1; originally `apps/privacy-score/directory-ui.js:49`; `apps/privacy-score/index.html:34`; `apps/privacy-score/src/directory.mjs:50, 95`; `apps/nightpass/README.md:14`; `apps/silent-gavel/README.md:3` | Every card heads its list "Proves without revealing". For NightPass and Silent Gavel, local simulators that generate no proofs, the heading presents a design target as a present proof property; only the summary text says otherwise. |
| F5 | Medium | RESOLVED 2026-12-23 by HUB-REBUILD-1 (the hub entry says the scores are self-assessed and links the hosted page); originally `sites/hub/index.html:314-330` | The hub card says status "Idea", "Directory concept · Scoring rubric pending", and promises to "link privacy claims to inspectable circuits and verified testnet evidence". The page and rubric are built, entries are README-based, and the card does not link to the app. |
| F6 | Low | RESOLVED 2026-12-25 by SCORE-CAVEAT-1; originally `apps/privacy-score/src/directory.mjs:88-90`; `apps/silent-gavel/RUNBOOK-LIVE-PREVIEW.md`; `apps/silent-gavel/live-run-results-2026-11-29.json` | Silent Gavel is labelled "local simulator" with "no network", matching its evidence README, but a live Preview (testnet) run (CLAUDE-LIVE-2) is now on `main`. An under-claim, not a live-data overclaim; the stale app README is GROK-48's scope. |
| F7 | Low | RESOLVED 2026-12-25 by SCORE-CAVEAT-1; originally `apps/privacy-score/src/directory.mjs:104, 109`; `apps/android-prover/README.md:4-6, 42-44` | The Android prover is filed under "Preview testnet", but its README says the on-phone run has not happened and the verified payload came from a local `undeployed` devnet; the label is the app's target, not a run. Its `keepsPrivate` item is a retention statement, not data kept on the user's side, and appears to exist to satisfy `tests/score.test.mjs:73-77`. |
| F8 | Low | RESOLVED 2026-12-25 by SCORE-CAVEAT-1; originally `apps/privacy-score/README.md:32-44`; `apps/privacy-score/src/directory.mjs:45-49, 62-65` | Deductions are per declared item, and nothing in the rubric says how finely to split items (NightPass lists three public items, NightAttest two). Merging NightPass's three gives 95 / A (P4). |
| F9 | Low | RESOLVED 2026-12-25 by SCORE-CAVEAT-1; originally `apps/privacy-score/src/directory.mjs:95`; `apps/silent-gavel/README.md:26` | Silent Gavel's proves line says "losing amounts are not revealed by the result"; its README adds that an equal losing bid can sometimes be inferred and concurrent participants may infer from their own bids. The caveat is dropped. |
| F10 | Low | PARTLY RESOLVED 2026-12-25 by SCORE-APPS-1 (14 apps rated, README names the rest, backlog row updated; the Ideas page is still open); originally `apps/idea-lab/projects.mjs:138-155`; `scripts/build-idea-pages.mjs:19`; `ideas/backlog.md:16`; `apps/privacy-score/README.md:9` | The Ideas page describes a fictional-listing evidence grade and backlog row #8 still says "Idea". README 9 "rates only the apps in this repository" reads as all of them; 7 of the 17 folders in `apps/` are rated (not BlackBox, Compact Playground, Dapp Auditor, Eligibility, Escrow, NightSage, NightWard, Payroll, ROSCA). The page's "one of this repository's own apps" is accurate. |
| F11 | Low | RESOLVED 2026-12-25 by SCORE-CAVEAT-1; originally `apps/privacy-score/tests/ui.test.mjs:147-150` | The testnet-label guard is tautological: it asserts `/testnet/` only for networks that already include "testnet", so it cannot fail. The `NETWORKS` enum (`src/score.mjs:25-31`) is the real guard. |

## 6. Fix list (proposals only, not applied)

1. **File:** `apps/privacy-score/README.md:48-51`: replace the Proof Station example with the Android prover (as `index.html:78` does), or score the caveat by adding a `collectsOffChain` item to `src/directory.mjs:81`. (F1)
2. **File:** `apps/privacy-score/README.md:3-4`, `apps/privacy-score/index.html:36` and `ideas/backlog.md:16`: "rated by what each app's own README says it shares, proves, keeps private and hands off-chain. A score is an editorial summary of those declarations, not a measurement and not evidence that an app is private or safe." (F2)
3. **File:** `apps/privacy-score/src/directory.mjs:68`: add `collectsOffChain: ["the holder's eligibility evidence — checked by the issuer off-chain before registration"]`. (F3)
4. **File:** `apps/privacy-score/directory-ui.js:49`: head the list "Designed to prove (simulated in this slice)" when `entry.network === "local simulator"`, and "Proves without revealing" otherwise. (F4)
5. **File:** `sites/hub/index.html:314-330`: status "Built", honesty line "Self-assessed from each app's README · not an audit · runs in your browser", drop the "verified testnet evidence" row, and link `apps/privacy-score/`. (F5)
6. **File:** `apps/privacy-score/src/directory.mjs:88-90`: once Silent Gavel's README links its live run, relabel the entry "Preview testnet" and say the browser slice is the simulator, as NightAttest's entry does. (F6)
7. **File:** `apps/privacy-score/src/directory.mjs:104-109`: add "no Preview (testnet) run yet; the verified payload came from a local devnet" to the summary, and replace the `keepsPrivate` item with what actually stays on the phone (the payload when the server is on-phone). (F7)
8. **File:** `apps/privacy-score/README.md:32-44` and `index.html:70-76`: add "One item per distinct piece of data; related fields of the same record count once." (F8)
9. **File:** `apps/privacy-score/src/directory.mjs:95`: append "(an equal losing bid can sometimes be inferred)". (F9)
10. **File:** `apps/idea-lab/projects.mjs:138-155`, `scripts/build-idea-pages.mjs:19`, `ideas/backlog.md:16`, `apps/privacy-score/README.md:9`: describe the built directory; backlog status "Built (CLAUDE-SCORE-1 + CLAUDE-SCORE-2)"; README "rates seven of this repository's apps so far". (F10)
11. **File:** `apps/privacy-score/tests/ui.test.mjs:147-150`: assert that every entry whose evidence README names a Preview run is labelled "Preview testnet", or drop the tautology. (F11)

Owners: items 1–4, 6–9 and 11 sit in `apps/privacy-score/` (this sweep is proposal-only, so a follow-up packet is needed). Items 5 and 10 sit in Sol's hub and Ideas lane, except the README line in item 10.

## NOT verified

- **Wallet, proof server, testnet:** I ran no wallet, proof generation, proof server (`:6301`), indexer or Preview / Preprod (testnet) deployment. The app has none and this sweep added none. I did not re-verify the live runs the entries cite (NightAttest, Silent Gavel); I read their records only.
- **The heuristic's fairness:** the rubric is editorial; I checked that entries match their evidence READMEs and that the arithmetic matches the code, not whether the READMEs themselves are complete about what each app exposes.
- **Hosted copy:** the directory page is not in the Pages build (`scripts/build-idea-pages.mjs` hosts only nightpass and silent-gavel), so no hosted copy exists to compare. I read the hub card from source only.
- **CI app job:** `privacy-score.yml` does not run on this docs-only PR, so the app counts are local only.
- **Accessibility:** nothing beyond the existing browser test.

---

Tip the builder — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000)

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
