# GROK-41 — Confidential Escrow app docs and copy-accuracy sweep

**Checked:** 2026-11-29, about 13:45–14:15 CT (America/Chicago, UTC-6).
**Checked by:** Victor (Grok swarm, engineer seat).
**Under test:** `apps/escrow/` as it stands on `main` @ 11a4b3e: `README.md`, `index.html`, `contract/escrow.compact`, `src/simulator.mjs`, `src/browser-simulator.js`, `src/escrow.js`, `package.json`, `tests/escrow.test.mjs` and `tests/roles.browser.mjs` (backlog idea #4, Confidential Freelance Escrow — contract core and three-role simulator UI; feasibility brief GROK-22, [`escrow-feasibility.md`](escrow-feasibility.md)). Also checked, because they describe the escrow publicly: the hub card (`sites/hub/index.html:246-261`), the Ideas page entry (`scripts/build-idea-pages.mjs:10, 15, 26`; `apps/idea-lab/projects.mjs:58-75`) and backlog row #4 (`ideas/backlog.md:12`).
**Networks:** nothing in this sweep touched a chain, wallet, indexer or proof server (the stack's proof server is reached on `:6301` in this repo; nothing here calls it). The app runs the compiled contract in the local Compact runtime against a **simulated** ledger with a simulated clock. Preview and Preprod are **testnets**; the app README names them only as testnets for later work.
**Compared against:** the compiled contract (`compact compile +0.36.1`, language 0.28.0, "Compiling 8 circuits"), the app tests, my own read-only simulator probes (section 3), the GROK-22 feasibility brief, and the verified ledger 9 pin sheet ([`stack-versions.md`](stack-versions.md)): Compact 0.36.1 (language 0.28.0, Compact runtime 0.21.0), Midnight.js 5.0.1, Wallet SDK 2.0.1, DApp Connector 4.1.0, proof server 9.0.2, indexer 4.4.101, ledger 9.

Method: the GROK-10 / GROK-14 / GROK-26 / GROK-38 method ([`blackbox-qa.md`](blackbox-qa.md), [`dust-planner-qa.md`](dust-planner-qa.md)) — every claim and label checked against the code it rests on, with `file:line` evidence. This is a read-only audit: I did not change `apps/escrow/`, `sites/`, `scripts/`, `apps/idea-lab/` or `ideas/`. Every fix below is a **proposal only**.

**This audit is about the contract of November 2026.** Since 2027-01-01 the contract holds a real shielded coin. Its circuits are now `fund`, `join`, `claimDelivery`, `endEarly`, `settleOverdue`, `openDispute`, `resolveDispute`, `offerSplit`, `acceptSplit` and `collect`, with the pure `clientKey`, `freelancerKey`, `arbiterKey`, `inviteKey`, `amountCommitment`, `coinNonce`, `changeNonce` and `splitPad`, and its domain tags end in `v2`. Where this file says that the escrow moves no tokens, that is no longer so. The [README](../apps/escrow/README.md) describes the contract as it is.

**Circuit names, noted rather than assumed.** The packet's shorthand (create / fund / claim / release / refund / dispute / resolve) maps onto the code as: the constructor (create), `fund`, `claimDelivery`, `acceptRelease` + `releaseAfterReview` (release), `refundIfExpired` (refund), `clientDispute` + `freelancerDispute` (dispute) and `resolveDispute` — 8 impure circuits, matching the compiler's count — plus 4 exported pure circuits (`clientKey`, `freelancerKey`, `arbiterKey`, `amountCommitment`). The README uses the code's names; no surface invents a circuit that does not exist. (Added after this audit, both 2026-12-26: `settleUndecidedDispute` and `freelancerRefund`; `acceptRelease` now also ends a dispute. Then the agreed split: `clientOfferSplit`, `freelancerOfferSplit`, `withdrawSplit`, `acceptSplit` and the pure `splitCommitment`. On 2027-01-01 the Preview testnet refused the 14 circuits as too large for one deployment, so seven became three: `settleOverdue` for the three timer paths, `openDispute` and `offerSplit` for either side. That leaves 10.)

## Summary

- **7 findings: 0 High, 2 Medium, 5 Low.** No circuit-surface, role-gating, phase-check, pin, network-label, footer or personal-information defect. The app README and page both carry the no-token-movement line and the delivery-claim limit exactly; both footers are byte-exact with @kshot9000 and the independence line.
- **Medium (F1):** the public hub card, the Ideas tagline and backlog row #4 read as real custody and proven delivery ("Prove a milestone is funded and delivery approved", "Release payment when delivery is accepted", "funds proven locked, delivery proven"). The slice moves no tokens and a delivery claim is not proof of work.
- **Medium (F2):** the dispute window is unbounded and the README does not say what that means: either party can dispute after the deadlines to block the other party's timer path, and on an arbiter-less escrow a dispute freezes it in Disputed for good. My simulator probes P1–P3 reproduce all three.
- **Passes:** domain-separated role digests (`escrow:client:v1` / `escrow:freelancer:v1` / `escrow:arbiter:v1`); every impure circuit checks the phase first; release (4) and refund (5) are terminal and mutually exclusive; the amount and nonce never reach the ledger, only the `persistentCommit`; the timer paths are labelled invented in the contract and the README; simulated is labelled simulated on every UI surface.

## 1. Circuit surface vs the compiled contract

| # | Claim (where) | Code | Tests | Result |
| --- | --- | --- | --- | --- |
| C1 | Create seals the id, role digests, amount commitment and two ordered deadlines; all-zero arbiter digest = no arbiter (README 34) | constructor `escrow.compact:35-59`: nonzero id, client, freelancer and amount; client ≠ freelancer; `0 < delivery < review`; arbiter not required nonzero | `escrow.test.mjs:37` | PASS |
| C2 | Role digests are domain-separated (README 34, 45; `index.html:101`) | `persistentHash([pad(32,"escrow:<role>:v1"), secret])` (61-71) | `escrow.test.mjs:53, 75` | PASS |
| C3 | Fund: client only, before the delivery deadline, opening must match the sealed commitment; amount and nonce stay off-ledger (README 35) | `fund` 96-106: `phase == 0`, `blockTimeLt(deliveryDeadline)`, `requireClient`, amount > 0, nonce ≠ 0, `amountCommitment(...) == amountDigest`; only `phase` is written | `escrow.test.mjs:53, 66` | PASS |
| C4 | Claim delivery: freelancer only, while funded, before the delivery deadline; ledger records only the work commitment (README 36; `index.html:64`) | `claimDelivery` 111-119: `phase == 1`, `blockTimeLt`, `requireFreelancer`, nonzero digest → `workDigest` | `escrow.test.mjs:75` | PASS |
| C5 | Release by client acceptance (README 37) | `acceptRelease` 121-125: `phase == 2`, `requireClient`, no deadline check (my probe P5: accepts at time 500, after the review deadline) | `escrow.test.mjs:90` | PASS |
| C6 | Release after the review deadline, invented timer path (README 37) | `releaseAfterReview` 129-133: `phase == 2`, `blockTimeGte(reviewDeadline)`, **no role check**; comment 127-128 "Invented timer path" | `escrow.test.mjs:110` | PASS (see F4) |
| C7 | Refund after the delivery deadline with no claim, invented timer path (README 38) | `refundIfExpired` 137-141: `phase == 1`, `blockTimeGte(deliveryDeadline)`, **no role check**; comment 135-136 | `escrow.test.mjs:100` | PASS (see F4) |
| C8 | Release/refund mutually exclusive; every circuit checks the phase (README 3, 38, 48; contract comment 17) | phase is written only to 1, 2, 3, 4 or 5; every impure circuit opens with a phase assert that excludes 4 and 5 (97, 112, 122, 130, 138, 144, 151, 161) | `escrow.test.mjs:90, 100, 118` | PASS |
| C9 | Dispute by either party from funded or delivered; ledger records the phase it came from (README 39) | `clientDispute` / `freelancerDispute` 143-155: `phase == 1 \|\| phase == 2`, role check, `disputedFrom = phase`; **no deadline check** | `escrow.test.mjs:118, 132` | PASS (see F2) |
| C10 | Only the arbiter named at creation resolves, to release or refund; arbiter-less dispute cannot be resolved (README 39, 49) | `resolveDispute` 160-168: `phase == 3`, `requireArbiter` (nonzero digest, key match); `disputedFrom` is recorded but not read | `escrow.test.mjs:118, 132` | PASS (see F2) |

## 2. Honesty labels, pins, footers

| # | Check (where) | Result |
| --- | --- | --- |
| H1 | No-token-movement line: README 3, 23, 50; `index.html:30, 105`; `src/browser-simulator.js:32-34`; contract comment 95 — "moves no tokens: the lock, release and refund are contract state transitions … not coin transfers"; coin-custody choice (tip-jar pot vs roulette commit-only coin) stated open (README 3), matching `escrow-feasibility.md`. App surfaces: PASS. Hub, Ideas and backlog: FAIL (F1). |
| H2 | Delivery-claim limit: contract 108-110; README 36 ("proves a claim was made in the window — it does **not** prove the work is satisfactory"); `index.html:64`; success message "the contract did not verify the work" (`src/escrow.js:69-70`). PASS. |
| H3 | Arbiter wording: README 39 ("holder-mediated and there are no passive viewing keys"; "the contract never sees the work, the rate, or the parties' messages"); `index.html:76`; contract 157-159. PASS. |
| H4 | Invented pieces labelled: README 5 (lifecycle invented, HERMES-2 gap item 4), README 37-38 and contract 127-128, 135-136 (timer paths). No surface calls any piece an official pattern. The page itself never says "invented" (F3). PASS (notes). |
| H5 | Simulated labelled simulated: `index.html:27` "Local simulation", 30, 47, 50, 89, 92; every state message says "in the simulated ledger" (`src/escrow.js:55-76`); fixed simulated setup (amount 500, deadlines 100/200 in simulated time units) matches README 23 and `src/browser-simulator.js:19-20, 73`. PASS. |
| H6 | Preview and Preprod: README 50 "Preview and Preprod are testnets wherever a later run names them"; no other surface names a network. PASS. |
| H7 | Pins: README 13, 19 (Compact 0.36.1, language 0.28.0, runtime 0.21.0); `package.json` compile `+0.36.1`, `@midnight-ntwrk/compact-runtime` 0.21.0; `pragma language_version 0.28` (contract 1). The app names no Midnight.js / Wallet SDK / DApp Connector / proof server / indexer pin (it uses none). PASS. |
| H8 | Footers: README 54-58 and `index.html:114-116` — both addresses byte-exact, @kshot9000, "Independent builder — not affiliated with the Midnight Foundation or IOG."; the browser test checks the rendered text (`roles.browser.mjs:128`). No off-policy wording in either address block. PASS. |
| H9 | Personal information: none in any surface checked. PASS. |

## 3. My simulator probes (own observation, not committed)

Run on the box against the compiled contract with `src/simulator.mjs` (same fixtures as `escrow.test.mjs`: deliveryEnd 100, reviewEnd 200, simulated time units). Scratch script only; nothing in `apps/escrow/` was changed.

| Probe | Steps | Observed |
| --- | --- | --- |
| P1 | fund at 0 → advance to 150 (past delivery) → `freelancerDispute` → `refundIfExpired` | dispute OK; refund rejects "Escrow is not funded"; phase 3 |
| P2 | fund, claim → advance to 250 (past review) → `clientDispute` → `releaseAfterReview` | dispute OK; release rejects "Escrow has no delivery under review" |
| P3 | arbiter-less escrow: fund → advance to 150 → `freelancerDispute` → refund / releaseAfterReview / acceptRelease / resolveDispute / clientDispute | dispute OK; all five reject ("not funded", "no delivery under review", "no delivery to accept", "This escrow has no arbiter", "Only a funded or delivered escrow can be disputed"); phase stays 3 |
| P4 | `refundIfExpired` at 100 and `releaseAfterReview` at 200 with an empty private state (no role secret) | both OK |
| P5 | fund, claim → advance to 500 → `acceptRelease` (client) | OK — acceptance has no deadline |

## 4. Tests

- `apps/escrow`: `npm ci`, `npm run compile` (compact 0.36.1, language 0.28.0, "Compiling 8 circuits"), `npm test` → **9 tests, 9 pass, 0 fail**; `npm run build` then `npm run test:browser` (Playwright 1.62.1, headless Chromium) → **3 tests, 3 pass, 0 fail**.
- Root `npm test` on `main` @ 11a4b3e → **296 tests, 296 pass**; with this brief and `tests/escrow-qa.test.mjs` → **302 tests, 302 pass, 0 fail**.
- Note: `.github/workflows/escrow.yml` runs only on changes under `apps/escrow/**`, so CI on this docs-only PR does not re-run the app tests; the counts above are my local runs.

## 5. Findings

| # | Severity | Where | Finding |
| --- | --- | --- | --- |
| F1 | Medium | RESOLVED 2026-12-23 by HUB-REBUILD-1 (the hub, the Ideas tagline and the backlog row now say no tokens move); originally `sites/hub/index.html:250`; `scripts/build-idea-pages.mjs:15`; `ideas/backlog.md:12` | Public copy reads as real custody and proven delivery: hub "Prove a milestone is funded and delivery approved", Ideas tagline "Release payment when delivery is accepted", backlog "funds proven locked, delivery proven". The built slice moves no tokens (lock, release and refund are state transitions; custody design still open) and a delivery claim proves only that a claim was made in the window. The app's own README and page say this correctly; the outward-facing lines do not. |
| F2 | Medium | RESOLVED 2026-12-26 by ESCROW-DISPUTE-1 (disputes now have deadlines and need an arbiter, and a new circuit, `settleUndecidedDispute`, ends a dispute the arbiter never decides; simulator only); originally `apps/escrow/README.md:39, 49`; `apps/escrow/contract/escrow.compact:143-155` | The dispute circuits have no deadline check, and the README does not state the consequences: a freelancer can dispute a funded escrow after the delivery deadline and so block `refundIfExpired` (P1); a client can dispute a delivered escrow after the review deadline and so block `releaseAfterReview` (P2); on an arbiter-less escrow either dispute is permanent — no circuit can move it out of Disputed (P3). The evidence row says "an arbiter-less escrow's dispute cannot be resolved by anyone" but not that this freezes the escrow for good. Docs gap now; whether to bound the dispute window or require an arbiter is a design call for the app owner. |
| F3 | Low | `apps/escrow/index.html:29, 47, 54-55` | The page never says the lifecycle and the two timer paths are invented (no official example ships them); only the README (5, 37-38) and contract comments do. Nothing on the page claims they are official, so this is a missing label, not an overstatement. |
| F4 | Low | RESOLVED 2026-12-26 by ESCROW-DISPUTE-1 (README and page say anyone can trigger the timer paths); originally `apps/escrow/README.md:23, 37-38`; `apps/escrow/index.html:47, 54-55` | `refundIfExpired` and `releaseAfterReview` have no role check — anyone can call them once the deadline passes (C6, C7, P4). The README lists the timer paths under the **Client** panel and the page puts both buttons there, which reads as client-only. |
| F5 | Low | `apps/escrow/index.html:105` | "The contract proves the agreed rules were followed" sits in a card whose first sentence says the slice generates no proofs. It is true of a deployed, proved contract, not of this simulator. |
| F6 | Low | `sites/hub/index.html:246, 248, 251`; `scripts/build-idea-pages.mjs:10, 26`; `apps/idea-lab/projects.mjs:65` | Status copy is stale: the hub card says "Idea" and "Concept · Asset and dispute design pending" though the dispute design is built and merged; the Ideas page labels #4 "Interactive concept" and does not link the built simulator (`compiledApps` lists only nightpass and silent-gavel); the Ideas Lab "next" step asks to "Model release and refund as mutually exclusive transitions", which the contract already does. |
| F7 | Low | RESOLVED 2026-12-26 by ESCROW-DISPUTE-1 (README says the deadlines are fixed at creation); originally `apps/escrow/README.md:37`; `apps/escrow/contract/escrow.compact:24, 131` | The review deadline is an absolute time sealed at creation, not a window counted from the delivery claim, so a late claim gets a shorter review window. The README ("the review deadline passes") is accurate but does not say this. |

## 6. Fix list (proposals only, not applied)

1. **File:** `sites/hub/index.html:250`, `scripts/build-idea-pages.mjs:15`, `ideas/backlog.md:12` — "Simulate a freelance escrow: lock against a committed amount, record a delivery claim and end released or refunded — state transitions only, no tokens move." Backlog: "lock proven against a committed amount, delivery claim recorded in the window, rates and history stay private". (F1)
2. **File:** `apps/escrow/README.md:39, 49` — add: "Disputes have no deadline: either party can dispute a funded or delivered escrow at any time, which blocks the other party's timer path. On an escrow created without an arbiter, a dispute is permanent — no circuit can release or refund it." Design follow-up for the app owner: bound the dispute window or require an arbiter. (F2)
3. **File:** `apps/escrow/index.html:47` — append: "The lifecycle and both timer paths are invented for this slice; no official example ships them." (F3)
4. **File:** `apps/escrow/README.md:23, 37-38` and `apps/escrow/index.html:47` — "Anyone can trigger the timer paths once their deadline passes; the Client panel holds the buttons for convenience." (F4)
5. **File:** `apps/escrow/index.html:105` — "On a deployed contract, the proof shows the agreed rules were followed — never that the work is satisfactory." (F5)
6. **File:** `sites/hub/index.html:246, 248, 251`, `scripts/build-idea-pages.mjs:10, 26`, `apps/idea-lab/projects.mjs:65` — status "Contract simulator", honesty line "Simulated contract · no tokens move · custody design open", add escrow to the compiled-simulator routes, and change "next" to the custody choice and a Preview (testnet) run. (F6)
7. **File:** `apps/escrow/README.md:37` — add: "Both deadlines are fixed at creation; the review window is not counted from the delivery claim." (F7)

Owners: items 2–5 and 7 sit in `apps/escrow/` (the packet keeps this sweep proposal-only, so a follow-up packet is needed); items 1 and 6 sit in Sol's hub and Ideas lane.

## NOT verified

- **Wallet, proof server, testnet:** no wallet, proof generation, proof server (`:6301`), indexer or Preview / Preprod (testnet) deployment was run; the app has none and this sweep added none. Proving cost and DUST fees for these circuits are unknown.
- **Real coin custody:** not designed in the app, so nothing about funded custody could be checked.
- **Hosted copy:** the escrow simulator is not in the Pages build (`compiledApps`), so no hosted copy exists to compare; the hub card was read from source only.
- **CI app job:** `escrow.yml` does not run on this docs-only PR; app counts are local only.
- **Accessibility:** nothing beyond the existing browser test (narrow viewport, keyboard roles).

---

Tip the builder — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000)

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
