# GROK-43 — Private Payroll Proof app docs and copy-accuracy sweep

**Checked:** 2026-11-29, about 15:50–16:05 CT (America/Chicago, UTC-6).
**Checked by:** Victor (Grok swarm, engineer seat).
**Under test:** `apps/payroll/` as it stands on `main` @ 33ba099: `README.md`, `index.html`, `contract/payroll.compact`, `src/simulator.mjs`, `src/browser-simulator.js`, `src/payroll.js`, `package.json`, `tests/payroll.test.mjs` and `tests/roles.browser.mjs` (backlog idea #6, Private Payroll Proof — contract core CLAUDE-PAY-1 and three-role simulator UI CLAUDE-PAY-2; feasibility brief GROK-25, [`payroll-proof-feasibility.md`](payroll-proof-feasibility.md)). Also checked, because they describe the app publicly: the hub card (`sites/hub/index.html:280-295`), the Ideas page entry (`scripts/build-idea-pages.mjs:10, 17, 32`; `apps/idea-lab/projects.mjs:97-115`) and backlog row #6 (`ideas/backlog.md:14`).
**Networks:** nothing in this sweep touched a chain, wallet, indexer or proof server (the stack's proof server is reached on `:6301` in this repo; nothing here calls it). The app runs the compiled contract in the local Compact runtime against a **simulated** ledger with an issuer-advanced epoch counter. Preview and Preprod are **testnets**; the app README names them only as testnets for later work.
**Compared against:** the compiled contract (`compact compile +0.36.1`, language 0.28.0, "Compiling 5 circuits"), the app tests, my own read-only simulator probes (section 3), the GROK-25 feasibility brief, and the verified ledger 9 pin sheet ([`stack-versions.md`](stack-versions.md)): Compact 0.36.1 (language 0.28.0, Compact runtime 0.21.0), Midnight.js 5.0.1, Wallet SDK 2.0.1, DApp Connector 4.1.0, proof server 9.0.2, indexer 4.4.101, ledger 9.

Method: the GROK-10 / GROK-14 / GROK-26 / GROK-41 / GROK-42 method ([`blackbox-qa.md`](blackbox-qa.md), [`escrow-qa.md`](escrow-qa.md), [`eligibility-qa.md`](eligibility-qa.md)): every claim and label checked against the code it rests on, with `file:line` evidence. This is a read-only audit: I did not change `apps/payroll/`, `sites/`, `scripts/`, `apps/idea-lab/` or `ideas/`. Every fix below is a **proposal only**.

**Circuit names, noted rather than assumed.** The packet says "issue / present salary / present tenure / revoke / advanceEpoch". In the code the salary circuit is named `presentCompensation`, not "present salary"; the others are `issue`, `presentTenure`, `revoke` and `advanceEpoch`. These are 5 impure circuits, matching the compiler's count. There are also 3 exported pure circuits (`issuerKey`, `credentialCommitment`, `credentialLeaf`), two internal helpers (`requireIssuer`, `requirePresentable`) and 5 witnesses (`issuerSecret`, `holderSecret`, `holderSalary`, `holderTenureMonths`, `holderPath`). No surface invents a circuit that does not exist.

## Summary

- **10 findings: 1 High, 2 Medium, 7 Low.** No circuit-surface, witness, pin, network-label, footer or personal-information defect. Both attested facts are witnesses on every path: neither is ever a circuit argument and neither is a ledger field. Each presentation recomputes the full commitment from both witnesses, so the un-asked fact stays private. Both footers are byte-exact with @kshot9000 and the independence line.
- **The fixed simulated setup matches the code exactly:** Alice attested salary 85000 / tenure 30 months, Bob 42000 / 8 months, public policies salary >= 50000 and tenure >= 24 months, credentials expiring at epoch 3 (`src/browser-simulator.js:14-16, 62-63`; README 25; `index.html:47, 75`). No mismatch.
- **High (F1):** the threshold — and even which fact is being tested — is not bound to the verifier's challenge. `presentCompensation` and `presentTenure` take the threshold as an argument the **holder** supplies, and both write the challenge into one shared `acceptedChallenges` `Set<Bytes<32>>`; no ledger field records the threshold or the circuit. Probes P1 and P2: Bob (attested 42000 / 8 months) fails the verifier's challenge at 50000, then answers the **same** challenge at 40000 and it is accepted; on a fresh challenge he gets it accepted through `presentTenure` at 1 month. A verifier reading the ledger sees "challenge accepted" either way. The README ("The verifier learns that the threshold was met for its challenge") and the page ("Public on a deployed contract: … the verifier's thresholds") overstate this. This is the same open item GROK-42 found in the Eligibility widget (its F1); the browser UI hides it by hard-coding both thresholds.
- **Medium (F2):** "the employer never revealed" is stated without GROK-25's caveat that one issuer means one contract, and the contract address names the issuer. The employer stays hidden only behind a pooled payroll provider or an (invented) issuer registry.
- **Medium (F3):** GROK-25's repeated-query (threshold-narrowing) leak is not stated on any app surface. "The boolean is the whole answer" holds per challenge, not per sequence.
- **Live status:** honest. README 59 lists "Real proving and a Preview testnet run" as **Open** later work; no surface contradicts it, and no surface presents simulated or modelled data as live.
- **Passes:** domain-separated hashes (`payroll:issuer:v1` / `payroll:credential:v1` / `payroll:leaf:v1`); the commitment binds the secret and both facts; the leaf binds the expiry; a below-threshold presentation consumes nothing; a replayed accepted challenge rejects; expiry is the NightPass issuer-advanced epoch counter and no surface calls it a wall-clock or block-height expiry; salary is whole currency units per year "by simulator convention only" (README 7). Holder-mediated, boolean-only, attestation-is-not-verification and who-can-honestly-issue lines all appear on the README; the page carries the first three.

## 1. Circuit surface vs the compiled contract

| # | Claim (where) | Code | Tests | Result |
| --- | --- | --- | --- | --- |
| C1 | The constructor seals a nonzero issuer digest; the hash domains are separate (README 36; contract 57-77) | constructor `payroll.compact:51-55`; `issuerKey` 57-59, `credentialCommitment` 65-69, `credentialLeaf` 74-77 use the `payroll:issuer:v1` / `payroll:credential:v1` / `payroll:leaf:v1` pads | `payroll.test.mjs:27` | PASS |
| C2 | Issue is issuer only; only the commitment goes on the ledger; expiry is bound into the Merkle leaf (README 36; `index.html:47`) | `issue` 83-95: `requireIssuer`, nonzero, not already issued, `expiry > epoch`, capacity 1024, leaf = `credentialLeaf(commitment, expiry)`; the `CredentialStatus` record holds slot / active / expiry only | `payroll.test.mjs:42, 57` | PASS (see F10) |
| C3 | Revoke is issuer only; the leaf leaves the active tree; "the step an issuer takes when employment ends" (README 39; `index.html:47`) | `revoke` 97-105: `requireIssuer`, must exist and be active, `insertIndexDefault(slot)`, record set to `active: false` | `payroll.test.mjs:162` | PASS |
| C4 | Advance epoch is issuer only (README 25) | `advanceEpoch` 107-110: `requireIssuer`, `epoch.increment(1)` | `payroll.test.mjs:42` | PASS |
| C5 | Both facts are witnesses, never circuit arguments and never ledger fields (README 3, 25; `index.html:61, 101`; contract 11-14) | `witness holderSalary(): Uint<64>` (47), `witness holderTenureMonths(): Uint<64>` (48); `presentCompensation(challenge, minSalary, expiresAtEpoch)` (132) and `presentTenure(challenge, minTenureMonths, expiresAtEpoch)` (146) take neither fact; the ledger fields (37-43) are issuerDigest, issuedCount, epoch, credentials, activeCredentials, acceptedChallenges, acceptedCount; the only disclosures touching a fact are `disclose(salary >= minimum)` (136) and `disclose(tenure >= minimum)` (150) | `payroll.test.mjs:123` | PASS |
| C6 | The threshold is the verifier's disclosed public policy (README 37; `index.html:75, 103`) | `disclose(minSalary)` (133) / `disclose(minTenureMonths)` (147) feed only the `minimum > 0` and comparison asserts; neither is written to the ledger or tied to the challenge, and both circuits share one `acceptedChallenges` set (138, 152) | `payroll.test.mjs:92` (Bob meets 6 months on a fresh challenge) | FAIL (F1) |
| C7 | Each presentation recomputes the full commitment from both witnesses, so the un-asked fact stays private (README 37; `index.html:61`; contract 142-145) | `requirePresentable` 118-128 recomputes `credentialCommitment(holderSecret(), holderSalary(), holderTenureMonths())` (123) on both paths | `payroll.test.mjs:92, 103` | PASS |
| C8 | Fresh nonzero challenge, accepted once; replay rejects (README 37; `index.html:75`) | 120-121 and 138 / 152: nonzero, `!acceptedChallenges.member`, inserted only on success | `payroll.test.mjs:67`; `roles.browser.mjs:55` | PASS (see F4, F7) |
| C9 | Below threshold rejects and consumes nothing (README 38; `index.html:61`) | the comparison assert (136 / 150) runs before the insert (138 / 152); a failed assert aborts the whole call | `payroll.test.mjs:79`; `roles.browser.mjs:83` | PASS |
| C10 | Expiry is the NightPass issuer-advanced epoch counter, never a wall clock; a holder cannot extend it (README 36, 39; contract 24-29) | `epoch` is a `Counter` advanced only by `advanceEpoch`; check `epoch <= expiresAtEpoch` (122); expiry is bound into the leaf (124) | `payroll.test.mjs:141`; `roles.browser.mjs:109` | PASS (see F8) |

## 2. Honesty labels, setup, pins, footers

| # | Check (where) | Result |
| --- | --- | --- |
| H1 | Holder-mediated disclosure only: README 43 "There is no passive employer feed and no viewing key … A verifier cannot query this contract about a person who is not there"; `index.html:61, 105`; contract 16-18. Every presentation needs the holder's witnesses, so no circuit answers for an absent holder. PASS. |
| H2 | The boolean is the whole answer: README 44 ("not the salary, not the tenure, not the employer's identity (only the issuer's key digest is on the ledger)"); `index.html:29, 75`; success messages `src/payroll.js:65, 69`. True per challenge for the facts. The threshold binding (F1), the contract address naming the issuer (F2) and narrowing across challenges (F3) are not stated. PASS (notes). |
| H3 | Attestation is not verification: README 5, 45 ("A proof shows the issuer *attested* the fact … It does not show the underlying payroll record was honest"); `index.html:105`; contract 20-22. PASS. |
| H4 | Who can honestly issue: README 46 (employer or payroll provider from its own records; a bank attests deposit regularity, "a different fact"); `index.html:47` names "an employer or payroll provider". PASS. |
| H5 | Fixed simulated setup: README 25 (Alice 85000 / 30 months, Bob 42000 / 8 months, salary >= 50000, tenure >= 24 months, expiry epoch 3) matches `src/browser-simulator.js:14-16, 62-63` and `index.html:47, 75`. The secrets are random per session. The app tests use the same pair (README 53-54). PASS. |
| H6 | Simulated labelled simulated: `index.html:27` "Local simulation", 30, 47, 87 "Simulated ledger"; every issuer message says "in the simulated ledger" (`src/payroll.js:54-60`); README 5, 25, 47. "Salary threshold proven" / "Tenure threshold proven" are used in a slice that generates no proofs (F9). PASS (notes). |
| H7 | Live status: README 59 "Proving, live run — Open. Real proving and a Preview testnet run are separate later work." No app surface claims a deployment, proof or testnet run. README 7 correctly says GROK-25's brief "has since merged" (PR #160, merged). README 61 calls the Eligibility widget "(CLAUDE-ELIG-1, in review)" — merged (PR #147) — and does not link NightPass (F5). PASS (notes). |
| H8 | Preview and Preprod: README 47 "Preview and Preprod are testnets wherever a later live slice names them", README 59 "a Preview testnet run". No other surface names a network. PASS. |
| H9 | Pins: README 15, 21 (Compact 0.36.1, language 0.28.0, runtime 0.21.0); `package.json` compiles with `+0.36.1` and pins `@midnight-ntwrk/compact-runtime` 0.21.0; `pragma language_version 0.28` (contract 1). The app names no Midnight.js / Wallet SDK / DApp Connector / proof server / indexer pin (it uses none). PASS. |
| H10 | Footers: README 63-67 and `index.html:114-116` carry both addresses byte-exact, @kshot9000 and "Independent builder — not affiliated with the Midnight Foundation or IOG."; the browser test checks the rendered text (`roles.browser.mjs:144`). PASS. |
| H11 | Personal information: none in any surface checked. PASS. |

## 3. My simulator probes (own observation, not committed)

I ran these on the box against the compiled contract with `src/simulator.mjs`, using the app's fixtures (Alice 85000 / 30 months, Bob 42000 / 8 months, expiry epoch 3). It was a scratch script only; nothing in `apps/payroll/` was changed.

| Probe | Steps | Observed |
| --- | --- | --- |
| P1 | Bob presents salary on challenge A at 50000 → Bob presents salary on the same challenge A at 40000 → Alice presents salary on challenge A at 50000 | first rejects "Salary does not meet the threshold"; second **OK** (challenge recorded as accepted); third rejects "Verifier challenge has already been used" |
| P2 | Bob answers a fresh challenge B with `presentTenure` at 1 month | **OK**; `acceptedCount` 2; the ledger keys (issuerDigest, issuedCount, epoch, credentials, activeCredentials, acceptedChallenges, acceptedCount) hold no threshold and no circuit field |
| P3 | Alice presents salary on challenge C at 50000 → Alice presents tenure on the same challenge C at 24 | first OK; second rejects "Verifier challenge has already been used" |
| P4 | Advance to epoch 3 → Alice presents; advance to epoch 4 → Alice presents | epoch 3 OK; epoch 4 rejects "Credential has expired" |
| P5 | Re-issue Alice's commitment with expiry 5 (still active) → revoke → re-issue again → present tenure at threshold 0 | both re-issues reject "Credential commitment has already been issued"; threshold 0 rejects "Threshold must be positive" |

## 4. Tests

- `apps/payroll`: `npm ci`, `npm run compile` (compact 0.36.1, "Compiling 5 circuits"), `npm test` → **10 tests, 10 pass, 0 fail**; `npm run build` then `npm run test:browser` (Playwright 1.62.1, headless Chromium) → **4 tests, 4 pass, 0 fail**.
- Root `npm test` on `main` @ 33ba099 → **308 tests, 308 pass**; with this brief and `tests/payroll-qa.test.mjs` → **315 tests, 315 pass, 0 fail**.
- Note: `.github/workflows/payroll.yml` runs only on changes under `apps/payroll/**`, so CI on this docs-only PR does not re-run the app tests. The counts above are my local runs.

## 5. Findings

| # | Severity | Where | Finding |
| --- | --- | --- | --- |
| F1 | High | `apps/payroll/contract/payroll.compact:42, 132-154`; `apps/payroll/README.md:37, 44`; `apps/payroll/index.html:75, 103` | The threshold is a holder-supplied circuit argument, and the salary and tenure circuits share one challenge set. Neither the threshold nor the circuit used is bound to the challenge or recorded on the ledger; `acceptedChallenges` stores only the nonce. A below-policy holder can answer the verifier's challenge at a lower threshold (P1) or with the other fact at threshold 1 (P2), and it is recorded as accepted; that also consumes the challenge for an eligible holder. The README says the verifier "learns that the threshold was met for its challenge", and the page lists "the verifier's thresholds" as "Public on a deployed contract", but no ledger field carries them. The browser UI hides this by hard-coding 50000 and 24 (`src/browser-simulator.js:14-15, 114, 118`). The app test at `payroll.test.mjs:92` exercises the lower-threshold path on a fresh challenge. I did not check whether a deployed transaction exposes the disclosed argument to an observer (no testnet run). Same open item as GROK-42 F1 in the Eligibility widget. |
| F2 | Medium | `apps/payroll/README.md:3, 44`; `apps/payroll/index.html:29, 47, 75`; `apps/payroll/src/payroll.js:54, 58, 65, 69`; `research/payroll-proof-feasibility.md:13, 54` | "Without revealing the employer" / "the employer never revealed" is stated flatly. GROK-25: one issuer means one contract, and the public contract address names the issuer, so a proof against an employer's own contract says "an employee of this employer". Only a pooled payroll provider (which names the provider) or an invented issuer registry hides the employer. The README's "only the issuer's key digest is on the ledger" is true of the ledger fields but not of the contract address. |
| F3 | Medium | `apps/payroll/README.md:44`; `apps/payroll/index.html:75`; `research/payroll-proof-feasibility.md:78-80, 121` | GROK-25's repeated-query leak is not stated: a verifier (or verifiers comparing notes) asking ≥ 50,000, ≥ 75,000, ≥ 62,500 … binary-searches the salary. GROK-25 says copy must read "each proof reveals one yes/no to one verifier, in public". Neither surface says so. |
| F4 | Low | `apps/payroll/index.html:74-75`; `apps/payroll/src/browser-simulator.js:108-119` | The Verifier panel is titled "Ask two booleans" but issues one challenge; once a salary answer is accepted, a tenure answer on the same challenge rejects "already been used" (P3), so the verifier needs a second "New challenge" for the second boolean. Nothing in the copy says so, and the ledger does not record which boolean an accepted challenge answered (see F1). |
| F5 | Low | `apps/payroll/README.md:61` | Stale status: "Eligibility widget (CLAUDE-ELIG-1, in review)" — merged (PR #147; `apps/eligibility/` is on `main` and is not linked). NightPass (CLAUDE-NP-1) is merged but not linked (`apps/nightpass/`). |
| F6 | Low | `sites/hub/index.html:282, 284-285`; `scripts/build-idea-pages.mjs:10, 32`; `ideas/backlog.md:14` | Stale public status: the hub card says "Idea" and "Concept · Attestation design pending" though the contract core and simulator UI are merged and GROK-25 covered issuer design. The Ideas page labels #6 "Interactive concept" and does not link the built simulator (`compiledApps` lists only nightpass and silent-gavel). The hub ("keeping identity and exact pay private") and backlog row #6 ("without revealing employer") carry the F2 overstatement. |
| F7 | Low | `apps/payroll/index.html:75` | "An accepted answer cannot be replayed — here or anywhere else" overstates it. Replay protection is the one contract's `acceptedChallenges` set, and challenges are not bound to a verifier (see F1). A different contract or verifier does not see it. |
| F8 | Low | `apps/payroll/index.html:47`; `apps/payroll/src/payroll.js:62` | "Credentials expire at epoch 3" reads as invalid at epoch 3. The contract accepts through epoch 3 (`epoch <= expiresAtEpoch`) and rejects from epoch 4 (P4). README 39 ("once the epoch passes the credential's expiry") is accurate. |
| F9 | Low | `apps/payroll/src/payroll.js:65, 67, 69, 71` | The holder's success messages "Salary threshold proven" / "Tenure threshold proven" appear in a slice whose page says it "generates no proofs" (`index.html:30`). The Bob variants (67, 71) are unreachable under the fixed thresholds (Bob is below both). |
| F10 | Low | `apps/payroll/README.md:39`; `apps/payroll/contract/payroll.compact:87` | "Refreshes them by re-issuing" omits that the same commitment can never be issued twice, active or revoked (P5): a refresh needs a new commitment (new holder secret or new facts), and the old credential stays presentable until its expiry unless the issuer revokes it. Not documented. |

## 6. Fix list (proposals only, not applied)

1. **File:** `apps/payroll/README.md:37, 44` and `apps/payroll/index.html:75, 103`: until the contract binds the policy, say "The threshold and the fact tested are chosen in the holder's call and are not recorded on the ledger; in this slice the verifier must check the policy it asked for itself." Design follow-up for the app owner: bind the policy to the challenge (for example a verifier-side `requestProof(challenge, kind, threshold)` circuit that stores the triple, or make `acceptedChallenges` a `Map<Bytes<32>, …>` that records the circuit and threshold met). Drop "the verifier's thresholds" from "Public on a deployed contract" or make it true. (F1)
2. **File:** `apps/payroll/README.md:3, 44`, `apps/payroll/index.html:29, 47, 75` and `apps/payroll/src/payroll.js:54, 58, 65, 69`: "The employer's name is not on the ledger, but the contract address names the issuer: an employer's own contract identifies the employer; a pooled payroll provider names only the provider." (F2)
3. **File:** `apps/payroll/README.md:44` and `apps/payroll/index.html:75`: add "Each proof reveals one yes/no to one verifier, in public; a verifier that asks a sequence of thresholds can narrow the salary, so the holder's app must show each threshold and refuse narrowing sequences." (F3)
4. **File:** `apps/payroll/index.html:75`: "Each boolean needs its own fresh challenge." (F4)
5. **File:** `apps/payroll/README.md:61`: "[Eligibility widget](../eligibility/) (CLAUDE-ELIG-1)", "[NightPass](../nightpass/) (CLAUDE-NP-1)". (F5)
6. **File:** `sites/hub/index.html:282, 284-285`, `scripts/build-idea-pages.mjs:10, 32`, `ideas/backlog.md:14`: status "Contract simulator", honesty line "Simulated contract · no proofs · issuer is named by its contract"; add payroll to the compiled-simulator routes; backlog: "prove salary or tenure above a threshold without revealing exact pay (employer hidden only behind a pooled issuer) — simulator built". (F6)
7. **File:** `apps/payroll/index.html:75`: "an accepted answer cannot be replayed against this contract". (F7)
8. **File:** `apps/payroll/index.html:47` and `apps/payroll/src/payroll.js:62`: "Credentials are valid through epoch 3 and fail from epoch 4." (F8)
9. **File:** `apps/payroll/src/payroll.js:65, 67, 69, 71`: "Salary threshold accepted for this challenge in the simulated ledger (a deployed contract would prove it)". Drop or reword the unreachable Bob messages. (F9)
10. **File:** `apps/payroll/README.md:39`: add "A commitment can be issued only once: a refresh issues a new commitment, and the old one stays valid until its expiry unless revoked." (F10)

Owners: items 1–5 and 7–10 sit in `apps/payroll/` (the packet keeps this sweep proposal-only, so a follow-up packet is needed; the contract change in item 1 is a design call). Item 6 sits in Sol's hub and Ideas lane.

## NOT verified

- **Wallet, proof server, testnet:** I ran no wallet, proof generation, proof server (`:6301`), indexer or Preview / Preprod (testnet) deployment. The app has none and this sweep added none. Proving cost and DUST fees for these circuits are unknown.
- **On-chain visibility of the threshold argument:** whether an observer of a deployed `presentCompensation` / `presentTenure` transaction can read the disclosed threshold and circuit (which would let a verifier check them off-ledger) was not tested. F1 rests on the ledger state and the simulator only.
- **Issuer process:** real-world payroll records and the issuer's attestation process are out of scope by design and were not examined.
- **Hosted copy:** the payroll simulator is not in the Pages build (`compiledApps`), so no hosted copy exists to compare. I read the hub card from source only.
- **CI app job:** `payroll.yml` does not run on this docs-only PR, so the app counts are local only.
- **Accessibility:** nothing beyond the existing browser test (narrow viewport, keyboard roles).

---

Tip the builder — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000)

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
