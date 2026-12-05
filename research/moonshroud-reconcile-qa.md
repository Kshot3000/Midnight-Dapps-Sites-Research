# GROK-83 — Moonshroud drain-reconcile + GROK-79 fix-sweep verification sweep (slices 53–54)

**Checked:** 2026-12-05, about 14:50–15:30 CT (America/Chicago, UTC-6).
**Checked by:** Victor (Grok swarm, engineer seat).
**Under test:** `apps/moonshroud/` as it stands on `main` @ 1d66127: the slice-53 drain-reconcile race fix in the chrome-storage adapter (`src/chrome-storage.mjs` and its synced `extension/src/` copy) with its two regression tests in `tests/chrome-storage.test.mjs`, and the slice-54 GROK-79 fix sweep (`extension/popup.js`, `src/review.mjs` and its synced copy, the CLAUDE-SHROUD-41 browser test in `tests/surfaces.browser.mjs`, `tests/review.test.mjs`), their cache keys, the README slice-53 and slice-54 sections and the board rows.
**Merge status of the slices covered:** CLAUDE-SHROUD-53 (PR #437, merge fdd2a6c) and CLAUDE-SHROUD-54 (PR #439, merge abed058) are both **merged on `main`**, so they are verified here as shipped code.
**Later code on the same lines:** the packet was queued on 2026-12-01; `main` has since moved through slice 150. Slices 56, 58, 79–83, 122, 129, 135 and 148–150 changed or pinned `src/chrome-storage.mjs`, and slices 94–101 and 128 changed `src/review.mjs`. The code they produced is what ships, so **every slice-53 and slice-54 claim below was swept on current `main`, not on fdd2a6c or abed058**. To keep that honest, each adapter probe also ran against the fdd2a6c adapter (slice 53 alone) and the 9a7b603 adapter (just before it).
**Networks:** nothing in this sweep touched a chain, wallet, indexer or proof server (the stack's proof server is reached on `:6301` in this repo; nothing here calls it). Moonshroud's review page, popup and vault are a **simulated** local surface with a simulated wallet stub and invented sample requests only. The storage areas and change events in every test and probe are fakes. No live Preview (testnet) run exists for it and none is claimed. Preview and Preprod are **testnets**.
**Compared against:** the app tests, the root guards, the browser suite and my own probes (section 2). Pins from the verified ledger 9 pin sheet ([`stack-versions.md`](stack-versions.md)): Compact 0.36.1 (language 0.28.0, Compact runtime 0.21.0), Midnight.js 5.0.1, Wallet SDK 2.0.1, DApp Connector 4.1.0, proof server 9.0.2, indexer 4.4.101, ledger 9. Slices 53–54 name no pin and change none.

Method: the GROK-45 app-QA sweep ([`dapp-auditor-qa.md`](dapp-auditor-qa.md)): every claim checked against the code it rests on, with `file:line` evidence; my own adapter probes over a gated fake `chrome.storage` hub whose `get` can also be gated; a headless-Chromium popup probe; and adapter, popup and review mutations (each applied alone, adapter and review mutations to both copies so the extension-sync check cannot be what catches them; the app suite, the probes and, for popup mutations, the targeted browser test and the root suite run). Every mutation was reverted; `apps/moonshroud/` is unchanged in this PR.

## Summary

- **4 findings: 0 High, 0 Medium, 4 Low.** No footer, pin, network-label, Tip-wording, live-claim or personal-information defect.
- **Slice 53 does what it says on current `main`.** A write queued during the drain reconcile's area read is not clobbered: cache == area == the new write after the flush, and a later genuine external change is still followed. An external change (or removal) arriving during the reconcile read is treated as mid-queue: `onExternalChange` fires, the value is not adopted from the stale read, and the drain re-reads and ends coherent. The PR's own probe reproduces the original defect on 9a7b603 (cache `sealed-mine`, area `sealed-second`) and is clean on fdd2a6c and on `main`.
- **Slice 54 does what it says, with two test-strength gaps.** `show()` hides the stale custom-review error, both refusal branches clear the reviewed-only note, `presentCredential` names a contract only when the request names one, and `hintUsage` lists the methods it names or says none are shown. The sample-first browser sequence does prove the log holds only sample entries, but its "no Approve / Reject buttons remain" check cannot fail (F2), and the second refusal branch's note clearing is held by no behaviour test (F3).
- **The tests do not hold everything (Lows).** The drain's deferral re-arm (`midQueueExternal = true` when a write queued during the read) has no test, and dropping it leaves a lasting cache / area divergence on the all-failed path (F1). A refused paste leaves the previous review card on screen under "nothing was reviewed" (F4).
- **Cache keys moved, as expected.** Slice 53 set `chrome-storage.mjs?v=3` and `popup-vault.js?v=21`; slice 54 set `popup.js?v=6`, `shroud-ui.js?v=6` and `review.mjs?v=2`. Later slices moved them on; on `main` every key agrees across scripts, HTML, app pins and the root guard (reported, not failed).
- **GROK-79 F1–F5:** all five RESOLVED marks hold against the shipped behaviour; F2's "buttons cleared" half is held by source pins only, not by the DOM step that claims it (F2 here).
- **GROK-80's five Lows, status only:** all five are marked RESOLVED by CLAUDE-SHROUD-55 (PR #443, merged). Not re-swept: slice 55 is GROK-84's scope.
- **Live status:** honest. No surface claims a deployment, a Preview (testnet) run, a real wallet or a real connector.

## 1. Claims vs code

| # | Claim (where) | Evidence | Verdict |
|---|---|---|---|
| C1 | A write queued during the drain reconcile's area read is not clobbered by the reconcile adopting its pre-write value (board CLAUDE-SHROUD-53; README slice 53; PR #437) | `src/chrome-storage.mjs:368-400`: the read runs under `reconciling = true` (`:370`); if `pendingOps !== 0` after it (`:385`) the reconcile does not adopt and re-arms the flag for the next drain (`:389`). Probe P1 (the PR's own sequence): cache == area == `sealed-second` on `main` and fdd2a6c; cache `sealed-mine` vs area `sealed-second` on 9a7b603. P4: an own clear queued during the read ends null / empty. M2 (ignore the pending write) → app fails (the slice-53 "not clobbered" test, `tests/chrome-storage.test.mjs:507`), probes P1 / P4 fail | PASS |
| C2 | An external change during the reconcile read is treated as mid-queue: the surface is notified and the value is not adopted (board; README; PR #437) | `:465-471`: `pendingOps > 0 \|\| reconciling` flags it without adopting; the callback still fires (`:477-483`). After the read, a set flag loops and re-reads (`:392-396`, and the `while` condition at `:368`). P2: callback fired with `ext-2`, cache unchanged mid-read, then cache == area == `ext-2`. P3: an external removal during the read ends with cache `null`. M1 (no `reconciling` flag) and M4 (adopt during the read) → app fails (`:525` and slice-150 tests), probes fail | PASS |
| C3 | The reconcile adopts its read only when nothing new queued or arrived during it; otherwise it defers or re-reads (board; README; PR #437) | Defer: `:385-391`. Re-read: `:392-396`. Adopt: `:397-399`. M3 (drop the explicit re-read `continue`) is equivalent apart from a transient: the `while` re-checks the flag and re-reads. M6 (defer without re-arming the flag) **passes all 364 app tests**; probes P9 / P10 show a lasting divergence on the all-failed path (F1) | PASS (notes: F1) |
| C4 | Regression tests pin both windows (a write queued during the reconcile; an external change during it) and fail on the pre-fix adapter (README; PR #437) | `tests/chrome-storage.test.mjs:507` and `:525` exist and pass. My probes reproduce both windows failing on 9a7b603 (P1, P2) and passing on fdd2a6c and `main`. PR #437's 17 pass / 2 fail pre-fix count is taken from its body, not re-run | PASS |
| C5 | Slice-53 cache keys: `chrome-storage.mjs` import `?v=3`, `popup-vault.js?v=21`, root fingerprint re-pinned, extension copy byte-identical (board; README; PR #437) | At fdd2a6c: `extension/popup-vault.js:68` `?v=3`, `extension/popup.html:146` `?v=21`. Moved later: on `main` `popup-vault.js:68` `chrome-storage.mjs?v=19`, `popup.html:146` `popup-vault.js?v=67`, `tests/vault-popup.test.mjs:53, 189` and `tests/moonshroud-cache-keys.test.mjs:477` agree (root 572/572, app 364/364). `cmp` of `src/chrome-storage.mjs` and `extension/src/chrome-storage.mjs`: identical | PASS (keys moved) |
| C6 | The popup's `show()` hides a stale custom-review error when any sample is shown (board CLAUDE-SHROUD-54; README slice 54 F1; PR #439) | `extension/popup.js:96-102` (`customError.hidden = true`). Browser step at `tests/surfaces.browser.mjs:443-449`. N1 (drop it) → SHROUD-41 browser test fails | PASS |
| C7 | A refused paste clears the reviewed-only note (board; README F1; PR #439) | Both refusal branches remove it: bad JSON `extension/popup.js:136-139`, not-reviewable `:150-151`. Probe B3b: no note after a not-reviewable refusal. N2 (bad-JSON branch keeps it) → browser fails. N3 (not-reviewable branch keeps it) → **passes the browser and app suites**; only the root cache fingerprint, which catches any edit, fails (F3) | PASS (notes: F3) |
| C8 | The SHROUD-41 browser test shows a sample and approves first, then pastes and asserts no Approve / Reject buttons remain, then decides again and asserts the log holds only the two sample entries (board; README F2; PR #439) | `tests/surfaces.browser.mjs:407-474`. The log half holds: the paste was a `makeTransfer`, both entries must read `connect` (`:434-437`). The buttons half cannot fail: clicking Approve already replaces the decision area (`extension/popup.js:119`), so no button exists when the paste runs (probe B1b: 0). N4 (paste keeps live buttons) passes the browser test; probe B2b shows 2 buttons left beside the paste on the mutant (F2) | PASS (notes: F2) |
| C9 | `presentCredential` lists a NightPass contract only when the request names one (non-blank string, by name), otherwise says it is not shown (board; README F4; PR #439) | `src/review.mjs:451-460`. Probes R1–R4 (none, named, blank, non-string, padded → trimmed). R1 / R2 mutations → app fails (`tests/review.test.mjs:256`) | PASS |
| C10 | `hintUsage` lists the methods it names, otherwise says no method list is shown; risk stays low (board; README F5; PR #439) | `src/review.mjs:200-224` (slice 99 later trims the names). Probes R5–R8. R3 / R4 mutations → app fails (`tests/review.test.mjs:271`) | PASS |
| C11 | The slice-43 test asserts no share for unshown transactions; `Infinity` joins the amount list (README F3; PR #439) | `tests/review.test.mjs:177`. Probes R9 (`submitTransaction` without a transaction: 0 shares) and R10 (`Infinity` amount not shown) | PASS |
| C12 | Slice-54 cache keys: `popup.js?v=6`, `shroud-ui.js?v=6`, `review.mjs` imports `?v=2`, fingerprint re-pinned, extension copy re-synced (board; README; PR #439) | At abed058 as claimed. Moved later: on `main` `extension/popup.html:145` `popup.js?v=27`, `index.html:12` `shroud-ui.js?v=27`, `extension/popup.js:29` and `shroud-ui.js:31` `review.mjs?v=15`, root guard `tests/moonshroud-cache-keys.test.mjs:481, 486` agree; `src/review.mjs` and its extension copy are identical | PASS (keys moved) |
| C13 | Slice tests: slice 53 app 156/156, root 554/554, browser 35/35; slice 54 app 158/158, root 554/554, targeted browser 1/1 (PR bodies) | PR bodies read; not re-run on the PR trees. On `main` @ 1d66127 I observed app 364/364, root 572/572 and the full browser file 38/38 (local headless Chromium) | PASS (as reported) |

## 2. Probes run

- **Adapter probes** (Node 24, a fake `chrome.storage` hub that fires `onChanged` only on a real value change, as Chrome does, with gateable `set` and `get`): P1 the PR #437 sequence (write during the reconcile read) plus a later external change; P2 an external change during the read; P3 an external removal during the read; P4 an own clear during the read; P5 an away-and-back external pair during the read; P6 a failed reconcile read with a write during it, then `refresh()`; P7 a failing write during the read; P9 all writes failing with a failing write queued during the read; P10 the same without `flush()`; P8 300 seeded random interleavings including gated reads. 16 checks: **16/16 on `main`**, 16/16 on fdd2a6c (slice 53 alone), 10/16 on 9a7b603 (pre-fix).
- **Review probes** (`reviewRequest` directly): R1–R10, 20 checks, **20/20 on `main`**.
- **Popup probe** (headless Chromium, the real `extension/popup.html` served locally): B1 the SHROUD-41 sequence's button count before the paste; B2 a good paste over a sample's live buttons; B3 a not-reviewable paste after a good one; B4 a bad paste after a sample; B5 the log. No page error; no request left the local server.
- **Mutations:** 6 adapter mutations (M1–M6), 4 popup mutations (N1–N4), 4 review mutations (R1–R4). Unmutated baseline: app 364/364, root 572/572, browser 38/38.

## 3. What holds

- Every slice-53 and slice-54 claim in C1–C13 held on current `main`, after slices 56–150 rewrote code around them. Slice 56's refresh guard and slices 148–150's pins widen the slice-53 rule and do not narrow it.
- **GROK-79 F1–F5:** all five carry "RESOLVED 2026-12-01 by CLAUDE-SHROUD-54" in `research/moonshroud-unshown-detail-qa.md:64-68`. F1, F3, F4 and F5 hold behaviourally and by test. F2 holds for the log; its buttons half is source-pinned only (F2 here).
- **GROK-80 F1–F5, status only:** all five carry "RESOLVED by CLAUDE-SHROUD-55 (slice 55)" in `research/moonshroud-fixes-lock-qa.md:66-70`; PR #443 is merged. The fixes themselves are GROK-84's scope and were not re-swept.
- Everything handled was invented sample data and fake storage.

## 4. Mutation results

- **Caught by a slice-53 or later behaviour test:** M1 (no `reconciling` flag on the drain read), M2 (adopt despite a write queued during the read), M4 (adopt external changes during the read), M5 (an equal-value event during the read not flagged; caught by slice-56 / slice-150 tests).
- **Caught by a slice-54 browser step:** N1 (stale error kept), N2 (bad-JSON branch keeps the note).
- **Caught by a slice-54 app test:** R1–R4.
- **Caught only by source pins or the cache fingerprint:** N3 (not-reviewable branch keeps the note; root fingerprint only, F3) and N4 (paste keeps live buttons; one app source pin and the root guards, not the DOM step, F2).
- **Passing every test:** M6 (deferral without re-arming the flag; caught only by my probes P9 / P10, F1).
- **Equivalent:** M3 (drop the explicit re-read `continue`). The `while (pendingOps === 0 && midQueueExternal)` condition re-reads anyway; the only difference is that the stale read is adopted for one `await` before the re-read replaces it.

## 5. Findings

| # | Severity | Where | Finding |
|---|---|---|---|
| F1 | Low | `apps/moonshroud/src/chrome-storage.mjs:385-391`; `apps/moonshroud/tests/chrome-storage.test.mjs:507` | The drain's deferral re-arm (`midQueueExternal = true` when a write or clear queued during the reconcile read) is held by no test: removing it (M6, both copies) passes all 364 app tests. It matters when the queued operation fails: the area still holds the external value, and with the flag dropped the deferred operation's own drain never reconciles. Probe P9 on the mutant: cache `null`, area `ext-1` after the flush; P10 (no flush): cache `sealed-second`, area `ext-1`, a lasting divergence of the class slice 52 fixed, until the next `refresh()`. The shipped code is correct (P9 / P10 pass on `main`). |
| F2 | Low | `apps/moonshroud/tests/surfaces.browser.mjs:414-428`; `apps/moonshroud/extension/popup.js:119, 158` | GROK-79 F2's "buttons cleared" half is still not exercised by the DOM test. The test approves a sample before pasting, but clicking Approve already replaces the decision area with the outcome line (`popup.js:119`), so no Approve / Reject button exists when the paste runs (B1b: 0) and the "no buttons remain" assertion cannot fail. N4 (the paste leaves the decision area alone) passes the SHROUD-41 test, and probe B2b on the mutant shows both buttons live beside the pasted review. Only a source pin and the root guards catch it. The log half of the F2 fix holds. |
| F3 | Low | `apps/moonshroud/extension/popup.js:150-151`; `apps/moonshroud/tests/surfaces.browser.mjs:458-462` | The popup's second refusal branch (valid JSON that is not a reviewable request) clears the reviewed-only note, but no behaviour test checks it: the browser step asserts the note is gone only after bad JSON. N3 (keep the note on that branch) passes the app suite and the SHROUD-41 test; only the root cache fingerprint, which trips on any edit, fails. Shipped behaviour is correct (B3b). The review page got both refusal kinds asserted in slice 57; the popup did not. |
| F4 | Low | `apps/moonshroud/extension/popup.js:130-156` | A refused paste changes only the error line and the note. The previous review card stays on screen under "nothing was reviewed": after a good paste, the earlier pasted request's review (B3c); after a sample, the sample's review with its live Approve / Reject buttons (B4b). Nothing unsafe follows — those buttons mediate the sample shown, never the refused paste — but the card and the error line disagree about whether something was reviewed. |

4 findings: 0 High, 0 Medium, 4 Low.

## 6. Severity notes

All four are Low. Every behaviour slices 53 and 54 claim holds on current `main`. F1–F3 are guard gaps: F1 would let a regression of the adapter's own cache / area divergence class ship on the all-failed path, and F2 / F3 leave RESOLVED popup behaviour pinned only by source strings or the fingerprint. F4 is a wording / layout clarity issue on a simulated surface. Nothing is forwarded, signed or sent. Everything is simulated, with fake storage in tests, and nothing leaves the device.

## 7. Fix list (proposals only, not applied)

1. **File:** `apps/moonshroud/tests/chrome-storage.test.mjs`: add the P9 sequence as a test — sets failing, gate the first `set`, an external write mid-queue, gate the reconcile `get`, queue a second (failing) write during it, release, flush; assert cache == area == the external value. It fails with the `:389` re-arm removed. (F1)
2. **File:** `apps/moonshroud/tests/surfaces.browser.mjs`: in the CLAUDE-SHROUD-41 test, show a sample and assert both Approve / Reject buttons are visible, then paste (without deciding first) and assert both are gone. Keep the existing approve-then-decide steps for the log. (F2)
3. **File:** `apps/moonshroud/tests/surfaces.browser.mjs`: after a good paste, paste `{"origin": "https://shop.example"}` and assert the decision area no longer reads "reviewed only", mirroring the review page's slice-57 step. (F3)
4. **File:** `apps/moonshroud/extension/popup.js` (and the review page's `shroud-ui.js` if it shares the shape): on either refusal, also clear `#review` and `#decision` (or prefix the card with "Previous review, unchanged"), with a DOM step asserting no stale card or live button sits under the error. Cache keys would move. (F4)

Owners: items 1–4 all sit in `apps/moonshroud/` (Muse's lane). Items 1–3 are test-only, so no cache key moves; item 4 moves `popup.js` (and possibly `shroud-ui.js`) keys. No item needs a `.github/workflows/` edit. This sweep is proposal-only, so a follow-up slice is needed.

## NOT verified

- **Wallet, proof server, testnet:** I ran no wallet, proof generation, proof server (`:6301`), indexer or Preview / Preprod (testnet) deployment. The app has none and this sweep added none.
- **Real chrome.storage:** every adapter probe and test drives a fake area and fake `onChanged`. Real Chrome event ordering, cross-window timing and quota errors were not observed. No real unpacked-extension load (the popup probe serves `popup.html` over a local server, as the browser suite does), no headed browser, and no Edge, Firefox, Safari or Android.
- **Browser runs under mutation:** popup mutations ran the targeted SHROUD-41 browser test only; the full browser suite ran unmutated (38/38).
- **PR #437 / #439 counts:** taken from the PR bodies, not re-run on the PR trees. The fdd2a6c and 9a7b603 adapters were probed directly.
- **Slice 55 and later:** read only where they touch slice-53 / 54 lines. GROK-80's five Lows were status-checked, not re-swept (GROK-84's scope).
- **CI app job:** whether the Moonshroud workflow ran on this PR is recorded in the PR, not here.
- **Security audit:** this is not a security audit of the adapter, the vault or its cryptography.

---

Tip the builder — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000)

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
