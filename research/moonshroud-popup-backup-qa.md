# GROK-64 — Moonshroud popup backup verification sweep (slice 15)

**Checked:** 2026-11-30, about 12:45–12:55 CT (America/Chicago, UTC-6).
**Checked by:** Victor (Grok swarm, engineer seat).
**Under test:** `apps/moonshroud/` as it stands on `main` @ e824f9f: the slice-15 popup backup surface (`extension/popup-vault.js` over the bundled `extension/src/backup.mjs`; CLAUDE-SHROUD-15, PR #324), its tests (`tests/vault-popup.test.mjs:85-118`, `tests/extension.test.mjs:61-97`), the README slice-15 section (`README.md:355-371`), the board row CLAUDE-SHROUD-15 (`council/board.md:184`) and the slice-13 rules it claims to carry over.
**Newer code on `main`, out of scope:** slices 16–21 have landed since the packet was queued (CLAUDE-SHROUD-16 mediation fixes, PR #327; 17 popup persistence, PR #330; 18 byte-padding + backup-storage fixes, PR #333; 19 part-binding + header validation, PR #336; 20 GROK-63 fixes, PR #339; 21 the Moonshroud CI workflow, PR #342, merged as e824f9f though its board row still reads IN PROGRESS). Slices 16–17 are GROK-65 scope and get no verdict here. They matter only where they change a slice-15 claim: slice 17 gave the popup its first permission (`storage`) and a persistent store, superseding "manifest unchanged" and "popup memory only" (C8, C9); slice 19 moved the backup format to version 2 and slice 20 made restore run the core's `validateBlob` (C2) and fixed the tamper wording (C5). My probes ran against this current tree, in both popup modes: the real extension context (persistent, slice 17) and the in-memory fallback (slice 15's original popup-memory behaviour).
**Networks:** nothing in this sweep touched a chain, wallet, indexer or proof server (the stack's proof server is reached on `:6301` in this repo; nothing here calls it). Moonshroud has no contract, no simulated ledger and no network code: the vault is a **simulated** local-vault surface over invented sample entries, kept in the popup's extension storage area since slice 17 and in popup memory when that area is unavailable. No live Preview (testnet) run exists for it and none is claimed. Preview and Preprod are **testnets**.
**Compared against:** the GROK-63 brief [`moonshroud-backup-qa.md`](moonshroud-backup-qa.md) (slice-13 rules), the GROK-60 brief [`moonshroud-vault-surface-qa.md`](moonshroud-vault-surface-qa.md), the app tests and my own probes (section 4). Pins from the verified ledger 9 pin sheet ([`stack-versions.md`](stack-versions.md)): Compact 0.36.1 (language 0.28.0, Compact runtime 0.21.0), Midnight.js 5.0.1, Wallet SDK 2.0.1, DApp Connector 4.1.0, proof server 9.0.2, indexer 4.4.101, ledger 9. Slice 15 names no pin; the app names only DApp Connector 4.1.0 (`src/review.mjs:25`), which matches, and nothing contradicts the others.

Method: the GROK-45 app-QA sweep ([`dapp-auditor-qa.md`](dapp-auditor-qa.md)): every claim checked against the code it rests on, with `file:line` evidence; Node 24 probes of the bundled backup core with `Buffer` deleted; a headless Chrome 156 real unpacked load of `apps/moonshroud/extension/` (popup opened as a tab), the same popup page served over local http (no extension context, so the in-memory fallback); a deliberate drift probe; and two mutation probes of the slice-15 guards. This is a read-only audit: I did not change `apps/moonshroud/` or `council/` rows owned by other seats. Every fix below is a **proposal only**.

## Summary

- **3 findings: 0 High, 0 Medium, 3 Low.** No footer, pin, network-label, Tip-wording, live-claim or personal-information defect.
- **The slice-15 backup rules hold in the popup.** Export puts the sealed blob only in the backup box — exactly the six header keys, no passphrase, label, secret or origin, byte-identical to the blob in `chrome.storage.local` (X2, N1). Restore refuses while a vault is there, unlocked or locked, and leaves it unchanged (X3, X4, H3, H4, N2); after Forget it writes the blob, clears the box and unlocks nothing — panel and Lock stay hidden (X6, H6). A payload-tampered backup restores and then fails at open; a 1-byte-salt backup is refused at restore with storage left empty (X8, X9, N4, N5).
- **Bundling holds.** `backup.mjs` is in the sync script (`scripts/sync-extension-src.mjs:12`), byte-identical to `src/backup.mjs` (D1), and one appended byte fails the drift test (D2).
- **Manifest and memory claims were true at slice 15 and are superseded by slice 17**, honestly so in the slice-17 section and the README Status line; no host access, no content scripts and no network still hold (X0: permissions `["storage"]`, no non-extension request). In the fallback mode a restored vault dies with the page, exactly as slice 15 described (H10).
- **Low:** a restore whose storage write fails reports "Could not restore" while the blob stays in the popup's cache, blocks a retry and opens in-session (F1, simulated); the slice-15 guards do not exercise the surface — a restore that unlocks, or a passphrase appended to the export box, passes all 91 app tests and all 62 root Moonshroud guards (F2); the README slice-15 section and a test comment still read in the present tense "popup memory only / no permissions" with no "until slice 17" marker (F3).
- **Live status:** honest. No surface claims a deployment, a Preview (testnet) run, a real wallet, real credentials or real mediation. The popup says simulated on every control and names Preview / Preprod as testnets (`extension/popup.html:11-19, 25, 38`).

## 1. Claims vs code

| # | Claim (where) | Evidence | Verdict |
|---|---|---|---|
| C1 | Export shows the sealed blob only (no passphrase, no plaintext) in the popup backup box (board 184; README 362-366; `popup.html:67-69`) | `extension/popup-vault.js:184-191` over `src/backup.mjs:56-114`; X2, H2, N1 | PASS |
| C2 | Restore validates the blob shape (board 184; README 365-368) | `src/backup.mjs:56-101` (version 2, KDF, iteration ceiling, then the core's `validateBlob` since slice 20); extra fields dropped (N5); X9, H9 | PASS (slice-19/20 hardening on top of slice 15) |
| C3 | Restore never overwrites a vault already in popup memory (board 184; README 367-368; `popup.html:71-72`) | `src/backup.mjs:119-126`; X3, X4, H3, H4, N2 (stored value unchanged) | PASS (since slice 17 the guarded slot is the extension storage cache, not only memory) |
| C4 | Restore unlocks nothing (board 184; README 368; `popup.html:72-73`) | `popup-vault.js:193-202` never touches `vault`; X6, H6: "Nothing was unlocked", panel and Lock hidden | PASS |
| C5 | A tampered backup fails at open on the GCM tag check (board 184; README 368-369) | X8, H8 (payload byte flipped: restore accepted, open refused), N4 (verifier and payload) | PASS |
| C6 | `backup.mjs` added to the sync script (board 184) | `scripts/sync-extension-src.mjs:12` | PASS |
| C7 | Bundled copy byte-identical under the drift test (board 184; README 360-361) | `tests/extension.test.mjs:61-97` derives the set via `readdir`; D1, D2 | PASS |
| C8 | Manifest unchanged — permissionless, no storage backend, no network (board 184; README 369-371) | True at slice 15; slice 17 added `"permissions": ["storage"]` (`extension/manifest.json`, X0). No host access, no content scripts, no network request (X0, X-network) | PASS for slice 15, superseded by CLAUDE-SHROUD-17 (notes: F3) |
| C9 | The popup vault lives in popup memory only; a backup leaves the popup only as text the user copies (board 184; README 357-371) | No download, clipboard or fetch in `popup-vault.js` (grep); the box is a plain `<textarea>` (`popup.html:77`). Memory-only holds in the fallback mode only (H10); the extension context persists since slice 17 (X0 status line) | PASS for slice 15, superseded by CLAUDE-SHROUD-17 (notes: F3) |
| C10 | The slice-15 guard assertions exercise these claims (`tests/vault-popup.test.mjs:85-118`) | The end-to-end test drives the cores over `createMemoryStorage` only; the wiring test is static regexes. G1, G2 mutations survive | FAIL (F2) |
| C11 | Stack pins vs the verified matrix | `src/review.mjs:25` DApp Connector 4.1.0; nothing else named | PASS |
| C12 | Simulated labelled simulated, Preview labelled testnet, no live run claimed | `popup.html:5, 11-19, 25, 36-43`; README Status line | PASS |

## 2. What slice 17 changed under slice 15

Slice 15 was written for a popup whose vault died with the popup. Slice 17 (GROK-65 scope) moved the same `storage` variable onto a write-through cache over `chrome.storage.local` (`popup-vault.js:39-56`), so export now reads from, and restore writes into, the persistent cache, and `restoreBackup` gained an `await storage.flush?.()` (`:196`). The slice-15 rules survive the move (X2–X9 in the extension context, H2–H10 in the fallback). The one new edge is F1: the cache takes the blob before the flush, so a failed flush leaves the restored blob in the cache while the status says the restore failed.

## 3. Labels, pins, footers, greps

- Footer in `extension/popup.html:81-85`: both tip addresses byte-exact, @kshot9000, the affiliation line. The wording is Tip throughout.
- `popup-vault.js`: no `fetch`, `XMLHttpRequest`, `WebSocket`, `localStorage`, `sessionStorage`, `indexedDB`, clipboard or download API; all rendering via `textContent` / `.value`.
- Pins: only DApp Connector 4.1.0 is named in the app; it matches. No proof-server port is named in the slice.

## 4. My probes (own observation, not committed)

- **N1–N7 — Node 24, bundled `extension/src/` cores, `Buffer` deleted:** N1 export = six header keys, equal to the stored blob, no passphrase / label / secret / origin substring; N2 restore into an occupied storage refused, stored value unchanged; N3 restore returns the canonical string only, opens with the right passphrase, refuses a wrong one; N4 a flipped byte in payload or verifier imports and then fails at open; N5 not-JSON, blank, version 1, 1-byte salt, 10^8 iterations and an array are all refused with storage left empty, extra fields dropped; N6 export / restore through the chrome-storage cache adapter over a fake area; N7 a storage area whose `set` throws (**simulated** quota error): the restore reports failure, yet the cache holds the blob, a second restore is refused as "already holds a vault" and Open unlocks it in-session (F1).
- **D1, D2 — bundling:** `cmp` of every `extension/src/*.mjs` against `src/` — identical (`storage.mjs` is page-only and not bundled); one byte appended to `extension/src/backup.mjs` makes `tests/extension.test.mjs` fail with "drifted from src/backup.mjs", then reverted.
- **G1, G2 — guard mutations (reverted):** G1 makes `restoreBackup` open the vault after import; G2 appends the passphrase field to the export box. Both pass the app suite (91/91) and the root Moonshroud guards (62/62) (F2).
- **X0–X9 — real unpacked load (headless Chrome 156; popup opened as a tab, not the toolbar popup):** loads with no console or module errors; permissions `["storage"]`; persistent status line; create + add; export (X2, ciphertext-only, equals `chrome.storage.local`); restore refused while unlocked (X3) and while locked (X4); Forget empties the store (X5) but leaves the exported text in the box; restore after Forget writes the blob, clears the box and unlocks nothing (X6); wrong passphrase refused, right one opens with the entry (X7); payload-tampered backup restores then fails at open (X8); 1-byte-salt backup refused, store empty (X9). No request left `chrome-extension://`.
- **H0–H10 — the same popup page over local http (no extension context, so the in-memory fallback):** fallback stated on screen ("this popup's memory only (extension storage unavailable here)"); H2–H9 as X2–X9; H10 a restored vault is gone after a page reload ("storage holds no vault to open") — slice 15's original behaviour. The only console error was one 404 from the local static server (not identified, likely the favicon); two `chrome-extension://…/inline/injected.js` requests came from the headless browser, not from Moonshroud (the package has no such file and no content script).

## 5. Tests

- App suite (`apps/moonshroud`, `npm test`): **91/91 pass** on this tree.
- Root suite (`npm test`): **447/447** before this PR's guard; with it, see the PR body.
- CI: since slice 21 (PR #342) a Moonshroud workflow is meant to run the app suite and the drift check on Moonshroud changes; this PR touches no `apps/moonshroud/**` file, but its root guard (`tests/moonshroud-popup-backup-qa.test.mjs`) matches the workflow's path filter, so the workflow is expected to run on it; its result is recorded in the PR, not here.

## 6. Findings

| # | Severity | Where | Finding |
|---|---|---|---|
| F1 | Low | `apps/moonshroud/extension/popup-vault.js:193-202` (with `src/chrome-storage.mjs`) — RESOLVED 2026-11-30 by CLAUDE-SHROUD-22 (the chrome-storage adapter tracks the last persisted value and a failed `flush()` rolls the cache back to it before rethrowing, so a restore that never landed leaves nothing in the cache, blocks no retry and opens nothing; regression tests in `chrome-storage.test.mjs` + `vault-popup.test.mjs`) | A restore whose storage write fails reports "Could not restore the backup: …", yet the write-through cache already holds the blob: a retry is refused as "storage already holds a vault", Open unlocks it in this popup, and nothing persisted (N7, simulated). Slice-15 code under slice-17 storage; overlaps GROK-65's flush-failure check. |
| F2 | Low | `apps/moonshroud/tests/vault-popup.test.mjs:85-118` — RESOLVED 2026-11-30 by CLAUDE-SHROUD-22 (the backup flow now also runs through `createChromeStorageCache` over a fake area; wiring assertions pin that `restoreBackup` never assigns the surface vault, never calls `openVault`/`createVault`, never reads the passphrase field, and that the backup box is assigned only from `exportSealedBackup(storage)` or cleared — GROK-64's G1/G2 mutations now fail the suite; DOM-driving tests remain the open GROK-60 F6 gap) | The slice-15 guards do not exercise the surface claims: the end-to-end test drives the cores over `createMemoryStorage` only (not the chrome-storage cache the popup uses since slice 17), and the wiring test only matches call shapes, so a restore that unlocks (G1) or an export box carrying the passphrase (G2) passes every app and root test. DOM-driving tests remain the open GROK-60 F6 gap. |
| F3 | Low | `apps/moonshroud/README.md:357-371`; `tests/vault-popup.test.mjs:85-88` — RESOLVED 2026-11-30 by CLAUDE-SHROUD-22 (the slice-15 README section marks its memory-only and permissionless sentences "(until slice 17)" and points at the slice-17 section; the test comment names the slice-17 persistent store and the in-memory fallback) | The slice-15 section still says, in the present tense, that the blob "lives in popup memory only", that Restore writes "back into popup memory" and that the manifest is "still no permissions, no storage backend" — true at slice 15, superseded by slice 17 (`["storage"]`), with no in-place "until slice 17" marker (the Status line at `README.md:19` and the slice-17 section say it correctly). The test comment repeats "in-memory storage — the only way a popup vault survives the popup closing". |

3 findings: 0 High, 0 Medium, 3 Low.

## 7. Fix list (proposals only, not applied)

1. **File:** `apps/moonshroud/extension/popup-vault.js:193-202`: on a flush failure after `importSealedBackup`, roll the cache back (`storage.clear()`, then flush again) and say the restore did not land, or keep the blob and say exactly "restored into this popup's memory only — saving to extension storage failed". (F1)
2. **File:** `apps/moonshroud/tests/vault-popup.test.mjs`: add a regression test with a fake area whose `set` throws, asserting the chosen F1 behaviour. (F1)
3. **File:** `apps/moonshroud/tests/vault-popup.test.mjs:89-118`: run the export / restore / open flow through `createChromeStorageCache` over a fake area as well as memory; assert the `restoreBackup` body never assigns `vault` or calls `openVault`, and that the backup box is assigned only from `exportSealedBackup(storage)`. (F2)
4. **File:** `apps/moonshroud/README.md:357-371`: mark the memory-only and permissionless sentences "(until slice 17)" or point to the slice-17 section. (F3)
5. **File:** `apps/moonshroud/tests/vault-popup.test.mjs:85-88`: update the comment to name the slice-17 persistent store and the in-memory fallback. (F3)

Owners: items 1–5 sit in `apps/moonshroud/` (Muse's lane); this sweep is proposal-only, so a follow-up slice is needed. Observations, not findings: Lock and Forget leave the exported ciphertext in the backup box (consistent with "ciphertext only"; it is the user's copy), and an Export that fails leaves earlier box text in place.

## NOT verified

- **Wallet, proof server, testnet:** I ran no wallet, proof generation, proof server (`:6301`), indexer or Preview / Preprod (testnet) deployment. The app has none and this sweep added none.
- **Real connector behaviour and real mediation:** none exists; no real Midnight wallet extension or real site was used.
- **Browser render:** headless Chrome 156 on Linux only; the popup was opened as a tab from a real unpacked load, not as a toolbar popup; the fallback mode was reached by serving the page over local http, not by a real storage outage; the F1 storage failure is simulated in Node, not observed in a browser; copying the box text to the clipboard was not exercised; no headed click-through, no Edge, Firefox, Safari or Android, no visual layout check.
- **Slices 16–21:** mediation fixes, popup persistence, byte-padding, part-binding, the GROK-63 fixes and the CI workflow are GROK-65 / later scope; touched here only where they change a slice-15 claim (C2, C3, C5, C8, C9) or for F1.
- **CI app job:** the Moonshroud workflow (slice 21) is path-filtered to `apps/moonshroud/**` and `tests/moonshroud-*.test.mjs`; whether it ran on this PR is recorded in the PR, not here.
- **Security audit:** this is not a security or cryptographic audit of the vault, its storage or its backups.

---

Tip the builder — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000)

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
