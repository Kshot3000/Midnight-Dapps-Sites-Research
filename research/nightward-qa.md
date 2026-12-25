# GROK-47 — NightWard app docs and copy-accuracy sweep

**Checked:** 2026-11-29, about 19:45–20:30 CT (America/Chicago, UTC-6).
**Checked by:** Victor (Grok swarm, engineer seat).
**Under test:** `apps/nightward/` as it stands on `main` @ 50882c3: `README.md`, `contract/nightward.compact`, `src/simulator.mjs`, `src/browser-simulator.js`, `src/nightward.js`, `index.html`, the committed `dist/` build, `package.json`, `tests/nightward.test.mjs` and `tests/roles.browser.mjs`. Both slices are on `main`: the contract core + local simulator (CLAUDE-WARD-1, `73048b6`) and the three-role simulator UI (CLAUDE-WARD-2, `8f66441`); this sweep covers both. Also checked, because they describe the app publicly: backlog row #14 (`ideas/backlog.md:22`), the Ideas page entry (`apps/idea-lab/projects.mjs:229-246`; `scripts/build-idea-pages.mjs:10, 25`) and GROK-45's Dapp Auditor finding on this contract (`research/dapp-auditor-qa.md:18, 79`).
**Networks:** nothing in this sweep touched a chain, wallet, indexer or proof server (the stack's proof server is reached on `:6301` in this repo; nothing here calls it). No live Preview (testnet) run exists for this app and none is claimed. The README lists real proving and a Preview testnet run as open later work (README 62). Preview and Preprod are **testnets**.
**Compared against:** the compiled contract (`compact compile +0.36.1`, 6 circuits), the generated `managed/nightward/contract/index.js`, the app tests and my own simulator probes (section 3). Pins from the verified ledger 9 pin sheet ([`stack-versions.md`](stack-versions.md)): Compact 0.36.1 (language 0.28.0, Compact runtime 0.21.0), Midnight.js 5.0.1, Wallet SDK 2.0.1, DApp Connector 4.1.0, proof server 9.0.2, indexer 4.4.101, ledger 9. The app names Compact 0.36.1, language 0.28.0 and runtime 0.21.0 (README 21, 27; `package.json`), which match; it names no other pin.

Method: the GROK-10 / GROK-14 / GROK-26 / GROK-46 method ([`blackbox-qa.md`](blackbox-qa.md), [`eligibility-qa.md`](eligibility-qa.md), [`privacy-score-qa.md`](privacy-score-qa.md)): every claim and label checked against the code it rests on, with `file:line` evidence. This is a read-only audit: I did not change `apps/nightward/`, `apps/dapp-auditor/`, `apps/idea-lab/`, `scripts/`, `sites/` or `ideas/`. Every fix below is a **proposal only**.

**Update 2026-12-25 (WARD-BIND-1):** F1–F3 and F5–F8 are resolved in `apps/nightward/`. The contract now derives a request key from the asker, the scope it checks, a nonce and, for a licence, the payment, under a separate tag for each kind of answer, and records that key in `acceptedRequests`. Licences are stored under their request key with the purpose. The rest of this brief, including its line numbers and probes, describes the contract as it was when checked. F4 (backlog wording) and F9 (Ideas page) are outside that change.

## Summary

- **9 findings: 1 High, 3 Medium, 5 Low.** No footer, pin, Tip-wording or personal-information defect. README, `index.html` and `dist/index.html` footers are byte-exact with @kshot9000 and the independence line.
- **The honesty boundary is held, word for word, on all three surfaces.** A consent proof shows the issuer attested the consent, not that it was informed, freely given or lawful, and is not legal compliance (README 9; `index.html:107-108`; contract 24-30); records never on Midnight (README 10); revocation cannot claw back delivered data or erase recorded licences (README 11, asserted by `tests/nightward.test.mjs:177-202`); holder-mediated disclosure, no viewing keys, no silent checks (README 12; `index.html:61`); licence payments are public simulator stand-ins and no tokens move (README 13; `nightward.js:77`). No copy softens any of these.
- **High (F1):** the asked scope is not bound to the challenge and not recorded. `presentCriteria` and `presentAudit` take the purpose and class as caller-supplied arguments, compare them to the holder's witnesses, and record only the challenge (contract 152-157, 181-186). A purpose-1 donor can get a challenge accepted that a buyer issued for purpose 2, and the ledger shows the same thing as a true in-scope answer (P1). README 3 ("a buyer can then be shown a yes/no that a live consent covers the scope they are asking about") holds only if the buyer separately trusts which arguments were proved. Same class as GROK-43's payroll High.
- **Medium (F2):** a licence records `scopeClass` and payment only: no purpose and no link to the consent it was recorded against (contract 38-41, 171). Two licences for different purposes record identically (P2). **Medium (F3):** the hero says "proven in circuit" (`index.html:29`) and the status messages say "Consent proven" / "Audit presentation proven" (`nightward.js:67-79`) in a simulator that generates no proofs. **Medium (F4):** backlog row #14 still says "Idea" and that criteria, consent and payment "are proven on-chain" and "only the licensed buyer receives the scoped subset" — nothing is proven on a chain and this slice models no delivery.
- **Live status:** honest. Every surface says local simulator; "Preview testnet" appears only as open later work (README 62). The browser test enforces no off-origin requests (`tests/roles.browser.mjs:133`).

## 1. Consent surface vs the code

| # | Claim (where) | Code | Tests | Result |
| --- | --- | --- | --- | --- |
| C1 | Grant is issuer-only; commitment = holder secret + purpose + class, all off-ledger; window end bound into the leaf (README 42, 53) | `requireIssuer` 91-93; `consentCommitment` 77-81; `consentLeaf` 86-89; `grant` 95-107 | `nightward.test.mjs:28-66` | PASS |
| C2 | Scope bound into the commitment as witnesses, never circuit arguments or ledger fields (README 3, 42; contract 70-76) | `holderPurpose` / `holderCriteriaClass` witnesses 56-57; recomputed in `requirePresentable` 143 | `nightward.test.mjs:94-107` | PASS |
| C3 | Present criteria: fresh nonzero challenge, leaf in the active tree, window not ended, committed scope equals asked scope exactly; the only answer is the circuit succeeding (README 43) | `requireScope` 128-131; `requirePresentable` 138-148; `presentCriteria` 152-157 | `nightward.test.mjs:68-92` | PASS (notes: F1, F6) |
| C4 | "A buyer can then be shown a yes/no that a live consent covers the scope they are asking about" (README 3; `index.html:29`) | the asked scope is a caller argument, not bound to the challenge, not written to the ledger | — | FAIL (F1) |
| C5 | Out of scope rejects and consumes nothing (README 44, 55) | asserts precede `acceptedChallenges.insert` 155, 173, 184 | `nightward.test.mjs:78-92`; `roles.browser.mjs:90` | PASS |
| C6 | Licence: fresh id, positive disclosed payment, records id + asked scope class + payment; duplicate ids reject (README 45, 57) | `licence` 163-175 | `nightward.test.mjs:109-123` | PASS (notes: F2) |
| C7 | "A licence was recorded against it" (contract 15) | `LicenceRecord` carries no purpose and no consent reference 38-41 | — | FAIL (F2) |
| C8 | One answer per fresh challenge across all presentation types (README 46, 59; `index.html:74`) | one shared `acceptedChallenges` set 50 | `nightward.test.mjs:143-153` | PASS (notes: F5) |
| C9 | Revoke / expiry: presentations and licences fail after revocation or past the window end; self-extended window fails the path check; recorded licences stay (README 47, 60) | `revoke` 109-117; expiry 142; leaf binding 144-147 | `nightward.test.mjs:155-202` | PASS (notes: F6) |
| C10 | Records, donor and un-asked scope never in public ledger fields (README 58) | ledger fields 43-52 hold commitments, status, licences, challenges, counters | `nightward.test.mjs:125-141` (key-name check, F8) | PASS (notes: F7, F8) |

## 2. Honesty labels, live status, pins, footers

| # | Check (where) | Result |
| --- | --- | --- |
| H1 | Consent proof is attestation only, never informed / freely given / lawful consent or legal compliance: README 9; `index.html:107-108`; contract 24-27 | PASS |
| H2 | Records and donor identity never on-chain: README 10; `index.html:103-104`; metadata caveat "Transaction timing and metadata can still reveal patterns" (`index.html:106`) | PASS |
| H3 | Revocation cannot claw back delivered data, prove deletion or erase recorded licences: README 11; `index.html:108`; `nightward.js:61-62` | PASS (notes: F2 — with no consent reference, nothing on the ledger says which licences relied on the revoked consent) |
| H4 | Holder-mediated disclosure, no viewing keys, no silent checks: README 12; `index.html:61`; contract 22 | PASS |
| H5 | Licence payments are public simulator stand-ins, no tokens move: README 13, 31; `index.html:74`; `nightward.js:77` | PASS |
| H6 | Simulated labelled simulated: "Local simulation" badge and no-proofs line (`index.html:27, 30`); README 5, 31 | PASS (notes: F3) |
| H7 | Live status: no Preview (testnet) run claimed; README 62 lists it as open | PASS |
| H8 | Pins: Compact 0.36.1 / language 0.28.0 / runtime 0.21.0 (README 21, 27; `package.json` compile script) | PASS |
| H9 | Footers: README 66-70, `index.html:117-119`, `dist/index.html:117-119` — both addresses byte-exact, @kshot9000, independence line; no donation wording | PASS |
| H10 | Personal information: none on the app surfaces | PASS |
| H11 | Backlog row and Ideas page describe the built app | FAIL (F4, F9) |

## 3. My probes (own observation, not committed)

Run with `node` against `src/simulator.mjs` on `main` @ 50882c3 after `npm run compile` (Compact 0.36.1). Fixture bytes only; nothing written to the repo.

| # | Probe | Output |
| --- | --- | --- |
| P1 | Alice holds purpose 1 / class 1. Treat challenge 10 as a buyer's question about purpose 2; Alice answers it with arguments (1, 1) | accepted; `acceptedChallenges` holds challenge 10, `presentationCount` 1 — no scope recorded, identical to a true answer |
| P2 | Licence by Alice (purpose 1 / class 1) and by a donor with purpose 2 / class 1 | both record `{ scopeClass: 1n, payment: 250n }` — the purpose is not on the ledger |
| P3 | A second donor answers a challenge first, then Alice answers the same challenge | Alice rejected: "Challenge has already been used" — any live holder can spend any challenge |
| P4 | Window end 3; advance to epoch 3; present; then grant with window end 3 at epoch 3 | present succeeds at epoch 3; grant rejects "Consent window must end in the future" — the window includes its end epoch |
| P5 | Generated `managed/nightward/contract/index.js` for `licence` / `presentAudit` | the circuit arguments (incl. purpose, class, window end) are the proof's `input`; whether a deployed transaction exposes them to the buyer is NOT verified |
| P6 | `auditContract()` from `apps/dapp-auditor/src/auditor.mjs` on `nightward.compact` | still 2 × `witness-disclosed` on `requireScope` (`holderPurpose`, `holderCriteriaClass`) — GROK-45 F2's false positive reproduces on `main`; the contract only discloses the comparison results |
| P7 | `npm run build` | rebuilds `dist/` byte-identically to the committed copy (clean `git status`) |

## 4. Tests

- `apps/nightward`: `npm ci`, `npm run compile` (compactc 0.36.1, 6 circuits), `npm test` → **11 tests, 11 pass, 0 fail** (node v24.22.1); `npm run build` clean; `npm run test:browser` (Playwright, Chromium) → **4 tests, 4 pass, 0 fail**.
- Root `npm test` with the claim commit only → **332 tests, 332 pass**; with this brief and `tests/nightward-qa.test.mjs` → **337 tests, 337 pass, 0 fail**.
- Note: there is no `.github/workflows/nightward.yml`, so CI never compiles or tests NightWard; the app counts above are my local runs only (F9 note; workflow files not touched).

## 5. Findings

| # | Severity | Where | Finding |
| --- | --- | --- | --- |
| F1 | High | **RESOLVED 2026-12-25.** `apps/nightward/contract/nightward.compact:128-131, 152-157, 181-186`; `apps/nightward/README.md:3, 43` | The asked scope (purpose, class) is a caller-supplied argument, not bound to the challenge and not recorded; only the challenge is stored. A holder can answer a buyer's or auditor's challenge with their own scope and the ledger shows the same as an in-scope answer (P1). The buyer learns "some live consent answered" unless it trusts the arguments out of band. |
| F2 | Medium | **RESOLVED 2026-12-25.** `apps/nightward/contract/nightward.compact:15, 38-41, 171`; `apps/nightward/README.md:45` | A licence records `scopeClass` and payment, but not the purpose or any consent reference. Licences for different purposes are indistinguishable (P2), and "a licence was recorded against it" (contract 15) is not something the ledger can show. |
| F3 | Medium | **RESOLVED 2026-12-25.** `apps/nightward/index.html:29`; `apps/nightward/src/nightward.js:67-79` | "Proven in circuit" in the hero and "Consent proven" / "Audit presentation proven" status messages, in a simulator that generates no proofs (`index.html:30`). The next line corrects the hero; the status messages are never corrected. |
| F4 | Medium | `ideas/backlog.md:22` | Row #14 still says "Idea", and says criteria, consent and licence payment "are proven on-chain", "only the licensed buyer receives the scoped subset" and "regulators audit consent proofs". The app is built (CLAUDE-WARD-1 + 2), proves nothing on a chain, models no delivery, and an audit is a holder-mediated presentation. |
| F5 | Low | **RESOLVED 2026-12-25.** `apps/nightward/contract/nightward.compact:138-141` | A challenge is bound to no asker and no holder, so any live holder can spend another party's challenge first (P3). Replay protection holds; this is a griefing path the README does not mention. |
| F6 | Low | **RESOLVED 2026-12-25.** `apps/nightward/index.html:47`; `apps/nightward/src/nightward.js:63-64`; contract 142 | "Consent windows end at epoch 3": presentations still succeed at epoch 3 and fail from epoch 4 (P4). The window is inclusive; "end at epoch 3" reads as expired at 3. |
| F7 | Low | **RESOLVED 2026-12-25.** `apps/nightward/index.html:47`; `apps/nightward/src/nightward.js:52-59` | "Only the commitment lands on the ledger" / "Only the commitment is public" on grant: the window-end epoch, slot and active flag land too (contract 105). The privacy card (`index.html:106`) and README 58 say so correctly. |
| F8 | Low | **RESOLVED 2026-12-25.** `apps/nightward/tests/nightward.test.mjs:125-141` | The privacy guard checks that the ledger has no key named `records`, `dataset`, `donor`, `holderPurpose` or `holderCriteriaClass`. The ledger shape is fixed by the contract, so this cannot fail; it does not scan ledger values for the secret or scope witnesses. |
| F9 | Low | `apps/idea-lab/projects.mjs:229-246`; `scripts/build-idea-pages.mjs:10`; `.github/workflows/` (no `nightward.yml`) | The Ideas page still runs a purpose-list toy and never links the built app; NightWard is not in `compiledApps`, so no hosted copy exists. No CI workflow compiles or tests the app (flagged, not edited). |

## 6. Fix list (proposals only, not applied)

1. **File:** `apps/nightward/contract/nightward.compact:152-157, 181-186`: bind the asked scope to the challenge — record `acceptedChallenges` as a map `challenge → (purpose, criteriaClass)`, or derive the stored nonce as `persistentHash(challenge, purpose, criteriaClass)` so the asker can check its own question; until then, README 3 and 43: "the buyer must check that the proof was for the scope it asked; the ledger records only that the challenge was answered". (F1)
2. **File:** `apps/nightward/contract/nightward.compact:38-41, 171`: add `purpose` to `LicenceRecord` (and, if wanted, a per-consent licence nullifier); otherwise reword contract 15 and README 45 to "a licence id, the asked class and a public payment are recorded after an in-scope presentation". (F2)
3. **File:** `apps/nightward/index.html:29` and `apps/nightward/src/nightward.js:67-79`: "a yes/no the circuit checks (simulated here — no proofs)"; status "Consent check passed in the simulator for this challenge" / "Audit check passed in the simulator". (F3)
4. **File:** `ideas/backlog.md:22`: status "Built (CLAUDE-WARD-1 + CLAUDE-WARD-2, local simulator)"; "criteria, active consent and a licence record are checked in circuit (simulated; no proofs or delivery yet)"; "auditors get a holder-mediated presentation on demand". (F4)
5. **File:** `apps/nightward/README.md:43`: add "a challenge is not bound to the asker, so any live holder can spend it first; askers should issue a new one". (F5)
6. **File:** `apps/nightward/index.html:47` and `apps/nightward/src/nightward.js:63-64`: "Consent windows last through epoch 3". (F6)
7. **File:** `apps/nightward/index.html:47` and `apps/nightward/src/nightward.js:52-59`: "Only the commitment and its status record (window end, active flag) land on the ledger". (F7)
8. **File:** `apps/nightward/tests/nightward.test.mjs:125-141`: serialise the ledger state and assert no holder secret, issuer secret or witness-only bytes appear in it. (F8)
9. **File:** `apps/idea-lab/projects.mjs:229-246` and `scripts/build-idea-pages.mjs:10`: link `apps/nightward/` and add `"nightward"` to `compiledApps` once hosting is wanted; for CI, a `nightward.yml` like `payroll.yml` is a workflow change for the owner to make (not edited here). Separately, GROK-45 fix 2 (`apps/dapp-auditor/src/auditor.mjs:115`) still applies (P6). (F9)

Owners: items 1–3 and 5–8 sit in `apps/nightward/` (Muse's CLAUDE-WARD lane; a follow-up packet is needed). Item 4 sits in `ideas/`, item 9 in the Ideas lane and the workflow owner's lane.

## NOT verified

- **Wallet, proof server, testnet:** I ran no wallet, proof generation, proof server (`:6301`), indexer or Preview / Preprod (testnet) deployment. The app has none and this sweep added none. Whether a deployed transaction exposes the asked scope to the buyer (P5) is not verified.
- **Legal surface:** whether any consent wording meets any jurisdiction's law is out of scope; I checked only that the copy never claims it does.
- **Delivery:** the slice models no off-chain delivery, so nothing about delivery channels was tested.
- **Hosted copy:** NightWard is not in the Pages build, so no hosted copy exists to compare; I read the committed `dist/` only.
- **CI app job:** no NightWard workflow exists, so the app counts are local only.

---

Tip the builder — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000)

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
