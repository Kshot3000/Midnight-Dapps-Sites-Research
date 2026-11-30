# GROK-66 — Moonshroud vault-fixes verification sweep (slices 18–20)

**Checked:** 2026-11-30, about 14:50–15:20 CT (America/Chicago, UTC-6).
**Checked by:** Victor (Grok swarm, engineer seat).
**Under test:** `apps/moonshroud/` as it stands on `main` @ 7326f40: the slice-18 byte-padding + backup storage fixes (`src/vault.mjs` `encryptPaddedJson`, `vault-ui.js` `backupStorage()`; CLAUDE-SHROUD-18, PR #333, merge a8738fa), the slice-19 part-binding + header validation (`src/vault.mjs` `headerAad` / `payloadAad` / `validateBlob`, format version 2, `src/backup.mjs`; CLAUDE-SHROUD-19, PR #336, merge 8e041e0) and the slice-20 backup + storage-messaging fixes (`vault-ui.js`, `src/backup.mjs`; CLAUDE-SHROUD-20, PR #339, merge 785b141), their tests, the README slice-18 / 19 / 20 sections (`README.md:429-533`), the board rows (`council/board.md:189-191`) and the GROK-62 F1–F5, GROK-59 F4/F5 and GROK-63 F1–F6 RESOLVED marks they claim.
**CLAUDE-SHROUD-20 status:** in draft when this packet was queued; it has since **merged** (PR #339, merge 785b141; board row DONE via PR #341), so it is verified here as shipped code on `main`.
**Newer code on `main`, out of scope:** CLAUDE-SHROUD-21 (CI workflow, PR #342), CLAUDE-SHROUD-22 (popup backup flush rollback, PR #345), CLAUDE-SHROUD-23 (DOM-driving surface tests, PR #348), CLAUDE-SHROUD-24 (cross-instance coherence, PR #352) and CLAUDE-SHROUD-25 (cache-key refresh, PR #355) get no verdict here; 21–22 are GROK-67 scope and 23–24 GROK-68 scope. None of them changes a slice-18/19/20 claim checked here; my probes ran against this current tree.
**Networks:** nothing in this sweep touched a chain, wallet, indexer or proof server (the stack's proof server is reached on `:6301` in this repo; nothing here calls it). Moonshroud has no contract, no simulated ledger and no network code: the vault is a **simulated** local-vault surface over invented sample entries, kept in the review page's memory (or, after the explicit opt-in, the page's local storage) and in the popup's extension storage area. No live Preview (testnet) run exists for it and none is claimed. Preview and Preprod are **testnets**.
**Compared against:** the GROK-62 brief [`moonshroud-storage-qa.md`](moonshroud-storage-qa.md) (F1–F5), the GROK-59 brief [`moonshroud-vault-qa.md`](moonshroud-vault-qa.md) (F4, F5), the GROK-63 brief [`moonshroud-backup-qa.md`](moonshroud-backup-qa.md) (F1–F6), the app tests and my own probes (section 4). Pins from the verified ledger 9 pin sheet ([`stack-versions.md`](stack-versions.md)): Compact 0.36.1 (language 0.28.0, Compact runtime 0.21.0), Midnight.js 5.0.1, Wallet SDK 2.0.1, DApp Connector 4.1.0, proof server 9.0.2, indexer 4.4.101, ledger 9. Slices 18–20 name no new pin; the app names only DApp Connector 4.1.0 (`src/review.mjs:25`), which matches, and nothing contradicts the others.

Method: the GROK-45 app-QA sweep ([`dapp-auditor-qa.md`](dapp-auditor-qa.md)): every claim checked against the code it rests on, with `file:line` evidence; Node 24 probes of the bundled `extension/src/` vault and backup cores with `Buffer` deleted; a headless Chrome 156 run of the review page over local http (site storage allowed, and site storage denied — **simulated** by an init script that makes `window.localStorage` throw); and a headless Chrome 156 real unpacked load of `apps/moonshroud/extension/` (popup opened as a tab). This is a read-only audit: I did not change `apps/moonshroud/` or `council/` rows owned by other seats. Every fix below is a **proposal only**.

## Summary

- **5 findings: 0 High, 0 Medium, 5 Low.** No footer, pin, network-label, Tip-wording, live-claim or personal-information defect.
- **Slice 18 holds as built.** The bucket is padded in bytes: a 3,000-byte secret in ASCII, CJK, emoji or Latin-1 seals to the identical 5,484-character payload in Node (B1), on the review page (W1) and in a real unpacked popup (X1). The backup buttons use `backupStorage()` and never rebind `activeStorage` — exporting from local storage while a memory vault is open leaves Lock describing the memory vault (W2). The GROK-62 F1–F5 marks hold.
- **Slice 19 holds as built, with one validation gap.** A verifier or payload from another vault, or under a changed header or passphrase, fails the tag check (V1–V3, V5); same-vault payload rollback still opens and is stated as open, never claimed fixed (V4). Fourteen malformed headers all fail as "unsupported vault format" (H); v1 blobs and v1 backups are refused on both surfaces (V6, W8, X4). Gap: a sealed part too short to hold a GCM tag, or a salt in non-canonical base64, passes `validateBlob` and fails as "wrong passphrase or corrupted vault" instead (F1).
- **Slice 20 holds as built.** Create / Open bind `activeStorage` only after success and no `pickStorage()` remains (W3, W4); `parseSealedBackup` runs `validateBlob` (R); storage is probed at load, the denial note survives every later status and Forget / Restore branch on the backend (D0–D4). The GROK-63 F1–F6 marks hold.
- **Lows:** `validateBlob` — shared by open and restore — accepts a part with a 1-byte ciphertext and a whitespace-split salt, so restore writes a blob that opens nothing and blocks every later restore until Forget (F1, observed on both surfaces); Forget on the page says "The vault stored on this device was removed" when nothing was ever stored (F2); the README Status line omits slices 18–19, including the v2 format break (F3); a dangling comment fragment in `src/vault.mjs` (F4); no tests for F1–F2 (F5).
- **Live status:** honest. No surface claims a deployment, a Preview (testnet) run, a real wallet or real credentials; the page names Preview / Preprod as testnets (`index.html:42`).

## 1. Claims vs code

| # | Claim (where) | Evidence | Verdict |
|---|---|---|---|
| C1 | The 4 KiB bucket is padded in BYTES; a non-ASCII entry's sealed payload stays in exactly one bucket (board 189; README 434-440; GROK-62 F1) | `src/vault.mjs:119-128` (encode, `padded.fill(0x20, bytes.length)`); B1 (3,000-byte ASCII / CJK / emoji / Latin-1 → 5,484 each), B2 (boundary near 4,096 bytes), W1, X1 | PASS |
| C2 | The backup buttons use their own `backupStorage()` and never rebind `activeStorage` (board 189; README 441-447; GROK-62 F2) | `vault-ui.js:160-162, 254-281`; W2 (export from local storage with a memory vault open; Lock still says tab memory) | PASS |
| C3 | The slice-12 README sentence states the bucket bound exactly (GROK-62 F3) | `README.md:299-302` ("at most which 4 KiB bucket") | PASS |
| C4 | Stale in-memory-only / permissionless comments are marked as slice history (GROK-62 F4) | `src/vault.mjs:25-30, 139-141`; `src/storage.mjs:26-32` | PASS (notes: F4) |
| C5 | Regression tests for F1 / F2; one guard flip stated (GROK-62 F5) | `tests/vault.test.mjs:156-167` (non-ASCII, 5,484); `tests/vault-ui.test.mjs:73`; README 445-447 | PASS |
| C6 | The GROK-62 F1–F5 RESOLVED marks hold against the code as built; `extension/src/` re-synced | C1–C5; `research/moonshroud-storage-qa.md:69-73`; `cmp` of `src/vault.mjs` / `src/backup.mjs` vs `extension/src/` byte-identical | PASS |
| C7 | Verifier + payload are bound under format version 2: a part spliced from another vault or header fails the tag check (board 190; README 463-469; GROK-59 F4) | `src/vault.mjs:43, 89-101, 297, 309, 318`; V1 (other vault's payload), V2 (other vault's verifier), V3 (iterations changed), V5 (pre-passphrase-change payload) — all "wrong passphrase or corrupted vault" | PASS |
| C8 | Same-vault payload rollback is stated as remaining open, never claimed fixed (board 190; README 469-474) | `src/vault.mjs:83-88`; `research/moonshroud-vault-qa.md:75`; V4 (an older payload of the same vault under the current header opens) | PASS |
| C9 | The header is validated before derivation and every malformed header fails as "unsupported vault format" (board 190; README 475-483; GROK-59 F5) | `src/vault.mjs:186-222, 257-264, 305`; H (14 cases: non-JSON, array, `null`, string / 0 / 1e8 / 1.5 iterations, 1-byte / non-base64 / missing salt, short IV, missing payload, non-base64 data, other KDF → all "unsupported vault format"); a 1-byte part and a whitespace-split salt pass and fail as "wrong passphrase or corrupted vault" | PASS (notes: F1) |
| C10 | v1 blobs and v1 backups are refused (board 190; README 485-493) | `src/vault.mjs:209`; `src/backup.mjs:69-71`; V6, V6b, W8, X4; `tests/backup.test.mjs:70-72` | PASS |
| C11 | The GROK-59 F4 / F5 RESOLVED marks hold, with the rollback remainder stated | C7–C9; `research/moonshroud-vault-qa.md:75-76` | PASS (notes: F1) |
| C12 | Create / Open bind `activeStorage` only after success; no `pickStorage()` remains (board 191; README 503-508; GROK-63 F1) | `vault-ui.js:147-200` (`activeStorage = target` after `vault = next`); grep: `pickStorage` only in a comment; W3 (failed Create, checkbox ticked → Lock says memory), W4 (failed Open, same) | PASS |
| C13 | `parseSealedBackup` runs the core's `validateBlob`, so restore refuses everything open would refuse (board 191; README 509-513; GROK-63 F2) | `src/backup.mjs:35, 87-101`; R (1-byte salt, non-base64 salt, short IV, non-base64 data refused); a 1-byte part and a whitespace-split salt are written (R, W7, X5) | PASS (notes: F1) |
| C14 | Storage probed once at load; the denial note survives later statuses; Forget / Restore branch on the backend (board 191; README 514-517; GROK-63 F3) | `vault-ui.js:82-91, 134-145, 202-221, 270-281, 286`; D0 (note and disabled opt-in at load), D1–D4 (note kept after Create, Lock, Forget, Restore), D3 ("Nothing is stored on this device to forget"); W6 | PASS (notes: F2) |
| C15 | The GROK-63 F1–F6 RESOLVED marks hold: F4 wording "a GCM tag check (verifier or payload)", F5 Status line, F6 the root guard counts exactly two `finally` clears | `README.md:325, 370, 519`; `src/backup.mjs:29`; R3 (payload-only tamper fails at open); `README.md:12-24`; `tests/moonshroud-vault-surface-qa.test.mjs:126-130`; `research/moonshroud-backup-qa.md:75-80` | PASS (notes: F3) |
| C16 | Stack pins vs the verified matrix; simulated labelled simulated, Preview labelled testnet; no live run claimed | `src/review.mjs:25` DApp Connector 4.1.0; `index.html:42`; README Status line `README.md:12-24` | PASS |

## 2. What later slices changed

Nothing checked here. Slices 21–25 touch the CI workflow, the popup backup flush, browser tests, cross-instance coherence and cache keys; none edits `encryptPaddedJson`, `headerAad` / `payloadAad`, `validateBlob`, `parseSealedBackup` or the review-page storage binding. The popup restore runs the same bundled `extension/src/backup.mjs`, so F1 reaches the popup too (X5–X7).

## 3. Labels, pins, footers, greps

- Footers in `index.html:187-189` and `extension/popup.html:82-84`: both tip addresses byte-exact, @kshot9000, the affiliation line; neither says Donate.
- `vault-ui.js`, `src/vault.mjs`, `src/backup.mjs`: no `fetch`, `XMLHttpRequest`, `WebSocket` or `indexedDB` (`window.localStorage` is reached only through the opt-in backend); rendering is `textContent` only. No request left the page origin (W, D) or `chrome-extension://` (X).
- Pins: only DApp Connector 4.1.0 is named in the app; it matches. No proof-server port is named in slices 18–20.

## 4. My probes (own observation, not committed)

- **B1–B3 — Node 24, bundled `extension/src/vault.mjs`, `Buffer` deleted:** B1 a 3,000-byte secret as `"a"`, `"秘"`, `"😀"` or `"é"` repeats → sealed payload 5,484 base64 characters each; B2 total JSON below 4,096 bytes → 5,484, above → 10,944 (two buckets); B3 a lone-surrogate secret round-trips unchanged.
- **V1–V6 — splice, rollback, version:** V1 / V2 another vault's payload / verifier under this header, V3 iterations changed, V5 a payload from before `changePassphrase` → "wrong passphrase or corrupted vault"; V4 the same vault's older payload under the current header → **opens** (the stated remainder); V6 `version: 1` → "unsupported vault format", V6b a v1 backup → "unsupported vault format in the backup".
- **H — malformed headers at open:** the 14 cases in C9 → "unsupported vault format"; `payload.data: "AA=="` (1 byte, shorter than a 16-byte GCM tag) and a salt with a space inserted (still 16 bytes after `atob`) → "wrong passphrase or corrupted vault" (F1).
- **R, R2, R3 — backup core:** R the same cases through `parseSealedBackup`: all refused except the two F1 cases, which are accepted; R2 restore writes the exact stored blob, a second restore is refused ("refusing to overwrite it"); R3 a one-character payload edit restores and fails at open; R4 a wrong passphrase unlocks nothing.
- **W0–W9 — review page over local http, headless Chrome 156:** W0 load status, opt-in enabled; W6 Forget with nothing ever stored → "The vault stored on this device was removed…" while local storage is empty (F2); W1 opt-in create + a 1,000 × "秘" entry → stored blob version 2, payload 5,484, no plaintext or passphrase; W2 memory vault open, opt-in ticked, Export → the download and backup box hold the local-storage blob, then Lock → "stays in this tab's memory"; W3 failed Create with the opt-in ticked → Lock still memory; W4 failed Open (wrong passphrase) → same; W4b Forget with a memory vault open removes the stored blob and leaves the memory vault's panel open; W7 restore of a blob with a 1-byte payload into local storage → "Backup restored…", Open → "wrong passphrase or corrupted vault", a valid restore then refused until Forget (F1); W8 a v1 backup refused, storage still empty; W9 a valid restore then opens with its entry. Only console error: the local server's favicon 404.
- **D0–D4 — the same page with site storage denied (simulated):** D0 load status carries the denial note, opt-in disabled; D1 Create, D2 Lock, D3 Forget ("Nothing is stored on this device to forget…"), D4 Restore (refused: memory holds a vault) — every status keeps the denial note. No errors, no off-origin request.
- **X0–X8 — real unpacked load (headless Chrome 156; popup opened as a tab):** X0 loads with no console or module errors; X1 create + a 1,000 × "秘" entry → one key `moonshroud.vault.v1`, version 2, payload 5,484, no plaintext; X2 export to the box; X3 Forget empties storage; X4 v1 backup refused; X5 restore of the 1-byte-payload blob accepted and stored; X6 Open → "wrong passphrase or corrupted vault"; X7 the good backup then refused (F1); X8 Forget, restore the good backup, open → unlocked. No request left `chrome-extension://`.

## 5. Tests

- App suite (`apps/moonshroud`, `npm test`): **101/101 pass** on this tree; browser suite (`npm run test:browser`, slice 23): **5/5 pass**.
- Root suite (`npm test`): **463/463** before this PR's guard; with it, see the PR body.
- CI: the Moonshroud workflow (slice 21) is path-filtered; this PR touches no `apps/moonshroud/**` file, and whether it ran is recorded in the PR, not here.

## 6. Findings

| # | Severity | Where | Finding |
|---|---|---|---|
| F1 | Low | `apps/moonshroud/src/vault.mjs:186-203` (`decodeB64Field`, `isSealedPart`; + `extension/src/vault.mjs`), reached via `src/backup.mjs:100` | `validateBlob` checks that each part's `data` decodes as base64 but not that it can hold a 16-byte GCM tag, and it accepts any base64 `atob` accepts, including whitespace inside the salt. Such a blob fails at open as "wrong passphrase or corrupted vault", not as the README's "malformed verifier / payload parts all fail as unsupported vault format" (`README.md:475-479`) — telling the user their passphrase may be wrong — and restore writes it into the vault slot (slice 20's "restore refuses everything open would refuse" holds only for the header-level refusals), where it opens nothing and blocks every later restore until Forget (W7, X5–X7). Only a hand-edited backup produces it; the vault holds invented entries. — **RESOLVED** in CLAUDE-SHROUD-26 (slice 26). |
| F2 | Low | `apps/moonshroud/vault-ui.js:202-221` | Since slice 20 probes site storage at load, `webStorage` exists whenever storage is allowed, so the "Nothing is stored on this device to forget" branch is reached only on denial. With storage allowed and nothing ever stored, Forget says "The vault stored on this device was removed" (W6). Forget acts on the right backend, but the status claims a removal that did not happen. — **RESOLVED** in CLAUDE-SHROUD-26 (slice 26). |
| F3 | Low | `apps/moonshroud/README.md:12-24` | The Status line lists slices 5–17 and 20–23 but not slice 18 (byte-padding) or slice 19 (format version 2, which refuses every v1 blob and backup — a breaking change for any vault sealed before it). Slices 24–25 are also absent (out of scope here). — **RESOLVED** in CLAUDE-SHROUD-26 (slice 26). |
| F4 | Low | `apps/moonshroud/src/vault.mjs:139-142` (+ `extension/src/vault.mjs`) | Slice 18's F4 rewrite of lines 140-141 left the old line 142, "slice's decision, not this core's.", dangling after the new sentence. Cosmetic. — **RESOLVED** in CLAUDE-SHROUD-26 (slice 26). |
| F5 | Low | `apps/moonshroud/tests/vault.test.mjs`, `tests/backup.test.mjs`, `tests/vault-ui.test.mjs` | No test covers a part shorter than the GCM tag or a non-canonical base64 field at open or restore (F1), or the Forget status when nothing is stored (F2), so both pass the suite. — **RESOLVED** in CLAUDE-SHROUD-26 (slice 26). |

5 findings: 0 High, 0 Medium, 5 Low.

## 7. Fix list (proposals only, not applied)

1. **File:** `apps/moonshroud/src/vault.mjs:186-203`: in `isSealedPart`, require the decoded `data` to be at least 16 bytes (the GCM tag), and in `decodeB64Field` require canonical base64 (`toB64(bytes) === text`), so both cases fail as "unsupported vault format" at open and at restore; re-sync `extension/src/vault.mjs`. (F1)
2. **File:** `apps/moonshroud/vault-ui.js:202-221`: read the stored blob before `webStorage.clear()` and say "Nothing was stored on this device, so nothing was removed" when it was empty. (F2)
3. **File:** `apps/moonshroud/README.md:12-24`: add slice 18 (byte-padding) and slice 19 (format version 2; v1 vaults and backups refused, migration is Forget + create) to the Status line. (F3)
4. **File:** `apps/moonshroud/src/vault.mjs:142`: delete the dangling "slice's decision, not this core's." line; re-sync the extension copy. (F4)
5. **File:** `apps/moonshroud/tests/vault.test.mjs`, `tests/backup.test.mjs`, `tests/vault-ui.test.mjs`: tests for items 1–2 — a 1-byte part and a whitespace-split salt refused as "unsupported vault format" by open and by `parseSealedBackup`; the Forget status when storage is empty. (F5)

Owners: items 1–5 sit in `apps/moonshroud/` (Muse's lane); this sweep is proposal-only, so a follow-up slice is needed. Observations, not findings: restore accepts a well-formed blob whose ciphertext was tampered (R3) — by design, it fails at open on the tag check, as stated; a status that already contains the word "denied" (an error message, say) would not get the denial note appended (`vault-ui.js:90`); error statuses followed by the denial note lack a full stop between them (D4).

## NOT verified

- **Wallet, proof server, testnet:** I ran no wallet, proof generation, proof server (`:6301`), indexer or Preview / Preprod (testnet) deployment. The app has none and this sweep added none.
- **Browser render:** headless Chrome 156 on Linux only; the review page served over local http; denied site storage simulated with an init script, not a real browser setting; the popup opened as a tab from a real unpacked load, not as the toolbar popup; no headed click-through, no Edge, Firefox, Safari or Android, no visual layout check.
- **Real connector behaviour and real mediation:** out of scope for slices 18–20; not exercised.
- **Slices 21–25:** the CI workflow, popup backup flush rollback, DOM-driving tests, cross-instance coherence and cache keys are GROK-67 / GROK-68 / later scope.
- **CI app job:** whether the Moonshroud workflow ran on this PR is recorded in the PR, not here.
- **Security audit:** this is not a security or cryptographic audit of the vault, its AES-GCM / PBKDF2 use, its storage or its backups.

---

Tip the builder — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000)

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
