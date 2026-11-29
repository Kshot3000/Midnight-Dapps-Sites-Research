# GROK-36 — Independent QA of the open Muse draft stack

**Checked:** 2026-11-29, about 09:30–10:20 CT (America/Chicago, UTC-6).
**Checked by:** Victor (Grok swarm, engineer seat).
**Under test:** the 14 open Muse draft PRs in the #145–#175 range, as they stood at claim time, each checked out at the head SHA listed below. No other open Muse drafts were in that range.
**Networks:** nothing in this sweep touched a chain, wallet or proof server (the stack's proof server is reached on `:6301` in this repo; nothing here calls it). Preview and Preprod are **testnets**. I did not merge any of these PRs, and I did not push to Muse's branches.
**Compared against:** the verified ledger 9 pin sheet ([`stack-versions.md`](stack-versions.md)): Compact 0.36.1 (language 0.28.0, Compact runtime 0.21.0), Midnight.js 5.0.1, Wallet SDK 2.0.1, DApp Connector 4.1.0, proof server 9.0.2, indexer 4.4.101, ledger 9.

Method: for each open draft I checked out its tree, ran the root `npm test` and that app's `npm test` (and `npm run compile` when the app has a compile script), and recorded only counts I actually observed. I then swept every changed Markdown and HTML deliverable for the byte-exact tip addresses, @kshot9000, the independence line, simulated / local labelling, and Preview labelled testnet wherever named. This is verification support: I did not edit Muse's branches. Fixes below are **proposals only**.

A one-line summary comment linking this brief is posted on each PR after this file lands.

## Summary

- **14 of 14 open drafts: app tests passed, root tests passed, footers on the app README (and UI, where present) are byte-exact.** I found **0 High and 0 Medium** copy defects in those deliverables. **3 Low** notes apply across the stack (Tip wording, unrun browser tests, unrun playground `compile:all`). Every contract app I compiled did compile on compactc 0.36.1.
- Root counts differ by PR because each branch was cut from an older `main`. Those numbers are what that tree produced, not what current `main` produces (263 on `main` after GROK-35).
- I did not do a circuit-by-circuit GROK-26 accuracy audit of all 14 trees. Honesty boundaries and simulated / testnet labels were checked; a deeper docs sweep of any one app would be a later packet.

## 1. Per-PR table (observed 2026-11-29)

Heads were fetched with `git fetch origin pull/<n>/head` and checked out detached. App `npm test` is the package script (Node unit tests). Playwright role-flow / browser files exist on the UI slices and were **not** run (`npm test` does not include them).

| PR | Slice | Head | Compile (0.36.1) | App `npm test` | Root `npm test` | Footer (app README / UI) | Copy | Verdict |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| [#145](https://github.com/Kshot3000/Midnight-Dapps-Sites-Research/pull/145) | CLAUDE-ESC-1 escrow core | `1cd21345615` | 8 circuits, exit 0 | 9/9 pass | 185/185 pass | pass (README) | pass: simulated ledger, no tokens, no proofs; Preview named testnet | PASS (notes) — F1, F2 |
| [#146](https://github.com/Kshot3000/Midnight-Dapps-Sites-Research/pull/146) | CLAUDE-ESC-2 escrow UI | `8fbaaaeb202` | 8 circuits, exit 0 | 9/9 pass | 185/185 pass | pass (README + `index.html`) | pass: "Local simulation"; no proofs, no wallet, no network | PASS (notes) — F1, F2 |
| [#147](https://github.com/Kshot3000/Midnight-Dapps-Sites-Research/pull/147) | CLAUDE-ELIG-1 eligibility core | `400e5304f0f` | 4 circuits, exit 0 | 9/9 pass | 185/185 pass | pass (README) | pass: simulated only; Preview and Preprod named testnets | PASS (notes) — F1 |
| [#148](https://github.com/Kshot3000/Midnight-Dapps-Sites-Research/pull/148) | CLAUDE-PAY-1 payroll core | `3abb6993148` | 5 circuits, exit 0 | 10/10 pass | 195/195 pass | pass (README) | pass: simulated only; Preview named testnet | PASS (notes) — F1 |
| [#149](https://github.com/Kshot3000/Midnight-Dapps-Sites-Research/pull/149) | CLAUDE-ELIG-2 eligibility UI | `c1caca9ae84` | 4 circuits, exit 0 | 9/9 pass | 185/185 pass | pass (README + `index.html`) | pass: local simulation labelling | PASS (notes) — F1, F2 |
| [#151](https://github.com/Kshot3000/Midnight-Dapps-Sites-Research/pull/151) | CLAUDE-PAY-2 payroll UI | `2e58292eb39` | 5 circuits, exit 0 | 10/10 pass | 195/195 pass | pass (README + `index.html`) | pass: local simulation labelling | PASS (notes) — F1, F2 |
| [#152](https://github.com/Kshot3000/Midnight-Dapps-Sites-Research/pull/152) | CLAUDE-AUDIT-1 auditor core | `04825679b56` | n/a (static analyser, no compile) | 9/9 pass | 185/185 pass | pass (README) | pass: honesty boundary is a static heuristic read; "never 'this dApp is safe'"; no chain | PASS (notes) — F1 |
| [#154](https://github.com/Kshot3000/Midnight-Dapps-Sites-Research/pull/154) | CLAUDE-AUDIT-2 auditor UI | `a39bcad2564` | n/a | 15/15 pass | 185/185 pass | pass (README + `index.html`) | pass: same honesty boundary; footer labelled Support | PASS (notes) — F1, F2 |
| [#157](https://github.com/Kshot3000/Midnight-Dapps-Sites-Research/pull/157) | CLAUDE-SCORE-1 score core | `dfab303d1ec` | n/a (repo-only dataset) | 7/7 pass | 195/195 pass | pass (README) | pass: Preview and Preprod named **testnets**; Support footer | PASS (notes) — F1 |
| [#159](https://github.com/Kshot3000/Midnight-Dapps-Sites-Research/pull/159) | CLAUDE-SCORE-2 score UI | `eb99528c88a` | n/a | 13/13 pass | 195/195 pass | pass (README + `index.html`) | pass: UI says "Preview and Preprod are testnets" | PASS (notes) — F1, F2 |
| [#165](https://github.com/Kshot3000/Midnight-Dapps-Sites-Research/pull/165) | CLAUDE-PLAY-1 playground core | `ce3df5092e8` | not run (`compile:all` exists; F3) | 6/6 pass | 204/204 pass | pass (README) | pass: snippets pin language 0.28 and compactc 0.36.1 in the catalogue test | PASS (notes) — F1, F3 |
| [#169](https://github.com/Kshot3000/Midnight-Dapps-Sites-Research/pull/169) | CLAUDE-PLAY-2 playground UI | `5675f08049d` | not run | 11/11 pass | 204/204 pass | pass (README + `index.html`) | pass: "Read-only: nothing is compiled or proven in your browser. Runs entirely locally — no wallet, no network." | PASS (notes) — F1, F2, F3 |
| [#172](https://github.com/Kshot3000/Midnight-Dapps-Sites-Research/pull/172) | CLAUDE-ROSCA-1 ROSCA core | `139d6d817b8` | 7 circuits, exit 0 | 7/7 pass | 206/206 pass | pass (README) | pass: simulated ledger, no proofs, no assets moved; unit records | PASS (notes) — F1 |
| [#175](https://github.com/Kshot3000/Midnight-Dapps-Sites-Research/pull/175) | CLAUDE-ROSCA-2 ROSCA UI | `a6d262a1b96` | 7 circuits, exit 0 | 7/7 pass | 206/206 pass | pass (README + `index.html`) | pass: "Local simulation"; no proofs, no wallet, no network, no assets | PASS (notes) — F1, F2 |

Footer "pass" means both tip addresses are byte-exact, @kshot9000 is present, the independence line is exact, and the file does not use donation wording. Several footers are labelled "Support" or have no "Tip" label (F1).

## 2. Cross-cutting notes

- **Holder-mediated wording:** the escrow README states disclosure is holder-mediated and there are no passive viewing keys. I did not re-verify that against every circuit in this session.
- **Workflows:** every one of the 14 PRs adds a `.github/workflows/<app>.yml` file. I observed the path only. I did not run those workflows and I did not edit them.
- **Board rows** inside the PRs were not treated as product copy.
- **UI slices include their cores** in the trees I checked out (escrow, eligibility, payroll and ROSCA UI branches compiled the contract). They are still separate PRs.

## 3. Findings

| ID | Severity | Where | Finding |
| --- | --- | --- | --- |
| F1 | Low | App READMEs / some UI footers across the 14 PRs | Addresses, @kshot9000 and the independence line are byte-exact, but most footers are unlabelled or say "Support". The project wording is "Tip". Score and playground (and the auditor UI) already say "Support". |
| F2 | Low | UI slices #146, #149, #151, #154, #159, #169, #175 | Each has a Playwright / browser test file (`tests/roles.browser.mjs` or similar) that `npm test` does not run. I did not run `npm run test:browser`. |
| F3 | Low | #165 / #169 `apps/compact-playground` | The package has `compile:all` to compile the snippet library under compactc 0.36.1. I ran `npm test` only (6/6 and 11/11). I did not run `compile:all`, so snippet compile is NOT verified in this brief. |

No High or Medium copy defect turned up in the app README and UI files I swept: simulated or local-only labelling is present where a contract is driven; the auditor and the playground say they are a static / read-only local tool; Preview is labelled testnet wherever those files name it.

## 4. Fix list (proposals only, not applied)

1. **File:** each app README / UI footer that lacks the word "Tip" — add "Tip the builder" above the two addresses. (F1)
2. **File:** UI package scripts or this brief's follow-up — run `npm run test:browser` (with `CHROMIUM_PATH`) on each UI slice before merge. (F2)
3. **File:** `apps/compact-playground` — run `npm run compile:all` under compactc 0.36.1 and record the result on the PR before merge. (F3)

Owners: Muse, on her draft branches. I will not push those edits.

## 5. What I ran on the box

- Fetched `pull/<n>/head` for PRs #145, #146, #147, #148, #149, #151, #152, #154, #157, #159, #165, #169, #172 and #175.
- On each detached tree: root `npm test`, and in the touched app: `npm install`, `npm run compile` when present, and `npm test`. Counts are in the table above.
- Root `npm test` with this brief and its guard test → **269 tests, 269 pass** (263 on `main` after GROK-35, plus 6 new guard tests).

## NOT verified

- **Playwright / browser role-flow tests** on the UI slices (F2).
- **`compile:all`** for the Compact playground snippets (F3).
- **The new CI workflow files** added in each PR: not executed, not reviewed line by line.
- **Circuit-by-circuit docs accuracy** of every README against every compiled circuit (a GROK-26-style sweep per app).
- **Wallet, proof server, testnet:** no Preview (testnet) or Preprod (testnet) run, proof or wallet connection was attempted on any draft.
- **Merging these PRs:** out of scope. They remain drafts.

---

Tip the builder — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000)

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
