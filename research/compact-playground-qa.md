# GROK-49 — Compact Playground app docs and copy-accuracy sweep

**Checked:** 2026-11-29, about 21:45–22:30 CT (America/Chicago, UTC-6).
**Checked by:** Victor (Grok swarm, engineer seat).
**Under test:** `apps/compact-playground/` as it stands on `main` @ 7d8064b: `README.md`, `catalogue.json`, `snippets/*.compact` (51 files), `src/catalogue.mjs`, `src/browser-data.mjs`, `index.html`, `playground-ui.js`, `tools/build-catalogue.mjs`, `tools/build-browser-data.mjs`, `tools/compile-all.mjs`, `package.json`, `tests/catalogue.test.mjs`, `tests/ui.test.mjs`, `tests/playground.browser.mjs`, and the root guard `tests/compact-playground.test.mjs`. Source of truth: the 54 HERMES-6 pattern cards in `research/compact-patterns/`. Also checked, because they describe the app publicly: backlog row #9 (`ideas/backlog.md:17`), the Ideas page entry (`apps/idea-lab/projects.mjs:155-162`, hosted `/ideas/compact-playground/`) and the hub card (`sites/hub/index.html:331-342`, hosted hub). HERMES-6 supplied the cards and HERMES-12 re-verifies card drift; neither swept the app's own docs or page copy. This is the first sweep of the app.
**Networks:** no live Preview run exists for this app, and none is claimed anywhere in it: there is no runbook or results file, and the README says the slice "names neither [testnet nor simulated] because it does neither" (README 47-49). The compile gate is a local toolchain check (compactc 0.36.1, language 0.28.0, `--skip-zk`), not a testnet result and not an audit. My only network contact was plain HTTP GETs to the hosted GitHub Pages site (section 3). I ran no wallet and no proof server (the team's proof-server checks use `:6301`; nothing here called one). Preview and Preprod are **testnets**; nothing here touches mainnet.
**Compared against:** `catalogue.json`, the snippets directory, the compile gate run locally, the app tests and my own probes. Pins from the verified ledger 9 pin sheet ([`stack-versions.md`](stack-versions.md)): Compact 0.36.1 (language 0.28.0, Compact runtime 0.21.0), Midnight.js 5.0.1, Wallet SDK 2.0.1, DApp Connector 4.1.0, proof server 9.0.2, indexer 4.4.101, ledger 9. The app names only compactc 0.36.1 and language 0.28.0 (README 25; `index.html:33`; `playground-ui.js:57`; `catalogue.json` `toolchain`), and it uses no runtime, Midnight.js, wallet, connector, proof server or indexer. Both match.

Method: the GROK-10 / GROK-14 / GROK-26 / GROK-48 method ([`blackbox-qa.md`](blackbox-qa.md), [`eligibility-qa.md`](eligibility-qa.md), [`silent-gavel-qa.md`](silent-gavel-qa.md)): every claim checked against the code or file it rests on, with `file:line` evidence. This is a read-only audit: I did not change `apps/compact-playground/`, `research/compact-patterns/`, `apps/idea-lab/`, `scripts/`, `sites/` or `ideas/`. Every fix below is a **proposal only**.

## Summary

- **8 findings: 0 High, 3 Medium, 5 Low.** No count, pin, footer, Tip-wording or personal-information defect. The README and `index.html` footers carry both addresses byte-exact, @kshot9000 and the independence line.
- **The counts agree everywhere (54 / 51 / 3).** 54 cards in `research/compact-patterns/` (55 files minus `README.md`) = `catalogue.json` `cardCount` 54 = 54 entries; `snippetCount` 51 = 51 entries with `hasSnippet` = 51 files in `snippets/` (same slugs, no extras) = 51/51 in the compile gate; the 3 entries without a snippet are exactly D4, D5, D9, each with a "reference-only" status. Regenerating the catalogue and the browser snapshot from the cards produces no diff.
- **The honesty boundary is held on the app surfaces.** Snippets are called "pattern cores trimmed to compile standalone … not deployed contracts, not audited production code" (README 38-42), "not deployed and not audited" (`index.html:33`) and "not a deployed or audited contract" (`playground-ui.js:57`). The page says "Read-only browser — nothing is compiled or proven here" and "No wallet, no network, no chain" (`index.html:35, 37`); the UI imports a static snapshot and has no fetch (`playground-ui.js:4-6, 10`). Nothing calls a snippet production-ready, and nothing calls the compile gate an audit.
- **Medium (F1):** the page's category filter offers only A–D (`playground-ui.js:82`; `index.html:47`), so the 9 E cards and 4 GAP cards (13 of 54) cannot be reached through it.
- **Medium (F2, F3):** the hosted hub card still says "Idea · Examples pending" and promises features the app does not have (changing circuit outputs, a local proof server, testnet submission). The hosted Ideas page calls the snippets "runnable examples" and gives a next step that is already done.
- **Low:** backlog row #9 still says "Idea" (F4); a stale "Slice 1 (this PR) … UI is a later slice" in the README and the core module (F5); 12 different category labels for 6 groups shown verbatim (F6); "tested" means byte-match plus compile gate, with no behaviour test (F7); the built page is not published on Pages and no public surface links to it (F8).

## 1. Library surface vs the code

| # | Claim (where) | Code / data | Tests | Result |
| --- | --- | --- | --- | --- |
| S1 | Catalogue indexes all 54 HERMES-6 wave-1 cards (README 13-14) | `catalogue.json` `cardCount` 54, 54 entries; 54 card files in `research/compact-patterns/` (A9, B9, C14, D9, E9, GAP 4) | `catalogue.test.mjs:16`; root `compact-playground.test.mjs:17` | PASS |
| S2 | Generated by `tools/build-catalogue.mjs`; cards are the single source of truth; tests fail on drift (README 16-17) | P1: rebuild gives no diff; CI rebuilds and runs `git diff --exit-code` (`.github/workflows/compact-playground.yml:37-38`) | `catalogue.test.mjs:16, 23` | PASS |
| S3 | Snippets extracted byte-for-byte from each card's first `compact` block (README 18-20; `index.html:33`) | `snippetPath` per entry | `catalogue.test.mjs:23` (byte match) | PASS |
| S4 | 51 of 54 cards carry a snippet; 3 reference-only cards D4, D5, D9 carry none (README 20-22; `index.html:39`) | `snippetCount` 51; entries without `hasSnippet` = D4, D5, D9; their statuses start "reference-only"; 51 files in `snippets/`, set-equal to catalogued slugs | `catalogue.test.mjs:38, 52`; browser test `playground.browser.mjs:76` | PASS |
| S5 | Compile gate re-runs every snippet through compactc 0.36.1 (language 0.28.0) with `--skip-zk`, re-checking the cards' compile claims (README 24-26) | `compile-all.mjs:26-47, 51-70`; all 51 snippet entries have `cardClaimsCompileGate` true, the 3 reference-only entries false | P3: 51/51 compiled locally; CI step `compact-playground.yml:40` | PASS |
| S6 | Every snippet pins language 0.28; catalogue pins compactc 0.36.1 (README 25) | `catalogue.json` `toolchain` | `catalogue.test.mjs:44` | PASS |
| S7 | Browser page: search and category filter over all 54 patterns, invariant, features and full source read-only (README 27-30) | list shows all 54 (`playground-ui.js:12, 78`); filter offers A–D only (`playground-ui.js:82-86`) | browser test `:58, :66` | PASS (notes: F1) |
| S8 | Page data is a generated snapshot of the same catalogue + snippets, drift-checked in CI (README 30-32; `playground-ui.js:2-3`) | P1: rebuild of `src/browser-data.mjs` gives no diff; CI `compact-playground.yml:41-42` | `ui.test.mjs:49` | PASS |
| S9 | Renders with `textContent` only; nothing is compiled or proven in the browser (README 33-34; `playground-ui.js:4-8`) | `el()` and `showDetail` use `textContent` only (`playground-ui.js:25-61`); no `fetch`, no `innerHTML` | `ui.test.mjs:33` | PASS |
| S10 | Lookup/search core: pure data, no network, wallet or proofs (`src/catalogue.mjs:1-7`) | `catalogue.mjs:14-40` read local files only | `catalogue.test.mjs:58` | PASS (notes: F5) |
| S11 | GAP / invented cards stay labelled that way (README 43-45; `index.html:39`) | the 4 GAP entries carry "invented …" statuses, shown in the detail meta (`playground-ui.js:52`) | — | PASS (notes: F6) |
| S12 | "A tested library" / "tested Compact pattern snippets" (README 3; `index.html:7`) | tests are byte-match, catalogue integrity and compile gate; no snippet is executed | — | PASS (notes: F7) |

## 2. Honesty labels, live status, pins, footers

| # | Check (where) | Result |
| --- | --- | --- |
| L1 | Snippets are pattern cores, not deployed, not audited, not production code (README 38-42; `index.html:33`; `playground-ui.js:57`) | PASS |
| L2 | No surface calls a snippet production-ready or a security guarantee; the compile gate is never called an audit (P5 grep over README, page, UI, core, tools) | PASS |
| L3 | Read-only page: nothing compiled or proven, no wallet, no network, nothing uploaded (`index.html:7, 35-37`; README 33-34, 46-47) | PASS |
| L4 | Live status: no live Preview run exists and none is claimed; no runbook or results file in the app; README 47-49 names neither testnet nor simulated because the slice does neither | PASS |
| L5 | Simulated labelled simulated, Preview labelled testnet: the app names neither; the hub card names "testnet" correctly as testnet but for a feature the app lacks (F2) | PASS (notes: F2) |
| L6 | Public surfaces' status: hub card, Ideas page, backlog row (`sites/hub/index.html:333-342`; `projects.mjs:159-161`; `ideas/backlog.md:17`) | FAIL (F2, F3, F4) |
| L7 | Pins: compactc 0.36.1 / language 0.28.0 (README 25; `index.html:33`; `playground-ui.js:57`; `catalogue.json`) | PASS |
| L8 | Footers: README 61-70, `index.html:84-91`: both addresses byte-exact, @kshot9000, independence line; footers say "Support", no donation wording | PASS |

## 3. My probes (own observation, not committed)

- **P1 — drift:** `node tools/build-catalogue.mjs` then `node tools/build-browser-data.mjs`; `git status` shows no change to `catalogue.json`, `snippets/` or `src/browser-data.mjs`.
- **P2 — category reach:** `byCategory` over the catalogue gives A 9, B 9, C 14, D 9, E 9, G 4 (= 54). The page's filter loop offers only A, B, C, D (`playground-ui.js:82`), so E and GAP entries show only under "All categories" or by search (F1).
- **P3 — compile gate:** `npm run compile:all` with compactc 0.36.1 from the local compact version store → `compile gate: 51/51 snippets compiled (compactc 0.36.1, --skip-zk)`, about 24 s.
- **P4 — hosted pages (HTTP GET only):** hub `/` 200 and still shows "Learning tool concept · Examples pending"; `/ideas/compact-playground/` 200 and still shows "runnable examples." and the "Use HERMES-6's review-approved cards as the first playground inputs" next step; `/apps/compact-playground/` and `/compact-playground/` 404 (F8).
- **P5 — wording grep:** "production", "audit", "secure", "mainnet", "testnet", "simulat", "preview", the old proof-server port and "donat" over README, page, UI, core and tools: only the honest negations quoted in L1 and the README 47-48 labelling line. No snippet file mentions production-readiness or mainnet.

## 4. Tests

- `apps/compact-playground`: `npm test` → **11 tests, 11 pass, 0 fail** (node v24.22.1); `npm run compile:all` → **51/51 snippets compiled** (compactc 0.36.1, `--skip-zk`); `npm install` + `npm run test:browser` (Playwright, Chromium) → **3 tests, 3 pass, 0 fail**.
- CI: `.github/workflows/compact-playground.yml` rebuilds the catalogue and the browser snapshot with drift checks, runs the compile gate, `npm test` and the browser test (workflow read, not touched). It runs on changes under `apps/compact-playground/` or `research/compact-patterns/` only, so this docs-only PR does not trigger it.
- Root `npm test` with the claim commit only → **343 tests, 343 pass**; with this brief, its index rows and `tests/compact-playground-qa.test.mjs` → **349 tests, 349 pass, 0 fail**.

## 5. Findings

| # | Severity | Where | Finding |
| --- | --- | --- | --- |
| F1 | Medium | RESOLVED 2026-12-26 by CLAUDE-PLAY-3; originally `apps/compact-playground/playground-ui.js:82-86`; `apps/compact-playground/index.html:47` | The category filter offers only A, B, C, D, and the intro lists only "A foundational · B privacy · C tokens · D cryptography". The 9 E (composite) cards and 4 GAP (invented) cards, 13 of 54, cannot be reached through the filter (P2). The README's "category filter over all 54 patterns" (README 28-29) is only true for "All categories". |
| F2 | Medium | RESOLVED 2026-12-23 by HUB-REBUILD-1 (the hub entry describes the 54 patterns and 51 compiled snippets and links the hosted page); originally `sites/hub/index.html:333-342` (live on the hosted hub) | The hub card still says "Idea" and "Learning tool concept · Examples pending", but 51 compile-gated snippets and a browser page exist. Its privacy-design rows promise "Change a circuit output and see what it reveals", "Run private-input examples with a local proof server" and "Walk through fee setup for examples that submit to testnet". The built app is read-only, with no proof server, no wallet and no network. The status is understated and the features are overstated. |
| F3 | Medium | `apps/idea-lab/projects.mjs:159-161` (rendered on the hosted `/ideas/compact-playground/` page) | Summary "Turn compiled Compact patterns into runnable examples": the snippets are compile-gated only and nothing runs them. "Next: Use HERMES-6's review-approved cards as the first playground inputs" is done. "Show … compile status, private witnesses and disclosed values for each example" is not what the page shows: it gives one generic compile note, not per-snippet witnesses or disclosures. The link goes to the outline, not the app. |
| F4 | Low | `ideas/backlog.md:17` | Row #9 still says "Idea"; the snippet library and read-only browser page are built and merged. |
| F5 | Low | RESOLVED 2026-12-26 by CLAUDE-PLAY-3; originally `apps/compact-playground/README.md:8-9`; `apps/compact-playground/src/catalogue.mjs:6-7` | "Slice 1 (this PR, CLAUDE-PLAY-1) … The browser playground UI is a later slice (CLAUDE-PLAY-2)" is stale: README 27-34 documents the merged slice-2 page. |
| F6 | Low | `apps/compact-playground/catalogue.json` `category` (from the cards); shown by `playground-ui.js:52` | 12 different category strings for 6 groups ("A" vs "A (foundational)", "E" vs "E (composite)", "D" vs "D (crypto primitives)", "G (invented gap 1)" vs "GAP (invented, outline gap list item 2)") appear verbatim in the detail line. They are faithful to the cards, but they read as inconsistent. |
| F7 | Low | RESOLVED 2026-12-26 by CLAUDE-PLAY-3; originally `apps/compact-playground/README.md:3`; `apps/compact-playground/index.html:7` | "A tested library" / "tested Compact pattern snippets": the tests prove byte-match with the cards and standalone compilation, not behaviour. No snippet is executed, and GAP-1 / GAP-4 statuses say "no runtime test in wave 1". "Compile-gated" is the exact word. |
| F8 | Low | RESOLVED 2026-12-23 by HUB-REBUILD-1 (the page is published at `/tools/compact-playground/` and linked from the hub and its Ideas page); originally `apps/compact-playground/index.html` (not published); `sites/hub/index.html:331-342`; `apps/idea-lab/projects.mjs:160` | The built browser page is not on the hosted site (P4: 404), and neither the hub card nor the Ideas page links to the app. Readers of the public pages only find the "Idea" copy. |

## 6. Fix list (proposals only, not applied)

1. **File:** `apps/compact-playground/playground-ui.js:82`: derive the filter letters from the data (`[...new Set(entries.map((e) => e.id.match(/^[A-Z]+/)[0]))]`) or list `["A", "B", "C", "D", "E", "GAP"]`, and update `index.html:47` to "A foundational · B privacy · C tokens · D cryptography · E composite · GAP invented". (F1)
2. **File:** `sites/hub/index.html:333-342`: status "Built"; honesty line "Read-only snippet library · 51 compile-gated pattern cores · no wallet, no network"; replace the three privacy-design rows with what the page does (read each pattern's invariant, language features and source; reference-only cards marked). (F2)
3. **File:** `apps/idea-lab/projects.mjs:159-161`: summary "Read compile-gated Compact pattern cores from the HERMES-6 cards."; next "Per-snippet witness and disclosure notes are separate work."; link to the app README. (F3)
4. **File:** `ideas/backlog.md:17`: status "Built (snippet library + read-only browser page; compile-gated, not deployed)". (F4)
5. **File:** `apps/compact-playground/README.md:8-9` and `src/catalogue.mjs:6-7`: "Slice 1 (CLAUDE-PLAY-1) is the snippet library core; slice 2 (CLAUDE-PLAY-2) is the read-only browser page below." (F5)
6. **File:** `apps/compact-playground/tools/build-catalogue.mjs` (or the cards, in the HERMES lane): normalise categories to six labels ("A (foundational)", "B (privacy)", "C (tokens)", "D (crypto primitives)", "E (composite)", "GAP (invented)"), keeping the card wording in `status`. (F6)
7. **File:** `apps/compact-playground/README.md:3` and `index.html:7`: "tested" → "compile-gated". (F7)
8. **File:** the Pages build (hub workflow, owner's call; not touched here) plus `sites/hub/index.html` and `projects.mjs:160`: publish the read-only page and link it. (F8)

Owners: items 1, 5 and 7 sit in `apps/compact-playground/` (Muse's CLAUDE lane, follow-up packet needed). Item 6 sits in the build tool or the HERMES-6 cards. Item 2 is the hub, item 3 the Ideas lane, item 4 `ideas/`, and item 8 needs a workflow change that only the workflow owner may make.

## NOT verified

- **Wallet, proof server, testnet:** I ran no wallet, proof generation or proof server (`:6301`). No snippet was deployed to Preview (testnet) or anywhere else. The compile gate used `--skip-zk`, so no proving keys were built and no circuit was proven.
- **Snippet behaviour and settlement:** I did not execute any snippet or check that a pattern core is correct, private or safe once composed. The token, escrow and settlement cards (C, E8, GAP-2, GAP-4) were compile-checked only, and nothing about token settlement was tested.
- **Card correctness:** the card analyses and their privacy notes are HERMES-6's (re-verified by HERMES-12); I checked the app against the cards, not the cards against the language.
- **Hosted copy:** I fetched the hub and `/ideas/compact-playground/` pages and grepped the lines cited; I did not render them in a browser.
- **Legal surface:** licensing or legal fitness of code copied out of the playground is out of scope.

---

Tip the builder — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000)

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
