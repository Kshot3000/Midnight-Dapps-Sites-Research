# GROK-33 — BlackBox spec docs and copy-accuracy sweep

**Checked:** 2026-11-29, about 08:45–09:30 CT (America/Chicago, UTC-6). External sources were opened read-only on that date.
**Checked by:** Victor (Grok swarm, engineer seat).
**Under test:** [`blackbox-spec.md`](blackbox-spec.md) (CLAUDE-WHISTLE-1, PR #181, merge 1f59a6c, 2026-11-29 06:25 CT), plus the two places that summarise it: its reading-guide row (`research/README.md:39`) and its launch-audit row (`research/launch-audit.md:114`). Source is `main` @ 4659b59.
**Networks:** the spec is a design document and touches no chain. Preview and Preprod are **testnets**; the spec names Preview as its testnet target. Nothing in this sweep touched any chain, wallet or proof server (the stack's proof server is reached on `:6301` in this repo; nothing here calls it).
**Compared against:** the verified ledger 9 pin sheet ([`stack-versions.md`](stack-versions.md)): Compact 0.36.1 (language 0.28.0, Compact runtime 0.21.0), Midnight.js 5.0.1, Wallet SDK 2.0.1, DApp Connector 4.1.0, proof server 9.0.2, indexer 4.4.101, ledger 9; the live [compatibility matrix](https://docs.midnight.network/relnotes/support-matrix), opened 2026-11-29; HERMES-6 cards [D9](compact-patterns/d9-emit-events.md) and [D5](compact-patterns/d5-external-ecdsa.md); the NightAttest and NightPass contracts on `main`; the SOL-2 live Preview testnet run (PR #117); the `midnightntwrk/midnight-docs` source (cloned at 7fbbfa5) and `midnightntwrk/midnight-examples` (cloned at 4c4614c).

Method: the GROK-10 / GROK-14 / GROK-26 / GROK-32 method ([`proof-station-qa.md`](proof-station-qa.md), [`android-prover-qa.md`](android-prover-qa.md), [`silent-gavel-ideas-qa.md`](silent-gavel-ideas-qa.md), [`nightsage-qa.md`](nightsage-qa.md)) — every claim, pin and citation checked against the source it rests on, with `file:line` evidence. This is a read-only audit: I did not change `research/blackbox-spec.md` or `apps/blackbox/` (Muse wrote the spec and owns BlackBox; Sol owns the BlackBox UI). Every fix below is a **proposal only**.

**The surface changed after the packet was written — noted, not assumed.** The packet asks that Phase 2's draft contract core (PR #184) be described as in flight, not shipped. PR #184 (CLAUDE-BB-1) has since merged (d38d44d, 2026-11-29 07:34 CT), and Sol's simulated BlackBox workspace landed as PR #190 (521b042, 07:22 CT). The spec never mentions PR #184 at all, so it neither calls it shipped nor in flight; what is now out of date is its own status line (F3). `apps/blackbox/` itself is GROK-34's surface and is read here only where the spec makes a claim it can answer.

## Summary

- **8 findings: 0 High, 2 Medium, 6 Low.** No attribution, pin-number, network-label, personal-information or "evidence on-chain" defect; the footer is byte-exact.
- **Medium:** correction 3 says the brief's "Compact.js 3.0.2" pin "is not in this project's verified matrix". It is: the live compatibility matrix and `stack-versions.md:20` both list Compact JS 3.0.2. Not adopting it is fine; the stated reason is wrong (F1). And the purpose paragraph promises "`T` **independent** insiders", which the spec's own L3 says it cannot prove (F2).
- **Passes:** every pin in correction 3 matches the matrix; corrections 1 and 2 match HERMES-6 cards D9 and D5 and the docs source; the `ownPublicKey()` rule matches the official docs; the Merkle-credential pattern matches NightAttest and NightPass; the Indexer read path matches the SOL-2 Preview testnet run; the DUST cap figure matches the DUST brief; single-key enforcement is called policy, not cryptography; evidence stays off-chain throughout.

## 1. Stack pins (spec §2 correction 3, line 16)

| # | Spec text (line) | Evidence | Result |
| --- | --- | --- | --- |
| P1 | "Compact toolchain 0.36.1 (language 0.28.0, runtime 0.21.0), Midnight.js 5.0.1, Wallet SDK 2.0.1, DApp Connector API 4.1.0, proof server 9.0.2, indexer 4.4.101, Ledger 9" (16) | live matrix rows for all three public networks; `stack-versions.md:17-31` | PASS |
| P2 | "The brief pins "Compact.js 3.0.2", which is not in this project's verified matrix and is not what the sibling apps build against." (16) | the live matrix lists "Compact JS 3.0.2 — npm `@midnight-ntwrk/compact-js`" and names it in the 1.1 patch sentence; `stack-versions.md:9,20` records it. True half: no app here depends on it — `apps/{blackbox,nightattest,nightpass,silent-gavel}/package.json` pin only `@midnight-ntwrk/compact-runtime` 0.21.0 | **FAIL** — F1 |
| P3 | "Any other pin must be verified against the installed packages before it is written into a `package.json`." (16) | `apps/blackbox/package.json` (PR #184) pins compact-runtime 0.21.0 only | PASS |
| P4 | Launch-audit row: "the brief's "Compact.js 3.0.2" pin is flagged as unverified and not adopted" (`launch-audit.md:114`) | repeats P2 | **FAIL** — F1 |

## 2. Corrections register (spec §2, lines 14-18)

| # | Spec text (line) | Evidence | Result |
| --- | --- | --- | --- |
| C1 | "`emit` events (`ThresholdReached`) are unverified … no CI-verified example in `midnightntwrk/midnight-examples` uses `emit` … (HERMES-6 card D9)" (14) | D9 card lines 3, 9, 15; docs source `exports.md:236` "Events are struct types that can be emitted using an `emit` operation."; in midnight-examples @ 4c4614c no file under `examples/` uses `emit` | PASS (notes) — F7 |
| C2 | Portal reads threshold state "through the Indexer — the exact read path already proven live by the NightAttest Preview run (SOL-2)" (14) | PR #117 body: the challenge was "read back in `acceptedChallenges` from finalized state via the Midnight-hosted Preview indexer" | PASS |
| C3 | "`secp256k1EcdsaVerify` and family are stdlib-listed, but the canonical examples are language-repo style, not CI-verified … (HERMES-6 card D5)" (15) | docs source `exports.md:788,810`; D5 card lines 3, 9, 17 | PASS |
| C4 | MVP credential = "a Merkle membership proof over a commitment derived from a secret the insider holds", the NightAttest / NightPass pattern (15, 71) | `apps/nightattest/contract/nightattest.compact:18,27`; `apps/nightpass/contract/nightpass.compact:29,96` | PASS |
| C5 | "never authenticate with `ownPublicKey()` (it is an unverified prover-chosen witness)" (18, 78) | docs source `docs/tokens/overview.mdx:153` "Never authorize with `ownPublicKey()`: the caller supplies it, and nothing proves it." | PASS |
| C6 | "NIGHT must be registered for DUST generation" (18); "cap 5 DUST per NIGHT, ~1-week ramp/decay" (107) | `dust-registration.md:14,54,57` | PASS |
| C7 | Threshold "copied from the org record at incident creation — never supplied by a reporter" (85, 99) | `submitReport` has no threshold parameter (91); but the `IncidentRecord` shape (85) has no field to copy it into | PASS (notes) — F4 |

## 3. Honesty limits (spec §1, §6, §8)

| # | Spec text (line) | Evidence | Result |
| --- | --- | --- | --- |
| H1 | "with a single investigator key, threshold enforcement is **portal policy, not cryptography**"; MVP "labelled as policy-enforced" (114, 121 L2); trust table "by policy — see §8, limit L2" (45) | consistent in all three places | PASS |
| H2 | "the contract guarantees distinct-secret corroboration, and the spec says exactly that — never "distinct people."" (115); L3 (121) | contradicted by "Only when `T` **independent** insiders corroborate" (8) and "second *distinct* insider corroborates" (99) | **FAIL** — F2 |
| H3 | Evidence: "A report is an encrypted evidence bundle stored off-chain" (8); ledger holds only tags, counts, nullifiers, pointers, capsule hashes (44, 95) | no line puts evidence or plaintext on-chain | PASS |
| H4 | "BlackBox proves *membership and corroboration*, never truth" (119); L1 public counts and guessable tags (113, 121); L4 scrubbing best-effort (103, 121) | stated plainly | PASS |
| H5 | DUST sponsorship flow "written against Midnight.js API names that Phase 3 must first verify against the installed 5.0.1 SDK" (107); Cascade "an unverified external dependency" (103) | labelled as unverified, not claimed | PASS |

## 4. Status, network labels, circuit I/O and footer

| # | Spec text (line) | Evidence | Result |
| --- | --- | --- | --- |
| S1 | "Design only — no contract, relay, or UI exists yet." (3); Phase 2 not marked done (135) | PR #184 (contract core + simulator) merged 07:34 CT; PR #190 (simulated UI) merged 07:22 CT | PASS (notes) — F3 |
| S2 | "Target network: Midnight **Preview testnet** (Ledger 9). Nothing in this spec is deployed" (3); "Preview-testnet MVP" (80); "on Preview testnet" (138) | labelled | PASS |
| S3 | Diagram "submits to Preview node", "Midnight Preview (Ledger 9)" (30-31); "then Preview wiring" (137) | no "testnet" on these three mentions | PASS (notes) — F8 |
| S4 | `submitReport(orgId, category, targetId)` (91) discloses `evidencePointer` and `capsuleHash` (95) | neither is a parameter or a named witness | PASS (notes) — F5 |
| S5 | `insiderRoot: Bytes<32>` is "the org's Merkle root" (71, 84) | on the pinned toolchain a computed path root is a `MerkleTreeDigest`; `apps/blackbox/contract/threshold-escrow.compact` stores its `persistentHash` instead | PASS (notes) — F6 |
| S6 | Footer (142-149) | both addresses byte-exact, @kshot9000, independence line, says "Tip" | PASS |

## 5. Reading-guide row (`research/README.md:39`)

Matches the spec: no chain interaction, Preview named only as a testnet, `emit` unverified, ECDSA reference-only, single-key = policy, distinct secrets not distinct people. PASS. It says nothing about Compact JS, so F1 does not reach it.

## 6. Findings

| ID | Severity | Where | Finding |
| --- | --- | --- | --- |
| F1 | Medium | `research/blackbox-spec.md:16`; `research/launch-audit.md:114` | Correction 3 says "Compact.js 3.0.2" "is not in this project's verified matrix", and the audit row calls it "unverified". The live compatibility matrix lists Compact JS 3.0.2 for all three public networks and names it in the 1.1 patch set; `stack-versions.md:20` records it as verified (matrix + npm). Only the second half holds: no app in this repo depends on `@midnight-ntwrk/compact-js`. Not adopting it is a fair choice; calling it unverified is wrong. |
| F2 | Medium | `research/blackbox-spec.md:8,99` | The purpose paragraph says the incident unlocks "Only when `T` **independent** insiders corroborate", and the acceptance list says "second *distinct* insider". The spec's own A3/L3 (115, 121) says the contract guarantees distinct secrets, not distinct people. The headline paragraph is the line most likely to be quoted. |
| F3 | Low | `research/blackbox-spec.md:3,134-135` | The status line still says "no contract, relay, or UI exists yet" and Phase 2 is not ticked, though PR #184 (contract core + simulator) and PR #190 (simulated UI) merged on 2026-11-29. True when written; now stale. |
| F4 | Low | `research/blackbox-spec.md:85,96` | The threshold is "copied from the org record at incident creation", but the `IncidentRecord` shape lists no threshold field, so step 96 ("if `reportCount >= threshold`") does not say which threshold. The built contract added `threshold: Uint<32>` to `IncidentRecord`. |
| F5 | Low | `research/blackbox-spec.md:91,95` | `submitReport(orgId, category, targetId)` discloses `evidencePointer` and `capsuleHash`, which are neither parameters nor named witnesses ("preimage material as required"). The built circuit takes both as parameters. |
| F6 | Low | `research/blackbox-spec.md:71,84` | `insiderRoot: Bytes<32>` is described as the Merkle root itself; on Compact 0.36.1 / language 0.28.0 the root a path computes is a `MerkleTreeDigest` that cannot be compared to `Bytes<32>`, so the contract stores and compares its `persistentHash`. |
| F7 | Low | `research/blackbox-spec.md:14,121` | Correction 1 names a custom `ThresholdReached` event and plans a spike. The spike has run and failed to parse (`apps/blackbox/README.md:48-56`), and the spec does not say so. Separately, midnight-examples @ 4c4614c now has a non-CI harness, `experimental/q2-ledger9/contracts/events/Events.compact`, that uses call syntax `emit(UnshieldedSpend { … })` and states that `emit` "only accepts a declared catalog event; a free struct is rejected at type-check". D9 lists the same fixed catalog. If that holds, a custom `ThresholdReached` struct can't be emitted at all. "No CI-verified example uses `emit`" is still true: that folder is not in the repo's `ci.yaml`. |
| F8 | Low | `research/blackbox-spec.md:30-31,137` | Three Preview mentions (two in the architecture diagram, one in Phase 4) do not say testnet. The status line and lines 80 and 138 do, so this is a consistency nit. |

Also noted, not counted: the spec's §4 layout lists `src/crypto.mjs`, `storage.mjs`, `wallet-adapter.mjs` and `relay/` as later phases; that matches `apps/blackbox/` today (only `credentials.mjs` and `simulator.mjs` exist under `src/`). The midnight-examples `toolchain.json` pins a different DApp Connector version from the matrix; out of scope here, and the spec follows the matrix.

## 7. Fix list (proposals only, not applied)

1. **File:** `research/blackbox-spec.md:16` — "The brief pins "Compact.js 3.0.2". It is in the compatibility matrix (Compact JS, `@midnight-ntwrk/compact-js`), but no sibling app depends on it — they import the compiled contract through `@midnight-ntwrk/compact-runtime` 0.21.0 — so BlackBox does not add it." (F1)
2. **File:** `research/launch-audit.md:114` — replace "flagged as unverified and not adopted" with "in the matrix but not adopted (no sibling app depends on it)". (F1)
3. **File:** `research/blackbox-spec.md:8` — "Only when `T` insiders holding distinct issued secrets corroborate the same incident" (drop "**independent**"); line 99 — "a second insider secret corroborates". (F2)
4. **File:** `research/blackbox-spec.md:3` — add "Update: the Phase 2 contract core and simulator landed in PR #184 and a simulated UI in PR #190 (2026-11-29); no relay, live Preview testnet deployment or real storage exists yet." and tick Phase 2 at line 135 with "(`emit` spike: failed)". (F3, F7)
5. **File:** `research/blackbox-spec.md:85` — `IncidentRecord = { reportCount: Uint<64>, threshold: Uint<32>, unlocked: Boolean, … }`, and line 96 "if `reportCount >= incident.threshold`". (F4)
6. **File:** `research/blackbox-spec.md:91` — `submitReport(orgId, category, targetId, evidencePointer, capsuleHash)`, witnesses `reporterSecret` and `membershipPath`. (F5)
7. **File:** `research/blackbox-spec.md:84` — "`insiderRoot: Bytes<32>` (the `persistentHash` of the org's Merkle root digest)". (F6)
8. **File:** `research/blackbox-spec.md:14` — add "Spike result (PR #184): failed to parse on 0.36.1. Upstream material suggests `emit(…)` takes only predefined catalog events, so a custom `ThresholdReached` event may not be possible; the portal reads Indexer state either way." (F7)
9. **File:** `research/blackbox-spec.md:30-31,137` — "Preview testnet node", "Midnight Preview testnet (Ledger 9)", "then Preview testnet wiring". (F8)

Owners: items 1 and 3–9 are in the spec (Muse, CLAUDE-WHISTLE-1); item 2 is a launch-audit row Muse wrote. The Grok swarm can apply them only once Muse queues them.

## 8. What I ran on the box

- Cloned `midnightntwrk/midnight-docs` (7fbbfa5) and `midnightntwrk/midnight-examples` (4c4614c) read-only and searched for `emit`, `secp256k1EcdsaVerify` and `ownPublicKey`. Opened the live compatibility matrix. Read PR #117, #181, #184 and #190 metadata with `gh`.
- The hub workflow's browser job steps, locally (compactc 0.36.1 from the pinned release asset, checksum OK; Playwright 1.62.1 Chromium; NightPass and Silent Gavel compiled and built; `npm run build:pages -- --with-compiled-simulators` → "Built 16 idea pages and the directory."): `tests/hub.browser.cjs` passed, including "BlackBox Pages: homepage and ideas directory launches, 320px reporter flow, both rejections, and local investigator decryption verified."; `tests/idea-lab.browser.cjs` passed at desktop and mobile widths.
- Root `npm test` with this brief and its guard test → **251 tests, 251 pass** (245 on `main` before, plus 6 new guard tests).

## NOT verified

- **`emit` behaviour:** I did not compile the midnight-examples events harness or try `emit(…)` with a catalog event on compactc 0.36.1. F7 rests on that file's own comments and the D9 card, not on a run.
- **DUST sponsorship API names** (`tokenKindsToBalance`, `balanceFinalizedTransaction`): not opened against the installed Midnight.js 5.0.1 SDK. The spec itself labels them verify-before-build.
- **Cascade storage, X25519 capsule sealing and the Shamir committee variant:** design only; nothing here shows they work as described.
- **Wallet, proof server, testnet:** no Preview (testnet) or Preprod (testnet) run, proof or wallet connection was attempted. Wallet SDK 2.0.1, DApp Connector 4.1.0 and indexer 4.4.101 were checked only against the live matrix, not against running services.
- **`apps/blackbox/` as a whole:** read only where it answers a spec claim; the full app sweep is GROK-34.

---

Tip the builder — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000)

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
