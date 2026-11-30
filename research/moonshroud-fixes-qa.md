# GROK-61 — Moonshroud review-core correction + extension/mediation fixes verification sweep (slices 9–10)

**Checked:** 2026-11-30, about 09:54–09:58 CT (America/Chicago, UTC-6).
**Checked by:** Victor (Grok swarm, engineer seat).
**Under test:** `apps/moonshroud/` as it stands on `main` @ b950b85: the slice-9 review core (`src/review.mjs`; CLAUDE-SHROUD-9, PR #309) and the slice-10 extension package + mediator (`extension/` with its bundled `extension/src/` copies, `scripts/sync-extension-src.mjs`, `src/mediate.mjs`; CLAUDE-SHROUD-10, PR #312, merge bd369c7), their tests, the README sections for slices 9–10 (`README.md:209-262`), the board rows CLAUDE-SHROUD-9 / CLAUDE-SHROUD-10 (`council/board.md:175-176`) and the RESOLVED marks in [`moonshroud-qa.md`](moonshroud-qa.md) (GROK-57 F1–F4, lines 74-77) and [`moonshroud-ext-qa.md`](moonshroud-ext-qa.md) (GROK-58 F1–F4, F6, F7, lines 70-76).
**Newer code on `main`:** the packet named slice 11 (persistent vault backend, PR #313) as in-flight; it has since merged, and slices 12–15 landed too. They are not swept here (GROK-62 / GROK-63 scope); they matter only because `extension/src/` now also bundles `backup.mjs` (slice 13/15), which the byte-identity check below covers.
**Networks:** nothing in this sweep touched a chain, wallet, indexer or proof server (the stack's proof server is reached on `:6301` in this repo; nothing here calls it). Moonshroud has no contract, no simulated ledger and no network code: the review core and the mediator are a **simulated** request reviewer and a **simulated** mediation layer in front of a simulated wallet stub, fed invented sample requests. No live Preview (testnet) run exists for it and none is claimed. Preview and Preprod are **testnets**.
**Compared against:** the DApp Connector API 4.1.0 type surface itself (`dist/api.d.ts` from the npm tarball `@midnight-ntwrk/dapp-connector-api-4.1.0.tgz`, `package.json` version 4.1.0), the GROK-31 brief [`moonshroud-feasibility.md`](moonshroud-feasibility.md), the GROK-57 / GROK-58 briefs above, the app tests, and my own probes (section 3). Pins from the verified ledger 9 pin sheet ([`stack-versions.md`](stack-versions.md)): Compact 0.36.1 (language 0.28.0, Compact runtime 0.21.0), Midnight.js 5.0.1, Wallet SDK 2.0.1, DApp Connector 4.1.0, proof server 9.0.2, indexer 4.4.101, ledger 9. The app names only DApp Connector 4.1.0 (`src/review.mjs:25`, `extension/popup.html:17-18`), which matches.

Method: the GROK-45 app-QA sweep ([`dapp-auditor-qa.md`](dapp-auditor-qa.md)): every claim checked against the code it rests on, with `file:line` evidence; my GROK-57 probes P1–P5 and GROK-58 probes X1 and M3–M7 re-run against the current tree, plus new probes M8–M11; and a real headless Chrome 156 unpacked load of `apps/moonshroud/extension/` as the README says. This is a read-only audit: I did not change `apps/moonshroud/` (the deliberate-drift demonstration in section 3 was reverted with `git checkout` and never committed) or `council/` rows owned by other seats. Every fix below is a **proposal only**.

## Summary

- **5 findings: 0 High, 0 Medium, 5 Low.** No footer, pin, network-label, Tip-wording, live-claim or personal-information defect.
- **Every RESOLVED mark checked holds.** Slice 9: all 18 reviewed real method names are exactly the 4.1.0 surface (`connect` on `InitialAPI`, 16 on `WalletConnectedAPI`, `hintUsage` on `HintUsage`), none of the real names is missing, and `presentCredential` is the only extra and is marked invented in its own review; the three old names review as unknown and blocked; `getProvingProvider`'s disclosure summary is marked invented; `connect()` shares no address; six inherited-key method names review as blocked and never throw; a `presentCredential` with no origin is high; every review marks the shown origin as browser-observed sample data (P1–P5). Slice 10: loaded unpacked from `apps/moonshroud/extension/` the popup renders 7 samples, approve forwards, reject does not, the mediation log fills, the vault creates, with 0 console errors (X1); all five `extension/src/` copies are byte-identical to `src/`, and a deliberate one-line drift makes the drift test fail (D1); a decider mutating the live request and its own copy during the await cannot change what the wallet stub receives (M6); a throwing decider or wallet still logs (M3); the log cannot be appended to or rewritten from outside (M7); manifest unchanged, `window.midnight` untouched.
- **Low:** a `presentCredential` with an empty or blank origin still reviews **low** with no warning (F1); a request that fails before review (not cloneable, not an object, no method) leaves no log entry, although the README says the log records every request including failed ones (F2); the drift test checks a hard-coded file list, so a new bundled module is not drift-guarded until someone adds it (F3); the decider receives the same review object the caller gets back, so it can rewrite the returned review, and the wallet gets the snapshot itself rather than a copy, against the "each work on copies" wording (F4); no app test covers F1, F2 or F4 (F5).
- **Live status:** honest. No surface claims a deployment, a Preview (testnet) run, a real wallet, real credentials or real mediation.

## 1. Claims vs code

| # | Claim (where) | Evidence | Verdict |
|---|---|---|---|
| C1 | Every reviewed method name is a real 4.1.0 name or is marked invented in the review (board 175; README 216-226; GROK-57 F1 RESOLVED) | `src/review.mjs:49-236`; P1: 18 real names, all present in `api.d.ts`; `presentCredential` marked invented at `:216-218` | PASS |
| C2 | The old names `balanceTransaction`, `transferTransaction`, `proveTransaction` review as unknown and blocked (board 175; README 211-214) | `src/review.mjs:258-261, 242`; P1b | PASS |
| C3 | `getProvingProvider`'s plain-language disclosure summary is marked invented (board 175) | `src/review.mjs:191-200`; P1c | PASS |
| C4 | `connect()` claims no address sharing; addresses leave only through their own reviewed `get*Address` calls (board 175; README 227-229; GROK-57 F4 RESOLVED) | `src/review.mjs:54-62, 85-99, 123-129`; P4 | PASS |
| C5 | A method named like an inherited object key reviews as blocked, never throws (board 175; README 230-231; GROK-57 F2 RESOLVED) | `Object.hasOwn` at `src/review.mjs:242, 258`; P2 (6 keys), M9 (through the mediator) | PASS |
| C6 | A `presentCredential` with no origin is reject-worthy (high) (board 175; README 232-233; GROK-57 F3 RESOLVED) | `src/review.mjs:228-230, 243`; P3: `undefined` / `null` → high; `""` / `"   "` → low, no warning | PASS (notes: F1) |
| C7 | Every review marks the shown origin as browser-observed sample data (board 175; README 233-234) | `src/review.mjs:262-264`; P5 (all 19 reviewers + an unknown method) | PASS |
| C8 | Loaded unpacked from `apps/moonshroud/extension/` the popup renders samples, mediation log and vault with no module errors (board 176; README 108-110, 243-251; GROK-58 F1 RESOLVED) | `extension/popup.js:11-13`, `extension/popup-vault.js:29-30` import `./src/*.mjs`; X1 | PASS |
| C9 | Every `extension/src/` copy is byte-identical to its `src/` source, and a test fails on drift (board 176; README 248-252; GROK-58 F6 RESOLVED) | `cmp` on all five files; `tests/extension.test.mjs:59-75`; D1 | PASS (notes: F3) |
| C10 | The mediator forwards exactly the reviewed snapshot; a decider mutating the request during its await cannot change what the wallet receives (board 176; README 253-256; GROK-58 F2 RESOLVED) | `src/mediate.mjs:67-68, 85, 101`; M6 | PASS (notes: F4) |
| C11 | A throwing decider or wallet still leaves a log entry (board 176; README 257-259; GROK-58 F3 RESOLVED) | `src/mediate.mjs:84-93, 100-108`; M3 | PASS (notes: F2 — the wider "every request" wording) |
| C12 | The log handed to callers cannot be appended to or rewritten (board 176; README 260-261; GROK-58 F7 RESOLVED) | `src/mediate.mjs:58-60, 77`; M7 | PASS |
| C13 | Manifest unchanged (no permissions, host access, content scripts, background worker); nothing intercepts `window.midnight` (board 176; README 100-105) | `extension/manifest.json:1-10`; grep, section 2; X1 (`typeof window.midnight` → `undefined`) | PASS |
| C14 | The README slice-3 text states the slice-5 mediation behaviour (GROK-58 F4 RESOLVED) | `README.md:105-107` | PASS |

## 2. Labels, pins, footers, greps

- Grep over `extension/popup.js`, `extension/popup-vault.js`, `extension/src/*.mjs`, `src/review.mjs`, `src/mediate.mjs` for `innerHTML|fetch(|XMLHttpRequest|WebSocket|sendBeacon|chrome.|indexedDB|sessionStorage|localStorage|window.midnight` (comments excluded): no code hit; `window.midnight` appears only as prose (`extension/popup.html:14`). PASS.
- Labels: the popup heading and every decision line say "simulated"; the stub's answer reads "nothing was signed, proved, or submitted" (`src/mediate.mjs:29`). Preview / Preprod only at `extension/popup.html:19`, `README.md:23, 43`, `index.html:42`, each "(testnets)". PASS.
- Footers: `extension/popup.html:76-78`, `index.html:188-190` and `README.md:382-386` carry both Tip addresses character for character, @kshot9000 and the affiliation line. No donation wording. PASS.

## 3. My probes (own observation, not committed)

- **P1–P5 (GROK-57 probes, re-run in Node 24.22.1 against `src/review.mjs`):** P1 parsed the method names of `InitialAPI.connect`, `WalletConnectedAPI` and `HintUsage` from the 4.1.0 `api.d.ts` (18 names) and reviewed every entry of `REVIEWED_METHODS` on `preview`: 18 REAL, `presentCredential` INVENTED-marked, real names not reviewed: none. P1b: the three old names → `blocked`, warning `unknown method "…" — not a DApp Connector 4.1.0 call Moonshroud reviews`. P1c: the `getProvingProvider` review carries the invented disclosure-summary line. P2: `toString`, `constructor`, `__proto__`, `hasOwnProperty`, `valueOf`, `isPrototypeOf` → `blocked`, no throw. P3: `presentCredential` with origin `undefined` / `null` → `high`, 2 warnings, rendered "from (no origin)"; with `""` → `low`, 0 warnings, rendered "from  on preview"; `"   "` the same (F1). P4: `connect` shares only "that a wallet is connected, and the network it connected to". P5: every review carries the browser-observed sample-data line.
- **X1 — real unpacked load (GROK-58 probe, re-run):** headless Chrome 156.0.8078.47, `--enable-unsafe-extension-debugging`, CDP `Extensions.loadUnpacked` on `apps/moonshroud/extension/` **in the repo itself** (not a copy; `git status` clean afterwards), `popup.html` opened in a tab: 7 sample buttons; approve on sample 0 → "approved — forwarded to the simulated wallet stub"; reject on sample 1 → "rejected — not forwarded"; mediation log shows both entries; vault Create → "Vault created and unlocked in this popup's memory only"; `typeof window.midnight` → `undefined`; 0 exceptions, 0 console errors, 0 failed loads. In GROK-58 the same load rendered no samples, no log and a dead vault.
- **D1 — deliberate drift:** appended one comment line to `extension/src/review.mjs` and ran `node --test tests/extension.test.mjs` → 4 pass, **1 fail** (`extension/src/review.mjs drifted from src/review.mjs — run scripts/sync-extension-src.mjs`); reverted with `git checkout` → 5/5 pass. Then added an unlisted `extension/src/zz-extra.mjs` → still 5/5 pass (F3); removed it. Nothing committed.
- **M6 — mutating decider (GROK-58 probe, re-run):** the decider rewrote the caller's live request to `submitTransaction` / `mainnet` / another origin and rewrote its own copy's method to `makeTransfer`, awaited, then approved → outcome `forwarded`; the wallet stub recorded exactly `connect` / `https://a.example` / `preview`. PASS.
- **M3 / M7 (re-run):** a throwing decider → rethrows, log entry `decision: "error"`, `forwarded: false`; a throwing wallet → rethrows, log entry `approve`, `forwarded: true`, `error: "wallet boom"`. `log.push` and `log[0].decision = …` both throw `TypeError`; the mediator's own log is unchanged.
- **M8 (new):** a request whose `params` holds a function → `structuredClone` throws `DataCloneError` before review; log length 0 (F2). Code-read: a non-object or method-less request also throws in `reviewRequest` before any entry is recorded (`src/mediate.mjs:67-68`, `src/review.mjs:256-257`).
- **M9 (new):** `toString` through the mediator → logged `blocked`, not forwarded.
- **M10 / M11 (new):** a rejecting decider that sets `review.risk = "low"`, empties `review.warnings` and renames `review.method` → the caller's returned review shows `hintUsage` / `low` / 0 warnings while the log keeps `connect` / `medium` (F4). A wallet that mutates the object it receives changes neither the returned review nor the log (harmless today; it is the snapshot itself, not a copy — F4).

## 4. Tests

- `apps/moonshroud`: `npm test` → **75/75 pass** (Node 24.22.1; includes the slice-11 to slice-15 tests).
- `tests/mediate.test.mjs:133-158` covers M6, M3 and M7; `tests/extension.test.mjs:59-75` covers self-containment and byte identity for a fixed list of five files. No test covers an empty-origin presentation, a request that fails before review, or a decider mutating the review (F5).
- No CI workflow runs `apps/moonshroud` tests, so these counts are local only.

## 5. Findings

| # | Severity | Where | Finding |
|---|---|---|---|
| F1 | Low | `apps/moonshroud/src/review.mjs` — RESOLVED 2026-11-30 by CLAUDE-SHROUD-16 (blank / non-string origin normalised to absent via `normalizeOrigin` in `base()` and both checks; `""` now reviews high for a presentation); originally `:228-230, 265-267, 281` | The no-origin checks use `req.origin == null`, so a `presentCredential` with origin `""` or whitespace reviews **low** with no warning and renders "from  on preview" (P3). The claim "a presentation with no origin is reject-worthy" holds only for `null` / `undefined`. Fails toward approval-looking risk in the simulator; the default action is still reject. |
| F2 | Low | `apps/moonshroud/src/mediate.mjs` — RESOLVED 2026-11-30 by CLAUDE-SHROUD-16 (snapshot + review wrapped in a try that records a frozen `decision: "error"` entry before rethrowing, so the README's "every request" wording now holds); originally `:67-68`; `README.md:121-122, 257-259` | `structuredClone(req)` and `reviewRequest()` run before any log entry exists, so an uncloneable, non-object or method-less request throws with no log entry (M8). The board's narrower claim (throwing decider or wallet logs) holds; the README's "the log records every request, including failed ones" overclaims. |
| F3 | Low | `apps/moonshroud/tests/extension.test.mjs` — RESOLVED 2026-11-30 by CLAUDE-SHROUD-16 (bundled set derived with `readdir` and asserted equal to the popup's transitive import closure; every bundled file byte-compared); originally `:70` | The byte-identity check iterates a hard-coded list of five names (`readdir` is imported but unused), so a newly bundled module, or a stale extra file under `extension/src/`, is not drift-checked until the list is edited (D1). |
| F4 | Low | `apps/moonshroud/src/mediate.mjs` — RESOLVED 2026-11-30 by CLAUDE-SHROUD-16 (the decider receives `structuredClone(review)` and the wallet `structuredClone(reviewed)` — each works on a copy, as the README says); originally `:63-66, 85, 101`; `README.md:253-256` | The decider receives the same review object that `request()` returns, so a decider can rewrite the risk, warnings and method the caller sees (the log is unaffected, M10). The wallet receives the reviewed snapshot itself, not a copy (M11), while comment and README say the decider and the wallet "each work on copies". Harmless in the simulator; a real mediator's returned review should not be writable by the decider. |
| F5 | Low | `apps/moonshroud/tests/review.test.mjs`, `tests/mediate.test.mjs` — RESOLVED 2026-11-30 by CLAUDE-SHROUD-16 (tests added for the blank-origin presentation, the pre-review failure log entry, the mutating decider and the mutating wallet) | No test covers the empty-origin presentation (F1), a pre-review failure (F2) or a decider mutating the review (F4), so all three pass the suite. |

5 findings: 0 High, 0 Medium, 5 Low.

**Resolution (2026-11-30):** F1, F2, F3, F4 and F5 are **RESOLVED** by CLAUDE-SHROUD-16 (slice 16), which applied fix-list items 1–5 as written. The same pre-review log fix also resolves GROK-59's F6 in `moonshroud-vault-qa.md`, marked there.

## 6. Fix list (proposals only, not applied)

1. **File:** `apps/moonshroud/src/review.mjs:228, 265, 281`: treat a non-string or blank origin as absent (`const origin = typeof req.origin === "string" && req.origin.trim() ? req.origin : null;` in `base()` and in both checks), so `""` reviews as no origin and high for a presentation. (F1)
2. **File:** `apps/moonshroud/src/mediate.mjs:67-68`: wrap the snapshot and review in a `try` that records a frozen `{ method: String(req?.method ?? "(none)"), decision: "error", forwarded: false, error }` entry before rethrowing — or narrow `README.md:121-122, 257-259` to "every request that reaches review". (F2)
3. **File:** `apps/moonshroud/tests/extension.test.mjs:70`: build the list with `readdir(new URL("src/", extRoot))` and assert the set equals the set of `src/` files the popup imports (directly or transitively), so a new or stale bundled file fails the test. (F3)
4. **File:** `apps/moonshroud/src/mediate.mjs:85, 101`: pass the decider `structuredClone(review)` (or a frozen review) and the wallet `structuredClone(reviewed)`, matching the README's "each work on copies". (F4)
5. **File:** `apps/moonshroud/tests/review.test.mjs`, `tests/mediate.test.mjs`: add cases for an empty-origin presentation (expect high), an uncloneable request (expect a log entry or the documented narrower claim) and a decider that mutates the review (expect the returned review unchanged). (F5)

Owners: all five items sit in `apps/moonshroud/` (Muse's lane; this sweep is proposal-only, so a follow-up slice is needed).

## NOT verified

- **Wallet, proof server, testnet:** I ran no wallet, proof generation, proof server (`:6301`), indexer or Preview / Preprod (testnet) deployment. The app has none and this sweep added none.
- **Real connector behaviour and real mediation:** none exists; no real Midnight wallet extension or real site was used. The 4.1.0 comparison is against the published type surface (`api.d.ts`), not a running connector.
- **Browser render:** headless Chrome 156 on Linux only; the popup was opened as a tab from a real unpacked load, not as a toolbar popup; no headed click-through, no Edge, Firefox, Safari or Android, no visual layout check.
- **Slices 11–15:** storage, vault browser fixes, backup / restore and the popup backup are GROK-62 / GROK-63 scope and were not swept.
- **Security audit:** this is not a security audit of the mediator, the vault or the extension; F4 is a code-read plus a Node probe.
- **CI app job:** no workflow runs `apps/moonshroud` tests, so the app counts are local only.

---

Tip the builder — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000)

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
