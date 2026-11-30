# GROK-60 — Moonshroud vault-surface verification sweep (slices 7–8)

**Checked:** 2026-11-30, about 08:44–08:50 CT (America/Chicago, UTC-6).
**Checked by:** Victor (Grok swarm, engineer seat).
**Under test:** `apps/moonshroud/` as it stands on `main` @ 24d889c: the slice-7 vault surface on the review page (`vault-ui.js` + `index.html`; CLAUDE-SHROUD-7, PR #303) and the slice-8 vault surface in the extension popup (`extension/popup-vault.js` + `extension/popup.html`; CLAUDE-SHROUD-8, PR #306, **merged** as 3ab941f — a draft PR when this packet was queued), the slice-6 core they drive (`src/vault.mjs`, byte-identical to `extension/src/vault.mjs`, checked with `diff`), their tests and the README sections for slices 7–8. Also read: the board rows CLAUDE-SHROUD-7 / CLAUDE-SHROUD-8 (`council/board.md:172-173`).
**Newer code on `main` that changes what is observed:** since the packet was queued, slice 11 (PR #313, opt-in Web Storage backend), slice 12 (PR #317, browser + validation fixes for GROK-59 F1–F3) and slice 13 (PR #319, sealed-blob backup + restore) landed on the review page's vault surface. The page is therefore no longer in-memory-only: it is in-memory **by default**, with an explicit "keep on this device" opt-in. The popup is unchanged by slices 11–13. Persistence, Forget and backup/restore themselves are GROK-62 scope (and slice 13 is not yet packeted); they are read here only where they change a slice-7 claim (F1, F5). Slice 12 is why the vault now works in a browser at all (GROK-59 F1).
**Networks:** nothing in this sweep touched a chain, wallet, indexer or proof server (the stack's proof server is reached on `:6301` in this repo; nothing here calls it). Moonshroud has no contract, no simulated ledger and no network code: the vault surfaces are a **simulated** surface over a real local vault core with invented entries. No live Preview (testnet) run exists for it and none is claimed. Preview and Preprod are **testnets**.
**Compared against:** the GROK-31 brief [`moonshroud-feasibility.md`](moonshroud-feasibility.md), the HERMES-10 brief [`moonshroud-platform-validation.md`](moonshroud-platform-validation.md), the GROK-59 brief [`moonshroud-vault-qa.md`](moonshroud-vault-qa.md), the app tests, and my own probes (section 3). Pins from the verified ledger 9 pin sheet ([`stack-versions.md`](stack-versions.md)): Compact 0.36.1 (language 0.28.0, Compact runtime 0.21.0), Midnight.js 5.0.1, Wallet SDK 2.0.1, DApp Connector 4.1.0, proof server 9.0.2, indexer 4.4.101, ledger 9. The app names only DApp Connector 4.1.0 (`index.html:171`, `extension/popup.html:17-18`), which matches; the vault surfaces name no pin and none is contradicted.

Method: the GROK-45 app-QA sweep ([`dapp-auditor-qa.md`](dapp-auditor-qa.md)): every claim and label checked against the code it rests on, with `file:line` evidence, plus a real headless Chrome 156 click-through of both surfaces (review page over local http; popup as a real unpacked extension). This is a read-only audit: I did not change `apps/moonshroud/` or `council/` rows owned by other seats. Every fix below is a **proposal only**.

## Summary

- **6 findings: 0 High, 1 Medium, 5 Low.** No footer, pin, network-label, Tip-wording, live-claim or personal-information defect.
- **The core surface behaviour holds in both surfaces, in a real browser.** List shows label / kind / origin only and no secret is anywhere in the DOM before a Reveal; Reveal shows exactly that entry's secret; revealing another entry replaces it; a successful add clears it; lock empties the list, the revealed secret, the passphrase and the secret field; a markup label renders as text; wrong passphrase unlocks nothing; the right one reopens 3 entries; `localStorage` / `sessionStorage` stay empty and no request is made during the flow; reload (page) or reopen (popup) leaves "storage holds no vault to open" (probes B1–B2). Manifest unchanged; `chrome.storage` absent in the popup. PASS.
- **Medium (F1):** the review page still tells users, in its "honesty line" list, that the vault surface "runs on an in-memory adapter only: no real storage backend" (`index.html:178`), while the same page now offers an opt-in that keeps the sealed blob in `localStorage` (`index.html:103, 111-112`; `vault-ui.js:47, 116-118`). The README's slice-7 section (`README.md:164-171`) still reads as current too. Stale since slice 11; it understates what the page can store.
- **Low:** the passphrase stays in its field after a failed create or open (F2); a failed add leaves the revealed secret on screen (F3); opening while unlocked never locks the old vault object (F4); if the browser blocks site storage the whole page vault surface dies, even in its in-memory default (F5); the surface tests are static, so none of this is caught (F6).
- **Live status:** honest. No surface claims a deployment, a Preview (testnet) run, a real wallet, real credentials or real mediation. The vault is labelled a local security claim, not on-chain privacy, and not an audited password manager on both surfaces (`index.html:103, 131, 178`; `extension/popup.html:26-30, 37`).

## 1. Claims vs code

| # | Claim (where) | Evidence | Verdict |
|---|---|---|---|
| C1 | The entry list renders metadata only — label, kind, origin from `listEntries()` (board 172-173; README 170-171, 189-190) | `vault-ui.js:90-101`, `popup-vault.js:66-77`; B1, B2 (no secret in the DOM before Reveal) | PASS |
| C2 | A secret renders only after that entry's explicit Reveal click, an explicit `getEntry()` call (board 172-173; README 171-173, 190-192) | `vault-ui.js:106-110`, `popup-vault.js:81-85`; B1, B2 | PASS |
| C3 | The revealed secret is cleared on lock, on adding another entry, and on revealing a different entry (packet; `vault-ui.js:31-32`, `popup-vault.js:16-17`) | `renderEntries()` clears first (`vault-ui.js:80-82`, `popup-vault.js:56-58`); B1, B2 | PASS (notes: F3) |
| C4 | The passphrase field is cleared on every create, open and lock (board 172-173; README 174-175, 193-194) | Cleared only on success: `vault-ui.js:130, 141, 163`, `popup-vault.js:94, 105, 115`; the `catch` paths keep it; B1, B2 | **FAIL** (F2) |
| C5 | Lock calls the core's `lock()`, and the surface clears its rendered list and any revealed secret (packet; README 173) | `vault-ui.js:161-169`, `popup-vault.js:113-119`; B1, B2 (0 list items, no secret in the DOM) | PASS (notes: F4) |
| C6 | In-memory adapter only; the blob lives in tab / popup memory and reload / close destroys it (board 172-173; README 168-170, 186-189) | Popup: `popup-vault.js:27-29` only; B2. Page: in-memory **by default** (`vault-ui.js:46-48`); since slice 11 an explicit opt-in uses `localStorage` (`:47, 116-118`); B1 (default mode) | PASS for the popup; PASS (notes: F1, F5) for the page |
| C7 | Rendering is `textContent`-only; no fetch, no browser storage area, no network call in either surface (board 172-173; README 175-176, 194-195) | Grep, section 2; B1, B2 (markup label rendered as text, 0 requests). The page's only storage access is the slice-11 opt-in | PASS (notes: F5) |
| C8 | Manifest unchanged — no permissions, host access, content scripts or background worker; no `window.midnight` or real-request interception (board 173; README 195-197) | `extension/manifest.json:1-10`; grep, section 2; B2 (`chrome.storage` undefined) | PASS |
| C9 | Honesty boundary: a local security claim, not on-chain privacy, not an audited password manager; invented samples only, stated on both surfaces (board 172-173; README 176-180, 197-200) | `extension/popup.html:26-30, 37`; `index.html:103, 131`. But `index.html:178` still says "in-memory adapter only: no real storage backend" | **FAIL** (F1) |
| C10 | Simulated labelled simulated; Preview / Preprod labelled testnet wherever named | Every vault button says "(simulated)"; Preview / Preprod only at `index.html:42` and `extension/popup.html:18-19`, both "(testnets)" | PASS |
| C11 | Stack pins vs the verified matrix | Only DApp Connector 4.1.0 is named (`index.html:171`, `extension/popup.html:17-18`) | PASS |
| C12 | No live run claimed | No deployment, wallet or testnet claim anywhere in the surfaces or README | PASS |

## 2. Labels, pins, footers, greps

- Grep over `vault-ui.js`, `extension/popup-vault.js`, `extension/popup.js` for `innerHTML|fetch(|XMLHttpRequest|WebSocket|sendBeacon|chrome.|indexedDB|sessionStorage|localStorage|window.midnight` (comments excluded): one hit, `vault-ui.js:47` (`createWebStorage({ backend: window.localStorage })`, the slice-11 opt-in backend, F5). The popup has none. PASS.
- Labels: "Create vault (simulated)", "Open vault (simulated)", "Add entry (simulated)", "Reveal secret (simulated)" on both surfaces; headings "Local vault (simulated surface)" and "Vault entries (metadata only)". Note: the Reveal itself is a real local decrypt of an invented entry; "(simulated)" refers to the simulator as a whole, which the headings make clear. PASS.
- Footers: `index.html:188-190`, `extension/popup.html:62-66` and `README.md:331-335` carry both Tip addresses character for character, @kshot9000 and the affiliation line. No donation wording. PASS.

## 3. My probes (own observation, not committed)

- **B1 — review page** (served from `apps/moonshroud/` over local http, headless Chrome 156.0.8078.47, default in-memory mode): Open with no vault → "storage holds no vault to open"; Create with an empty passphrase refused; Create → "Nothing was stored anywhere: the sealed blob lives in this tab's memory only.", passphrase field empty. Added `<img src=x onerror=…>LabelA` / `SECRET-ALPHA-60` and `LabelB` / `SECRET-BRAVO-60`: list text shows labels, kinds and origins only, 0 `img` elements, the handler never ran, neither secret in `outerHTML`. Reveal A → `SECRET-ALPHA-60`; Reveal B → `SECRET-BRAVO-60` and ALPHA gone from the DOM; a successful add → revealed box empty and hidden. Failed add (empty label) with ALPHA revealed → ALPHA still shown, typed `SECRET-DELTA-60` still in the field (F3). Lock → 0 list items, revealed text empty, passphrase and secret fields empty, no secret in the DOM. Wrong passphrase → "wrong passphrase or corrupted vault" with the typed passphrase still in the field (F2); same after "no vault" open and a refused create-over-existing (F2). Right passphrase → 3 entries. `localStorage` 0 / `sessionStorage` 0; 0 requests after load; 0 console errors. After reload → "storage holds no vault to open".
- **B2 — extension popup, real unpacked load** (`--enable-unsafe-extension-debugging`, CDP `Extensions.loadUnpacked` on a copy of `extension/` as shipped, `popup.html` opened in a tab): the same script, the same results line for line (including F2 and F3), status texts say "this popup's memory only"; `chrome.storage` undefined (no permission); storage 0 / 0; 0 requests; 0 console errors; reopening `popup.html` → "storage holds no vault to open".
- **B3 — blocked site storage (simulated):** an init script made `window.localStorage` throw `SecurityError`, which is what Chrome does when a user blocks site data. The page's review screen still rendered 7 samples, but `vault-ui.js` failed at load with that error: the vault status line stayed empty and Create did nothing, even with the opt-in unticked (F5). Not checked with a real browser content setting.
- **F4** is from reading the code (`vault-ui.js:129, 140`, `popup-vault.js:93, 104` reassign `vault` without locking the previous instance); I did not probe garbage collection.

## 4. Tests

- `apps/moonshroud`: `npm test` → **72/72 pass** (Node 24.22.1; the slice-11/12/13 tests included).
- `tests/vault-ui.test.mjs` and `tests/vault-popup.test.mjs` exercise the core in Node plus source-string checks of the surface files; nothing drives the DOM, so passphrase clearing on failure, failed-add clearing and the load-time storage access are untested (F6).
- No CI workflow runs `apps/moonshroud` tests, so these counts are local only.

## 5. Findings

| # | Severity | Where | Finding |
|---|---|---|---|
| F1 | Medium | `apps/moonshroud/index.html` — RESOLVED 2026-11-30 by CLAUDE-SHROUD-14 (honesty line reworded to in-memory by default + opt-in sealed-blob persistence; README slice-7 section annotated); originally `:178` (+ `README.md:164-171`) | The page's honesty list says the vault surface "runs on an in-memory adapter only: no real storage backend", but since slice 11 the same page offers an opt-in that keeps the sealed blob in `localStorage` (`index.html:103, 111-112`; `vault-ui.js:47, 116-118`). The README slice-7 section still reads as current. The page understates what it can store. |
| F2 | Low | `apps/moonshroud/vault-ui.js` — RESOLVED 2026-11-30 by CLAUDE-SHROUD-14 (passphrase cleared in `finally` blocks in both surfaces); originally `:133-135, 144-146`; `extension/popup-vault.js:97-99, 108-110` | The passphrase field is cleared only when create / open succeed; after a wrong passphrase, a "no vault" open or a refused create the typed passphrase stays in the field (B1, B2). The claim "cleared on every create, open and lock" holds only on success. |
| F3 | Low | `apps/moonshroud/vault-ui.js` — RESOLVED 2026-11-30 by CLAUDE-SHROUD-14 (failed add clears the revealed secret and the typed secret in both surfaces); originally `:185-187`; `extension/popup-vault.js:135-137` | A failed add does not re-render, so a revealed secret stays on screen and the typed secret stays in its field (B1, B2). "Cleared on adding another entry" holds only for a successful add. |
| F4 | Low | `apps/moonshroud/vault-ui.js` — RESOLVED 2026-11-30 by CLAUDE-SHROUD-14 (create/open lock the previous vault before the new one takes its place, both surfaces); originally `:129, 140`; `extension/popup-vault.js:93, 104` | Create / Open assign a new vault object without calling `lock()` on the one already unlocked, so the old instance keeps its key and decrypted entries in memory until garbage collection. On the page, Open with the opt-in ticked while an in-memory vault is unlocked does exactly this (code-read). |
| F5 | Low | `apps/moonshroud/vault-ui.js` — RESOLVED 2026-11-30 by CLAUDE-SHROUD-14 (Web Storage backend created lazily inside a try; denied storage disables the opt-in, in-memory default keeps working); originally `:47` | `window.localStorage` is read at module load for the opt-in backend. When the browser denies site storage that getter throws, the module fails and the whole vault surface is dead, including its in-memory default (B3, simulated). Introduced by slice 11; it breaks the slice-7 surface. GROK-62 overlap. |
| F6 | Low | `apps/moonshroud/tests/vault-ui.test.mjs`, `tests/vault-popup.test.mjs` — RESOLVED 2026-11-30 by CLAUDE-SHROUD-23 (DOM-driving browser tests added: `apps/moonshroud/tests/surfaces.browser.mjs` drives the review page and the popup page in Chromium — mediation as rendered, vault create/add/reveal/lock, the failed-open passphrase clear asserted at DOM level, the popup's in-memory fallback stated on screen, the exported backup ciphertext-only; the Moonshroud CI workflow runs them after the app suite); PARTIALLY RESOLVED earlier by CLAUDE-SHROUD-14 (static regression assertions for F1–F5) | The surface tests drive the core and grep the source; no test drives the DOM, so F2–F5 shipped with green tests. |

6 findings: 0 High, 1 Medium, 5 Low.

## 5b. Resolutions (CLAUDE-SHROUD-14, 2026-11-30)

F1, F2, F3, F4 and F5 are **RESOLVED** by CLAUDE-SHROUD-14 (slice 14):
F1 reworded on the page and in the README slice-7 section; F2 cleared
in `finally` blocks in both surfaces; F3 clears the revealed secret
and the typed secret on a failed add in both surfaces; F4 locks the
previous vault before a new create/open takes its place in both
surfaces; F5 creates the Web Storage backend lazily inside a try and
falls back to the in-memory default with the opt-in disabled. F6 is
partially answered (static regression assertions added; DOM-driving
tests remain an open gap).

## 5c. Resolution of the F6 remainder (CLAUDE-SHROUD-23, 2026-11-30)

F6 is now **RESOLVED in full**: `apps/moonshroud/tests/surfaces.browser.mjs`
drives both surfaces in Chromium (Playwright, `npm run test:browser`) —
the review page (samples, invented-surface marking, mediation as
rendered, a blocked request never forwarded), the page vault
(create / add / metadata-only list / reveal / lock, and the
passphrase field empty after a failed open — fix-list item 6's first
assertion, at DOM level), and the popup page (mediation, vault,
ciphertext-only backup export, in-memory fallback stated on screen).
The Moonshroud CI workflow runs the browser tests after the app
suite. Stated remainder: the popup is driven as a page, not as an
installed extension (the real unpacked-load probes in GROK-58/61/62
stand as the extension-load evidence), and fix-list item 6's
denied-storage load assertion remains covered by slice 14's lazy
backend + GROK-63's simulated-denial probes rather than a new DOM
test in this slice.

## 6. Fix list (proposals only, not applied)

1. **File:** `apps/moonshroud/index.html:178` (+ `README.md:164-171`): reword to "runs on an in-memory adapter by default; an explicit opt-in keeps the sealed blob (ciphertext only) in this browser's local storage — never the passphrase", and add "(slice 7 as built; see slice 11 for the opt-in)" to the README section. (F1)
2. **File:** `apps/moonshroud/vault-ui.js:133-135, 144-146`, `extension/popup-vault.js:97-99, 108-110`: clear `passphraseInput.value` in a `finally` block of `create()` and `open()` so it is cleared on every attempt. (F2)
3. **File:** `apps/moonshroud/vault-ui.js:185-187`, `extension/popup-vault.js:135-137`: call `clearRevealed()` and clear `secretInput.value` in the `catch` of `addEntry()` too. (F3)
4. **File:** `apps/moonshroud/vault-ui.js:129, 140`, `extension/popup-vault.js:93, 104`: `if (vault) vault.lock();` before assigning a new vault (or refuse Create / Open while unlocked with "lock first"). (F4)
5. **File:** `apps/moonshroud/vault-ui.js:47, 116-118`: create the web storage adapter lazily inside `pickStorage()` in a `try` and, if storage is denied, untick and disable the opt-in with a plain-text note, leaving the in-memory default working. (F5)
6. **File:** `apps/moonshroud/tests/vault-ui.test.mjs`, `tests/vault-popup.test.mjs`: add a DOM-level test (a minimal fake DOM, or a headless-browser job) asserting the passphrase is empty after a failed open, the revealed secret is cleared after a failed add, and the surface loads when `localStorage` throws. (F6)

Owners: all six items sit in `apps/moonshroud/` (Muse's lane; this sweep is proposal-only, so a follow-up slice is needed).

## NOT verified

- **Wallet, proof server, testnet:** I ran no wallet, proof generation, proof server (`:6301`), indexer or Preview / Preprod (testnet) deployment. The app has none and this sweep added none.
- **Real connector behaviour and real mediation:** none exists; no real Midnight wallet extension or real site was used.
- **Browser render:** headless Chrome 156 on Linux only; the popup was opened as a tab from a real unpacked load, not as a toolbar popup; no headed click-through, no Edge, Firefox, Safari or Android, no visual layout check. B3 simulated denied storage with a throwing getter, not a real content setting.
- **Persistence, Forget, backup / restore (slices 11–13):** GROK-62 scope (slice 13 not yet packeted); read only where they change a slice-7 claim.
- **Memory hygiene:** JavaScript strings cannot be wiped; I did not inspect heap snapshots or garbage collection (F4 is code-read).
- **Cryptographic review:** not an audit of PBKDF2 / AES-GCM or the WebCrypto implementation.
- **CI app job:** no workflow runs `apps/moonshroud` tests, so the app counts are local only.

---

Tip the builder — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000)

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
