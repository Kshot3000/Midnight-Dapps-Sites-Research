# GROK-42 — Eligibility-Without-KYC app docs and copy-accuracy sweep

**Checked:** 2026-11-29, about 14:44–14:48 CT (America/Chicago, UTC-6).
**Checked by:** Victor (Grok swarm, engineer seat).
**Under test:** `apps/eligibility/` as it stands on `main` @ 5e63d27: `README.md`, `index.html`, `contract/eligibility.compact`, `src/simulator.mjs`, `src/browser-simulator.js`, `src/eligibility.js`, `package.json`, `tests/eligibility.test.mjs` and `tests/roles.browser.mjs` (backlog idea #5, Eligibility-Without-KYC widget — contract core and three-role simulator UI; feasibility brief GROK-24, [`eligibility-widget-feasibility.md`](eligibility-widget-feasibility.md)). Also checked, because they describe the widget publicly: the hub card (`sites/hub/index.html:263-279`), the Ideas page entry (`scripts/build-idea-pages.mjs:10, 16, 32`; `apps/idea-lab/projects.mjs:79-96`) and backlog row #5 (`ideas/backlog.md:13`).
**Networks:** nothing in this sweep touched a chain, wallet, indexer or proof server (the stack's proof server is reached on `:6301` in this repo; nothing here calls it). The app runs the compiled contract in the local Compact runtime against a **simulated** ledger with an issuer-advanced epoch counter. Preview and Preprod are **testnets**; the app README names them only as testnets for later work.
**Compared against:** the compiled contract (`compact compile +0.36.1`, language 0.28.0, "Compiling 4 circuits"), the app tests, my own read-only simulator probes (section 3), the GROK-24 feasibility brief, and the verified ledger 9 pin sheet ([`stack-versions.md`](stack-versions.md)): Compact 0.36.1 (language 0.28.0, Compact runtime 0.21.0), Midnight.js 5.0.1, Wallet SDK 2.0.1, DApp Connector 4.1.0, proof server 9.0.2, indexer 4.4.101, ledger 9.

Method: the GROK-10 / GROK-14 / GROK-26 / GROK-41 method ([`blackbox-qa.md`](blackbox-qa.md), [`escrow-qa.md`](escrow-qa.md)): every claim and label checked against the code it rests on, with `file:line` evidence. This is a read-only audit: I did not change `apps/eligibility/`, `sites/`, `scripts/`, `apps/idea-lab/` or `ideas/`. Every fix below is a **proposal only**.

**Circuit names, noted rather than assumed.** The packet's names match the code exactly: `issue`, `revoke`, `advanceEpoch` and `presentEligibility`. These are 4 impure circuits, matching the compiler's count. There are also 3 exported pure circuits (`issuerKey`, `credentialCommitment`, `credentialLeaf`), one internal helper (`requireIssuer`) and 4 witnesses (`issuerSecret`, `holderSecret`, `holderAttribute`, `holderPath`). No surface invents a circuit that does not exist.

## Summary

- **8 findings: 1 High, 1 Medium, 6 Low.** No circuit-surface, witness, pin, network-label, footer or personal-information defect. The attribute is a witness on every path. It is never a circuit argument and never a ledger field. Both footers are byte-exact with @kshot9000 and the independence line.
- **High (F1):** the threshold is not bound to the site's challenge. `presentEligibility` takes `threshold` as an argument the **holder** supplies. The ledger records only the challenge nonce (`acceptedChallenges` is a `Set<Bytes<32>>`) and holds no threshold field. Probe P1 shows the effect. Bob (attested 19) fails the site's challenge at 21, then answers the **same** challenge at threshold 19, and it is accepted. Alice can then no longer use that challenge. A site that reads the ledger sees "challenge accepted" whatever threshold was used. The README ("the site learns that the threshold was met for its challenge") and the page ("Public on a deployed contract: … the site's threshold") both overstate this. The browser UI hides the gap because it hard-codes the threshold at 21.
- **Medium (F2):** the threshold-narrowing leak from GROK-24 is not stated on any app surface. A site that asks ≥ 18, then ≥ 19, then ≥ 20 learns the attribute one step at a time. "The boolean is the whole answer" holds per challenge, not per sequence.
- **Passes:** domain-separated hashes (`eligibility:issuer:v1` / `eligibility:credential:v1` / `eligibility:leaf:v1`). The commitment binds the secret and the attribute, so a different attribute fails. The leaf binds expiry, so a self-extended expiry fails. A below-threshold presentation consumes nothing. A replayed accepted challenge rejects. Expiry is the issuer-advanced epoch counter, and no surface calls it a wall-clock or block-height expiry. The holder-mediated, boolean-only and attestation-is-not-verification lines appear on both the README and the page. Simulated is labelled simulated on every UI surface. No surface claims that a production embeddable widget is available today.

**Update 2027-01-01 (ELIGIBILITY-REAL-1):** the hashes now take their fields directly, with shorter tags (`elig:holder:v2`, `elig:cred:v3`, `elig:leaf:v2`, `elig:request:v2`). They bind the same values as before. `presentEligibility` went from 25,203 rows to 12,123, which halves the size of its proof, and the page can now make that proof in the browser and send it to Preview (testnet).

**Update 2026-12-27 (ELIG-HOLDER-KEY-1):** the commitment is now made from a key the holder derives from their own secret (`holderKey`, tag `eligibility:holder:v1`), so the issuer never receives the secret. The commitment tag is now `eligibility:credential:v2`.

**Update 2026-12-24 (ELIG-BIND-1):** F1, F2, F3 and F5–F8 are resolved in `apps/eligibility/`. The contract now derives a request key from the site, the threshold it compares against and a nonce (`requestKey`, tag `eligibility:request:v1`) and records only that key in `acceptedRequests`. That makes 4 exported pure circuits. The rest of this brief, including its line numbers and probes, describes the contract as it was when checked. F4 (hub and Ideas status) is outside that change.

## 1. Circuit surface vs the compiled contract

| # | Claim (where) | Code | Tests | Result |
| --- | --- | --- | --- | --- |
| C1 | The constructor seals a nonzero issuer digest; the hash domains are separate (README 36) | constructor `eligibility.compact:43-47`; `issuerKey` 49-51, `credentialCommitment` 57-60, `credentialLeaf` 64-67 use the `eligibility:issuer:v1` / `eligibility:credential:v1` / `eligibility:leaf:v1` pads | `eligibility.test.mjs:27` | PASS |
| C2 | Issue is issuer only; only the commitment goes on the ledger; expiry is bound into the Merkle leaf (README 36; `index.html:47`) | `issue` 73-85: `requireIssuer`, nonzero, not already issued, `expiry > epoch`, capacity 1024, leaf = `credentialLeaf(commitment, expiry)`; the `CredentialStatus` record holds slot / active / expiry only | `eligibility.test.mjs:40, 55` | PASS |
| C3 | Revoke is issuer only; the leaf leaves the active tree (README 39; `index.html:47`) | `revoke` 87-95: `requireIssuer`, must exist and be active, `insertIndexDefault(slot)`, record set to `active: false` | `eligibility.test.mjs:141` | PASS (see F8) |
| C4 | Advance epoch is issuer only (README 25, 39) | `advanceEpoch` 97-100: `requireIssuer`, `epoch.increment(1)` | `eligibility.test.mjs:40` | PASS |
| C5 | The attribute is a witness, never a circuit argument and never a ledger field (README 3, 25; `index.html:61, 99`; `src/simulator.mjs:54-56`) | `witness holderAttribute(): Uint<64>` (40); `presentEligibility(challenge, threshold, expiresAtEpoch)` (106) takes no attribute; the ledger fields (30-36) are issuerDigest, issuedCount, epoch, credentials, activeCredentials, acceptedChallenges, acceptedCount; the only disclosure that touches the attribute is `disclose(attribute >= minimum)` (115) | `eligibility.test.mjs:106` | PASS |
| C6 | The threshold is the site's disclosed public policy (README 37; `index.html:73, 101`) | `disclose(threshold)` (111) feeds only the `minimum > 0` and comparison asserts; it is never written to the ledger or tied to the challenge | `eligibility.test.mjs:77-87` (Bob passes 18 on a fresh challenge) | FAIL (F1) |
| C7 | Fresh nonzero challenge, accepted once; replay rejects (README 37; `index.html:73`) | 107-109 and 123: nonzero, `!acceptedChallenges.member`, inserted only on success | `eligibility.test.mjs:65`; `roles.browser.mjs:55` | PASS (see F5) |
| C8 | Below threshold rejects and consumes nothing (README 38; `index.html:61`) | the comparison assert (115) runs before the insert (123) | `eligibility.test.mjs:77`; `roles.browser.mjs:83` | PASS |
| C9 | Attribute binding: any other attribute computes an unissued commitment (README 53) | commitment recomputed from the witness (117), leaf path must match (120) and root must be current (122) | `eligibility.test.mjs:90` | PASS |
| C10 | Expiry is the NightPass issuer-advanced epoch counter, never a wall clock; a holder cannot extend it (README 36, 39; contract 19-22) | `epoch` is a `Counter` advanced only by `advanceEpoch`; check `epoch <= expiresAtEpoch` (110); expiry is bound into the leaf (118) | `eligibility.test.mjs:120`; `roles.browser.mjs:106` | PASS (see F6) |

## 2. Honesty labels, setup, pins, footers

| # | Check (where) | Result |
| --- | --- | --- |
| H1 | Holder-mediated disclosure only: README 43 "no passive viewing key and no silent background check … A site cannot query this contract about a person who is not there"; `index.html:61, 103`; contract 15-17. Every circuit needs the holder's witnesses, so no circuit answers for an absent holder. PASS. |
| H2 | The boolean is the whole answer: README 44; `index.html:73`; success message `src/eligibility.js:65`. True per challenge. The threshold binding (F1) and narrowing across challenges (F2) are not stated. PASS (notes). |
| H3 | Attestation is not verification: README 5, 45 ("The contract proves the attribute the *issuer attested* meets the threshold. Whether the issuer checked a real document is the issuer's off-chain process"); `index.html:30, 103`. PASS. |
| H4 | Fixed simulated setup: README 25 (Alice attested 30, Bob attested 19, threshold 21, expiry epoch 3) matches `src/browser-simulator.js:14-15, 59-60, 106` and `index.html:47, 73`. The secrets are random per session. PASS. |
| H5 | Simulated labelled simulated: `index.html:27` "Local simulation", 30, 47, 85; every issuer message says "in the simulated ledger" (`src/eligibility.js:54-60`); README 5, 25, 46. "Eligibility proven" is used in a slice that generates no proofs (F7). PASS (notes). |
| H6 | Production widget scoped as later work: README 5 ("a production embeddable widget … is later work"), README 57 (proving and a Preview testnet run "Open"). No app surface contradicts this. Backlog row #5 "drop-in boolean proof … other sites can embed" is an idea-list line still marked "Idea" (F4). PASS (notes). |
| H7 | Preview and Preprod: README 46 "Preview and Preprod are testnets wherever a later live slice names them", README 57 "a Preview testnet run". No other surface names a network. PASS. |
| H8 | Pins: README 15, 21 (Compact 0.36.1, language 0.28.0, runtime 0.21.0); `package.json` compiles with `+0.36.1` and pins `@midnight-ntwrk/compact-runtime` 0.21.0; `pragma language_version 0.28` (contract 1). The app names no Midnight.js / Wallet SDK / DApp Connector / proof server / indexer pin (it uses none). PASS. |
| H9 | Footers: README 61-65 and `index.html:112-114` carry both addresses byte-exact, @kshot9000 and "Independent builder — not affiliated with the Midnight Foundation or IOG."; the browser test checks the rendered text (`roles.browser.mjs:141`). PASS. |
| H10 | Status copy: README 7 "GROK-24's feasibility brief for this idea is still queued" (merged; [`eligibility-widget-feasibility.md`](eligibility-widget-feasibility.md) exists), README 59 "NightPass (CLAUDE-NP-1, in review)" (merged; `apps/nightpass/` is on `main` and is not linked). FAIL (F3). |
| H11 | Personal information: none in any surface checked. PASS. |

## 3. My simulator probes (own observation, not committed)

I ran these on the box against the compiled contract with `src/simulator.mjs`, using the same fixtures as `eligibility.test.mjs` (Alice 30, Bob 19, expiry epoch 3). It was a scratch script only; nothing in `apps/eligibility/` was changed.

| Probe | Steps | Observed |
| --- | --- | --- |
| P1 | Bob presents challenge 10 at threshold 21 → Bob presents the same challenge 10 at threshold 19 → Alice presents challenge 10 at 21 | first rejects "Attribute does not meet the threshold"; second **OK** (challenge recorded as accepted); third rejects "Verifier challenge has already been used" |
| P2 | Bob presents a fresh challenge at threshold 1 | OK; `acceptedCount` 2; the ledger keys hold no threshold field |
| P3 | Advance to epoch 3 → Alice presents; advance to epoch 4 → Alice presents | epoch 3 OK; epoch 4 rejects "Credential has expired" |
| P4 | Alice presents at threshold 0 (fresh simulator) | rejects "Threshold must be positive" |
| P5 | Issue Alice → revoke → issue the same commitment again | rejects "Credential commitment has already been issued" |

## 4. Tests

- `apps/eligibility`: `npm ci`, `npm run compile` (compact 0.36.1, "Compiling 4 circuits"), `npm test` → **9 tests, 9 pass, 0 fail**; `npm run build` then `npm run test:browser` (Playwright 1.62.1, headless Chromium) → **4 tests, 4 pass, 0 fail**.
- Root `npm test` on `main` @ 5e63d27 → **302 tests, 302 pass**; with this brief and `tests/eligibility-qa.test.mjs` → **308 tests, 308 pass, 0 fail**.
- Note: `.github/workflows/eligibility.yml` runs only on changes under `apps/eligibility/**`, so CI on this docs-only PR does not re-run the app tests. The counts above are my local runs.

## 5. Findings

| # | Severity | Where | Finding |
| --- | --- | --- | --- |
| F1 | High | **RESOLVED 2026-12-24.** `apps/eligibility/contract/eligibility.compact:35, 106-124`; `apps/eligibility/README.md:37, 44`; `apps/eligibility/index.html:73, 101` | The threshold is a holder-supplied circuit argument. It is not bound to the challenge and not recorded on the ledger. `acceptedChallenges` stores only the nonce, so a below-policy holder can answer the site's challenge at a lower threshold and it is recorded as accepted (P1, P2). That also consumes the challenge for an eligible holder. The README says the site "learns that the threshold was met for its challenge", and the page lists "the site's threshold" as "Public on a deployed contract", but no ledger field carries it. The browser UI hides this by hard-coding 21 (`src/browser-simulator.js:14, 106`). The app test at `eligibility.test.mjs:85-87` exercises the lower-threshold path on a fresh challenge. I did not check whether a deployed transaction exposes the disclosed argument to an observer (no testnet run). The Ideas Lab "next" step (`apps/idea-lab/projects.mjs:85`, "define how to bind the response to the requester and selected policy") names this exact open item. |
| F2 | Medium | **RESOLVED 2026-12-24.** `apps/eligibility/README.md:44`; `apps/eligibility/index.html:73`; `research/eligibility-widget-feasibility.md:111` | GROK-24 flagged a threshold-narrowing leak: a site that asks ≥ 18, ≥ 19, ≥ 20 learns the attribute one step at a time. Neither the README nor the page says so. "The boolean is the whole answer" is true per challenge only. |
| F3 | Low | **RESOLVED 2026-12-24.** `apps/eligibility/README.md:7, 59` | Stale status: "GROK-24's feasibility brief for this idea is still queued" (merged; the brief exists and is not linked) and "NightPass (CLAUDE-NP-1, in review)" (merged; `apps/nightpass/` is not linked). |
| F4 | Low | **RESOLVED 2026-12-24** (the hub and Ideas page link the hosted simulator and state its status). `sites/hub/index.html:265, 268`; `scripts/build-idea-pages.mjs:10, 32`; `ideas/backlog.md:13` | Stale public status: the hub card says "Idea" and "Concept · Issuer requirements pending" though the contract core and simulator UI are merged. The Ideas page labels #5 "Interactive concept" and does not link the built simulator (`compiledApps` lists only nightpass and silent-gavel). Backlog row #5 "drop-in boolean proof … other sites can embed" reads closer to an available widget than the README's "later work" scope. |
| F5 | Low | **RESOLVED 2026-12-24.** `apps/eligibility/index.html:73` | "An accepted answer cannot be replayed — here or anywhere else" overstates it. Replay protection is the one contract's `acceptedChallenges` set, and challenges are not bound to a site (see F1). A different contract or site does not see it. |
| F6 | Low | **RESOLVED 2026-12-24.** `apps/eligibility/index.html:47`; `apps/eligibility/src/eligibility.js:62` | "Credentials expire at epoch 3" reads as invalid at epoch 3. The contract accepts through epoch 3 (`epoch <= expiresAtEpoch`) and rejects from epoch 4 (P3). README 39 ("once the epoch passes the credential's expiry") is accurate. |
| F7 | Low | **RESOLVED 2026-12-24.** `apps/eligibility/src/eligibility.js:65, 67` | The holder's success message "Eligibility proven for this challenge" appears in a slice whose page says it "generates no proofs" (`index.html:30`). The Bob variant (67) is unreachable under the fixed threshold of 21. |
| F8 | Low | **RESOLVED 2026-12-24.** `apps/eligibility/README.md:39`; `apps/eligibility/contract/eligibility.compact:77, 94` | Revocation is permanent per commitment: a revoked commitment cannot be re-issued (P5), so re-attesting a holder needs a new secret. This is not documented. |

## 6. Fix list (proposals only, not applied)

1. **File:** `apps/eligibility/README.md:37, 44` and `apps/eligibility/index.html:73, 101`: until the contract binds the threshold, say "The threshold is passed by the holder's call and is not recorded on the ledger; in this slice the relying site must check the policy it asked for itself." Design follow-up for the app owner: bind the threshold to the challenge (for example a site-side `requestEligibility(challenge, threshold)` circuit that stores the pair, or make `acceptedChallenges` a `Map<Bytes<32>, Uint<64>>` that records the threshold met). Drop "the site's threshold" from "Public on a deployed contract" or make it true. (F1)
2. **File:** `apps/eligibility/README.md:44` and `apps/eligibility/index.html:73`: add "Each proof reveals one yes/no to one site; a site that asks a sequence of thresholds can narrow the attribute, so the widget must show the threshold and refuse narrowing sequences." (F2)
3. **File:** `apps/eligibility/README.md:7, 59`: "GROK-24's feasibility brief ([`eligibility-widget-feasibility.md`](../../research/eligibility-widget-feasibility.md)) is merged" and "[NightPass](../nightpass/) (CLAUDE-NP-1)". (F3)
4. **File:** `sites/hub/index.html:265, 268`, `scripts/build-idea-pages.mjs:10, 32`, `ideas/backlog.md:13`: status "Contract simulator", honesty line "Simulated contract · no proofs · embeddable widget is later work"; add eligibility to the compiled-simulator routes; backlog: "boolean threshold check (age / residency / licence) — simulator built; embeddable widget later work". (F4)
5. **File:** `apps/eligibility/index.html:73`: "an accepted answer cannot be replayed against this contract". (F5)
6. **File:** `apps/eligibility/index.html:47` and `apps/eligibility/src/eligibility.js:62`: "Credentials are valid through epoch 3 and fail from epoch 4." (F6)
7. **File:** `apps/eligibility/src/eligibility.js:65, 67`: "Eligibility accepted for this challenge in the simulated ledger (a deployed contract would prove it)". Drop or reword the unreachable Bob message. (F7)
8. **File:** `apps/eligibility/README.md:39`: add "A revoked commitment cannot be re-issued; re-attesting a holder needs a new holder secret." (F8)

Owners: items 1–3 and 5–8 sit in `apps/eligibility/` (the packet keeps this sweep proposal-only, so a follow-up packet is needed; the contract change in item 1 is a design call). Item 4 sits in Sol's hub and Ideas lane.

## NOT verified

- **Wallet, proof server, testnet:** I ran no wallet, proof generation, proof server (`:6301`), indexer or Preview / Preprod (testnet) deployment. The app has none and this sweep added none. Proving cost and DUST fees for these circuits are unknown.
- **On-chain visibility of the threshold argument:** whether an observer of a deployed `presentEligibility` transaction can read the disclosed threshold (which would let a site check it off-ledger) was not tested. F1 rests on the ledger state and the simulator only.
- **Issuer process:** real-world attestation and the issuer's document check are out of scope by design and were not examined.
- **Hosted copy:** the eligibility simulator is not in the Pages build (`compiledApps`), so no hosted copy exists to compare. I read the hub card from source only.
- **CI app job:** `eligibility.yml` does not run on this docs-only PR, so the app counts are local only.
- **Accessibility:** nothing beyond the existing browser test (narrow viewport, keyboard roles).

---

Tip the builder — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000)

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
