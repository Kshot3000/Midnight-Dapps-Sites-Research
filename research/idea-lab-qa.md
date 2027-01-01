# GROK-51 — Ideas Lab app docs and copy-accuracy sweep

**Checked:** 2026-11-29, about 23:40–23:50 CT (America/Chicago, UTC-6).
**Checked by:** Victor (Grok swarm, engineer seat).
**Under test:** `apps/idea-lab/` as it stands on `main` @ 40d4e8a: `README.md` (44 lines, the build-order table at 17-26), `projects.mjs` (16 projects, 13 with deterministic scenarios), `lab.mjs`, `index.html` and `lab.css`; its tests `tests/idea-lab.test.mjs` and `tests/idea-lab.browser.cjs`. Also checked, because they publish the same `projects.mjs` copy: the hosted Ideas pages built by `scripts/build-idea-pages.mjs` (`/ideas/<slug>/`) and the backlog the lab links to (`ideas/backlog.md`). Earlier briefs touched single rows only (GROK-26 `silent-gavel-ideas-qa.md` on the README; `escrow-qa.md` F6, `privacy-score-qa.md` F10, `rosca-qa.md` F9); this is the first sweep of every row.
**Networks:** no live Preview run exists for this app, and none is claimed: the lab is a browser workbench with no contract, no runbook and no results file in `apps/idea-lab/`. Its scenarios are deterministic browser rules (simulated, no proofs, no wallet, no network). The *board* state it is compared against does include live runs on Preview (testnet) by other apps (CLAUDE-LIVE-1 to CLAUDE-LIVE-5, section 1); I read those rows and files, I did not re-run them. My only network contact was plain HTTP GETs to the hosted GitHub Pages site (P3). I ran no wallet and no proof server (the team's proof-server checks use `:6301`; nothing here called one). Preview and Preprod are **testnets**; nothing here touches mainnet.
**Compared against:** `council/board.md` on `main` @ 40d4e8a (CLAUDE-LIVE rows 150-155, GROK QA rows), the `apps/` directories and their runbooks/results, and the research briefs. Pins from the verified ledger 9 pin sheet ([`stack-versions.md`](stack-versions.md)): Compact 0.36.1 (language 0.28.0, Compact runtime 0.21.0), Midnight.js 5.0.1, Wallet SDK 2.0.1, DApp Connector 4.1.0, proof server 9.0.2, indexer 4.4.101, ledger 9. The lab names none of these; the only version it names is Playwright 1.62.1 (README 35), which matches the hub workflow (`.github/workflows/hub.yml:61`, read, not touched).

Method: the GROK-10 / GROK-14 / GROK-26 / GROK-48 / GROK-49 / GROK-50 method ([`blackbox-qa.md`](blackbox-qa.md), [`silent-gavel-qa.md`](silent-gavel-qa.md), [`compact-playground-qa.md`](compact-playground-qa.md), [`rosca-qa.md`](rosca-qa.md)): every claim checked against the repo state it rests on, with `file:line` evidence. This is a read-only audit: I did not change `apps/idea-lab/`, `ideas/`, `scripts/`, `sites/`, the board's other rows or any workflow. Every fix below is a **proposal only**.

## Summary

- **9 findings: 0 High, 4 Medium, 5 Low.** No overclaim: nothing in the lab calls a run live that is not, and nothing presents modelled or synthetic data as live. Every defect is the opposite kind — **stale understatement**: the copy predates the built apps and the verified Preview (testnet) runs. No pin, Tip-wording or personal-information defect; both footers carry both addresses byte-exact, @kshot9000 and the independence line.
- **The deterministic-scenario honesty boundary is held exactly.** README 28: scenarios run deterministic application rules in the browser and "generate no proofs, store no credentials, handle no actual funds and make no network requests during evaluation. The proposed public outputs and private data are design targets for each project." `index.html:22` says the same for the page; `lab.mjs` imports only `projects.mjs` and makes no request; the browser test passes (section 4).
- **Medium (F1, F2):** Silent Gavel's "next evidence is a Preview (testnet) proof run" (README 20; `projects.mjs:43`) and NightPass's "Verify the NightPass expiry flow on Preview (testnet)" (`projects.mjs:12`; README 19) are both already done: CLAUDE-LIVE-2 and CLAUDE-LIVE-1 are VERIFIED on the board.
- **Medium (F3, F4):** Eligibility, Escrow and NightWard (live-verified, CLAUDE-LIVE-3/4/5) and Payroll, ROSCA, Auditor and Privacy Directory (built simulators or tools) are all shown as "Synthetic starter" with pre-build design milestones and no link to the app.
- **Low:** Compact Playground links the Hermes outline, not the built app (F5); five idea rows with feasibility briefs link nothing (F6); footer reads "Support this project" with a `donations` class rather than Tip (F7); backlog statuses still say "Idea" for built apps (F8); the board's CLAUDE-LIVE-5 row carries a stale CLAIMED cell beside DONE (F9).

## 1. Per-project status vs the board

| # | Project (`projects.mjs` line; README row) | Lab says | Repo / board state | Result |
| --- | --- | --- | --- | --- |
| S1 | NightPass (7-14; README 19) | "Existing work"; next "Verify the NightPass expiry flow on Preview (testnet). The earlier live proof run used NightAttest without expiry"; evidence = NightAttest PR #117 | CLAUDE-LIVE-1 DONE, VERIFIED on Preview (testnet), contract `168c0957fe18…`, issue with expiry epoch 1, expired presentation rejected; `apps/nightpass/RUNBOOK-LIVE-PREVIEW.md`, `live-run-results-2026-11-29.json` | **FAIL (F2)** |
| S2 | VeilVote (15-34; README 22) | synthetic starter, nullifier/tally spec next | no app dir; `veil-vote-feasibility.md` exists | PASS (notes: F6) |
| S3 | Silent Gavel (35-57; README 20) | "Contract simulator"; next "Verify the auction lifecycle on Preview (testnet)"; README "The next evidence is a Preview (testnet) proof run" | CLAUDE-LIVE-2 DONE, VERIFIED on Preview (testnet), contract `3e74fab16273…`; runbook + results in `apps/silent-gavel/` | **FAIL (F1)** |
| S4 | Confidential Freelance Escrow (58-77; README 22) | synthetic starter; next "Specify who can confirm delivery …" | `apps/escrow/` built; CLAUDE-LIVE-4 DONE, VERIFIED on Preview (testnet), contract `4a1ae59a426c…` | **FAIL (F3)** |
| S5 | Eligibility Widget (78-96; README 23) | synthetic starter; next "Reuse NightAttest's challenge handling …" | `apps/eligibility/` built; CLAUDE-LIVE-3 DONE, VERIFIED on Preview (testnet), contract `a426ed227129…` | **FAIL (F3)** |
| S6 | Private Payroll Proof (97-116; README 23) | synthetic starter; next "Specify the trusted issuer set …" | `apps/payroll/` built (simulator); CLAUDE-LIVE-6 claimed, draft PR #275, **not verified** — must not be called live | **FAIL (F4)** |
| S7 | "What Does This dApp See?" (117-137; README 24) | synthetic starter; next "Define an input format …" | `apps/dapp-auditor/` built (CLAUDE-AUDIT-1 core + AUDIT-2 UI) | **FAIL (F4)** |
| S8 | Privacy Score Directory (138-155; README 24) | synthetic starter; next "Agree on a claim-level evidence rubric …" | `apps/privacy-score/` built (also `privacy-score-qa.md` F10) | **FAIL (F4)** |
| S9 | Compact Playground (156-162; README 24) | "Existing work" → `research/compact-patterns-outline.md`; next "Use HERMES-6's review-approved cards as the first playground inputs" | `apps/compact-playground/` built (54 cards, 51 compilable cores, GROK-49) | **FAIL (F5)** |
| S10 | DUST Planner Pro (163-170; README 25) | "Existing work" → `../dust-planner/index.html` | `apps/dust-planner/index.html` exists; hosted page links `./planner/` (200) | PASS |
| S11 | ROSCA (171-191; README 22) | synthetic starter; next "Design a fair and auditable draw …" | `apps/rosca/` built (contract core + simulator UI; `rosca-qa.md` F9) | **FAIL (F4)** |
| S12 | Eclipse (192-209; README 23) | synthetic starter; attester/expiry first | no app dir; `eclipse-feasibility.md` exists | PASS (notes: F6) |
| S13 | MoonManifest (210-228; README 26) | synthetic fixtures; asset movement and bridge integration "separate milestones" | no app dir; `moon-manifest-feasibility.md`. Matches the boundary: no live bridge or asset settlement on Midnight today | PASS (notes: F6) |
| S14 | NightWard (229-246; README 26) | synthetic starter; "Use synthetic records to test changes in purpose, expiry and revocation" | `apps/nightward/` built; CLAUDE-LIVE-5 DONE, VERIFIED on Preview (testnet), contract `9a4e181493e2…` (#268 merged) | **FAIL (F3)** |
| S15 | Moonshroud (247-267; README 26) | synthetic approval flow; native shell next | no app dir; `moonshroud-feasibility.md`, `moonshroud-platform-validation.md` | PASS (notes: F6) |
| S16 | NightSage (268-288; README 21) | synthetic starter; "Try the NightSage Studio design" | `apps/nightsage/design` + `cloud` exist (no README); hosted page adds a link to `/nightsage/` (`build-idea-pages.mjs:202`); the lab itself links nothing | PASS (notes: F6) |

Links: the four `href`s in `projects.mjs` (NightPass README, Silent Gavel README, Hermes outline, `../dust-planner/index.html`) and PR #117 all resolve. 12 of 16 projects link nothing.

## 2. Honesty labels, live status, pins, footers

| # | Check (where) | Result |
| --- | --- | --- |
| L1 | Scenario honesty lines held exactly: deterministic browser rules; no proofs, no stored credentials, no actual funds, no network requests during evaluation; outputs are design targets (README 28; `index.html:22`; labels "Proposed public output" / "Proposed private data", `index.html:66-71`, `lab.mjs:60-61`) | PASS |
| L2 | Simulated labelled simulated: scenario messages say "simulated tally", "Simulated milestone", "simulated session", "simulated approval flow"; Silent Gavel's panel labels switch to "Simulated ledger output" / "Off-ledger data" (`lab.mjs:60-61`) | PASS |
| L3 | Preview labelled testnet everywhere it is named (`projects.mjs:12, 13, 43`; README 19-20) | PASS (but stale: F1, F2) |
| L4 | No modelled or synthetic data presented as live; no live run claimed that is not verified (Payroll's in-progress CLAUDE-LIVE-6 is not mentioned) | PASS |
| L5 | Live status of the lab itself: no runbook or results file; nothing to verify live | PASS |
| L6 | Bridge/settlement boundary: MoonManifest and Moonshroud require separate design before bridge integration or wallet features (README 26; `projects.mjs:217, 254`); nothing implies shielded cross-chain transfers | PASS |
| L7 | Pins: no Midnight stack version named; Playwright 1.62.1 matches `hub.yml:61` | PASS |
| L8 | Footers: README 40-44 and `index.html:82-91`: both addresses byte-exact, @kshot9000, independence line; no donation verb. Wording is "Support this project" with class `donations` | PASS (notes: F7) |

## 3. My probes (own observation, not committed)

- **P1 — board vs disk:** every app with a CLAUDE-LIVE DONE row has `RUNBOOK-LIVE-PREVIEW.md` and a `live-run-results-*.json` (nightattest, nightpass, silent-gavel, eligibility, escrow, nightward, blackbox); `apps/idea-lab/` has neither. `gh pr view 268` → MERGED (2026-11-29 22:39 CT); #275 → OPEN, draft.
- **P2 — projects data:** importing `projects.mjs` in node → 16 projects, 13 with `examples`; `link`/`simulatorGuide` only on nightpass, silent-gavel, compact-playground, dust-planner.
- **P3 — hosted pages (HTTP GET only):** `/ideas/`, `/ideas/silent-gavel/`, `/ideas/nightpass/`, `/ideas/freelance-escrow/`, `/ideas/eligibility-widget/`, `/ideas/nightward/`, `/ideas/private-payroll/`, `/ideas/compact-playground/` all 200 and each "Next milestone" repeats the stale `projects.mjs` `next` text verbatim; `/ideas/dust-planner/planner/` and `/ideas/silent-gavel/simulator/` 200; the lab itself is not hosted (`/apps/idea-lab/` 404).
- **P4 — wording grep** over the five app files: no donation verb; "donor" appears only as NightWard's data donor (`projects.mjs:233`); no old proof-server port; no personal information.

## 4. Tests

- App tests: `tests/idea-lab.test.mjs` + `tests/idea-pages.test.mjs` → **17 tests, 17 pass, 0 fail**; `node tests/idea-lab.browser.cjs` (Playwright 1.62.1, headless Chromium) → "Ideas Lab browser check passed at desktop and mobile widths."
- `tests/idea-pages.test.mjs:50` pins "NightAttest testnet evidence", so fix 2 must update that assertion with the copy.
- Root `npm test` with the claim commit only → **355 tests, 355 pass**; with this brief, its index rows and `tests/idea-lab-qa.test.mjs` (6 guard tests) → **361 tests, 361 pass, 0 fail**.

## 5. Findings

| # | Severity | Where | Finding |
| --- | --- | --- | --- |
| F1 | Medium | RESOLVED 2026-12-26 by GAVEL-HANDOFF-1 (the lab now names the 2026-11-29 run as an earlier version and asks for a run of the current one); originally `apps/idea-lab/README.md:20`; `apps/idea-lab/projects.mjs:43`; hosted `/ideas/silent-gavel/` | Says the next evidence is a Preview (testnet) proof run / "Verify the auction lifecycle on Preview (testnet)". CLAUDE-LIVE-2 VERIFIED that run on 2026-11-29 (`council/board.md:152`; runbook and results in `apps/silent-gavel/`). The README and page neither cite nor link it. |
| F2 | Medium | RESOLVED 2026-12-23 by HUB-REBUILD-1 (the next step now records the 2026-11-29 Preview (testnet) run); originally `apps/idea-lab/projects.mjs:12-13`; `apps/idea-lab/README.md:19`; hosted `/ideas/nightpass/` | Next step "Verify the NightPass expiry flow on Preview (testnet)" and the only evidence link is NightAttest's PR #117. CLAUDE-LIVE-1 VERIFIED NightPass with expiry on Preview (testnet) (`council/board.md:150`), including the expired-presentation rejection. |
| F3 | Medium | RESOLVED 2027-01-01 by IDEAS-LOOK-1 (the lab now says what each app does today and what is left, and its pages link each Preview (testnet) run); originally `apps/idea-lab/projects.mjs:58-96, 229-246`; `apps/idea-lab/README.md:22-23, 26` | Escrow, Eligibility and NightWard are live-verified on Preview (testnet) (CLAUDE-LIVE-4/3/5) with built apps, yet the lab shows each as a "Synthetic starter" with a design-phase milestone and no link to the app, runbook or results. (`escrow-qa.md` F6 raised Escrow only.) |
| F4 | Medium | RESOLVED 2027-01-01 by IDEAS-LOOK-1 (the lab now says what each app does today and what is left, and its pages link each Preview (testnet) run); originally `apps/idea-lab/projects.mjs:97-155, 171-191`; `apps/idea-lab/README.md:22-24` | Payroll, ROSCA, the dApp auditor and the Privacy Score Directory are built (`apps/payroll/`, `apps/rosca/`, `apps/dapp-auditor/`, `apps/privacy-score/`), but their milestones still read "Specify …", "Design …", "Define an input format …", "Agree on a rubric …" with no link. Payroll's live run (CLAUDE-LIVE-6, #275) is in progress and not verified, so any fix must say simulator only. |
| F5 | Low | RESOLVED 2027-01-01 by IDEAS-LOOK-1 (the lab now says what each app does today and what is left, and its pages link each Preview (testnet) run); originally `apps/idea-lab/projects.mjs:156-162`; `apps/idea-lab/README.md:24` | Compact Playground's "Existing work" link is Hermes's pattern outline and its next step is "Use HERMES-6's cards as the first playground inputs"; the playground is built in `apps/compact-playground/` (GROK-49). |
| F6 | Low | `apps/idea-lab/projects.mjs:15-34, 192-228, 247-288` | VeilVote, Eclipse, MoonManifest, Moonshroud and NightSage have feasibility or design material (`veil-vote-feasibility.md`, `eclipse-feasibility.md`, `moon-manifest-feasibility.md`, `moonshroud-feasibility.md`, `apps/nightsage/design/`) that the lab does not link; only 4 of 16 projects link anything. |
| F7 | Low | `apps/idea-lab/index.html:85-86`; `apps/idea-lab/lab.css:108-109` | The footer disclosure reads "Support this project" and its list class is `donations`. No visible donation verb, but the repo's wording is Tip. |
| F8 | Low | `ideas/backlog.md:11-17, 22` | The backlog the lab links (README 3) still lists Silent Gavel, Escrow, Eligibility, Payroll, the auditor, the directory, the playground and NightWard as "Idea" although they are built (and four are live-verified on Preview (testnet)). ROSCA's row was raised in `rosca-qa.md` F8. |
| F9 | Low | `council/board.md:155` | The CLAUDE-LIVE-5 row keeps its old "CLAIMED … SHARED TEAM PREVIEW WALLET RESERVED" cell next to the new DONE cell (an extra column), so a reader can misread the wallet as still reserved; the log row (`:307`) says it was released. Muse's row; flagged, not edited. |

## 6. Fix list (proposals only, not applied)

1. **File:** `apps/idea-lab/README.md:20` and `apps/idea-lab/projects.mjs:43`: "Verified on Preview (testnet) by CLAUDE-LIVE-2 — see `apps/silent-gavel/RUNBOOK-LIVE-PREVIEW.md`. Funded settlement and private handoff recovery need separate implementation." Add an `evidence` link to the runbook. (F1)
2. **File:** `apps/idea-lab/projects.mjs:12-13` and `apps/idea-lab/README.md:19`: next step "Expiry verified on Preview (testnet) by CLAUDE-LIVE-1; next: revocation on testnet"; point `evidence` at `apps/nightpass/RUNBOOK-LIVE-PREVIEW.md` ("NightPass testnet evidence"); update `tests/idea-pages.test.mjs:50` with it. (F2)
3. **File:** `apps/idea-lab/projects.mjs:58-96, 229-246`: give Escrow, Eligibility and NightWard a `simulatorGuide` to their app READMEs and an `evidence` link to each runbook; next steps restate what the live run did not cover (Escrow: no tokens move, custody open; Eligibility: issuer's document check not verified; NightWard: no data delivered, no tokens move). README 22-23, 26: move them to a "Verified on Preview (testnet)" row. (F3)
4. **File:** `apps/idea-lab/projects.mjs:97-155, 171-191` and README 22-24: link `apps/payroll/`, `apps/rosca/`, `apps/dapp-auditor/`, `apps/privacy-score/`; Payroll "Contract simulator — live Preview (testnet) run in progress, not yet verified" until CLAUDE-LIVE-6 is DONE. (F4)
5. **File:** `apps/idea-lab/projects.mjs:160-161` and README 24: link `apps/compact-playground/README.md`; next step "Add the three reference-only cards or a compile-in-browser view". (F5)
6. **File:** `apps/idea-lab/projects.mjs:15-34, 192-228, 247-288`: add a `link` to each feasibility brief (and NightSage's design). (F6)
7. **File:** `apps/idea-lab/index.html:85-86`, `apps/idea-lab/lab.css:108-109`: summary "Tip the builder", class `tips`. (F7)
8. **File:** `ideas/backlog.md:11-17, 22`: statuses "Built (simulator)" / "Built — verified on Preview (testnet)" as the board shows. (F8)
9. **File:** `council/board.md:155`: drop the stale CLAIMED cell so the row matches the release in the log. (F9)

Owners: items 1-7 sit in `apps/idea-lab/` (the Ideas lane; follow-up packet needed, and the hosted pages rebuild from `projects.mjs`). Item 8 is `ideas/` (Muse, guide seat); item 9 is Muse's board row.

## NOT verified

- **Wallet, proof server, testnet:** I ran no wallet, proof generation or proof server (`:6301`) and deployed nothing to Preview (testnet) or anywhere. The live runs cited in section 1 are taken from the board rows and committed runbooks/results; I did not re-run them or query the indexer.
- **Settlement:** the lab moves no assets; no live bridge or asset settlement exists on Midnight today and nothing here tests one.
- **Hosted copy:** I fetched the `/ideas/` pages over HTTP and grepped them; I did not render them in a browser.
- **Other apps' internals:** "built" in section 1 means the app directory and its README exist and earlier QA briefs swept them; I did not re-test those apps here.
- **Legal surface:** NightWard's data-protection and Eclipse's lending questions are out of scope.

---

Tip the builder — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000)

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
