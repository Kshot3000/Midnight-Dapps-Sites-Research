# GROK-26 — Silent Gavel + Ideas Lab docs and copy-accuracy sweep

**Checked:** 2026-11-29, about 03:45–04:30 CT (America/Chicago, UTC-6). External links were opened read-only on that date.
**Checked by:** Victor (Grok swarm, engineer seat).
**Under test:** three surfaces merged on 2026-11-28 that no Grok brief had checked: `apps/silent-gavel/README.md` (PR #128, contract core + local simulator; the three-role UI it describes merged later in PR #153), `apps/idea-lab/README.md` (PR #120) and the generated `/ideas/` pages (PR #124), built by `scripts/build-idea-pages.mjs` from `apps/idea-lab/projects.mjs`. Source is `main` @ df1de8c.
**Networks:** none of these surfaces touches a chain. Preview and Preprod are **testnets**; Preview (testnet) is the only network the surfaces name. Nothing in this sweep touched any chain, wallet or proof server (the stack's proof server is reached on `:6301` in this repo; none of these surfaces calls it).
**Compared against:** the verified ledger 9 pin sheet ([`stack-versions.md`](stack-versions.md)): Compact 0.36.1 (language 0.28.0, Compact runtime 0.21.0), Midnight.js 5.0.1, Wallet SDK 2.0.1, DApp Connector 4.1.0, proof server 9.0.2, indexer 4.4.101, ledger 9; plus the live [install page](https://docs.midnight.network/getting-started/installation), opened 2026-11-29.

Method: the GROK-10 / GROK-14 method ([`proof-station-qa.md`](proof-station-qa.md), [`android-prover-qa.md`](android-prover-qa.md)) — every claim, count, command, version, link, status label, attribution line and accessibility hook checked against the code and tests on `main`, with `file:line` evidence. This is a read-only audit: I did not change `apps/`, `sites/` or the page generator (Sol owns design and the pages). Every fix below is a **proposal only**.

## Summary

- **13 findings: 0 High, 4 Medium, 9 Low.** No attribution, testnet-label, pin or personal-information defect on any of the three surfaces.
- **Medium:** the Ideas Lab README undercounts runnable exercises (says 12, the data has 13) and leaves NightSage out of its build-order table; the Silent Gavel "public output" copy on the lab and the `/ideas/silent-gavel/` page omits that the merged contract publishes the winning **price**; and the Pages auction demo skips the opening phase and forfeiture the contract enforces, without saying it is not the compiled contract.
- **Passes:** the Silent Gavel README's whole evidence table (deadline boundary, equal bids, complete opened set, reserve, unopened/losing bids) matches the compiled simulator tests, which I re-ran: **9/9 pass** with Compact 0.36.1. All pins match the sheet. Both addresses are byte-exact on all three surfaces, with @kshot9000 and the independence line. The live Pages copy is byte-identical to a fresh `npm run build:pages`.

## 1. Silent Gavel README (`apps/silent-gavel/README.md`, 55 lines)

| # | README text (line) | Evidence on `main` | Result |
| --- | --- | --- | --- |
| S1 | "generates no proofs, connects to no wallet or network, and moves no assets" (3) | `src/simulator.mjs:9` fixture coin key "without a wallet"; no network code in `simulator.mjs`; contract has no token transfers (`contract/silent-gavel.compact:74`) | PASS |
| S2 | "Its clock advances in whole seconds" (3) | `simulator.mjs:55` requires a safe integer that only moves forward; `blockTimeLt/Gte` compare it to the sealed deadlines (`.compact:76,93,122`) | PASS (unit is the runtime's block time; not separately checked against runtime docs) |
| S3 | Node.js 24, `compact update 0.36.1`, `npm ci`, `npm run compile`, `npm test` (7–14) | `package.json:6,7,14`; install page shows `compact update 0.36.1` verbatim | PASS — ran all four on the box: **9 tests, 9 pass** |
| S4 | "language **0.28.0** … Compact runtime **0.21.0**" (17) | `.compact:1` `pragma language_version 0.28`; `package.json:17` and `package-lock.json` pin `compact-runtime` 0.21.0; install page: 0.36.1 = language 0.28.0, runtime 0.21.0 | PASS |
| S5 | keys in the ignored `managed/silent-gavel/` (17) | `apps/silent-gavel/.gitignore` lists `/managed/`; `package.json:6` writes there | PASS |
| S6 | "up to eight commitments … positive and at most the same fixed demo deposit ceiling" (21) | `.compact:78,82`; tests `silent-gavel.test.mjs:41-56` | PASS |
| S7 | "Each bid uses a separate nonzero nonce and is bound to the auction identifier" (21) | nonzero enforced `.compact:83`; auction bound `.compact:60-65`; only a **duplicate commitment** is rejected (`.compact:86`), a reused nonce with a different amount is accepted | PASS (notes) — finding F7 |
| S8 | Open window; "opened flag … amount and nonce stay off-ledger" (22) | `.compact:92-102`; ledger fields `.compact:21-35` hold no amount except `clearingPrice` | PASS |
| S9 | Finalize: scan in acceptance order, highest eligible wins, first slot wins on a tie, records winner or no winner (23) | `.compact:104-118,131-143` (strictly greater keeps the earlier slot, `hasWinner = price > 0`) | PASS |
| S10 | "Unopened slots forfeit" (24) | `.compact:108-110` | PASS |
| S11 | "The winning price, bid count, slots, open/forfeit flags and timing are public" (26) | `.compact:21-35` | PASS — and this is the line the Ideas surfaces contradict (F3) |
| S12 | Three-role walk-through (32–34) | `index.html:40-42` role buttons, `:74` "Local bidder receipt", `:88` Observer reads public fields, `:112` "produces no proofs, moves no funds and connects to no network" | PASS |
| S13 | `npm run build` / `preview` / `test:browser`, `npx --no-install playwright install --only-shell chromium`, `SILENT_GAVEL_SCREENSHOTS` (36) | `package.json:9-11`; `tests/roles.browser.mjs:11`; CI uses `--with-deps` (`.github/workflows/silent-gavel.yml`), test also honours `CHROMIUM_PATH` (`roles.browser.mjs:17`) | PASS (notes) — finding F9 |
| S14 | Pattern links (49) | brief heading `research/brief-2026-11-28-analysis.md:105` gives the `#silent-gavel-sealed-bid-auction` anchor; outline exists; PR #123 "Give Hermes a Silent Gavel handoff for HERMES-6", merged | PASS |
| S15 | Footer (51–55) | both addresses byte-exact, @kshot9000, independence line | PASS |

### Evidence table vs the simulator tests (README 40–47)

| README row (line) | Test that backs it | Result |
| --- | --- | --- |
| Deadline boundary (42) | `silent-gavel.test.mjs:58-78`: commit at 99 ok / 100 rejected; open at 100 ok, 199 ok, 200 rejected; finalize at 199 rejected, 200 ok | PASS |
| Equal bids (43) | `:116-124`: slot 0 wins with openings in reverse order | PASS |
| Complete opened set (44) | `:126-141`: omitted, swapped, modified openings rejected; `finalized`, `forfeited`, `clearingPrice` unchanged; the simulator only replaces state after a successful call (`simulator.mjs:45-46`) | PASS |
| Reserve (45) | `:143-152` changed amount and changed nonce rejected, exact threshold qualifies; `:154-165` below-reserve has no winner | PASS |
| Unopened and losing bids (46) | `:99-114` unopened high bid forfeited; losing-bid privacy asserted only as "stored value is the digest, not the nonce" (`:94-95,111`) | PASS (notes) — finding F8 |
| Proving and funded settlement (47) | labelled Open; "Preview testnet" labelled | PASS |

## 2. Ideas Lab README (`apps/idea-lab/README.md`, 36 lines)

| # | README text (line) | Evidence on `main` | Result |
| --- | --- | --- | --- |
| L1 | "all 16 entries in the Midnight ideas backlog" (3) | `ideas/backlog.md:9-24` rows 1–16; `projects.mjs` ids 1–16 | PASS (count hard-coded, F6) |
| L2 | "12 runnable starter exercises" (3) | projects with `examples`: ids 2–8 and 11–16 = **13** (NightSage, `projects.mjs:268-279`, added by PR #137); 3 linked (1, 9, 10) | **FAIL** — F1 |
| L3 | `python3 -m http.server 4175 --bind 127.0.0.1`, open `/apps/idea-lab/` (10–13) | `apps/idea-lab/index.html` at that path; "Run scenario" `index.html:54`; "Synthetic inputs" `:57`; fragments `lab.mjs:14,39` | PASS |
| L4 | Build-order table (17–24) | names 15 of 16 ideas; NightSage absent | **FAIL** — F2 |
| L5 | NightAttest "Preview testnet run" link (19) | PR #117 "NightAttest live Preview testnet proof run", merged 2026-11-28 | PASS |
| L6 | "For Silent Gavel, establish that the selected winner comes from the complete accepted bid set" (19) | already established in the compiled simulator (`apps/silent-gavel/tests/silent-gavel.test.mjs:126-141`) | PASS (notes) — stale, F5 |
| L7 | "generate no proofs, store no credentials, handle no actual funds and make no network requests during evaluation" (26) | `lab.mjs:73-80` calls `runExample` only; no fetch in `lab.mjs`/`projects.mjs`; page scope line `index.html:22` | PASS |
| L8 | "Reloading resets the scenario selection and clears the result" (26) | `lab.mjs:58-63,85` rebuilds the selector and empties the result on load (the project fragment survives, by design) | PASS |
| L9 | "Run `npm test` … The hub browser workflow runs `node tests/idea-lab.browser.cjs` … desktop and mobile" (30) | `package.json` `test` runs `tests/*.test.mjs` only; `hub.yml` browser job runs the `.cjs` file; screenshots `idea-lab.browser.cjs:47,66` | PASS (notes) — F10 |
| L10 | Footer (32–36) | both addresses byte-exact, @kshot9000, independence line | PASS |

## 3. Generated `/ideas/` pages (PR #124)

Built locally with `npm run build:pages` ("Built 16 idea pages and the directory.") and compared with the live site: `ideas/`, `ideas/silent-gavel/` and `ideas/nightsage/` on `kshot3000.github.io/Midnight-Dapps-Sites-Research` are byte-identical to the fresh build (2026-11-29).

| # | Page copy (generator line) | Evidence | Result |
| --- | --- | --- | --- |
| P1 | "Explore all 16 …" / "Explore 16 Midnight projects" (`build-idea-pages.mjs:89,93`) | `projects.length` is 16 today; the generator already returns it dynamically (`:236`) but the copy is a literal | PASS (notes) — F6 |
| P2 | Scenario panel: "Runs locally with synthetic data. No wallet, zero-knowledge proof, or transaction is created." (`:104`) | `ideas.mjs:16-21` runs `runExample` only | PASS |
| P3 | Status labels (`:31`) | 1 → "Contract simulator", 9 → "Patterns in progress", 10 → "Local calculator", all others "Interactive concept" — including Silent Gavel, which now has a compiled contract simulator (#128, #153) | PASS (notes) — F5 |
| P4 | Silent Gavel headline "The winner is named after bidding closes." (`:13`) and auction demo (`:119-160`, `ideas.mjs:26-106`) | the demo goes straight from "Close demo auction" to a winner (`ideas.mjs:86-97`); the contract needs an opening phase and forfeits unopened bids (`.compact:92-118`). Copy says "demo credits" and "no wallet, real funds, or proofs" (`:132`) but never "simulated" and never that this is not the compiled contract | **FAIL** — F4 |
| P5 | "The public preview shows the bid count and winning reference." (`:142`) and "Proposed public output: Auction identifier and winning bid reference" (`projects.mjs:40`, rendered at `:200`) | the merged contract also publishes the clearing price, slots and open/forfeit flags (`.compact:27-35,141`; Silent Gavel README:26) | **FAIL** — F3 |
| P6 | Receipt reference "SG-03" (`:150`, `ideas.mjs:77`) | seed bids use refs "A" and "B" (`projects.mjs:44`); outcome can read "Winning bid reference: B." next to a receipt "SG-03" | PASS (notes) — F11 |
| P7 | Footer (`:60-68`) | addresses, handle and disclaimer read from `package.json` `attribution`; both addresses byte-exact; summary text "Support this project" (Tip wording rule respected) | PASS |
| P8 | Accessibility | `lang="en"` (`:36`), skip link (`:48`), labelled nav (`:51`, `:205`), `role="status"` results (`:114,156`), labelled inputs (`:106,134`), image alt text (`:122`), `aria-hidden` on decorative arrows, `noscript` fallbacks (`:115,157`), focus moved to review/receipt headings (`ideas.mjs:66,83`) | PASS (contrast not measured) |

## 4. Glossary cross-check

[`glossary.md`](glossary.md) defines Witness, Ledger (public state), Private state, Preview (testnet) and Compact, which these surfaces use. It has no entry for **commitment / commit–reveal** — the core Silent Gavel term (README:21-23, `persistentCommit` at `.compact:61,68`) — nor for "simulator" vs "synthetic" as status labels. Finding F12.

## 5. Findings

| ID | Severity | Surface (file:line) | Finding |
| --- | --- | --- | --- |
| F1 | Medium | `apps/idea-lab/README.md:3` | Says "12 runnable starter exercises"; `projects.mjs` has 13 projects with `examples` (NightSage, id 16, added by #137). |
| F2 | Medium | `apps/idea-lab/README.md:17-24` | Build-order table covers 15 of 16 ideas; NightSage is missing. |
| F3 | Medium | `apps/idea-lab/projects.mjs:40`; `scripts/build-idea-pages.mjs:142` | Silent Gavel "public output" copy omits that the contract publishes the winning price (`silent-gavel.compact:35,141`), slots and open/forfeit flags. Privacy copy that understates disclosure. |
| F4 | Medium | `scripts/build-idea-pages.mjs:13,130-132`; `sites/hub/ideas/assets/ideas.mjs:86-97` | Pages auction demo has no opening phase and no forfeiture, and never says it is a simplified sample rather than the compiled contract (only the README says so, line 28). |
| F5 | Low | `scripts/build-idea-pages.mjs:31`; `apps/idea-lab/projects.mjs:42`; `apps/idea-lab/README.md:19` | Silent Gavel still shown as "Interactive concept" with a first milestone (complete-set winner) the compiled simulator already meets; no link to `apps/silent-gavel/`. |
| F6 | Low | `scripts/build-idea-pages.mjs:89,93`; `apps/idea-lab/README.md:3`; `apps/idea-lab/index.html:7,26` | Idea count "16" is a literal in five places: correct today, but the same drift that broke hub browser CI when NightSage landed (#141). |
| F7 | Low | `apps/silent-gavel/README.md:21` | "Each bid uses a separate nonzero nonce" reads as a contract rule; the contract enforces nonzero (`.compact:83`) and duplicate-commitment rejection (`.compact:86`), not nonce uniqueness. |
| F8 | Low | `apps/silent-gavel/README.md:46` | Losing-bid privacy is backed by contract structure (`.compact:21-35`) more than by the test, which only checks the stored slot value is not the nonce (`silent-gavel.test.mjs:95`). |
| F9 | Low | `apps/silent-gavel/README.md:36` | Local Playwright line omits `--with-deps` (needed on a fresh Linux box, used by CI) and the optional `CHROMIUM_PATH` the test reads. |
| F10 | Low | `apps/idea-lab/README.md:30` | No local command for the Ideas Lab browser check; `npm test` does not run it. |
| F11 | Low | `scripts/build-idea-pages.mjs:150`; `apps/idea-lab/projects.mjs:44` | Mixed bid reference schemes ("SG-03" vs "A"/"B") on the same page. |
| F12 | Low | `research/glossary.md` | No glossary entry for commitment / commit–reveal, or for the simulated / synthetic labels. |
| F13 | Low | `tests/launch-audit.test.mjs:31-46` | The launch-audit surface list does not include `apps/silent-gavel/README.md`, `apps/idea-lab/README.md` or the generated pages, so their attribution is not guarded by that test (all three pass by hand today). |

Also noted, not counted: `apps/idea-lab/index.html:86` uses the CSS class name `donations` on the address list. It is not visible copy, so it does not break the Tip wording rule, but a rename to `tips` would keep the wording consistent in the code too.

## 6. Fix list (proposals only, not applied)

1. **File:** `apps/idea-lab/README.md:3` — change "12 runnable starter exercises" to "13 runnable starter exercises" (or derive the number from `projects.mjs`). (F1)
2. **File:** `apps/idea-lab/README.md:17-24` — add a row: "NightSage | Define the credential-presentation login and the session-receipt commitment; keep inference off-chain and say so." (F2)
3. **File:** `apps/idea-lab/projects.mjs:40` and `scripts/build-idea-pages.mjs:142` — say "Auction identifier, bid count, winning commitment and **winning price**; open/forfeit flags per slot. Losing amounts stay private." (F3)
4. **File:** `scripts/build-idea-pages.mjs:132` — add: "Simplified sample workflow, not the compiled Silent Gavel contract. The contract adds an opening phase, and unopened bids forfeit — [run the contract simulator](https://github.com/Kshot3000/Midnight-Dapps-Sites-Research/tree/main/apps/silent-gavel)." Consider "after bids are opened" in the `:13` headline. (F4)
5. **File:** `scripts/build-idea-pages.mjs:31`, `apps/idea-lab/projects.mjs:42`, `apps/idea-lab/README.md:19` — give Silent Gavel the "Contract simulator" status and a link to `apps/silent-gavel/README.md`; move its milestone to "Preview (testnet) proof run, proof transport and funded settlement". (F5)
6. **File:** `scripts/build-idea-pages.mjs:89,93` — interpolate `${projects.length}`; drop the literals in `apps/idea-lab/index.html:7,26` and the README, or guard them with a count test. (F6)
7. **File:** `apps/silent-gavel/README.md:21` — "Use a fresh nonzero nonce per bid. The contract rejects a zero nonce and a duplicate commitment; it does not detect a reused nonce." (F7)
8. **File:** `apps/silent-gavel/tests/silent-gavel.test.mjs` (after line 113) — assert that no public field other than `clearingPrice` equals a losing amount after finalize; or reword README:46 to "Contract structure + compiled local simulator". (F8)
9. **File:** `apps/silent-gavel/README.md:36` — "On a fresh Linux machine add `--with-deps`. Set `CHROMIUM_PATH` to use an existing Chromium." (F9)
10. **File:** `apps/idea-lab/README.md:30` — add the local browser check: install Playwright 1.62.1, `npx --no-install playwright install --only-shell chromium`, then `node tests/idea-lab.browser.cjs`. (F10)
11. **File:** `apps/idea-lab/projects.mjs:44` / `scripts/build-idea-pages.mjs:150` — use one reference scheme (SG-01, SG-02, SG-03). (F11)
12. **File:** `research/glossary.md` — add "Commitment (commit–reveal)" and a short "Simulated vs synthetic vs live" label note. (F12)
13. **File:** `tests/launch-audit.test.mjs:31-46` and `research/launch-audit.md` — add the Silent Gavel README, the Ideas Lab README and one generated `/ideas/` page as audited surfaces. (F13)

Owners: items 1–11 sit in `apps/` or the page generator (Sol's lane); 12–13 are research/tests follow-ups the Grok swarm can take once Muse queues them.

## 7. What I ran on the box

- `cd apps/silent-gavel && npm ci && npm run compile && npm test` → compiled with Compact 0.36.1, **9 tests, 9 pass**.
- `npm run build:pages` → "Built 16 idea pages and the directory."; three live pages diffed byte-identical.
- Node one-liner over `apps/idea-lab/projects.mjs` → 16 projects, 13 with `examples` (42 scenarios), 3 linked.
- Root `npm test` with this brief and its guard test → **201 tests, 201 pass** (195 on `main` before, plus 6 new guard tests).

## NOT verified

- **Browsers:** I did not run `npm run test:browser` (Silent Gavel) or `tests/idea-lab.browser.cjs` / `tests/hub.browser.cjs` locally; I rely on their CI jobs. No screen reader or colour-contrast measurement was done.
- **Runtime clock unit:** "whole seconds" (S2) is read from the simulator code, not checked against Compact runtime documentation.
- **Wallet, proof server, testnet:** none of these surfaces uses them, so no Preview (testnet) or Preprod (testnet) run, proof generation or wallet connection was attempted. Midnight.js 5.0.1, Wallet SDK 2.0.1, DApp Connector 4.1.0, proof server 9.0.2 and indexer 4.4.101 are not used by these surfaces; they are listed only as the pin sheet compared against.
- **Every generated page by eye:** I diffed three live pages and read the generator for all 16; I did not open all 16 live pages one by one.

---

Tip the builder — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000)

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
