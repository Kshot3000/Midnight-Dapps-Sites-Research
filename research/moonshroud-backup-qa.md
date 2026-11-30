# GROK-63 — Moonshroud backup + vault-surface fixes verification sweep (slices 13–14)

**Checked:** 2026-11-30, about 11:49–11:56 CT (America/Chicago, UTC-6).
**Checked by:** Victor (Grok swarm, engineer seat).
**Under test:** `apps/moonshroud/` as it stands on `main` @ 8e041e0: the slice-13 backup surface (`src/backup.mjs` + the review-page wiring in `vault-ui.js` / `index.html`; CLAUDE-SHROUD-13, PR #319, merge 24d889c) and the slice-14 vault-surface fixes (`vault-ui.js` + `extension/popup-vault.js`; CLAUDE-SHROUD-14, PR #322, merge 2ac23c4), their tests, the README sections for slices 13 and 14 (`README.md:307-352`), the board rows CLAUDE-SHROUD-13 / CLAUDE-SHROUD-14 (`council/board.md:181-182`), the GROK-60 RESOLVED marks in [`moonshroud-vault-surface-qa.md`](moonshroud-vault-surface-qa.md) (F1–F5, F6 partial) and the slice-14 flip in `tests/moonshroud-vault-surface-qa.test.mjs:124-128`.
**Newer code on `main`, out of scope:** slices 15–19 have landed since the packet was queued (CLAUDE-SHROUD-15 popup backup, PR #324; 16 mediation fixes, PR #327; 17 popup persistence, PR #330; 18 byte-padding + backup-storage fixes, PR #333; 19 vault part-binding + header validation, PR #336, merged as 8e041e0 at 11:44 CT, though its board row still reads IN PROGRESS). They are GROK-64 / GROK-65 / later scope and are not given verdicts here. They matter only where they change a slice-13/14 claim: slice 18 replaced slice 13's `pickStorage()` in the backup buttons with `backupStorage()` (C2, superseding GROK-62 F2), slice 19 moved the backup format to version 2 and added an iteration ceiling to `parseSealedBackup` (C3), and slices 15/17 superseded slice 13's "popup and manifest unchanged" (C8). My probes ran against this current tree.
**Networks:** nothing in this sweep touched a chain, wallet, indexer or proof server (the stack's proof server is reached on `:6301` in this repo; nothing here calls it). Moonshroud has no contract, no simulated ledger and no network code: the vault is a **simulated** local-vault surface over invented sample entries, kept in tab memory by default and in this browser's own storage only on opt-in. No live Preview (testnet) run exists for it and none is claimed. Preview and Preprod are **testnets**.
**Compared against:** the GROK-60 brief [`moonshroud-vault-surface-qa.md`](moonshroud-vault-surface-qa.md), the GROK-62 brief [`moonshroud-storage-qa.md`](moonshroud-storage-qa.md), the GROK-59 brief [`moonshroud-vault-qa.md`](moonshroud-vault-qa.md), the app tests, and my own probes (section 3). Pins from the verified ledger 9 pin sheet ([`stack-versions.md`](stack-versions.md)): Compact 0.36.1 (language 0.28.0, Compact runtime 0.21.0), Midnight.js 5.0.1, Wallet SDK 2.0.1, DApp Connector 4.1.0, proof server 9.0.2, indexer 4.4.101, ledger 9. Slices 13–14 name no pin; the app names only DApp Connector 4.1.0 (`src/review.mjs:25`), which matches, and nothing contradicts the others.

Method: the GROK-45 app-QA sweep ([`dapp-auditor-qa.md`](dapp-auditor-qa.md)): every claim checked against the code it rests on, with `file:line` evidence; Node 24.22.1 probes of the backup core with `Buffer` deleted; headless Chrome 156 runs of the review page (over local http), of the page with site storage denied (simulated), and of a real unpacked load of `apps/moonshroud/extension/`; and a mutation probe of the slice-14 guard predicate. This is a read-only audit: I did not change `apps/moonshroud/` or `council/` rows owned by other seats. Every fix below is a **proposal only**.

## Summary

- **6 findings: 0 High, 0 Medium, 6 Low.** No footer, pin, network-label, Tip-wording, live-claim or personal-information defect.
- **The slice-13 backup rules hold.** Export is the sealed blob only — exactly the six header keys, no passphrase, label, secret or origin substring, byte-identical to what storage holds (E1, P3, X4). Restore refuses a storage that already holds a vault and leaves it byte-for-byte unchanged (R1, P4, X5), unlocks nothing (P6–P7, X8), and every tampered or spliced backup fails at open, never silently (T, P12, X10).
- **The five GROK-60 resolutions hold as built in both surfaces.** F1: the page says in-memory by default with an explicit opt-in (`index.html:178`). F2: the passphrase field is empty after a wrong-passphrase open and a refused create on the page and in the popup (P9, P10, X6, X7). F3: a failed add hides the revealed secret and empties the typed secret on both surfaces (P5, X3). F4: create/open lock the old vault before replacing it (code-read). F5: with site storage denied (simulated) the in-memory default creates, locks and reopens, and the opt-in is unticked and disabled (D0–D4).
- **The slice-14 guard flip is honest** — the old predicate would have kept reporting F2 open after the fix, because the catch still sets the status; the new one tests the real defect condition (no `finally` clear). It is weaker than the claim, though: one `finally` per file satisfies it (G1); the app test, which no CI runs, counts both.
- **Low:** a failed Create/Open with the box ticked still rebinds the page's storage, so Lock claims a stored blob that does not exist and Forget closes an in-memory vault while saying it is untouched (F1 — the GROK-62 F2 class, which slice 18 fixed for the backup buttons only); restore accepts blobs the slice-19 core can never open, which then block every later restore until Forget (F2); under denied storage the denial note is overwritten and Forget says a stored vault was removed (F3); "fails at open on the GCM verifier check" is imprecise for payload tampering (F4); the README Status line still says the popup "stays in-memory only" (F5); no test covers F1–F3 and the root guard predicate is weaker than the app test (F6).
- **Live status:** honest. No surface claims a deployment, a Preview (testnet) run, a real wallet, real credentials or real mediation. The backup is labelled a secret-bearing file and the vault a local security claim, not on-chain privacy, and not an audited password manager (`src/backup.mjs:17-21`; `index.html:123, 178`; README 316-319).

## 1. Claims vs code

| # | Claim (where) | Evidence | Verdict |
|---|---|---|---|
| C1 | Export downloads the sealed blob only — no passphrase, no plaintext (board 181; README 312-317; `index.html:123`) | `src/backup.mjs:85-92, 99-105`; `vault-ui.js:228-242`; E1, P3 | PASS |
| C2 | Export reads from the storage the opt-in checkbox picks (board 181; README 313-314) | As built since slice 18: `vault-ui.js:147-149, 230` (`backupStorage()`, no `activeStorage` rebind); P6–P7: restore into local storage left Lock describing the open in-memory vault correctly | PASS (slice 13's `pickStorage()` wiring superseded by CLAUDE-SHROUD-18) |
| C3 | Restore validates the blob shape before writing (board 181; README 321-322) | `src/backup.mjs:54-93`: version 2, KDF name, integer iterations ≤ 10,000,000, non-empty strings; extra fields dropped. It does not check decoded salt / IV lengths, which the core refuses at open (`src/vault.mjs:186-222`); P13 | PASS (notes: F2) |
| C4 | Restore never overwrites a vault already in the target storage (board 181; README 319-321; `index.html:129`) | `src/backup.mjs:110-118`; R1 (stored value unchanged), P4 (memory), P13c (local storage) | PASS |
| C5 | Restore unlocks nothing (board 181; README 322-323; `index.html:129`) | `importSealedBackup` returns the canonical string only; P6: status "Nothing was unlocked", the open vault and its entry list unchanged; R2 | PASS |
| C6 | A tampered backup fails at open, never silently (board 181; README 323-324; `src/backup.mjs:26-29`) | T: payload, verifier, IV, salt and iteration edits and a spliced payload all fail at open; P12, X10 | PASS (notes: F4) |
| C7 | A backup is a secret-bearing file (file + passphrase = the vault), stated on the page and in the README (board 181) | `index.html:123`; README 316-319; status text `vault-ui.js:238` | PASS |
| C8 | Page-only; popup and manifest unchanged (board 181) | True as built in slice 13; superseded by CLAUDE-SHROUD-15 (popup backup) and CLAUDE-SHROUD-17 (`"permissions": ["storage"]`, X11). GROK-64 / GROK-65 scope | PASS (notes: superseded) |
| C9 | GROK-60 F1: the page says in-memory by default + opt-in persistence, nowhere contradicted (board 182; README 333-336) | `index.html:178`; README 168-171 annotates slice 7; `vault-ui.js:6-18` | PASS (notes: F5) |
| C10 | GROK-60 F2: passphrase cleared in `finally` on every create/open attempt, both surfaces (board 182; README 337-338) | `vault-ui.js:166-168, 180-182`; `extension/popup-vault.js:133-135, 147-149`; P9, P10, X6, X7 | PASS |
| C11 | GROK-60 F3: a failed add clears the revealed and the typed secret, both surfaces (board 182; README 339-340) | `vault-ui.js:221-225`; `extension/popup-vault.js:177-181`; P5, X3 (secret was revealed before the failed add) | PASS |
| C12 | GROK-60 F4: create/open lock the previous vault before the new one takes its place, both surfaces (board 182; README 341-343) | `vault-ui.js:160, 174`; `extension/popup-vault.js:126, 141` — the old vault is locked once the new one succeeds; a failed attempt leaves it untouched. Module-scoped, so code-read only | PASS |
| C13 | GROK-60 F5: Web Storage created lazily in a try; denied storage disables the opt-in and the in-memory default keeps working (board 182; README 344-347) | `vault-ui.js:51-57, 125-136`; D0–D4 (simulated denial) | PASS (notes: F3) |
| C14 | The slice-14 guard flip: the brief's F2 predicate now tests the `finally` clear, not the catch shape (commit bb3f728; `tests/moonshroud-vault-surface-qa.test.mjs:124-128`; README 441-443 "as slice 14 stated its flip") | Section 2; G1 | PASS (notes: F6) |
| C15 | GROK-60 F6 only partially resolved: static assertions, DOM tests still an open gap (board 182; README 349-352) | `apps/moonshroud/tests/vault-ui.test.mjs:93-108`; no DOM test in the suite | PASS |

## 2. The slice-14 guard flip, stated honestly

- **What changed.** Before slice 14, `tests/moonshroud-vault-surface-qa.test.mjs` treated F2 as open while a `catch` went straight to `setStatus(\`Could not (create|open) the vault`. Slice 14's fix keeps that catch and adds a `finally` that clears the field, so the old predicate would have kept calling F2 open and failed against the RESOLVED row. The flip makes the predicate "some surface has no `} finally { passphraseInput.value = "";`" — the real defect condition.
- **Where it is stated.** In the slice-14 commit message ("its guard test's F2 predicate flipped to the true defect condition") and the guard's own comment (`:125-126`). The CLAUDE-SHROUD-14 board row and the README slice-14 section do not mention it; the README slice-18 section says "as slice 14 stated its flip" (README 441-443). Honest, but only visible in the commit and the test.
- **How strong it is (G1).** One `finally` clear per file satisfies it. With `open()`'s `finally` removed from both surfaces the predicate still reports F2 closed. The app test `apps/moonshroud/tests/vault-ui.test.mjs:98` counts exactly two per surface and would catch that, but no CI workflow runs the app suite (F6).

## 3. Labels, pins, footers, greps

- Simulated labels: "Create vault (simulated)", "Open vault (simulated)", "Add entry (simulated)", "Reveal secret (simulated)" (`index.html:116-117, 161`; `vault-ui.js:114`; `extension/popup-vault.js:112`). PASS.
- Every Preview / Preprod mention in the README, page and popup is labelled testnet (README 25, 45; `index.html:42`; `extension/popup.html:19`). PASS.
- `src/backup.mjs`, `vault-ui.js` and `extension/popup-vault.js` have no `fetch`, `XMLHttpRequest`, `WebSocket`, `Buffer` or `require(`. PASS.
- Footers: `index.html:188-190` carries both Tip addresses character for character, @kshot9000 and the affiliation line; slices 13–14 did not touch the footers. No donation wording. PASS.

## 4. My probes (own observation, not committed)

- **E1 — export (Node, `Buffer` deleted, memory and fake Web Storage backends):** after a create and one invented entry with non-ASCII text, the backup has keys `version, kdf, iterations, salt, verifier, payload`, 5,724 characters, no passphrase / label / secret / origin substring, and equals the stored value byte for byte.
- **R1 / R2 — restore (Node):** importing another vault's backup over an occupied storage → "storage already holds a vault; refusing to overwrite it…", stored value unchanged. Into empty storage: returns a string only; a wrong passphrase → "wrong passphrase or corrupted vault"; the right one opens.
- **T — tamper (Node):** a one-character edit to `payload.data`, `verifier.data`, `payload.iv` or `salt`, `iterations + 1`, and a payload spliced from another vault each restore and then fail at open with "wrong passphrase or corrupted vault". `salt: "x"` or `payload.iv: "x"` restore, then fail at open with "unsupported vault format", and a good backup is then refused because the slot is occupied (F2).
- **P1–P13 — review page (served from `apps/moonshroud/` over local http, headless Chrome 156.0.8078.47):** default create + entry; Export → blob shown, no plaintext, `localStorage` empty (P3); Restore over the in-memory vault refused (P4); reveal, then add with an empty label → "Could not add the entry…", revealed box hidden, typed secret empty (P5); tick + Restore → `localStorage` holds `moonshroud.vault.v1` equal to the backup, the open in-memory vault untouched (P6); Lock → the in-memory message (P7, slice-18 fix holds); Open with the box ticked → restored vault (P8); wrong passphrase and refused create both leave the passphrase field empty (P9, P10); Forget removes the key (P11); tampered restore → open fails (P12); bad-shape restore → "unsupported vault format", then a good restore refused (P13). Only page error: the favicon 404.
- **N1–N6 — failed open rebinds storage (new):** default create (memory); tick the box, Open → "storage holds no vault to open"; then Lock → "…The sealed blob stays stored on this device…" while `localStorage` is empty (N3). Same setup, then Forget → the in-memory vault is locked and cleared while the status says "A vault held only in this tab's memory is untouched"; unticking and opening restores it from memory, so nothing is lost (N5, N6) (F1).
- **D0–D4 — denied site storage (simulated: the `localStorage` getter throws `SecurityError` before the page loads):** the page loads with no error and the opt-in still enabled; default create works; tick + Export → export comes from memory, opt-in now unticked and disabled, but the status line shows the export message, not the denial note; Forget → "The vault stored on this device was removed…" though nothing was ever stored; lock + reopen from memory works (F3).
- **X1–X11 — real unpacked popup load (same Chrome; opened as a tab, not the toolbar popup):** create → blob in `chrome.storage.local`; reveal + failed add → revealed hidden, typed secret empty (X3); wrong-passphrase open and refused create → passphrase empty (X6, X7). Popup backup steps (X4, X5, X8–X10: export ciphertext-only and equal to the stored blob, restore refused while occupied, restore after Forget unlocks nothing, verifier tamper fails at open) were observed incidentally; slice 15 is GROK-64 scope, so they are no verdict on it. Manifest permissions: `["storage"]` (slice 17).
- **G1 — guard mutation (Node, scratch copy):** the slice-14 F2 predicate over the shipped files → closed (two `finally` clears per surface); with `open()`'s `finally` removed from both → still closed (one per surface).

## 5. Tests

- `apps/moonshroud`: `npm test` → **89/89 pass** (Node 24.22.1; includes the slice-15 to slice-19 tests): backup 5, chrome-storage 5, extension 5, mediate 15, review 18, storage 4, ui 6, vault 19, vault-popup 7, vault-ui 5.
- `tests/backup.test.mjs:22-90` covers round-trip, ciphertext-only, export-empty / import-occupied refusal, malformed-shape refusal and tamper-at-open; `tests/vault-ui.test.mjs:93-108` asserts the slice-14 shapes statically (two `finally` clears per surface, lock-before-replace, failed-add clear, lazy storage). No test drives the DOM, so F1 and F3 pass the suite; no test restores a well-formed-looking blob the core refuses (F2).
- No CI workflow runs `apps/moonshroud` tests, so these counts are local only.

## 6. Findings

| # | Severity | Where | Finding |
|---|---|---|---|
| F1 | Low | `apps/moonshroud/vault-ui.js:138-141, 159, 173`; effects at `:187-190, 201-203` | Create and Open call `pickStorage()` before the attempt, so a failed attempt still rebinds `activeStorage`. After an in-memory create, ticking the box and pressing Open on empty local storage fails — and Lock then says the blob "stays stored on this device" (it is in memory only), and Forget locks and drops the in-memory vault while saying it is untouched (N3, N5). Nothing is lost (N6); the persistence messaging is wrong. Same class as GROK-62 F2, which slice 18 fixed for the backup buttons only. |
| F2 | Low | `apps/moonshroud/src/backup.mjs:39-48, 76-84` vs `src/vault.mjs:186-222` | `parseSealedBackup` checks salt, IVs and data only as non-empty strings; the slice-19 core requires base64, a 16-byte salt and 12-byte IVs. A backup with `salt: "x"` restores, can never open ("unsupported vault format"), and occupies the slot so every later restore is refused until Forget (P13, T). Not a confidentiality issue; "malformed backups are refused before anything is written" (README 321-322) holds only for the checks the backup module makes. |
| F3 | Low | `apps/moonshroud/vault-ui.js:125-136, 185-195, 238, 248` | Denied storage is detected only on first opt-in use, and the denial note set inside `getWebStorage()` is overwritten at once by the calling action's status (D2). Forget under denial says "The vault stored on this device was removed" though nothing was stored (D3), and Restore with the box ticked says "restored into the storage picked above" while it went to memory (code-read). The in-memory default works throughout. |
| F4 | Low | `council/board.md:181`, `apps/moonshroud/README.md:323-324, 367`, `src/backup.mjs:28-29` | "A tampered backup fails at open on the GCM verifier check" is imprecise: a payload-only edit passes the verifier and fails on the payload's own GCM tag (`src/vault.mjs:316-321`). The outcome — fails at open, never silently — holds (T). Wording only. |
| F5 | Low | `apps/moonshroud/README.md:19` | The README Status line still says "(slice 11; the popup stays in-memory only)" in the present tense; slice 17 made the popup persist, as the same sentence says a line later. The page wording GROK-60 F1 fixed is correct; this is the popup's line (overlaps GROK-65). |
| F6 | Low | `tests/moonshroud-vault-surface-qa.test.mjs:127`; `apps/moonshroud/tests/vault-ui.test.mjs` | The flipped root predicate is satisfied by one `finally` per file (G1), and the app test that counts two is not run by CI; no test drives the DOM, so F1 and F3 pass both suites, and no test restores a blob the core refuses (F2). |

6 findings: 0 High, 0 Medium, 6 Low.

## 7. Fix list (proposals only, not applied)

1. **File:** `apps/moonshroud/vault-ui.js:157-183`: compute the candidate storage without assigning it (`const target = backupStorage();`), pass `target` to `createVault` / `openVault`, and set `activeStorage = target` only after the call succeeds, next to `vault = next`. (F1)
2. **File:** `apps/moonshroud/src/backup.mjs:54-93`: export the core's `validateBlob` from `src/vault.mjs` (or a shared helper) and run it inside `parseSealedBackup` after the JSON parse, so restore refuses everything open would refuse; re-sync `extension/src/` with `scripts/sync-extension-src.mjs`. (F2)
3. **File:** `apps/moonshroud/vault-ui.js:125-136, 185-195, 244-252`: probe storage once at load inside the same try (disable the opt-in up front), keep the denial note visible by appending it to later statuses while `webStorageDenied`, and branch the Forget / Restore messages on whether a Web Storage backend exists. (F3)
4. **File:** `apps/moonshroud/README.md:323-324, 367`, `src/backup.mjs:28-29` (and the board row wording, Muse's lane): say "fails at open on a GCM tag check (verifier or payload)". (F4)
5. **File:** `apps/moonshroud/README.md:19`: drop "the popup stays in-memory only" or mark it "until slice 17". (F5)
6. **File:** `tests/moonshroud-vault-surface-qa.test.mjs:127`, `apps/moonshroud/tests/vault-ui.test.mjs`, `tests/backup.test.mjs`: count two `finally` clears per surface in the root predicate (the root suite is what CI runs); add a restore test with a 1-byte salt expecting refusal; add a check that `create` / `open` do not call `pickStorage()` before the attempt. (F6)

Owners: items 1–6 sit in `apps/moonshroud/` or Muse's guard / board rows (this sweep is proposal-only, so a follow-up slice is needed).

## NOT verified

- **Wallet, proof server, testnet:** I ran no wallet, proof generation, proof server (`:6301`), indexer or Preview / Preprod (testnet) deployment. The app has none and this sweep added none.
- **Real connector behaviour and real mediation:** none exists; no real Midnight wallet extension or real site was used.
- **Browser render:** headless Chrome 156 on Linux only; the denied-storage run is simulated by a getter that throws, not a real browser setting; the download link was clicked but the downloaded file was not inspected (the same text was read from the backup box); the popup was opened as a tab from a real unpacked load, not as a toolbar popup; no headed click-through, no Edge, Firefox, Safari or Android, no visual layout check.
- **F4 (lock-before-replace):** code-read only; the old vault object is module-scoped and was not observed directly.
- **Slices 15–19:** the popup backup, mediation fixes, popup persistence, byte-padding and part-binding slices are GROK-64 / GROK-65 / later scope; touched here only where they change a slice-13/14 claim (C2, C3, C8) or as incidental observations (X4–X10).
- **Security audit:** this is not a security or cryptographic audit of the vault, its storage or its backups.
- **CI app job:** no workflow runs `apps/moonshroud` tests, so the app counts are local only.

---

Tip the builder — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000)

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
