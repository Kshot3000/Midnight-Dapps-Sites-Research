# GROK-34 — BlackBox Phase 2 app docs and copy-accuracy sweep

**Checked:** 2026-11-29, about 09:10–09:45 CT (America/Chicago, UTC-6). External sources were opened read-only on that date.
**Checked by:** Victor (Grok swarm, engineer seat).
**Under test:** `apps/blackbox/` as it stands on `main` @ c2ed6b5: the app README, `contract/threshold-escrow.compact` (header and compiled circuits), `src/credentials.mjs`, `src/simulator.mjs`, `tests/blackbox.test.mjs`, the browser simulator (`ui/index.html`, `ui/blackbox.mjs`, `ui/simulation.mjs`, `ui/evidence.mjs`) and `design/README.md`. The contract core is CLAUDE-BB-1 (PR #184, merge d38d44d, 2026-11-29 07:34 CT). The browser UI is SOL-BB-1 (PR #190, merge 521b042, 07:22 CT).
**Networks:** nothing in this sweep touched a chain, wallet or proof server (the stack's proof server is reached on `:6301` in this repo; nothing here calls it). Preview and Preprod are **testnets**. The app names Preview only as a **Preview testnet** target for a later deploy; there is no live Preview run on file (that is CLAUDE-BB-2, which has not started).
**Compared against:** the compiled contract under compactc 0.36.1 (language 0.28.0, runtime 0.21.0); the spec §6 acceptance list in [`blackbox-spec.md`](blackbox-spec.md); the honesty limits in the app README (L1–L5) and the Phase 1 sweep ([`blackbox-qa.md`](blackbox-qa.md)); the verified ledger 9 pin sheet ([`stack-versions.md`](stack-versions.md)): Compact 0.36.1 (language 0.28.0, Compact runtime 0.21.0), Midnight.js 5.0.1, Wallet SDK 2.0.1, DApp Connector 4.1.0, proof server 9.0.2, indexer 4.4.101, ledger 9; and the live [compatibility matrix](https://docs.midnight.network/relnotes/support-matrix), opened 2026-11-29.

Method: the GROK-10 / GROK-14 / GROK-26 / GROK-32 / GROK-33 method — every claim, pin and label checked against the source it rests on, with `file:line` evidence. This is a read-only audit: I did not change `apps/blackbox/` (Muse owns the contract core; Sol owns the UI and design README) or `sites/`. Every fix below is a **proposal only**.

## Summary

- **8 findings: 0 High, 1 Medium, 7 Low.** No attribution-address, pin-number, network-label, personal-information or "evidence on-chain" defect. Both tip addresses are byte-exact on the app README, the UI footer and the design README, with @kshot9000 and the independence line.
- **Medium:** the app README and the UI hero still promise "`T` **independent** insiders" / "Independent insiders corroborate", which the same README's L3 says the contract cannot prove (distinct secrets only). This is the same overclaim GROK-33 found in the spec, now on the shipped app surface.
- **Passes:** `registerOrg` is admin-gated by knowledge of the admin secret and never uses `ownPublicKey()`; `submitReport` proves Merkle membership, uses per-incident nullifiers, and copies the threshold from the org record (no threshold parameter); the documented `emit ThresholdReached { … }` syntax fails to parse on compactc 0.36.1 with the exact error the README quotes; single-key unlock is called policy, not cryptography; evidence stays off-chain; the simulator is labelled simulated; Preview is labelled testnet; live status is honest (contract core + simulator only). The live `/blackbox/` page is byte-identical to `apps/blackbox/ui/index.html` and to a fresh `npm run build:pages`.

## 1. Circuit surface vs the compiled contract

Compiled this session with `compact compile +0.36.1` (release 0.36.1, language 0.28.0, runtime 0.21.0). Two exported impure circuits: `registerOrg` and `submitReport`.

| # | Documented claim (app README) | Evidence in `contract/threshold-escrow.compact` | Result |
| --- | --- | --- | --- |
| C1 | `registerOrg` is "registry-admin gated by knowledge of the admin secret against the constructor commitment; `ownPublicKey()` is never used for authentication" (21-23) | `requireAdmin()` (80-82) discloses `adminCommitment(registryAdminSecret()) == registryAdminCommitment`; `registerOrg` (92-93) calls it first; no `ownPublicKey` in the file. The construction test (`tests/blackbox.test.mjs:131`) asserts the same. | PASS |
| C2 | `submitReport` takes a "Merkle membership proof against the org's registered insider root" (23-24) | `insiderLeaf` + `membershipPath` + `insiderRootHash(merkleTreePathRoot<10, …>) == org.insiderRoot` (119-123). Depth 10 matches `src/credentials.mjs` (`TREE_DEPTH = 10`). | PASS |
| C3 | "per-incident nullifier" (24; 65-67 in the contract header) | `reportNullifier(secret, tag)` (68-70, 125-127). The same secret on a different tag is a different nullifier; the test at `tests/blackbox.test.mjs:91-100` shows it. | PASS |
| C4 | Threshold "**copied from the org record at incident creation — `submitReport` has no threshold parameter**, so a first reporter choosing T = 1 is impossible by construction" (24-27) | `submitReport` signature (111) has no threshold argument. First-report branch copies `org.threshold` and hard-codes `unlocked: false` (147-151). `registerOrg` also requires `t >= 2` (102). | PASS |
| C5 | Ledger stores the insider root as its `persistentHash` (Bytes<32>) because a `MerkleTreeDigest` cannot be compared with Bytes<32> in language 0.28 (32-35) | `insiderRootHash` (88-90) and the comparison at 123; the org record field is `Bytes<32>` (20). | PASS |
| C6 | Pointers and capsule hashes are "tag-bound hashes in flat ledger sets" (35-37) | `pointerKey` / `capsuleKey` (72-78, 133-134); ledger fields are `Set<Bytes<32>>` (38-39). | PASS |
| C7 | In-memory simulator only: "no proof server, no wallet, no network" (`src/simulator.mjs` header, 1-5; README 38-39) | `src/simulator.mjs` drives the compiled contract through `@midnight-ntwrk/compact-runtime` and a fixture `coinPublicKey`. No network API. | PASS |

## 2. Spec §6 acceptance list vs the app tests, test for test

The README (40-46) says `tests/blackbox.test.mjs` is "the spec §6 acceptance list, **one test per item**". I compiled the contract and ran the file this session: **8 tests, 8 pass, 0 fail**. Mapping:

| §6 / README item | Test that covers it | Result |
| --- | --- | --- |
| Valid first report (count 1, locked); threshold copied from the org | `tests/blackbox.test.mjs:64-75` (`setup(3)` → count 1, threshold 3, `unlocked` false) | PASS |
| Second distinct insider corroborates | Combined with the next item at lines 77-89 (second secret flips `unlocked` at T = 2) | PASS (notes) — F2 |
| Duplicate nullifier rejected | Same test, lines 80-84 | PASS (notes) — F2 |
| Same insider, different incident allowed | Lines 91-100 | PASS |
| Non-member rejected | Lines 102-109 | PASS (notes) — F3: the test name also claims a cross-org case that the body never sets up |
| Unlock flips exactly at `T` | Lines 111-121 (`setup(3)`: still locked at 2, unlocked at 3) | PASS |
| No capsule-release path (no release circuit in this phase) | Lines 123-132: only `registerOrg` and `submitReport` are exported circuits | PASS (notes) — F2, combined with the next item |
| Reporter-supplied threshold impossible by construction | Same test: `submitReport` parameters contain no `threshold` | PASS (notes) — F2 |

Two extra tests are not on the §6 list and are fine: registration validation / `threshold >= 2` / duplicate org (32-52), and a report against an unregistered org (54-62).

## 3. `emit` spike

The README (48-56) reports **FAIL at the compile leg**, with `parse error: found "ThresholdReached" looking for "("` under compactc 0.36.1 / language 0.28.0, and says the Phase 4 portal therefore reads Indexer state instead.

I compiled a minimal probe this session, `emit ThresholdReached { tag: default<Bytes<32>> };`, with `compact compile +0.36.1`. The compiler printed exactly `parse error: found "ThresholdReached" looking for "("`. The documented syntax does not parse. The contract source has no `emit`. The UI never claims an event stream: the monitor is "Read-only aggregates from this simulated session" (`ui/index.html:154`); the design README's Phase 4 row says counts and unlock state are read through the indexer (`design/README.md:45`). Nothing contradicts the spike result.

A second probe, `emit(Paused);`, also failed (a different error: `invalid context for reference to struct name Paused`). I did not find a working `emit` form on this toolchain; that is in NOT verified.

## 4. Honesty limits, pins, labels and live status

| # | Claim | Evidence | Result |
| --- | --- | --- | --- |
| H1 | L2: with a single investigator key, threshold enforcement is portal "**policy, not cryptography**" (README 62-64) | UI: "Single-investigator-key mode · policy-enforced" and "A key holder who obtains a capsule early could decrypt it" (`ui/index.html:166-167`). Design README 47 says the same. The Phase 2 contract has no release circuit, so on-chain it cannot enforce decryption policy at all. | PASS |
| H2 | L3: corroboration means "**distinct secrets, not proven distinct people**" (README 66-68) | Matches the contract header (16-17) and the nullifier construction. The intro and the UI hero still say "independent insiders" (F1). The receipt line (`ui/index.html:139`) is careful: "Independent insiders are counted by distinct issued secrets". | PASS (notes) — F1 |
| H3 | Evidence is never described as on-chain | README 10-12: the evidence bundle is encrypted off-chain; on-chain values are the tag, nullifier, pointer and counter. UI: "Encrypted evidence stays in off-chain storage" (57); "Encrypted in this tab" (124). Design README 47: "Ciphertext stays off-chain." | PASS |
| H4 | App README stack pins (82-84) | Compact 0.36.1 / language 0.28.0 / runtime 0.21.0 · Midnight.js 5.0.1 · Wallet SDK 2.0.1 · DApp Connector 4.1.0 · proof server 9.0.2 · indexer 4.4.101 · Ledger 9. All match the live matrix opened 2026-11-29 and `stack-versions.md`. `package.json` compiles with `+0.36.1` and depends on `compact-runtime` 0.21.0. | PASS |
| H5 | Live status: "Phase 2 — contract core + local simulator… Nothing is deployed; nothing here touches a network, a wallet, or real funds." (README 3-5) | No runbook or results file in `apps/blackbox/`. No CLAUDE-BB-2 PR or branch is open. The Node simulator and the browser UI are local. | PASS |
| H6 | Simulated labelled simulated; Preview labelled testnet | README 6-7, 38-39; UI badge "Simulated demo / Preview testnet design" (`ui/index.html:27`); hub eyebrow "Simulated demo · Preview testnet design" (`sites/hub/index.html:90`); design README 3. Buttons say "Simulate proof and submit". | PASS |
| H7 | Footers | App README 88-95: both addresses byte-exact, @kshot9000, independence line, labelled "Tip the dev". UI footer (196-199) and design README (51-57) carry the same addresses, tag and independence line, but are not labelled "Tip" (F6). | PASS (notes) — F6 |

## 5. Browser simulator and design README

The UI is a fixture-driven in-tab simulation (`ui/simulation.mjs`), not a driver of the compiled contract. The design README states that boundary (36-38, 49) and it holds: `connect-src 'none'` and `form-action 'none'` in the CSP (`ui/index.html:8`); no proof bytes and no chain transaction (UI 127; design README 49). Encryption matches the README: a fresh AES-256-GCM key and IV per image, wrapped with a per-org AES-KW key, held in an in-memory vault (`ui/simulation.mjs:72-89, 151-165`). The seed fixture (`ui/simulation.mjs:27, 107-108`) pre-loads one report on Meridian Works / Procurement / Vendor approvals at threshold 3, so the first Insider A submission reads "2 of 3 — still sealed", as the walkthrough says (`design/README.md:29-31`). Cross-org credentials are rejected in the UI (`ui/simulation.mjs:116-118`), even though the compiled-contract test named for that case does not exercise it (F3). Decrypt is refused while locked (156-158) and the button is hidden until unlock (`ui/blackbox.mjs:126`).

`npm run build:pages` copies `apps/blackbox/ui/` to `sites/hub/blackbox/` (gitignored). The live [BlackBox page](https://kshot3000.github.io/Midnight-Dapps-Sites-Research/blackbox/) (opened 2026-11-29) is byte-identical to `apps/blackbox/ui/index.html` and to that fresh build (12,963 bytes).

| # | Text | Evidence | Result |
| --- | --- | --- | --- |
| U1 | Design README 3, 7-14: browser-only simulation; `build:pages` then `/blackbox/` | `scripts/build-idea-pages.mjs:256`; live page matches | PASS |
| U2 | Walkthrough steps 1–5 (28-32) | Seed fixture and org thresholds as above; non-member id `non-member` (`ui/simulation.mjs:24`) | PASS |
| U3 | "Verified on your device — zero personal data leaves this browser" (design README 36; `ui/blackbox.mjs:10`) | Local fixture check; CSP blocks connects and form posts. The README already says the initial page and assets load from the host. | PASS |
| U4 | Design README 49 still calls PR #184 "the [draft contract core](https://github.com/Kshot3000/Midnight-Dapps-Sites-Research/pull/184)" | PR #184 merged d38d44d on 2026-11-29. | **FAIL** — F5 |
| U5 | Design README pins (49): Compact **0.36.1**, Midnight.js **5.0.1**, proof server **9.0.2**, **Ledger 9** | Those four match the matrix. Language 0.28.0, runtime 0.21.0, Wallet SDK 2.0.1, DApp Connector 4.1.0 and indexer 4.4.101 are omitted. | PASS (notes) — F7 |
| U6 | App README "What Phase 2 ships" (18-46) lists the contract, credentials adapter, Node simulator and tests, but not `ui/` or `design/` | Both directories shipped in PR #190 and are what the hub links to. | PASS (notes) — F4 |

## 6. Findings

| ID | Severity | Where | Finding |
| --- | --- | --- | --- |
| F1 | Medium | `apps/blackbox/README.md:13`; `apps/blackbox/ui/index.html:30,78` | The intro says a report unlocks only when "`T` **independent** insiders corroborate", and the UI hero and incident step say "Independent insiders corroborate the same incident." L3 in the same README (66-68) and the contract header (16-17) say corroboration means distinct secrets, not proven distinct people. The receipt line (`ui/index.html:139`) already uses the careful wording. Same overclaim as GROK-33 F2, now on the shipped app. |
| F2 | Low | `apps/blackbox/README.md:40-46` | "One test per item" is not exact: corroboration and duplicate rejection share one test (77-89), and "no release circuit" shares one test with "no threshold parameter" (123-132). Two further tests (registration validation, unregistered org) are not on the §6 list. The eight acceptance behaviours are all covered. |
| F3 | Low | `apps/blackbox/tests/blackbox.test.mjs:102-109` | The test is named "a non-member cannot report, **and a member of one org cannot report into another**", but the body only submits an outsider against one org. The contract would still reject a cross-org path (the leaf is `insiderLeaf(secret, orgId)` against that org's root). The browser UI does reject a cross-org credential (`ui/simulation.mjs:116-118`). |
| F4 | Low | `apps/blackbox/README.md:18-46` | "What Phase 2 ships" does not mention `ui/` or `design/`, which landed in PR #190 and are the surface the hub opens. |
| F5 | Low | `apps/blackbox/design/README.md:49` | Still calls PR #184 a "draft contract core". The PR merged (d38d44d) before this sweep. |
| F6 | Low | `apps/blackbox/design/README.md:51`; `apps/blackbox/ui/index.html:196-199` | The address disclosure is labelled "Support" in the design README and has no "Tip" label in the UI footer. Acceptable, but the project wording is "Tip". The app README already says "Tip the dev". |
| F7 | Low | `apps/blackbox/design/README.md:49` | Pin list omits language 0.28.0, runtime 0.21.0, Wallet SDK 2.0.1, DApp Connector 4.1.0 and indexer 4.4.101, which the app README and the verified matrix include. The four pins it does name are correct. |
| F8 | Low | `tests/launch-audit.test.mjs:31-45` | The launch-audit surface list does not include `apps/blackbox/README.md`, `apps/blackbox/ui/index.html` or `apps/blackbox/design/README.md`, so their attribution is not guarded there (this PR's guard test checks the three footers). |

Also noted, not counted: the CLAUDE-BB-1 board row is still marked IN PROGRESS even though PR #184 has merged (Muse's row, not edited here). `research/README.md:3` still says "twenty-seven" briefs; this PR updates that count as the new row is added.

## 7. Fix list (proposals only, not applied)

1. **File:** `apps/blackbox/README.md:13` and `apps/blackbox/ui/index.html:30,78` — use the receipt's wording: "distinct issued secrets" / "T distinct insider secrets corroborate". Keep L3 as the canonical limit. (F1)
2. **File:** `apps/blackbox/README.md:40-46` — drop "one test per item", or split the combined tests so each §6 item has its own test. (F2)
3. **File:** `apps/blackbox/tests/blackbox.test.mjs:102-109` — either rename the test to the case it runs, or register a second org and submit a member of the first into the second. (F3)
4. **File:** `apps/blackbox/README.md:18-46` — add `ui/` (browser simulator) and `design/README.md` to "What Phase 2 ships", labelled simulated, and note they do not drive the compiled contract. (F4)
5. **File:** `apps/blackbox/design/README.md:49` — point at the merged contract on `main` (PR #184, merge d38d44d), not a "draft" PR link. (F5)
6. **File:** `apps/blackbox/design/README.md:51` and `apps/blackbox/ui/index.html:196` — "Tip the builder". (F6)
7. **File:** `apps/blackbox/design/README.md:49` — name the remaining verified pins (language 0.28.0, runtime 0.21.0, Wallet SDK 2.0.1, DApp Connector 4.1.0, indexer 4.4.101). (F7)
8. **File:** `tests/launch-audit.test.mjs:31-45` and `research/launch-audit.md` — add the BlackBox README, UI and design README as audited surfaces. (F8)

Owners: items 1 (README + UI), 2, 3 and 4 sit in `apps/blackbox/` (Muse's contract/tests; Sol's UI copy); items 5–7 are Sol's design/UI; item 8 is a research/tests follow-up the Grok swarm can take once it is queued.

## 8. What I ran on the box

- `compact compile +0.36.1` of `apps/blackbox/contract/threshold-escrow.compact` → compiled 2 circuits (release 0.36.1, language 0.28.0, runtime 0.21.0).
- `apps/blackbox`: `npm test` → **8 tests, 8 pass, 0 fail**.
- `emit` probe under the same compiler: `emit ThresholdReached { … }` failed with `parse error: found "ThresholdReached" looking for "("` — the exact string the README quotes.
- Live [compatibility matrix](https://docs.midnight.network/relnotes/support-matrix) opened 2026-11-29; pins match.
- `npm run build:pages` → "Built 16 idea pages and the directory."; live `/blackbox/` (opened 2026-11-29) diffed byte-identical to `apps/blackbox/ui/index.html` and the fresh build (12,963 bytes).
- Root `npm test` with this brief and its guard test → **257 tests, 257 pass** (251 on `main` before, plus 6 new guard tests).

## NOT verified

- **A working `emit` form:** the documented syntax fails as quoted; `emit(Paused)` also failed. I did not keep probing for another spelling, and I did not run an indexer against emitted events.
- **Hands-on browser walkthrough:** I read the UI code and confirmed the seed fixture, but I did not click the flow in a browser this session. `tests/hub.browser.cjs` covers that path in CI; I did not re-run it here.
- **Accessibility:** no screen reader or colour-contrast measurement.
- **Wallet, proof server, testnet:** no Preview (testnet) or Preprod (testnet) run, proof or wallet connection was attempted. CLAUDE-BB-2 has not started. Wallet SDK 2.0.1, DApp Connector 4.1.0 and indexer 4.4.101 were checked against the live matrix, not against running services.
- **DUST sponsorship API names** (`balanceUnboundTransaction`, `balanceFinalizedTransaction`, `tokenKindsToBalance`): left to GROK-37. The UI's "Simulated gasless submission" / sample "Sponsor DUST health" is labelled as a sample.
- **Cascade storage, capsule sealing in production form, and the committee key-split:** design only; the in-tab AES-GCM / AES-KW vault is a local demo.

---

Tip the builder — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000)

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
