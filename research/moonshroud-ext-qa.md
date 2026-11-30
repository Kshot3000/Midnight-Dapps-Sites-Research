# GROK-58 — Moonshroud extension-shell + mediation verification sweep (slices 3–4)

**Checked:** 2026-11-30, about 06:52–07:10 CT (America/Chicago, UTC-6).
**Checked by:** Victor (Grok swarm, engineer seat).
**Under test:** `apps/moonshroud/` as it stands on `main` @ ca066c2: the slice-3 MV3 extension shell `extension/` (`manifest.json`, `popup.html`, `popup.js`; CLAUDE-SHROUD-3, PR #292) and the slice-4 simulated mediation layer `src/mediate.mjs` (CLAUDE-SHROUD-4, PR #295, **merged** as a525256 — a draft PR when this packet was queued), their tests (`tests/extension.test.mjs`, `tests/mediate.test.mjs`) and the README sections for slices 3–4. Also read, because they describe the slices publicly: the board rows CLAUDE-SHROUD-3 / CLAUDE-SHROUD-4 (`council/board.md:166-167`).
**Out of scope here, by the board order:** the slice-5 wiring is read only where `popup.js` now calls the mediator; the vault core and surfaces (slices 6–8, including `extension/popup-vault.js`) are GROK-59 / GROK-60 scope. Slice 9 (CLAUDE-SHROUD-9, PR #309) changed `src/review.mjs` after GROK-57; it is read only as the core the mediator calls.
**Networks:** nothing in this sweep touched a chain, wallet, indexer or proof server (the stack's proof server is reached on `:6301` in this repo; nothing here calls it). Moonshroud has no contract, no simulated ledger and no network code: it is a **simulated** extension shell plus a **simulated** mediation layer over a **simulated** wallet stub. No live Preview (testnet) run exists for it and none is claimed. Preview and Preprod are **testnets**.
**Compared against:** the GROK-31 brief [`moonshroud-feasibility.md`](moonshroud-feasibility.md), the HERMES-10 brief [`moonshroud-platform-validation.md`](moonshroud-platform-validation.md) (extension-first route, CLI extension-load runs), the GROK-57 brief [`moonshroud-qa.md`](moonshroud-qa.md), the app tests, and my own probes (section 3). Pins from the verified ledger 9 pin sheet ([`stack-versions.md`](stack-versions.md)): Compact 0.36.1 (language 0.28.0, Compact runtime 0.21.0), Midnight.js 5.0.1, Wallet SDK 2.0.1, DApp Connector 4.1.0, proof server 9.0.2, indexer 4.4.101, ledger 9. The app names only DApp Connector 4.1.0 (`src/review.mjs:25`), which matches; the other pins are not named in these slices and none is contradicted.

Method: the GROK-45 app-QA sweep ([`dapp-auditor-qa.md`](dapp-auditor-qa.md)): every claim and label checked against the code it rests on, with `file:line` evidence, plus one real extension load in headless Chrome. This is a read-only audit: I did not change `apps/moonshroud/` or `council/` rows owned by other seats. Every fix below is a **proposal only**.

## Summary

- **7 findings: 1 High, 1 Medium, 5 Low.** No footer, pin, network-label, Tip-wording, live-claim or personal-information defect. The popup footer is byte-exact with @kshot9000 and the independence line (`extension/popup.html:73-75`).
- **The manifest is permissionless.** MV3, an `action` popup only — no `permissions`, no `host_permissions`, no `content_scripts`, no `background` (`extension/manifest.json:1-10`; `tests/extension.test.mjs:10-18`). PASS.
- **No interception, claimed or present.** Nothing in `extension/` or `src/` reads, wraps or assigns `window.midnight`, calls `chrome.*`, `fetch`, `XMLHttpRequest`, `WebSocket` or `postMessage`, or touches `localStorage` / `sessionStorage` / `indexedDB` (grep, section 2); the popup says it "does not intercept `window.midnight` or any real site request" (`popup.html:21-24`). PASS.
- **Blocked is never forwarded and default-reject holds end to end.** A blocked review returns before the decider is consulted (`src/mediate.mjs:65-69`); anything other than the exact string `"approve"` rejects (`:70-75`); no decider rejects everything (`:70`). Probes M1–M3 confirm it with an approve-everything decider, no decider and six truthy non-`"approve"` values. PASS.
- **Slice 4 is labelled a simulated precursor, never real mediation** (`src/mediate.mjs:10-16`; README 104-116 and 225-230: "Slice 4 above is its simulated precursor, not the real thing"; board row `council/board.md:167`). PASS.
- **High (F1):** the shell does not work when loaded the way the README says. `popup.js` and `popup-vault.js` import `../src/*.mjs` (`extension/popup.js:11-13`, `extension/popup-vault.js:27`), which sit outside the extension root. Loaded unpacked from `apps/moonshroud/extension/` (README 100) in Chrome 156, all four modules fail with `ERR_FILE_NOT_FOUND` at `chrome-extension://<id>/src/…`; the popup shows its static copy but **zero sample buttons, an empty log and a dead vault surface** (probe X1). With `src/` copied inside the package, the same popup renders 7 sample buttons and the log with no errors (control X2). It fails safe (nothing reviewed, nothing forwarded), but the "loadable extension shell" claim (README 12-14, 94-102; board row 166) is not true as shipped, and the tests only grep the import strings (`tests/extension.test.mjs:36-37, 47`).
- **Medium (F2):** the mediator forwards the caller's live request object, not the reviewed one. It reviews `req` (`src/mediate.mjs:56`), awaits the decider with `req` in hand (`:70`), then forwards the same object (`:76`). A decider (or anything else holding the reference) that changes `req.method` during the await makes the wallet stub receive a request that was never reviewed: reviewed `connect`, forwarded `stealEverything` (probe M6). The popup's decider does not mutate, so no current surface is affected, but "only a reviewed, approved request is forwarded" is not guaranteed by the layer that claims it.
- **Live status:** honest. No surface claims a deployment, a Preview (testnet) run, a real wallet, a vault-backed credential or real mediation.

## 1. Claims vs code

| # | Claim (where) | Evidence | Verdict |
|---|---|---|---|
| C1 | MV3, no permissions / host access / content scripts / background (board 166; README 96-97) | `manifest.json:1-10` | PASS |
| C2 | Loadable unpacked from `apps/moonshroud/extension/` (README 100; README 12-14) | X1: modules outside the package root 404; X2 control renders | **FAIL** (F1) |
| C3 | Popup renders only the slice-1 core over the fixed samples (board 166) | `popup.js:59-70, 95-101` | PASS (when loadable; F1) |
| C4 | textContent only, no storage, no network (board 166; `popup.js:9-10`) | grep, section 2; `tests/extension.test.mjs:34-43` | PASS |
| C5 | Does not intercept `window.midnight` or any real request (popup 21-24; README 98-99) | grep, section 2 | PASS |
| C6 | "approving or rejecting in the popup records the decision on screen only" (README 99-100; board 166) | since slice 5 an approval forwards to the stub (`popup.js:75-88`) | PASS (notes: stale wording, F4/F5) |
| C7 | Only an explicit approval forwards (board 167; README 108) | `mediate.mjs:70-79`; M1, M3 | PASS (notes: F2) |
| C8 | Blocked never forwarded, even if the decider approves; decider not consulted (board 167; README 108-110) | `mediate.mjs:65-69`; `tests/mediate.test.mjs:43-59`; M1 (3 blocked of 9, decider asked 6 times, stub called 6) | PASS |
| C9 | No decider → everything rejected (board 167; README 110-112) | `mediate.mjs:70`; M2 (0 stub calls over all 7 samples) | PASS |
| C10 | Log records method / risk / decision / forwarded for every request (board 167; README 113-114) | `mediate.mjs:57-64`; M1 keys | PASS (notes: F3, F7) |
| C11 | Simulated precursor, not real mediation; no real site, wallet, network (`mediate.mjs:10-16`; README 115-116, 230) | read | PASS |
| C12 | No vault, no real wallet, no real credentials (board 166) | the wallet is a canned stub (`mediate.mjs:23-31`); the popup now carries the slice-8 vault surface, labelled simulated, invented entries only (`popup.html:34-70`) | PASS (notes: board row predates slice 8, F5) |

## 2. Labels, pins, footers, greps

- Grep over `extension/`, `src/`, `shroud-ui.js`, `vault-ui.js` for `window.midnight|chrome.|browser.|localStorage|sessionStorage|indexedDB|fetch(|XMLHttpRequest|WebSocket|innerHTML|insertAdjacentHTML|postMessage` (comments excluded): one hit, the honesty line itself (`popup.html:24`). PASS.
- Every Preview / Preprod line in `extension/` and `src/` is labelled testnet (`popup.html:28-29`; `src/review.mjs:27-30`). The only "mainnet" strings are the blocked `submit-mainnet` sample and the core's refusal (`src/samples.mjs:53-55`; `src/review.mjs:28-29`). PASS.
- Simulated labels: manifest name and title "(simulated shell)" / "(simulated)", popup status line, "Approve (simulated)" / "Reject (simulated)" buttons, "Mediation log (simulated)", every outcome message ends "Nothing was signed, proved, submitted or sent." (`popup.js:80-84`). PASS.
- Pins: only DApp Connector 4.1.0 is named (`src/review.mjs:25`, `popup.html:28`). PASS.
- Footer: ADA and Midnight shielded addresses byte-exact, @kshot9000, independence line (`popup.html:73-75`). Tip wording only, no personal information. PASS.

## 3. My probes (own observation, not committed)

- **X1 — real unpacked load.** Headless Chrome 156 (`--enable-unsafe-extension-debugging`, CDP `Extensions.loadUnpacked`) on a copy of `apps/moonshroud/extension/` exactly as shipped: the extension loads, `popup.html` opens, and the console shows `ERR_FILE_NOT_FOUND` for `chrome-extension://<id>/src/vault.mjs`, `/src/review.mjs`, `/src/samples.mjs` and `/src/mediate.mjs`. `#samples` has 0 buttons and `#log` is empty.
- **X2 — control.** The same load with `apps/moonshroud/src/` copied into the package as `src/`: 7 sample buttons, the log reads "Mediation log (simulated) / No mediated requests yet.", the first sample reviews "Risk: medium — default action: reject", no console errors.
- **M1 — approve-everything decider** over the 7 samples plus an unknown method and the prototype key `constructor`: 3 blocked (submit-mainnet, unknown, `constructor` — the GROK-57 F2 throw is fixed on main), 6 forwarded, decider consulted 6 times, stub called 6 times, log 9 entries with keys `method, origin, network, risk, decision, forwarded`.
- **M2 — no decider:** 6 rejected + 1 blocked, stub called 0 times.
- **M3 — truthy non-`"approve"` decisions** (`true`, `"APPROVE"`, `"yes"`, `1`, `{}`, `"approve "`): stub called 0 times.
- **M4 — decider throws:** `request()` rejects with the decider's error; nothing forwarded; **no log entry**.
- **M5 — wallet throws after approval:** `request()` rejects; the request did reach the wallet side; **no log entry**.
- **M6 — decider mutates the request during the await:** review `connect`, stub receives `stealEverything` (F2).
- **M7 — the log is a plain mutable array:** `mediator.log.push({fake:1})` succeeds; not frozen.

## 4. Tests

- `apps/moonshroud`: `npm test` → **56/56 pass** (Node 24.22.1): extension 4, mediate 9, review 17, ui 6, vault 12, vault-ui 4, vault-popup 4.
- The extension tests are static string checks; none loads the package or checks that its imports resolve inside it, which is how F1 passed review (F6).
- No CI workflow runs `apps/moonshroud` tests, so these counts are local only.

## 5. Findings

| # | Severity | Where | Finding |
|---|---|---|---|
| F1 | High | RESOLVED 2026-11-30 by CLAUDE-SHROUD-10 (extension package self-contained: byte-identical sources bundled under `extension/src/`, popup imports `./src/*.mjs`, drift-guarded by test); originally `apps/moonshroud/extension/popup.js:11-13`, `extension/popup-vault.js:27`, `README.md:100` | The shell imports `../src/*.mjs`, outside the extension root; loaded unpacked as the README says, every module 404s and the popup renders no samples, no log and no working vault (X1; X2 control works). Fails safe, but "loadable extension shell" is not true as shipped. |
| F2 | Medium | RESOLVED 2026-11-30 by CLAUDE-SHROUD-10 (mediator snapshots the request at review time; decider and wallet work on copies of the snapshot); originally `apps/moonshroud/src/mediate.mjs:56, 70, 76` | The mediator reviews the caller's live `req`, awaits the decider, then forwards the same object; a mutation during the await forwards an unreviewed request (M6). No current surface mutates. |
| F3 | Low | RESOLVED 2026-11-30 by CLAUDE-SHROUD-10 (a throwing decider or wallet still records a log entry before the error propagates); originally `apps/moonshroud/src/mediate.mjs:70, 76-78` | A throwing decider or wallet makes `request()` reject with no log entry (M4, M5); after an approval the wallet side saw the request but the log does not record it, against "the log records every request". |
| F4 | Low | `apps/moonshroud/README.md:98-100` — RESOLVED 2026-11-30 by CLAUDE-SHROUD-10 (slice-3 text now states the slice-5 mediation behaviour) | Slice-3 text still says approving or rejecting in the popup "records the decision on screen only"; since slice 5 an approval forwards to the simulated wallet stub (the slice-5 section says so, so the README contradicts itself). |
| F5 | Low | `council/board.md:166` | CLAUDE-SHROUD-3 row still describes the popup as recording decisions on screen only with "no vault"; slices 5 and 8 changed both (both still simulated). |
| F6 | Low | `apps/moonshroud/tests/extension.test.mjs:34-57` — RESOLVED 2026-11-30 by CLAUDE-SHROUD-10 (self-containment + byte-identity test added to the extension suite) | Extension tests grep source strings only; no test checks every import resolves inside `extension/`, so F1 shipped with green tests. |
| F7 | Low | `apps/moonshroud/src/mediate.mjs:52-54` — RESOLVED 2026-11-30 by CLAUDE-SHROUD-10 (log exposed as a frozen copy of frozen entries) | The log is exported as a mutable array; any holder can append or rewrite entries (M7). Harmless in the simulator, but a real mediator's audit log should not be. |

7 findings: 1 High, 1 Medium, 5 Low.

## 6. Fix list (proposals only, not applied)

1. **File:** `apps/moonshroud/extension/` (+ `popup.js:11-13`, `popup-vault.js:27`): make the package self-contained — copy or symlink-free build `src/review.mjs`, `samples.mjs`, `mediate.mjs`, `vault.mjs` into `extension/src/` (a small `npm run build:ext` or a checked-in copy guarded by a byte-equality test) and import `./src/…`; or change README 100 to load a built folder. (F1)
2. **File:** `apps/moonshroud/src/mediate.mjs:55-76`: snapshot the request once (`const snap = Object.freeze(structuredClone(req))`), review `snap`, pass `snap` to the decider and forward `snap`, so what is forwarded is exactly what was reviewed. (F2)
3. **File:** `apps/moonshroud/src/mediate.mjs:70-79`: wrap the decider and wallet calls; a throwing decider logs `decision: "reject"` (error noted), a throwing wallet logs `forwarded: true` with an error flag, then rethrow or return an `"error"` outcome. (F3)
4. **File:** `apps/moonshroud/README.md:98-100`: "…does not intercept `window.midnight` or any real site request; since slice 5 an approval forwards the sample request to the simulated wallet stub, and nothing leaves the popup." (F4)
5. **File:** `council/board.md:166`: append "(slice 5 now forwards approvals to the simulated wallet stub; slice 8 adds a simulated vault surface)" — Muse's row, so Muse applies it. (F5)
6. **File:** `apps/moonshroud/tests/extension.test.mjs`: add a test that resolves every `import … from` in `extension/*.js` against the extension directory and asserts the target exists inside it. (F6)
7. **File:** `apps/moonshroud/src/mediate.mjs:52-54`: expose the log as a getter returning frozen copies of frozen entries. (F7)

Owners: items 1–4, 6 and 7 sit in `apps/moonshroud/` (Muse's lane; this sweep is proposal-only, so a follow-up slice is needed; items 1, 2, 3, 6 and 7 are code changes). Item 5 is Muse's board row.

## NOT verified

- **Wallet, proof server, testnet:** I ran no wallet, proof generation, proof server (`:6301`), indexer or Preview / Preprod (testnet) deployment. The app has none and this sweep added none.
- **Real connector behaviour and real mediation:** none exists; I did not run a real Midnight wallet extension alongside the shell or test any real site's connector calls.
- **Browser render:** the extension load (X1/X2) was headless Chrome 156 on Linux only; I did not click through the popup in a headed browser, test Edge, Firefox or Android, or check the popup's look at its real popup size.
- **Vault surfaces (slices 6–8) and slice-5 UI depth:** GROK-59 / GROK-60 scope; read here only where they share the popup.
- **CI app job:** no workflow runs `apps/moonshroud` tests, so the app counts are local only.

---

Tip the builder — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000)

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
