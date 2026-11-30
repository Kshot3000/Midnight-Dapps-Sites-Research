# GROK-59 — Moonshroud mediation-UI + vault verification sweep (slices 5–6)

**Checked:** 2026-11-30, about 07:45–07:52 CT (America/Chicago, UTC-6).
**Checked by:** Victor (Grok swarm, engineer seat).
**Under test:** `apps/moonshroud/` as it stands on `main` @ bd369c7: the slice-5 mediation wiring in both surfaces (`index.html` + `shroud-ui.js`, `extension/popup.js`; CLAUDE-SHROUD-5, PR #298) and the slice-6 local vault core `src/vault.mjs` (CLAUDE-SHROUD-6, PR #301, **merged** as 4f96835 — a draft PR when this packet was queued), the bundled copies under `extension/src/` (CLAUDE-SHROUD-10, PR #312; byte-identical to `src/`, checked with `cmp`), their tests and the README sections for slices 5–6. Also read, because they describe the slices publicly: the board rows CLAUDE-SHROUD-5 / CLAUDE-SHROUD-6 (`council/board.md:168-169`).
**Out of scope here, by the board order:** the vault surfaces (slices 7–8: `vault-ui.js`, `extension/popup-vault.js`) are GROK-60 scope; they are touched here only to show what F1 does to them. Slice 11 (open PR #313, storage backend) is not on `main` and was not read.
**Networks:** nothing in this sweep touched a chain, wallet, indexer or proof server (the stack's proof server is reached on `:6301` in this repo; nothing here calls it). Moonshroud has no contract, no simulated ledger and no network code: it is a **simulated** mediation flow over a **simulated** wallet stub plus a local vault core over an in-memory adapter. No live Preview (testnet) run exists for it and none is claimed. Preview and Preprod are **testnets**.
**Compared against:** the GROK-31 brief [`moonshroud-feasibility.md`](moonshroud-feasibility.md), the HERMES-10 brief [`moonshroud-platform-validation.md`](moonshroud-platform-validation.md), the GROK-57 / GROK-58 briefs [`moonshroud-qa.md`](moonshroud-qa.md) / [`moonshroud-ext-qa.md`](moonshroud-ext-qa.md), the app tests, and my own probes (section 3). Pins from the verified ledger 9 pin sheet ([`stack-versions.md`](stack-versions.md)): Compact 0.36.1 (language 0.28.0, Compact runtime 0.21.0), Midnight.js 5.0.1, Wallet SDK 2.0.1, DApp Connector 4.1.0, proof server 9.0.2, indexer 4.4.101, ledger 9. The app names only DApp Connector 4.1.0 (`src/review.mjs:25`), which matches; the other pins are not named in these slices and none is contradicted.

Method: the GROK-45 app-QA sweep ([`dapp-auditor-qa.md`](dapp-auditor-qa.md)): every claim and label checked against the code it rests on, with `file:line` evidence, plus own Node probes of the vault and mediator and a real headless Chrome load of both surfaces. This is a read-only audit: I did not change `apps/moonshroud/` or `council/` rows owned by other seats. Every fix below is a **proposal only**.

## Summary

- **7 findings: 1 High, 1 Medium, 5 Low.** No footer, pin, network-label, Tip-wording, live-claim or personal-information defect.
- **Slice 5 holds in both surfaces, in a real browser.** On the review page and in the unpacked extension popup (headless Chrome 156), approve forwards to the simulated wallet stub and shows its canned simulated answer, reject forwards nothing, and the blocked `submit-mainnet` sample is never forwarded whichever button is pressed; each surface renders the mediator's own log (method / risk / decision / forwarded), and `localStorage` / `sessionStorage` stay empty (probes B1–B2). Manifest unchanged (MV3, `action` popup only). PASS.
- **The vault's crypto claims hold in Node.** Header keys are exactly `version, kdf, iterations, salt, verifier, payload`; no label, secret, origin, kind or the word `entries` appears in the blob or in its base64-decoded ciphertexts; wrong passphrase, flipped payload / verifier / salt bytes, lowered iterations and a bumped version are all rejected; `listEntries` returns `id, kind, label, origin` only; every entry operation throws while locked; create-over-existing is refused; the default is 210,000 iterations; only the in-memory adapter exists (probes V1–V7). PASS.
- **High (F1):** the vault core does not run in a browser. `src/vault.mjs:49-50` (and the byte-identical `extension/src/vault.mjs:49-50`) encode base64 with Node's `Buffer`, which browsers do not have. In headless Chrome 156, `createVault` throws `ReferenceError: Buffer is not defined`, and both shipped vault surfaces show "Could not create the vault: Buffer is not defined" on the review page and in the unpacked popup (probe B3). The core says "the same code runs in Node ≥24 and in a browser" (`src/vault.mjs:12-13`). It fails safe (nothing is stored), but the slice-6 claim is false and the slice-7/8 vault surfaces are dead in every browser. The tests run only in Node, where `Buffer` exists, so they pass (F7).
- **Medium (F2):** the blob's length reveals roughly how many entries it holds. The header carries no count (PASS), but AES-GCM keeps the plaintext length, and the payload grows 40 → 224 → 360 → 492 base64 characters for 0 → 3 entries (probe V2). README 143-144 ("the blob reveals nothing about how many entries exist or what they are") and `src/vault.mjs:15-16` overclaim. The packet's "no entry count anywhere in the blob" holds for fields but not for length.
- **Live status:** honest. No surface claims a deployment, a Preview (testnet) run, a real wallet, a real storage backend, real credentials or real mediation. The vault is labelled a local security claim, not on-chain privacy, and not an audited password manager (README 59-64, 152-155; `src/vault.mjs:28-37`; board 169).

## 1. Claims vs code

| # | Claim (where) | Evidence | Verdict |
|---|---|---|---|
| C1 | Approve forwards the sample to the stub once and shows its canned simulated answer, both surfaces (board 168; README 122-126) | `shroud-ui.js:93-111`, `extension/popup.js:75-88`; B1, B2 | PASS |
| C2 | Reject forwards nothing (board 168; README 126) | `src/mediate.mjs:94-98`; M3 (0 forwarded of 7); B1, B2 | PASS |
| C3 | Blocked never forwarded whichever button is pressed (board 168; README 126-127) | `src/mediate.mjs:78-82`; M2 (submit-mainnet blocked under approve-all); B1 (approve and reject both blocked) | PASS |
| C4 | Each surface renders the mediator's own log, memory only, stored and sent nowhere (board 168; README 127-129) | `shroud-ui.js:36-52`, `popup.js:26-43` read `mediator.log` (frozen); B1, B2 storage 0 / 0 | PASS (notes: F6) |
| C5 | Manifest unchanged; no `window.midnight` or real-request interception (board 168; README 129-132) | `extension/manifest.json:1-10`; grep, section 2 | PASS |
| C6 | Every entry sealed in one AES-256-GCM ciphertext under a PBKDF2-HMAC-SHA-256 key, WebCrypto (board 169; README 139-142) | `src/vault.mjs:52-76`; V1 | PASS |
| C7 | Same code runs in Node ≥24 and in a browser (`src/vault.mjs:12-13`) | `Buffer` at `:49-50`; B3 | **FAIL** (F1) |
| C8 | Header carries only version, KDF parameters and salt — no entry count, no plaintext (board 169; README 142-143) | V1 (keys; no plaintext in blob or decoded ciphertext). The header also carries the sealed `verifier` (ciphertext, not plaintext) | PASS |
| C9 | The blob "reveals nothing about how many entries exist or what they are" (README 143-144; `src/vault.mjs:15-16`) | V2: payload length tracks entry count and size | **FAIL** (F2) |
| C10 | Wrong passphrase unlocks nothing; tampered blob rejected (board 169; README 144-145) | `src/vault.mjs:168-196`; V3 | PASS (notes: F4, F5) |
| C11 | `listEntries` never exposes a secret; lock drops key + entries; every entry op throws while locked; create-over-existing refused (board 169; `src/vault.mjs:113-115, 205-208, 245-248`) | V4, V5, V6 | PASS (notes: F3) |
| C12 | Production default 210,000 iterations (packet; `src/vault.mjs:41`) | V7 | PASS |
| C13 | In-memory adapter only; no disk, browser storage or network (board 169; README 146-150) | `src/vault.mjs:79-92`; grep, section 2 | PASS |
| C14 | Local security claim, not on-chain privacy, not an audited password manager, invented samples only (board 169; README 152-155) | `src/vault.mjs:28-37`; tests use invented entries | PASS |

## 2. Labels, pins, footers, greps

- Grep over `src/`, `extension/`, `shroud-ui.js`, `index.html` for `localStorage|sessionStorage|indexedDB|chrome.|fetch|XMLHttpRequest|WebSocket|sendBeacon|innerHTML|window.midnight` (comments excluded): only the honesty lines themselves (`extension/popup.html:14`, `index.html:155`). The only Node-only global is `Buffer` (`src/vault.mjs:49-50`, F1). PASS apart from F1.
- Simulated labels: "Approve (simulated)" / "Reject (simulated)", "Mediation log (simulated)", every outcome note ends "Nothing was signed, proved, submitted, or sent" (`shroud-ui.js:97-109`, `popup.js:80-84`). PASS.
- Every Preview / Preprod mention in the README, page and popup is labelled testnet (README 19, 39; `popup.html:18-19`; `index.html:42`). The only "mainnet" strings are the blocked sample and the core's refusal. PASS.
- Pins: only DApp Connector 4.1.0 is named. PASS. Footers were PASS in GROK-57/58 and are unchanged by slices 5–6.

## 3. My probes (own observation, not committed)

- **V1 — blob contents.** After 3 invented entries: top keys `version, kdf, iterations, salt, verifier, payload`; `verifier` and `payload` are `{iv, data}`; none of the label, secret, origin, kind or `entries` strings appears in the JSON or the base64-decoded ciphertexts.
- **V2 — length.** Payload `data` length 40 / 224 / 360 / 492 base64 characters at 0 / 1 / 2 / 3 entries (F2).
- **V3 — rejection.** Wrong passphrase, one flipped byte in payload, verifier or salt, and `iterations: 1` all throw "wrong passphrase or corrupted vault"; `version: 2` throws "unsupported vault format". But `iterations: 0` throws a raw `DOMException`, non-JSON storage a raw `SyntaxError`, and `iterations: "1000"` (a string) is accepted (F5).
- **V4 — list:** keys `id, kind, label, origin` only.
- **V5 — lock:** add / get / list / update / remove / changePassphrase all throw "the vault is locked"; `isUnlocked()` false. Copies a caller already took with `getEntry` are not (and cannot be) cleared by the core — the surfaces' job, GROK-60 scope.
- **V6:** create over an existing blob throws. **V7:** a create with no `iterations` seals 210,000.
- **V8 — splice.** The current header with an older payload (same key) opens without error, showing the older entry set (F4).
- **V9 — update.** `updateEntry` accepts `label: ""`, `secret: ""`, `secret: 42` and `origin: {}` and seals them; `addEntry` accepts `origin: 42` (F3).
- **M1 — uncloneable request:** a request carrying a function makes `request()` throw `DataCloneError` with **no log entry** and nothing forwarded (F6). **M2 — approve-all over the 7 samples:** 6 forwarded, `submit-mainnet` blocked, stub called 6 times. **M3 — reject-all:** 0 forwarded, 7 log entries. **M4:** `log` and its entries frozen; keys `method, origin, network, risk, decision, forwarded`.
- **B1 — review page** (served from `apps/moonshroud/` over local http, headless Chrome 156): 7 sample buttons; connect + Approve → "you approved, so the request was forwarded to the simulated wallet stub, which answered: "simulated connect result — …""; connect + Reject → "rejected — the request was not forwarded"; submit-mainnet + Approve and + Reject → both "blocked by the review, so it is never forwarded"; log shows those 4 lines with decision approve / reject / blocked / blocked; storage 0 / 0; no console errors.
- **B2 — extension popup, real unpacked load** (`--enable-unsafe-extension-debugging`, CDP `Extensions.loadUnpacked` on a copy of `extension/` as shipped): loads (the GROK-58 F1 fix holds), 7 samples, approve forwarded / reject not forwarded / submit-mainnet + Approve blocked, log of 3 matching lines, no console errors.
- **B3 — vault in the browser:** `import('./src/vault.mjs')` then `createVault(...)` in the page throws `ReferenceError: Buffer is not defined` (`typeof Buffer` is `undefined`). Clicking Create on the review page and in the unpacked popup shows "Could not create the vault: Buffer is not defined" with the entry panel still hidden (F1).

## 4. Tests

- `apps/moonshroud`: `npm test` → **60/60 pass** (Node 24.22.1): extension 5, mediate 12, review 17, ui 6, vault 12, vault-ui 4, vault-popup 4.
- The vault tests run only under Node, where `Buffer` exists, and the vault-ui / vault-popup tests are static source checks; nothing exercises the core without Node globals, which is how F1 shipped green (F7). The blob test checks fields only, not length (F2).
- No CI workflow runs `apps/moonshroud` tests, so these counts are local only.

## 5. Findings

| # | Severity | Where | Finding |
|---|---|---|---|
| F1 | High | `apps/moonshroud/src/vault.mjs` — RESOLVED 2026-11-30 by CLAUDE-SHROUD-12 (portable `btoa`/`atob` base64, extension copy re-synced; regression test runs the core with `Buffer` deleted); originally `:49-50` (+ `extension/src/vault.mjs:49-50`), claim at `:12-13` | Base64 via Node's `Buffer`; in Chrome 156 `createVault` throws `ReferenceError: Buffer is not defined`, so the "runs in Node ≥24 and in a browser" claim is false and both shipped vault surfaces fail on Create (B3). Fails safe; tests pass only because they run in Node. |
| F2 | Medium | `apps/moonshroud/README.md`, `src/vault.mjs` — RESOLVED 2026-11-30 by CLAUDE-SHROUD-12 (payload padded to a 4 KiB bucket before sealing; claims reworded to the bucket bound; length regression test added); originally `README.md:143-144`, `src/vault.mjs:15-16` | The ciphertext length tracks entry count and size (V2: 40 / 224 / 360 / 492 chars for 0–3 entries); the claim that the blob reveals nothing about how many entries exist overclaims. No count field exists (that part PASS). |
| F3 | Low | `apps/moonshroud/src/vault.mjs` — RESOLVED 2026-11-30 by CLAUDE-SHROUD-12 (shared `validateEntryFields` for add + update, origin type-checked); originally `:250-268` | `updateEntry` skips `addEntry`'s checks: empty label, empty or non-string secret and non-string origin are sealed (V9); `addEntry` never type-checks `origin`. |
| F4 | Low | `apps/moonshroud/src/vault.mjs:140-143, 153-166, 168-196` | Verifier and payload are separate GCM ciphertexts with no associated data binding them to the header or each other; an older payload spliced under the current header opens (V8). "Tampered blob rejected" holds for byte flips, not for splice or rollback. — **RESOLVED in CLAUDE-SHROUD-19 (slice 19)** for splice/swap: format version 2 binds the verifier to the header fields and the payload to the header + verifier via AES-GCM additional data, so a part from another vault or header fails the tag check. Same-vault payload rollback (V8's exact construction) remains open by design — it needs a backend-side counter, as §5 note 4 already stated. |
| F5 | Low | `apps/moonshroud/src/vault.mjs:131, 169-172` | Header fields are not validated: non-JSON storage and `iterations: 0` escape as raw `SyntaxError` / `DOMException` instead of the vault's own error, a string iteration count is accepted, and no upper bound exists (a crafted blob with a huge count would stall `openVault`). — **RESOLVED in CLAUDE-SHROUD-19 (slice 19):** the header is validated before derivation (integer iterations with a 10,000,000 ceiling, 16-byte base64 salt, `{iv, data}` parts with 12-byte IVs) and every malformed header fails as "unsupported vault format". |
| F6 | Low | `apps/moonshroud/src/mediate.mjs` — RESOLVED 2026-11-30 by CLAUDE-SHROUD-16 (a request that fails before review now records a frozen `decision: "error"` log entry before rethrowing; same fix as GROK-61 F2 in `moonshroud-fixes-qa.md`); originally `:67` | `structuredClone(req)` runs before any log entry, so an uncloneable request throws with no log entry (M1) — the GROK-58 F3 "log records every request" fix misses this path. No current surface sends one. |
| F7 | Low | `apps/moonshroud/tests/vault.test.mjs` — PARTIALLY RESOLVED 2026-11-30 by CLAUDE-SHROUD-12 (no-`Buffer` core test + payload-length test added; the vault-ui / vault-popup tests remain static source checks) | No test runs the vault core without Node globals or in a browser, and the blob test checks fields, not length; F1 and F2 shipped with green tests. |

7 findings: 1 High, 1 Medium, 5 Low.

## 6. Fix list (proposals only, not applied)

1. **File:** `apps/moonshroud/src/vault.mjs:49-50`: replace `Buffer` with a portable helper — `toB64 = (b) => btoa(String.fromCharCode(...b))`, `fromB64 = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0))` (both globals exist in Node ≥24 and browsers) — then re-sync `extension/src/` with `scripts/sync-extension-src.mjs`. (F1)
2. **File:** `apps/moonshroud/src/vault.mjs:140-143` (+ README 143-144, `:15-16`): pad the payload plaintext to a fixed bucket (e.g. the next multiple of 4 KiB) before sealing, or reword the claim to "the header carries no entry count; the ciphertext's length still reflects how much is stored". (F2)
3. **File:** `apps/moonshroud/src/vault.mjs:250-268`: run the same label / secret checks in `updateEntry` as in `addEntry`, and require `origin` to be `null` or a string in both. (F3)
4. **File:** `apps/moonshroud/src/vault.mjs:62-76, 140-196`: seal verifier and payload as one ciphertext, or pass the canonical header JSON as AES-GCM `additionalData`, so a spliced or swapped part fails. Rollback of the whole blob needs a backend-side counter — note it for the storage-backend slice. (F4)
5. **File:** `apps/moonshroud/src/vault.mjs:125-132, 168-172`: wrap `JSON.parse` and validate the header (integer `iterations` in a sane range such as 100,000–10,000,000, base64 salt of 16 bytes, `{iv, data}` shapes) before deriving, failing with "unsupported vault format". (F5)
6. **File:** `apps/moonshroud/src/mediate.mjs:67`: wrap the snapshot in try/catch and record a `decision: "error"` entry (method from the raw request if readable) before rethrowing. (F6)
7. **File:** `apps/moonshroud/tests/vault.test.mjs`: add a test that asserts `src/vault.mjs` uses no Node-only globals (`Buffer`, `process`, `require`) or runs the core with `globalThis.Buffer` removed, and a test that two blobs with 1 and 3 entries have equal payload length once padding lands. (F7)

Owners: all seven items sit in `apps/moonshroud/` (Muse's lane; this sweep is proposal-only, so a follow-up slice is needed; items 1–7 are code or test changes).

## NOT verified

- **Wallet, proof server, testnet:** I ran no wallet, proof generation, proof server (`:6301`), indexer or Preview / Preprod (testnet) deployment. The app has none and this sweep added none.
- **Real connector behaviour and real mediation:** none exists; I did not run a real Midnight wallet extension or any real site's connector calls.
- **Browser render:** headless Chrome 156 on Linux only; no headed click-through, no Edge, Firefox, Safari or Android, no visual check of layout.
- **Vault surfaces (slices 7–8) and the storage backend (open PR #313):** GROK-60 scope and not on `main`; read here only to show F1's effect.
- **Cryptographic review:** I checked the vault's behaviour and claims, not the strength of PBKDF2-at-210,000 or the WebCrypto implementation; it is not an audit.
- **CI app job:** no workflow runs `apps/moonshroud` tests, so the app counts are local only.

---

Tip the builder — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000)

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
