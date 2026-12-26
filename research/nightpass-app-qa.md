# GROK-35 — NightPass app docs and copy-accuracy sweep

**Checked:** 2026-11-29, about 09:15–09:50 CT (America/Chicago, UTC-6). External sources were opened read-only on that date.
**Checked by:** Victor (Grok swarm, engineer seat).
**Under test:** `apps/nightpass/` as it stands on `main` @ d93d595: the app README, `contract/nightpass.compact` (header and compiled circuits), `src/simulator.js`, `src/nightpass.js`, `index.html`, `tests/nightpass.test.mjs` and `tests/roles.browser.mjs`. The contract core is CLAUDE-NP-1 (PR #129, merge 1ddc3ad, 2026-11-28 23:31 CT). The three-role UI is CLAUDE-NP-2 (PR #135, merge e0d9d2d, 23:31 CT the same evening).
**Networks:** nothing in this sweep touched a chain, wallet or proof server (the stack's proof server is reached on `:6301` in this repo; nothing here calls it). Preview and Preprod are **testnets**. A NightPass live Preview (testnet) run (CLAUDE-LIVE-1) was in flight when this packet was written; no runbook or results file has landed on `main`, and I treat that run as in flight, not shipped. The NightAttest live Preview (testnet) run (PR #117) is a different app.
**Compared against:** the compiled contract under compactc 0.36.1 (language 0.28.0, runtime 0.21.0); the verified ledger 9 pin sheet ([`stack-versions.md`](stack-versions.md)): Compact 0.36.1 (language 0.28.0, Compact runtime 0.21.0), Midnight.js 5.0.1, Wallet SDK 2.0.1, DApp Connector 4.1.0, proof server 9.0.2, indexer 4.4.101, ledger 9; and the live [compatibility matrix](https://docs.midnight.network/relnotes/support-matrix), opened 2026-11-29.

Method: the GROK-10 / GROK-14 / GROK-26 / GROK-32 / GROK-33 / GROK-34 method — every claim, pin and label checked against the source it rests on, with `file:line` evidence. This is a read-only audit: I did not change `apps/nightpass/` (Muse owns the contract core and this UI) or `sites/`. Every fix below is a **proposal only**.

## Summary

- **6 findings: 0 High, 1 Medium, 5 Low.** No attribution-address, pin-number, network-label, personal-information or "expiry is a wall-clock / chain block height" defect. Both tip addresses are byte-exact on the README and the UI footer, with @kshot9000 and the independence line.
- **Medium:** the README says the holder "proves facts about that credential" and that "attribute values" never leave the device. This slice has no attribute fields. `present` only proves that an unrevoked, unexpired commitment answered a fresh challenge. The UI hero already uses that narrower wording.
- **Passes:** `issue` binds `expiresAtEpoch` into the Merkle leaf; `present` checks a fresh single-use challenge and rejects once the issuer-advanced epoch counter passes the granted expiry (still valid at the expiry epoch itself); `revoke` and `advanceEpoch` are issuer-gated; the epoch is described as a stand-in for a block-height clock, never as a wall-clock or as consulting the chain's real height; presentation is holder-driven and no copy claims a passive viewing key; the simulator is labelled simulated; Preview is labelled testnet wherever it is named; live status does not claim a NightPass Preview run has shipped.

## 1. Circuit surface vs the compiled contract

Compiled this session with `compact compile +0.36.1` (release 0.36.1, language 0.28.0, runtime 0.21.0). Four exported impure circuits: `issue`, `present`, `revoke`, `advanceEpoch`.

| # | Documented claim (app README) | Evidence in `contract/nightpass.compact` | Result |
| --- | --- | --- | --- |
| C1 | `issue(commitment, expiresAtEpoch)` — issuer only; rejects zero, duplicate and already-expired credentials (60-61) | `requireIssuer()` (52-54, 57); nonzero / not already issued (58-60); `expiry > epoch.read()` (61-62). Issuer digest is knowledge of `issuerSecret`, not `ownPublicKey`. | PASS |
| C2 | Expiry is bound into the Merkle leaf: `credentialLeaf = hash(domain, commitment, hash(expiresAtEpoch))` (45-49, 62-63) | `credentialLeaf` (47-50): `persistentHash([pad(32, "nightpass:leaf"), commitment, persistentHash(expiresAtEpoch)])`. `issue` inserts that leaf (65). `present` rebuilds the same leaf from the supplied expiry (91-96), so a later date does not match. | PASS |
| C3 | `present(challenge, expiresAtEpoch)` proves membership of the expiry-bound leaf against a fresh, single-use verifier challenge; rejects expired credentials (62-64) | Nonzero challenge, unused (`acceptedChallenges`) (86-88); `epoch.read() <= expiresAtEpoch` or "Credential has expired" (89); path root must equal the current active tree (96). | PASS |
| C4 | `revoke(commitment)` — issuer only; removes the leaf so saved paths stop verifying (65-66) | `requireIssuer()` (71); `insertIndexDefault` on the slot (76); `active` flipped false (77). | PASS |
| C5 | `advanceEpoch()` — issuer only; moves the expiry clock forward (67) | `requireIssuer()` then `epoch.increment(1)` (80-83). | PASS |
| C6 | The epoch "is a contract `Counter` advanced only by the issuer … an honest, simulator-verifiable stand-in for a block-height clock … Nothing here claims the chain's real block height is consulted." (52-56) | Matches the contract header (10-12). The UI says the same: "a simulator stand-in for a block-height clock, not the chain's real block height" (`index.html:134-135`). No wall-clock or block-height read exists in the contract. | PASS |

## 2. README test list vs the app tests, test for test

The README (86-89) says the tests cover issuer authorization, zero/duplicate/past-expiry issuance rejection, fresh-challenge single-use presentation, expiry enforcement at and past the expiry epoch, leaf-binding against self-extended expiry, and revocation. I compiled the contract and ran `tests/nightpass.test.mjs` this session: **7 tests, 7 pass, 0 fail**.

| README claim | Test that covers it | Result |
| --- | --- | --- |
| Issuer authorization (issue / revoke / epoch advance) | `tests/nightpass.test.mjs:72-97` | PASS |
| Zero / duplicate / already-expired issuance rejection | Lines 99-113 (`expiresAtEpoch = 0` rejected; duplicate rejected) | PASS |
| Fresh-challenge, single-use presentation | Lines 115-126 | PASS |
| Expiry enforcement at and past the expiry epoch | Lines 128-142: still accepted when `epoch == expiresAtEpoch` (2), rejected at epoch 3 with "Credential has expired" | PASS |
| Leaf-binding against a self-extended expiry | Lines 144-155 | PASS |
| Revocation (and double-revoke) | Lines 157-178 | PASS |

An extra deployment test (63-70) is not on the README list and is fine. The Playwright file `tests/roles.browser.mjs` (not run by `npm test`) walks the same expiry and revoke path in the UI; I read it and did not re-run it here (NOT verified).

## 3. Honesty limits, labels, pins and live status

| # | Claim | Evidence | Result |
| --- | --- | --- | --- |
| H1 | "the holder later proves facts about that credential … revealing nothing but the fact that a valid, unrevoked, unexpired credential answered. The credential secret, the **attribute values** and the Merkle path never leave the holder's device" (README 6-10) | The contract has no attribute fields — only a secret commitment and an expiry epoch. `present` discloses the challenge and accepts it; it does not prove a DOB, membership fact, or any other attribute. The UI hero is accurate: "Prove you hold a valid passport credential — active and unexpired" (`index.html:29`). | **FAIL** — F1 |
| H2 | Selective disclosure / holder-mediated presentation; no passive viewing keys | Presentation is invoked by the holder (`index.html:74-90`; `src/simulator.js` uses `holderSecret` and `holderPath`). Nothing in `apps/nightpass/` mentions a viewing key or a passive observer. The phrases "holder-mediated" and "viewing key" are not used; the behaviour matches them. | PASS (notes) — the README's "attribute values" / "proves facts" wording is F1 |
| H3 | Simulator only: "No wallet, no network, no proof generation" (README 14-15, 38-39); UI: "This browser runs a simulated contract. All results stay in this tab." (`index.html:27-30`) | `src/simulator.js` drives the compiled contract through `@midnight-ntwrk/compact-runtime`. No `fetch`, XHR or WebSocket in `src/`. The UI help text says the simulator evaluates the circuit without generating proof bytes (`index.html:89`). | PASS |
| H4 | Stack pins (README 69-73) | Compact 0.36.1 / language 0.28.0 / runtime 0.21.0 · Midnight.js 5.0.1 · Wallet SDK 2.0.1 · DApp Connector 4.1.0 · proof server 9.0.2 · indexer 4.4.101 · Ledger 9, matching the live matrix opened 2026-11-29. The parenthetical that those last pins "apply to the live and UI slices, not to this local simulator slice" is confusing, because the UI *is* the local simulator (F5). The pin numbers themselves are correct. | PASS (notes) — F5 |
| H5 | Live status: "The live Preview (testnet) run for the underlying protocol is NightAttest's (PR #117 …); a NightPass live run is a later slice." (15-17) | PR #117 is the NightAttest run, not NightPass. No NightPass runbook or results file is on `main`. No CLAUDE-LIVE-1 PR or `claude/live-1-nightpass` branch is open. The README correctly does not call a NightPass Preview run shipped. It also does not say that CLAUDE-LIVE-1 is in flight (F3). | PASS (notes) — F3 |
| H6 | Simulated labelled simulated; Preview labelled testnet wherever named | UI badge "Local simulation", "simulated contract", "Simulated ledger", "Simulate" buttons. README: "live Preview (testnet)". The UI names no network. | PASS |
| H7 | Footers | README 91-97 and `index.html:142-146`: both addresses byte-exact, @kshot9000, independence line. The README heading is "Support" and the UI footer has no "Tip" label (F2). | PASS (notes) — F2 |

## 4. Findings

| ID | Severity | Where | Finding |
| --- | --- | --- | --- |
| F1 | Medium | **RESOLVED 2026-12-26.** `apps/nightpass/README.md:6-10` | The intro says the holder "proves facts about that credential" and that "attribute values" never leave the device. This slice has no attribute fields to prove or to keep private: `present` only shows that an unrevoked, unexpired commitment answered a challenge. The UI hero (`index.html:29`) and the privacy card (`index.html:128-133`) already state that narrower fact. Related public copy, not counted separately: the Ideas directory tagline is "A private credential you can present one fact at a time" (`scripts/build-idea-pages.mjs:12`). |
| F2 | Low | `apps/nightpass/README.md:91`; `apps/nightpass/index.html:142-146` | The address disclosure is labelled "Support" in the README and has no "Tip" label in the UI footer. Acceptable, but the project wording is "Tip". |
| F3 | Low | `apps/nightpass/README.md:15-17` | Live status correctly refuses to call a NightPass Preview run shipped, but it also does not mention that CLAUDE-LIVE-1 was in flight when the packet was written. A reader can take "a later slice" to mean the work has not started. No runbook is on `main` as of this sweep (`d93d595`). |
| F4 | Low | `tests/launch-audit.test.mjs:31-45` | The launch-audit surface list does not include `apps/nightpass/README.md` or `apps/nightpass/index.html`, so their attribution is not guarded there (this PR's guard test checks both footers). |
| F5 | Low | `apps/nightpass/README.md:69-73` | After listing the verified pins, the README says they "apply to the live and UI slices, not to this local simulator slice." The three-role UI *is* the local simulator slice (CLAUDE-NP-2) and does use compact-runtime 0.21.0. Midnight.js, the Wallet SDK, the connector, the proof server and the indexer are indeed unused here; the wording just bundles them with the UI. |
| F6 | Low | `scripts/build-idea-pages.mjs:12` | The compiled-app directory card for NightPass says "present one fact at a time," which is the same overclaim as F1 in a public tagline. The Ideas Lab summary (`apps/idea-lab/projects.mjs:10-12`) is more careful and labels Preview as a testnet. |

## 5. Fix list (proposals only, not applied)

1. **File:** `apps/nightpass/README.md:6-10` — drop "attribute values" and "proves facts about that credential"; use the UI wording: the holder proves they hold a valid, unrevoked, unexpired credential against a fresh challenge. (F1)
2. **File:** `apps/nightpass/README.md:91` and `apps/nightpass/index.html:142` — "Tip the builder". (F2)
3. **File:** `apps/nightpass/README.md:15-17` — keep "not shipped", and add that CLAUDE-LIVE-1 is the in-flight Preview (testnet) run, still without a runbook on `main`. (F3)
4. **File:** `tests/launch-audit.test.mjs:31-45` and `research/launch-audit.md` — add the NightPass README and UI as audited surfaces. (F4)
5. **File:** `apps/nightpass/README.md:69-73` — "Midnight.js 5.0.1 / Wallet SDK 2.0.1 / DApp Connector 4.1.0 / proof server 9.0.2 / indexer 4.4.101 / Ledger 9 apply to a later live Preview (testnet) run, not to this local simulator (contract + UI)." (F5)
6. **File:** `scripts/build-idea-pages.mjs:12` — "A private credential you present against a fresh challenge." (F6)

Owners: items 1–3 and 5 sit in `apps/nightpass/` (Muse); item 6 sits in the page generator (Sol); item 4 is a research/tests follow-up the Grok swarm can take once it is queued.

## 6. What I ran on the box

- `compact compile +0.36.1` of `apps/nightpass/contract/nightpass.compact` → compiled 4 circuits (release 0.36.1, language 0.28.0, runtime 0.21.0).
- `apps/nightpass`: `npm test` → **7 tests, 7 pass, 0 fail**.
- Live [compatibility matrix](https://docs.midnight.network/relnotes/support-matrix) opened 2026-11-29; pins match.
- Live `/nightpass/` returned 404 on 2026-11-29 (the app is run locally via `npm run dev`; the Ideas entry points at the GitHub README, not at a Pages URL).
- Root `npm test` with this brief and its guard test → **263 tests, 263 pass** (257 on `main` after GROK-34, plus 6 new guard tests).

## NOT verified

- **`tests/roles.browser.mjs`:** read, not re-run. It needs Playwright and `CHROMIUM_PATH`. CI's hub browser job may cover a Pages copy; the live `/nightpass/` path was 404 in this session.
- **Accessibility:** no screen reader or colour-contrast measurement.
- **Wallet, proof server, testnet:** no Preview (testnet) or Preprod (testnet) run, proof or wallet connection was attempted. CLAUDE-LIVE-1 has no runbook on `main`. Wallet SDK 2.0.1, DApp Connector 4.1.0 and indexer 4.4.101 were checked against the live matrix, not against running services.
- **Attribute proofs, viewing keys, and a block-height clock:** design discussion in the originating analysis brief; nothing in this slice implements them. I did not open a wallet or a node to confirm the chain's block height is unused beyond reading the contract.

---

Tip the builder — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000)

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
