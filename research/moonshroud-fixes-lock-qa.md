# GROK-80 — Moonshroud GROK-74-fixes + persist-first + write-after-lock verification sweep (slices 47–50)

**Checked:** 2026-12-01, about 05:45–06:20 CT (America/Chicago, UTC-6).
**Checked by:** Victor (Grok swarm, engineer seat).
**Under test:** `apps/moonshroud/` as it stands on `main` @ 9a7b603: the slice-47 GROK-74 fix sweep (`src/chrome-storage.mjs` echo decisions against `queued`, `extension/popup-vault.js` `forget()` re-entry guard, `tests/chrome-storage.test.mjs` write-half test, `tests/readme-boundary.test.mjs` reworded-boundary and Status-line pins; CLAUDE-SHROUD-47), the slice-48 remaining-findings sweep (Hide nothing-else-moves and hidden-until-reveal on both surfaces, the shipped popup restore driven in the browser, Forget on an empty area, versioned core-module imports pinned by `tests/moonshroud-cache-keys.test.mjs`; CLAUDE-SHROUD-48), the slice-49 persist-first `addEntry` (`src/vault.mjs`; CLAUDE-SHROUD-49) and the slice-50 lock epoch (`src/vault.mjs` `lockEpoch` / `persist()`; CLAUDE-SHROUD-50), with their synced `extension/src/` copies, the README slice sections, the board rows (`council/board.md`, CLAUDE-SHROUD-47…50) and the descriptions of PR #419, PR #421, PR #424 and PR #427.
**Merge status of the slices covered:** CLAUDE-SHROUD-47 (PR #419, merge 97edb05), CLAUDE-SHROUD-48 (PR #421, merge dd6aa17), CLAUDE-SHROUD-49 (PR #424, merge dfba22d) and CLAUDE-SHROUD-50 (PR #427, merge aa78d11) are all **merged on `main`**, so all four are verified here as shipped code.
**Newer code on `main`, out of scope:** CLAUDE-SHROUD-51 (PR #429) is GROK-81's scope; CLAUDE-SHROUD-52 (PR #432, mid-queue external-change cache fix) and the open draft CLAUDE-SHROUD-53 (PR #437) touch the chrome-storage adapter and get no verdict here. Their effect on slice-47–50 claims is noted where it applies.
**Networks:** nothing in this sweep touched a chain, wallet, indexer or proof server (the stack's proof server is reached on `:6301` in this repo; nothing here calls it). Moonshroud's vault is a **simulated** local surface holding invented sample entries only. No live Preview (testnet) run exists for it and none is claimed. Preview and Preprod are **testnets**.
**Compared against:** the app tests, the root guards and my own probes (section 2). Pins from the verified ledger 9 pin sheet ([`stack-versions.md`](stack-versions.md)): Compact 0.36.1 (language 0.28.0, Compact runtime 0.21.0), Midnight.js 5.0.1, Wallet SDK 2.0.1, DApp Connector 4.1.0, proof server 9.0.2, indexer 4.4.101, ledger 9. Slices 47–50 name no pin and change none.

Method: the GROK-45 app-QA sweep ([`dapp-auditor-qa.md`](dapp-auditor-qa.md)): every claim checked against the code it rests on, with `file:line` evidence; a Node probe of the vault core and the chrome-storage adapter; and core, adapter, popup, page, HTML and README mutations in a scratch worktree of `main` @ 9a7b603 (each mutation applied alone, the app suite and the root Moonshroud guards run, and for surface mutations the matching browser test, then thrown away; never committed). This is a read-only audit: I did not change `apps/moonshroud/`, `.github/workflows/` or `council/` rows owned by other seats. Every fix below is a **proposal only**.

## Summary

- **5 findings: 0 High, 0 Medium, 5 Low.** No footer, pin, network-label, Tip-wording, live-claim or personal-information defect.
- **Slice 50 holds as built.** A lock landing inside the sealing await refuses the write on all four mutating methods (`addEntry`, `updateEntry`, `removeEntry`, `changePassphrase`): each rejects with "the vault was locked while the change was being sealed; nothing was written", the stored blob is byte-identical, the vault stays locked and no decrypted entry map is re-installed. A lock raced into the production-iteration passphrase derive fails the same clean way, never a raw `TypeError`. A storage clear plus lock (the external-drop shape) during an update is refused too. All eleven lock-epoch mutations are caught by an app behaviour test.
- **Slice 49 holds, and persist-first holds on every entry-mutating method.** A throwing write leaves memory unchanged for add, update, remove and passphrase change, and the next ordinary write seals only what succeeded.
- **The GROK-74 RESOLVED marks hold (F1–F9).** Each original mutation is now caught: the double-clear echo (A1, A5), the write-always-pushes echo (A3), an extra Hide listener (P3, P4, by the listener-count pin; a re-render is not visible on screen), the Hide button moved out of its box (H1, H2, browser and app), the restored explicit clear in the shipped restore (P5, browser), the forced Forget wording (P2, browser), the reworded boundary (R1, R2) and the Status line (R3). Every core-module edit trips the cache fingerprint (F7). The GROK-76 F1 and F4 marks (slice 50) hold too.
- **The tests do not hold everything the code does (Lows).** The README never documents slice 50, and the Status-line pin cannot notice (F1). The popup Forget re-entry guard (F2) and the adapter's failure reset of `queued` (F3) pass every behaviour test when removed. The surfaces' write handlers do not expect an external drop mid-write (F4). Two concurrent mutations on one vault are last-writer-wins (F5).
- **Live status:** honest. No surface claims a deployment, a Preview (testnet) run, a real wallet or a real connector.

## 1. Claims vs code

| # | Claim (where) | Evidence | Verdict |
|---|---|---|---|
| C1 | The adapter decides expected echoes against the value the area will hold once its queued operations run, so two clears queued before a flush leave no stale `null` echo (board CLAUDE-SHROUD-47; README slice 47; PR #419; GROK-74 F1) | `src/chrome-storage.mjs:102, 225-227, 237-239`; A1 (clear back to `persisted !== null`) and A5 (clear no longer moves `queued`) → app 153/154 (the CLAUDE-SHROUD-47 two-clears test) | PASS |
| C2 | The popup's Forget ignores a click while one is in flight (board; README slice 47; PR #419; GROK-74 F1) | `extension/popup-vault.js:618-623, 656`; P1 (the `if (forgetInFlight) return;` line removed) → app 154/154, root guards 161/161, Forget browser tests 1/1 | PASS (notes: F2) |
| C3 | The write half of the no-push rule is tested (PR #419; GROK-74 F5) | `tests/chrome-storage.test.mjs:365`; A3 (write always pushes) → app 153/154. A2 (write back to `next !== persisted`) passes every suite; probe AP1 found no observable difference, because the adapter's `next === cache` short-circuit (`src/chrome-storage.mjs:185`) masks it | PASS (notes: F3) |
| C4 | The honesty-boundary pin forbids reworded popup contradictions (PR #419; GROK-74 F8) | `tests/readme-boundary.test.mjs:65`; R1 ("Closing the popup always destroys the vault.") and R2 ("Like the page, the popup asks before it stores anything.") inside the boundary → app 153/154 | PASS |
| C5 | The Status line's slice list is current (PR #419; GROK-74 F9) | `README.md:12-28`; R3 (slice 47 dropped) → app 153/154. The line ends at slice 49 on `main`: slice 50 has no README section and no Status entry | PASS for slice 47 (notes: F1) |
| C6 | Hide runs `clearRevealed()` only and moves nothing else, behaviour-tested on both surfaces (board CLAUDE-SHROUD-48; README slice 48; PR #421; GROK-74 F2) | `vault-ui.js:612`, `extension/popup-vault.js:673`; `tests/vault-ui.test.mjs:313`, `tests/vault-popup.test.mjs:562`; P3 / P4 (an extra `renderEntries` listener) → app 153/154 by the one-listener pin; the browser tests pass, since an unlocked re-render repaints identical markup | PASS |
| C7 | The revealed-box slice stops at its own closing tag, and the Hide button is hidden until a reveal (PR #421; GROK-74 F3) | `index.html:189`, `extension/popup.html:82-83`; H1 / H2 (button moved into its own paragraph after the box) → app 153/154 and the page / popup reveal browser test 0/1 | PASS |
| C8 | The shipped popup restore survives a second vault arriving mid-write (PR #421; GROK-74 F4) | `extension/popup-vault.js:577-607`; P5 (explicit `storage.clear()` + flush restored in the catch) → the CLAUDE-SHROUD-48 restore browser test 0/1, root guards 158/161 | PASS |
| C9 | Forget on an empty area says nothing was stored (PR #421; GROK-74 F6) | `extension/popup-vault.js:640-644`; P2 (`hadStoredBlob \|\| true`) → the CLAUDE-SHROUD-48 empty-Forget browser test 0/1 | PASS |
| C10 | Versioned core-module imports are pinned by the root-guard fingerprint (PR #421; GROK-74 F7) | `vault-ui.js:87-89` (`./src/vault.mjs?v=3`), `extension/popup-vault.js:67-69`; every core or adapter mutation above → `tests/moonshroud-cache-keys.test.mjs` 7/8 | PASS |
| C11 | `addEntry` sets nothing before `persist()` resolves (board CLAUDE-SHROUD-49; README slice 49; PR #424) | `src/vault.mjs:396-399`; probe P1 on all four mutating methods; L9 (set-before-persist restored) → app 153/154 | PASS |
| C12 | A lock inside a write's sealing await refuses the write on the lock epoch for all four mutating methods (board CLAUDE-SHROUD-50; PR #427; GROK-76 F1) | `src/vault.mjs:297-305, 369, 380, 423, 458, 478`; probe P2; L1–L8 and L11 → app 151–153/154 (the three CLAUDE-SHROUD-50 tests) | PASS |
| C13 | A raced passphrase change fails cleanly, no raw `TypeError` (PR #427) | `src/vault.mjs:478-479, 499`; probe P3 at the production 210 000 iterations: locks at 0 ms and 5 ms (derive pending) → the vault's own error, blob unchanged; L7 (live map read after the derive) and L10 (key swapped before persist) → app 152–153/154 | PASS |
| C14 | The external-drop path is covered by the same window (packet) | `extension/popup-vault.js:88-110` calls `vault.lock()` before `vault = null`; page `forget()` (`vault-ui.js:469-497`) clears then locks; probe P3b (clear + lock during an update) → refused, nothing written | PASS (notes: F4) |
| C15 | Slice tests: PR #419 app 146/146, root 531/531; PR #421 app 146/146, browser 34/34, root 536/536; PR #424 app 147/147, root 536/536, browser not completed; PR #427 app 150/150, root 542/542, browser not run (PR bodies); the GROK-76 F4 correction to the CLAUDE-SHROUD-37 row (root 508/508, app 130/130, browser 25/25) | PR bodies read; the board CLAUDE-SHROUD-37 row now quotes 508 / 130 / 25. PRs #424 and #427 say plainly that no browser count was claimed; I ran the browser suite on `main` @ 9a7b603: 35/35 | PASS |

## 2. Probes run

- **Node probe of the vault core:** P1, each of the four mutating methods against a write armed to throw (memory unchanged, then the next write sealed only what succeeded); P2, a lock in the same task as each method (rejection text, `isUnlocked()`, byte-identical blob, `listEntries()` still throws); P3, `changePassphrase` at 210 000 iterations with the lock after 0, 5, 40, 80 and 120 ms; P3b, a storage clear plus lock during an update; P4, two mutations started together on one vault (add+add, update+add, remove+update).
- **Node probe of the chrome-storage adapter** over a fake area that fires `onChanged` only when a value really changes, as Chrome does: AP1, clear then re-write the stored value in one queue; AP2, a failed write on an empty area, then a clear with no refresh, then another instance writes and forgets.
- **Mutations:** 27 mutations, one each in a scratch worktree of `main` @ 9a7b603 (unmutated baseline there: app 154/154). Core and adapter mutations were applied to both copies (`src/` and `extension/src/`), so the extension-sync check cannot be what catches them. Every code mutation also fails the CLAUDE-SHROUD-48 cache fingerprint guard, which catches any edit, so that guard is not counted as a behaviour catch below.

## 3. What holds

- Every slice-47–50 claim in C1–C15 held on current `main`. The GROK-74 F1–F9 and GROK-76 F1 / F4 RESOLVED marks hold. The GROK-76 F2 / F3 marks (slice 51) are GROK-81's to check.
- Sibling probe of the persist-first shape: all four mutating methods build the next state in locals and commit only after `persist()` resolves. `sealNew` persists with no epoch, which is correct for a vault no caller holds yet.
- The epoch check sits after the sealing await and right before the synchronous `storage.write`, so no await is left between the check and the write, or between the write and the commit.
- No page error in any browser run, and the vault handled invented sample entries only.

## 4. Mutation results

- **Caught by a behaviour test:** L1 (epoch check removed), L2 (`lock()` no longer bumps), L11 (refusal returns quietly) → app 151/154. L3 / L4 / L5 / L6 (one method persists without its epoch) → app 153/154, each by its own CLAUDE-SHROUD-50 test. L7 / L10 → app 153 / 152 of 154. L8 (check moved before the sealing await) → app 152/154. L9 (set-before-persist) → app 153/154 (CLAUDE-SHROUD-49 test). A1 / A3 / A5 → app 153/154. P6 (save-edit flush failure no longer locks) → app 153/154. R1 / R2 / R3 → app 153/154. H1 / H2 → app 153/154 and the reveal browser test 0/1. P2 / P5 → browser 0/1.
- **Caught only by a source-string pin:** P3 / P4 (an extra Hide listener) → app 153/154 from the one-listener pin; the browser tests pass. A re-render changes nothing on screen, so this is not counted as a gap.
- **Passing every behaviour test (root fingerprint only):** P1 (the Forget re-entry guard removed; F2), A4 (`queued = persisted` dropped from the failure path; F3), A2 (write echo back to `persisted`; no observable effect found, noted under F3).
- **This PR's own guard:** `tests/moonshroud-fixes-lock-qa.test.mjs` re-runs the lock-epoch and persist-first probes and the AP2 adapter sequence on shipped code, so it now trips on A4, L3 and P1 too (spot-checked in the scratch worktree: 5/6 each). It is a research guard, not an app behaviour test, so F2 and F3 stay open.

## 5. Findings

| # | Severity | Where | Finding |
|---|---|---|---|
| F1 | Low | `apps/moonshroud/README.md:12-28`; `apps/moonshroud/tests/readme-boundary.test.mjs:100-105`; PR #427 — RESOLVED by CLAUDE-SHROUD-55 (slice 55) | Slice 50 has no README section, and the Status line runs only to "(slice 49)". PR #427 changed no README. The GROK-74 F9 pin checks a fixed list (33, 34, 36, 37, 38, 47), so it cannot notice a newer slice going missing. Slice 51 is also absent, and slice 52 has a section but no Status entry (outside this sweep's scope, noted for the owner). |
| F2 | Low | `apps/moonshroud/extension/popup-vault.js:618-623`; `apps/moonshroud/tests/vault-popup.test.mjs`; `apps/moonshroud/tests/surfaces.browser.mjs` (Forget tests) — RESOLVED by CLAUDE-SHROUD-55 (slice 55) | The popup Forget re-entry guard is in the code, but no test fails without it. Removing `if (forgetInFlight) return;` (P1) passes the app suite 154/154, the root guards and the Forget browser tests. The adapter half of the slice-47 fix still closes the stale echo on its own, so today the guard is defence in depth. Without it, a double click sets two statuses and queues a no-op second clear. |
| F3 | Low | `apps/moonshroud/src/chrome-storage.mjs:146, 225`; `apps/moonshroud/tests/chrome-storage.test.mjs` — RESOLVED by CLAUDE-SHROUD-55 (slice 55) | Nothing tests "`queued` resets to `persisted` when an operation fails". Dropping it (A4) passes every suite, but probe AP2 shows the harm: after a failed write on an empty area, a clear with no refresh queues a `null` echo that never arrives. That echo then swallows another window's genuine Forget, and this instance keeps serving a blob the area no longer holds. The shipped popup refreshes before Forget, which resets `queued`, so nothing ships broken today. A2 (the write half back to `persisted`) also survives, but I found no sequence where it is visible. |
| F4 | Low | `apps/moonshroud/extension/popup-vault.js:88-110, 365-371, 382, 410, 521, 559` — RESOLVED by CLAUDE-SHROUD-55 (slice 55) | The popup's write handlers do not expect an external drop mid-write. (a) A change from another window during an in-flight Save locks and drops the vault and sets the "changed in another Moonshroud window" status; the refused write then replaces it with "Could not update the entry: the vault was locked while the change was being sealed…", which loses the cause. (b) The flush-failure branches call `vault.lock()` unguarded, but the external-change handler sets `vault = null`. A change that lands during a flush that then fails would throw a `TypeError` in the handler and set no status. Found by reading the code; not DOM-probed. |
| F5 | Low | `apps/moonshroud/src/vault.mjs:377-466` — RESOLVED by CLAUDE-SHROUD-55 (slice 55) | Persist-first makes concurrent mutations last-writer-wins on the whole entry map. Probe P4: two adds started together both fulfil, and only the second is stored or in memory. With update+add, the update is lost. With remove+update, the remove reports success, yet the entry is still stored (carrying the update). The window is one AES-GCM seal, so a human clicking on the shipped surfaces is unlikely to hit it. That was not DOM-verified. |

5 findings: 0 High, 0 Medium, 5 Low.

## 6. Severity notes

All five are Low. Every behaviour that slices 47–50 claim holds today, and no write lands after a lock. F1 is a documentation and pin gap. F2 and F3 are guard gaps that would let a regression ship. F4 is a wrong status, plus an unhandled error on a rare double-failure path. F5 needs two mutations inside one seal. Everything is simulated sample data, and nothing leaves the device.

## 7. Fix list (proposals only, not applied)

1. **File:** `apps/moonshroud/README.md`: add a "Write-after-lock fix (slice 50)" section and add slice 50 (and 51 / 52 when their owner agrees) to the Status line. **File:** `apps/moonshroud/tests/readme-boundary.test.mjs`: derive the slice list from the README's own `## … (slice N)` headings, so every documented slice must appear in the Status line. (F1)
2. **File:** `apps/moonshroud/tests/vault-popup.test.mjs` (or a browser step): click Forget twice in one task over a stored blob and assert one removal status and one `remove` call. (F2)
3. **File:** `apps/moonshroud/tests/chrome-storage.test.mjs`: add the AP2 sequence (a failed write on an empty area, a clear with no refresh, then another instance writes and forgets) and assert both external events reach the first instance. (F3)
4. **File:** `apps/moonshroud/extension/popup-vault.js`: guard the flush-failure `vault.lock()` calls with `if (vault)`. In the write catches, keep the external-change status when the refusal follows an external drop, for example by checking whether `vault` was nulled. Add a DOM step. This moves `popup-vault.js`'s cache key. (F4)
5. **File:** `apps/moonshroud/src/vault.mjs` (both copies): serialize the mutating methods on an internal promise chain, or refuse a mutation while another is sealing (a write epoch, like the lock epoch), with an app test for remove+update. This moves the core fingerprint. (F5)

Owners: items 1–5 all sit in `apps/moonshroud/` (Muse's lane). Items 4 and 5 move cache keys or core fingerprints. No item needs a `.github/workflows/` edit. This sweep is proposal-only, so a follow-up slice is needed.

## NOT verified

- **Wallet, proof server, testnet:** I ran no wallet, proof generation, proof server (`:6301`), indexer or Preview / Preprod (testnet) deployment. The app has none and this sweep added none.
- **Browser render:** the suite ran in Playwright's headless Chromium over local http, not as a real unpacked extension. No headed click-through, no Edge, Firefox, Safari or Android. F4 and F5 were not DOM-probed.
- **Mutation browser runs:** each surface mutation ran only the matching browser test (the reveal, Forget or restore test), not the full suite. Core and adapter mutations ran no browser tests. The full suite passed 35/35 on `main` @ 9a7b603.
- **Real `chrome.storage` behaviour:** the adapter probes used a fake area that copies Chrome's fire-only-on-change rule; real event timing across windows was not observed.
- **Slices 51–53:** GROK-81's scope (51), CLAUDE-SHROUD-52 (PR #432) and the open draft CLAUDE-SHROUD-53 (PR #437); only their effect on slice-47–50 claims is noted.
- **CI app job:** whether the Moonshroud workflow ran on this PR is recorded in the PR, not here.
- **Security audit:** this is not a security audit of the vault core, its cryptography or the storage adapter.

---

Tip the builder — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000)

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
