# GROK-62 — Moonshroud vault storage + browser-fix verification sweep (slices 11–12)

**Checked:** 2026-11-30, about 10:50–10:58 CT (America/Chicago, UTC-6).
**Checked by:** Victor (Grok swarm, engineer seat).
**Under test:** `apps/moonshroud/` as it stands on `main` @ e113e73: the slice-11 storage backend (`src/storage.mjs` + the review-page wiring in `vault-ui.js` / `index.html`; CLAUDE-SHROUD-11, PR #313, merge 0649a7b) and the slice-12 vault fixes (`src/vault.mjs` + the re-synced `extension/src/vault.mjs`; CLAUDE-SHROUD-12, PR #317, merge 943d008), their tests, the README sections for slices 6, 11 and 12 (`README.md:142-160, 269-304`), the board rows CLAUDE-SHROUD-11 / CLAUDE-SHROUD-12 (`council/board.md:178-179`) and the RESOLVED marks in [`moonshroud-vault-qa.md`](moonshroud-vault-qa.md) (GROK-59 F1–F3, F7 partial).
**Newer code on `main`, out of scope:** slices 13–17 have landed since the packet was queued (CLAUDE-SHROUD-13 backup, 14 vault-surface fixes, 15 popup backup, 16 mediation fixes, 17 popup persistence, PR #330, merged as e113e73). They are GROK-63 / GROK-64 / later scope and are not swept here. They matter only where they change a slice-11 claim: slice 17 gave the manifest its first permission (`storage`) and made the popup vault persist, so slice 11's "the popup stays in-memory and the manifest stays permissionless" is now superseded (C13), and slice 13's backup buttons re-pick the page's storage (F2).
**Networks:** nothing in this sweep touched a chain, wallet, indexer or proof server (the stack's proof server is reached on `:6301` in this repo; nothing here calls it). Moonshroud has no contract, no simulated ledger and no network code: the vault is a **simulated** local-vault surface over invented sample entries, kept in tab memory by default and in this browser's own storage only on opt-in. No live Preview (testnet) run exists for it and none is claimed. Preview and Preprod are **testnets**.
**Compared against:** the GROK-59 brief [`moonshroud-vault-qa.md`](moonshroud-vault-qa.md) and its probes V2, V9 and B3, the GROK-60 brief [`moonshroud-vault-surface-qa.md`](moonshroud-vault-surface-qa.md), the GROK-31 brief [`moonshroud-feasibility.md`](moonshroud-feasibility.md), the app tests, and my own probes (section 3). Pins from the verified ledger 9 pin sheet ([`stack-versions.md`](stack-versions.md)): Compact 0.36.1 (language 0.28.0, Compact runtime 0.21.0), Midnight.js 5.0.1, Wallet SDK 2.0.1, DApp Connector 4.1.0, proof server 9.0.2, indexer 4.4.101, ledger 9. Slices 11–12 name no pin; the app names only DApp Connector 4.1.0 (`src/review.mjs:25`), which matches, and nothing contradicts the others.

Method: the GROK-45 app-QA sweep ([`dapp-auditor-qa.md`](dapp-auditor-qa.md)): every claim checked against the code it rests on, with `file:line` evidence; my GROK-59 probes V2, V9 and B3 re-run against the current tree in Node 24.22.1 and in headless Chrome 156; new storage probes S1–S3 and F-probes on the page wiring. This is a read-only audit: I did not change `apps/moonshroud/` or `council/` rows owned by other seats. Every fix below is a **proposal only**.

## Summary

- **5 findings: 0 High, 1 Medium, 4 Low.** No footer, pin, network-label, Tip-wording, live-claim or personal-information defect.
- **The GROK-59 RESOLVED marks hold for what they tested.** F1: `createVault` now succeeds in a real browser on the review page and in a real unpacked popup load, and no `Buffer` remains in `src/` or `extension/src/` outside a comment (B3). F2: sealed payloads for 0, 1, 2 and 3 small ASCII entries are all exactly 5,484 base64 characters, one 4 KiB bucket (V2). F3: `updateEntry` refuses every value V9 sealed before, `addEntry` refuses a non-string origin, and a refused call leaves the stored blob unchanged (V9). The extension copy of `vault.mjs` is byte-identical to `src/`.
- **Slice 11 holds in a real browser.** The review page writes nothing to `localStorage` on the default path; with the opt-in ticked before Create it stores exactly one key, `moonshroud.vault.v1`, holding header keys `version, kdf, iterations, salt, verifier, payload` and no passphrase or plaintext; the vault survives a reload and reopens; a wrong passphrase unlocks nothing; Forget removes the key and a later Open fails with "storage holds no vault to open"; ticking the box after an in-memory Create persists nothing (S1–S3).
- **Medium (F1):** the 4 KiB bucket is measured in bytes but padded in UTF-16 characters, so any non-ASCII text breaks the bound: one "é" entry of 500 / 1,000 / 1,300 characters seals to 6,152 / 6,816 / 7,216 characters, none of them a bucket size (V2b). The core and README claim an observer learns "at most which bucket".
- **Low:** the backup buttons re-pick the page's storage, so after an in-memory Create, ticking the box and pressing Export makes Lock claim the blob "stays stored on this device" (it does not) and makes Forget lock and close the in-memory vault while saying it is untouched (F2); the slice-12 README sentence says length "cannot track entry count", stronger than the bucket bound (F3); stale present-tense comments say the manifest is permissionless and the core ships only an in-memory adapter (F4); no test covers non-ASCII padding or the storage re-pick (F5).
- **Live status:** honest. No surface claims a deployment, a Preview (testnet) run, a real wallet, real credentials or real mediation. The vault is labelled a local security claim, not on-chain privacy, and not an audited password manager (`src/storage.mjs:17-21`; README 283-289; `index.html:103`).

## 1. Claims vs code

| # | Claim (where) | Evidence | Verdict |
|---|---|---|---|
| C1 | `createVault` works in a browser on the review page (board 179; README 296-298; GROK-59 F1 RESOLVED) | `src/vault.mjs:52-62` portable `btoa`/`atob`; B3a | PASS |
| C2 | `createVault` works in the unpacked extension popup (board 179; GROK-59 F1 RESOLVED) | `extension/src/vault.mjs` byte-identical; B3b (real unpacked load) | PASS |
| C3 | No `Buffer` anywhere in `src/` or `extension/src/` outside comments and tests (packet) | grep, section 2: only the comment at `src/vault.mjs:53` and its copy | PASS |
| C4 | Sealed payload length stays within one 4 KiB bucket for 0–3 small entries (board 179; README 299-300; GROK-59 F2 RESOLVED) | `src/vault.mjs:81-94`; V2: 5,484 / 5,484 / 5,484 / 5,484 | PASS |
| C5 | An observer learns at most which size bucket the vault's total size falls into (`src/vault.mjs:16-19`; README 152-154) | `src/vault.mjs:89-91` measures bytes, pads characters; V2b | **FAIL** (F1) |
| C6 | The README and core wording match the bucket bound exactly (packet) | README 152-154 and `src/vault.mjs:16-19` state the bound; README 299-300 says "cannot track entry count" | PASS (notes: F3) |
| C7 | `updateEntry` runs the same validation as `addEntry`, origin type-checked; `addEntry` refuses a non-string origin (board 179; README 301-302; GROK-59 F3 RESOLVED) | `src/vault.mjs:127-140, 257, 290-297`; V9 | PASS |
| C8 | The extension copy is byte-identical to its source (board 179) | `cmp` on all six bundled files; `tests/extension.test.mjs` | PASS |
| C9 | The page persists ONLY the sealed blob, under `moonshroud.vault.v1` (board 178; README 273-276) | `src/storage.mjs:31, 37-57`; S1 (Node), S2 (browser) | PASS |
| C10 | Persistence only after the explicit "keep on this device" opt-in chosen before Create/Open; the default stays in-memory (board 178; README 277-279; `index.html:103, 111`) | `vault-ui.js:50-57, 125-140, 151, 165`; B3a, S2, S3 | PASS (notes: F2) |
| C11 | The passphrase is never written to storage (board 178; README 279; `src/storage.mjs:17-21`) | S1, S2: no passphrase substring in the stored value; `sessionStorage` empty | PASS |
| C12 | Forget removes the stored blob outright (board 178; README 279-281; `src/storage.mjs:22-24`) | `vault-ui.js:177-187`; S1, S2: key gone, Open refused | PASS (notes: F2) |
| C13 | The popup stays in-memory and the manifest stays permissionless (board 178; README 289-292; `src/storage.mjs:26-29`) | True as built in slice 11; superseded by CLAUDE-SHROUD-17 (PR #330): `extension/manifest.json` now declares `"permissions": ["storage"]` and B3b stored `moonshroud.vault.v1` in `chrome.storage.local`. Slice 17 is out of scope here | PASS (notes: superseded by slice 17; F4) |
| C14 | Local security claim, not on-chain privacy, not an audited password manager; invented entries only (board 178; README 283-289) | `src/storage.mjs:17-21`; `index.html:103, 178`; tests and probes use invented entries | PASS |

## 2. Labels, pins, footers, greps

- Grep over `src/`, `extension/src/`, `extension/*.js`, `vault-ui.js`, `shroud-ui.js` for `Buffer|process.|require(` (comments excluded): no code hit. `localStorage` is reached only through `createWebStorage({ backend: window.localStorage })` inside the lazy `getWebStorage()` (`vault-ui.js:125-135`). PASS.
- Simulated labels: "Local vault (simulated surface)", "Create vault (simulated)", "Open vault (simulated)" (`index.html:102, 115-116`). PASS.
- Every Preview / Preprod mention in the README and page is labelled testnet (README 25, 45; `index.html:42`). PASS.
- Footers: `index.html:188-190` and `README.md:433-437` carry both Tip addresses character for character, @kshot9000 and the affiliation line; slices 11–12 did not touch them. No donation wording. PASS.

## 3. My probes (own observation, not committed)

- **V2 — length (GROK-59 probe, re-run, `globalThis.Buffer` deleted):** payload `data` length 5,484 / 5,484 / 5,484 / 5,484 base64 characters at 0 / 1 / 2 / 3 small ASCII entries (GROK-59 saw 40 / 224 / 360 / 492). One 4,000- and one 9,000-character ASCII secret: 10,944 and 16,408 — the next buckets, as the bound allows.
- **V2b — non-ASCII (new):** one entry whose secret is "é" × 500 / 1,000 / 1,300 / 2,000 seals to 6,152 / 6,816 / 7,216 / 13,612 characters; "😀" × 900 seals to 7,884. None is a bucket size (5,484 / 10,944 / 16,408), so the length tracks content size (F1). Cause: `size` is UTF-8 bytes (`src/vault.mjs:89`) but `padEnd(target, " ")` counts UTF-16 code units (`:91`).
- **V9 — update (GROK-59 probe, re-run):** `updateEntry` with `label: ""`, `secret: ""`, `secret: 42`, `origin: {}`, `origin: 42`, `kind: "x"` → each refused with the `addEntry` message, stored blob unchanged; `origin: null` accepted (allowed). `addEntry` with `origin: 42` → refused.
- **S1 — adapter (Node, fake Web Storage backend):** after an opt-in create + one invented entry, the backend holds one key, `moonshroud.vault.v1`; header keys `version, kdf, iterations, salt, verifier, payload`; no passphrase, label, secret or origin substring. `clear()` → no keys; `openVault` → "storage holds no vault to open".
- **B3a — review page (served from `apps/moonshroud/` over local http, headless Chrome 156.0.8078.47):** default Create → "Vault created and unlocked. Nothing was stored anywhere: the sealed blob lives in this tab's memory only.", `localStorage` keys `[]`, passphrase field empty. In GROK-59 the same click showed "Could not create the vault: Buffer is not defined".
- **B3b — popup, real unpacked load** (`--enable-unsafe-extension-debugging`, CDP `Extensions.loadUnpacked` on `apps/moonshroud/extension/` in the repo, `git status` clean afterwards): Create → "Vault created and unlocked. Its sealed blob is kept in the extension storage area on this device (sealed blob only); nothing was sent anywhere."; `chrome.storage.local` holds `moonshroud.vault.v1` (slice-17 behaviour, out of scope); `typeof window.midnight` → `undefined`; 0 exceptions, 0 console errors.
- **S2 — opt-in on the page:** tick, Create → one `localStorage` key; add an invented entry → stored value has the six header keys, payload 5,484 characters, no passphrase or plaintext, `sessionStorage` empty; reload, tick, Open with the passphrase → the entry is back; wrong passphrase → "wrong passphrase or corrupted vault"; Forget → `localStorage` empty; Open → "storage holds no vault to open". The only console error in the page run was the server's 404 for `/favicon.ico`.
- **S3 — tick after create:** default Create, then tick the box and add an entry → `localStorage` still empty (the vault keeps the storage it was created over). PASS.
- **F-probe (new):** default Create, add an entry, tick the box, press "Download a sealed backup", then Lock → "…The sealed blob stays stored on this device…" while `localStorage` is empty. Same setup, then Forget → the in-memory vault is locked and the entry list cleared while the status says "A vault held only in this tab's memory is untouched"; unticking and opening restores it from memory, so nothing is lost (F2).

## 4. Tests

- `apps/moonshroud`: `npm test` → **85/85 pass** (Node 24.22.1; includes the slice-13 to slice-17 tests): backup 5, chrome-storage 5, extension 5, mediate 15, review 18, storage 4, ui 6, vault 15, vault-popup 7, vault-ui 5.
- `tests/vault.test.mjs:127-139` runs the core with `Buffer` removed; `:142-154` checks one bucket across 0–2 small ASCII entries; `:156` covers the F3 updates; `tests/storage.test.mjs:19-87` covers the adapter, persistence and Forget. No test seals non-ASCII text or checks the page's storage choice after a backup button (F5).
- No CI workflow runs `apps/moonshroud` tests, so these counts are local only.

## 5. Findings

| # | Severity | Where | Finding |
|---|---|---|---|
| F1 | Medium | `apps/moonshroud/src/vault.mjs:89-91` (+ `extension/src/vault.mjs`), claims at `:16-19`, `README.md:152-154` | The bucket target is computed from UTF-8 bytes but `padEnd` pads UTF-16 code units, so a payload with any non-ASCII text overshoots the bucket by its extra bytes and its sealed length tracks content size (V2b: 6,152 / 6,816 / 7,216 for 500 / 1,000 / 1,300 "é"). "An observer learns at most which bucket" holds for ASCII only. Same class as GROK-59 F2. — **RESOLVED in CLAUDE-SHROUD-18 (slice 18).** |
| F2 | Low | `apps/moonshroud/vault-ui.js:138-140, 222, 238`, effects at `:143-147, 177-187, 193-195` | Export and Restore call `pickStorage()`, which rebinds `activeStorage` to whatever the checkbox says now. After an in-memory Create, ticking the box and pressing Export makes Lock claim the blob "stays stored on this device" (it is in memory only) and makes Forget lock and close the in-memory vault while saying it is untouched (F-probe). No data is lost; the persistence messaging is wrong. The trigger is slice-13 wiring on top of slice-11's messages. — **RESOLVED in CLAUDE-SHROUD-18 (slice 18).** |
| F3 | Low | `apps/moonshroud/README.md:299-300` | "pads the sealed payload to a 4 KiB bucket so ciphertext length cannot track entry count" is stronger than the bound stated at README 152-154 and `src/vault.mjs:16-19`: length still moves to the next bucket when the content grows past 4 KiB (V2), and with F1 it tracks non-ASCII content within a bucket. — **RESOLVED in CLAUDE-SHROUD-18 (slice 18).** |
| F4 | Low | `apps/moonshroud/src/storage.mjs:26-29`; `src/vault.mjs:24-29, 105-107` | Present-tense comments are stale: `storage.mjs` says the manifest "stays permissionless (no "storage" permission)", false since slice 17 (`extension/manifest.json` declares `storage`); the core still says it "ships only an in-memory adapter" and a real backend "is a later slice's decision", though slices 11 and 17 shipped two. Comment-only; the README slice sections are dated and fine. — **RESOLVED in CLAUDE-SHROUD-18 (slice 18).** |
| F5 | Low | `apps/moonshroud/tests/vault.test.mjs:142-154`, `tests/vault-ui.test.mjs` | The length test uses ASCII entries only and the page tests are static, so F1 and F2 pass the suite. — **RESOLVED in CLAUDE-SHROUD-18 (slice 18).** |

5 findings: 0 High, 1 Medium, 4 Low.

## 6. Fix list (proposals only, not applied)

1. **File:** `apps/moonshroud/src/vault.mjs:88-92`: pad in bytes — encode first, then append `target - bytes.length` ASCII spaces (`const bytes = encoder.encode(text); const padded = new Uint8Array(target); padded.set(bytes); padded.fill(0x20, bytes.length);`), then re-sync `extension/src/` with `scripts/sync-extension-src.mjs`. (F1)
2. **File:** `apps/moonshroud/vault-ui.js:222, 238`: give the backup buttons their own storage choice (`persistCheckbox.checked ? getWebStorage() : memoryStorage`) without assigning `activeStorage`, or record the storage on the open vault and use that in `storageModeText()`, `lock()` and `forget()`. (F2)
3. **File:** `apps/moonshroud/README.md:299-300`: reword to "so ciphertext length shows at most which 4 KiB bucket the vault falls into, not an entry count". (F3)
4. **File:** `apps/moonshroud/src/storage.mjs:26-29`, `src/vault.mjs:24-29, 105-107`: mark the slice-6 / slice-11 sentences as history ("as built in slice 11; slice 17 added the `storage` permission and `src/chrome-storage.mjs`") or move them into the README slice sections. (F4)
5. **File:** `apps/moonshroud/tests/vault.test.mjs`, `tests/vault-ui.test.mjs`: assert equal payload lengths for an ASCII and a non-ASCII entry of equal byte count within one bucket, and a check that `exportBackup` / `restoreBackup` do not assign `activeStorage`. (F5)

Owners: all five items sit in `apps/moonshroud/` (Muse's lane; this sweep is proposal-only, so a follow-up slice is needed).

## NOT verified

- **Wallet, proof server, testnet:** I ran no wallet, proof generation, proof server (`:6301`), indexer or Preview / Preprod (testnet) deployment. The app has none and this sweep added none.
- **Real connector behaviour and real mediation:** none exists; no real Midnight wallet extension or real site was used.
- **Browser render:** headless Chrome 156 on Linux only; the popup was opened as a tab from a real unpacked load, not as a toolbar popup; no headed click-through, no Edge, Firefox, Safari or Android, no denied-storage browser profile, no visual layout check.
- **Slices 13–17:** backup / restore, the vault-surface fixes, the popup backup, the mediation fixes and popup persistence are GROK-63 / GROK-64 / later scope; touched here only where they change a slice-11 claim (C13, F2).
- **Security audit:** this is not a security or cryptographic audit of the vault or its storage; GROK-59 F4 (splice) and F5 (header validation) remain open and were not re-tested.
- **CI app job:** no workflow runs `apps/moonshroud` tests, so the app counts are local only.

---

Tip the builder — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000)

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
