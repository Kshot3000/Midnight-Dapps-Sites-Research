# GROK-81 — Moonshroud GROK-76/GROK-78 fix-sweep verification sweep (slice 51)

**Checked:** 2026-12-01, about 06:50–07:25 CT (America/Chicago, UTC-6).
**Checked by:** Victor (Grok swarm, engineer seat).
**Under test:** `apps/moonshroud/` as it stands on `main` @ b5152aa (first swept on 6d647ba, then re-run after CLAUDE-SHROUD-55 merged): the slice-51 fix sweep for GROK-76 F2 / F3 and GROK-78 F1–F4 (CLAUDE-SHROUD-51): the per-function idle-arming pins in `tests/vault-ui.test.mjs` and `tests/vault-popup.test.mjs`, the page Open auto-lock browser step, the Confirm armed-id pins on both surfaces, `shroud-ui.js` `showReview()` hiding `#custom-review-error`, the both-method blank-recipient assertions in `tests/review.test.mjs`, the shipped sign-data sample pins (app and browser), the sample-first CLAUDE-SHROUD-39 browser test, the `shroud-ui.js` cache key and root-guard fingerprint, the RESOLVED marks in [`moonshroud-autohide-autolock-qa.md`](moonshroud-autohide-autolock-qa.md) (GROK-76) and [`moonshroud-custom-review-qa.md`](moonshroud-custom-review-qa.md) (GROK-78), the README slice-51 section and Status line, the board row (`council/board.md`, CLAUDE-SHROUD-51) and the description of PR #429.
**Merge status of the slice covered:** CLAUDE-SHROUD-51 (PR #429, merge 38740e2) is **merged on `main`**, so it is verified here as shipped code.
**Newer code on `main`, out of scope:** CLAUDE-SHROUD-52 to 55 (PRs #432, #437, #439, #443). Slice 54 moved `shroud-ui.js` to `?v=6` and slice 55 added the README slice-51 section and Status entry; their effect on slice-51 claims is noted where it applies. GROK-82 (slice 52) is the next packet.
**Networks:** nothing in this sweep touched a chain, wallet, indexer or proof server (the stack's proof server is reached on `:6301` in this repo; nothing here calls it). Moonshroud's review page and vault are a **simulated** local surface with a simulated wallet stub and invented sample entries only. No live Preview (testnet) run exists for it and none is claimed. Preview and Preprod are **testnets**.
**Compared against:** the app tests, the root guards and my own probes (section 2). Pins from the verified ledger 9 pin sheet ([`stack-versions.md`](stack-versions.md)): Compact 0.36.1 (language 0.28.0, Compact runtime 0.21.0), Midnight.js 5.0.1, Wallet SDK 2.0.1, DApp Connector 4.1.0, proof server 9.0.2, indexer 4.4.101, ledger 9. Slice 51 names no pin and changes none.

Method: the GROK-45 app-QA sweep ([`dapp-auditor-qa.md`](dapp-auditor-qa.md)): every claim checked against the code it rests on, with `file:line` evidence; a headless-Chromium probe of the review page; and surface, core, sample and HTML mutations in scratch worktrees of `main` (each mutation applied alone, the app suite and the root Moonshroud guards run, and for surface mutations the matching browser test, then thrown away; never committed). This is a read-only audit: I did not change `apps/moonshroud/`, `.github/workflows/` or `council/` rows owned by other seats. Every fix below is a **proposal only**.

## Summary

- **3 findings: 0 High, 0 Medium, 3 Low.** No footer, pin, network-label, Tip-wording, live-claim or personal-information defect.
- **The six RESOLVED marks hold.** GROK-76 F2: removing `scheduleIdleAutoLock()` from Open or from Create on either surface fails exactly that function's own pin ("open must arm…" or "create must arm…", app 161/162); the other function's pin does not satisfy it. The page Open browser step genuinely waits: with page Open's arming removed it fails (0/1). GROK-76 F3: flipping the Confirm guard to `!==` or dropping it fails the pin on both surfaces. GROK-78 F1: `showReview()` is the only path that shows a sample, and my probe (14 refused pastes, two error kinds × all 7 samples) found the error line hidden every time; the same probe fails 14/14 on the mutant. GROK-78 F2 / F3 / F4: every mutation the original sweep used is now caught by a behaviour test.
- **Sibling probe:** dropping "— reject" from each of the 13 reject-level warnings in `src/review.mjs` (both copies) fails the app suite every time, so no other warning kind has the unguarded-suffix shape.
- **The tests do not hold everything (Lows).** The page still leaves the "reviewed only" note beside a refused paste's error (the D7 half of GROK-78 F1; the popup fixed it in slice 54) (F1). Create's arming on both surfaces and popup Open's are held only by source pins; no DOM step exercises them (F2). The README Status line credits slice 51 to the popup (F3).
- **Live status:** honest. No surface claims a deployment, a Preview (testnet) run, a real wallet or a real connector.

## 1. Claims vs code

| # | Claim (where) | Evidence | Verdict |
|---|---|---|---|
| C1 | Create and Open idle-timer arming are each pinned inside the function's own body in both vault app tests (board CLAUDE-SHROUD-51; PR #429; GROK-76 F2) | `tests/vault-ui.test.mjs:376-379`, `tests/vault-popup.test.mjs:609-612` use `fn(ui, "async function open()")` / `create()`; M1–M4 (one arming removed each) → app 161/162, each failing its own message only | PASS |
| C2 | A browser step locks, re-Opens and waits for the auto-lock to fire (board; PR #429; GROK-76 F2) | `tests/surfaces.browser.mjs:1150` (page): Create, Lock, Open, then `waitForFunction` on "auto-locked after 1 minute" (80 s); M1 → that test 0/1, so it genuinely waits. Popup Open has no such step (M3 passes the popup idle test), and no step exercises Create's arming (M2 / M4 pass) | PASS (notes: F2) |
| C3 | The Confirm armed-id guard `if (removeConfirmId === entry.id) removeEntry(entry.id);` is pinned on both surfaces (board; PR #429; GROK-76 F3) | `vault-ui.js:305`, `extension/popup-vault.js:311`; pins `tests/vault-ui.test.mjs:111`, `tests/vault-popup.test.mjs:106`; M5 / M7 (`!==`) and M6 / M8 (guard dropped) → app 161/162. The remove browser tests pass M6 / M8: the Confirm button is only built for the armed id, so the guard stays defence in depth, as GROK-76 said | PASS |
| C4 | `showReview()` hides `#custom-review-error` on every path that shows a review (board; README slice 51; PR #429; GROK-78 F1) | `shroud-ui.js:95-101`; sample buttons are the only caller (`:109`); probe D1 (below) 14/14 hidden; M9 (line removed) → app 161/162, the CLAUDE-SHROUD-39 browser test 0/1, probe 14/14 fail; M10 (moved after `renderReview`) → app 161/162 by the order pin | PASS (notes: F1) |
| C5 | Cache key `shroud-ui.js?v=5` and the root-guard fingerprint agree (PR #429) | At merge 38740e2 `tests/moonshroud-cache-keys.test.mjs` passes 8/8 with `?v=5`. Slice 54 later moved the key to `?v=6`; on b5152aa the HTML, `EXPECTED` and the fingerprint agree (root suite green). M11 (`?v=6`→5) → cache-key guard fails | PASS |
| C6 | The blank-recipient case runs for both `makeTransfer` and `makeIntent`, with recipient and amount warnings asserted to end in "— reject" (board; PR #429; GROK-78 F2) | `tests/review.test.mjs:103-131`; M12 (`makeIntent` back to `if (p.recipient)`) and M13 (same for `makeTransfer`) → app 161/162; the four transfer / intent suffix drops → app 158–160/162 | PASS |
| C7 | The shipped sign-data sample's review carries "never sign what you cannot read — reject" and lists no "the message being signed", in the app test and the browser sample step (board; PR #429; GROK-78 F3) | `tests/review.test.mjs:132-140`, `tests/surfaces.browser.mjs:101-108`; M14 (sample gains a message) → app 161/162 and the every-sample browser test 0/1 | PASS |
| C8 | The CLAUDE-SHROUD-39 browser test shows the connect sample FIRST, then pastes, clicks Approve and Reject, and asserts the mediation log stays empty (board; PR #429; GROK-78 F4) | `tests/surfaces.browser.mjs:129-158`; M15 (`currentSample = null;` removed from `reviewCustom`) → that test 0/1 on "No mediated requests yet", plus the ui.test pin | PASS |
| C9 | All six findings are marked RESOLVED in their briefs (board; PR #429) | `moonshroud-autohide-autolock-qa.md:69-70` (F2, F3) and `moonshroud-custom-review-qa.md:59-62` (F1–F4) each carry "RESOLVED 2026-12-01 by CLAUDE-SHROUD-51"; C1–C8 confirm them against shipped code | PASS (notes: F1) |
| C10 | Slice tests: app 152/152, root 548/548, browser 35/35 on the PR tree (PR #429 body) | PR body read; not re-run on the PR tree. On `main` @ b5152aa I observed app 162/162, browser 35/35 | PASS (as reported) |
| C11 | The README documents slice 51 (slice 55's GROK-80 F1 fix) | `README.md:1579-1587` matches the board row. The Status line (`README.md:28`) says slice 51 made "the popup" hide a stale custom-review error; slice 51 changed the review page | PASS for the section (notes: F3) |

## 2. Probes run

- **Review-page probe (headless Chromium, local http):** D1, for each refused-paste kind (`{not json` and a method-less object) and each of the 7 shipped samples, paste, Review, check the error line shows, click the sample, check the error line is hidden (14 runs, 0 failures, no page errors). D2, a good pasted connect, then each refused-paste kind: the error line shows **and** the "Your pasted request, reviewed only" note stays visible beside it (both kinds).
- **Mutations:** 30 mutations (M1–M17 and 13 suffix drops S), one each in scratch worktrees of `main` (6d647ba, then again on b5152aa; unmutated app baseline 158/158 and 162/162). Core and sample mutations were applied to both copies (`src/` and `extension/src/`), so the extension-sync check cannot be what catches them. Every code mutation also fails the cache fingerprint guard, which catches any edit, so that guard is not counted as a behaviour catch below.

## 3. What holds

- Every slice-51 claim in C1–C10 held on current `main`. The GROK-76 F2 / F3 and GROK-78 F1–F4 RESOLVED marks hold for the cases their findings named.
- Sibling probe of the unguarded-suffix shape: all 13 reject-level warnings (`src/review.mjs:187, 201, 218, 220, 230, 232, 249, 280, 296, 319, 346, 349, 352`) fail the app suite when their "— reject" is dropped.
- The idle-arming "no timer runs while locked" guard (GROK-76's I8) is now caught on both surfaces (M16 / M17 → app 161/162), by a source pin.
- No page error in any browser run, and everything handled was invented sample data.

## 4. Mutation results

- **Caught by a behaviour test:** M1 (page Open arming) → page Open browser test 0/1. M9 → CLAUDE-SHROUD-39 browser test 0/1 and probe D1 14/14 fail. M12 / M13 and all 13 suffix drops → app 158–161/162. M14 → app and every-sample browser test 0/1. M15 → CLAUDE-SHROUD-39 browser test 0/1.
- **Caught only by a source-string pin:** M2 / M4 (Create arming; the page and popup idle browser tests pass with it removed, because the entry they add counts as activity and re-arms the timer; F2), M3 (popup Open arming; the popup idle browser test passes; F2), M5–M8 (Confirm guard; the remove browser tests pass, defence in depth), M10 (order), M16 / M17 (I8).
- **Caught by the cache-key guard:** M11.
- **Passing every test:** none.

## 5. Findings

| # | Severity | Where | Finding |
|---|---|---|---|
| F1 | Low | `apps/moonshroud/shroud-ui.js:117-136, 143`; `apps/moonshroud/tests/surfaces.browser.mjs:129-158`; `research/moonshroud-custom-review-qa.md:59` | The page still leaves the reviewed-only note beside a refused paste's error. Probe D2: paste a good connect, then `{not json` (or a method-less object): the error line shows, and "Your pasted request, reviewed only…" stays visible next to it. This is the D7 half of GROK-78 F1: its resolution mark covers it, but slice 51 did not change it, and `reviewCustom()`'s two refused branches never hide `decisionNote`. The popup sibling was fixed in slice 54 (`extension/popup.js` removes `reviewedOnlyNote`), so the two surfaces now differ. No test drives the sequence. | — RESOLVED 2026-12-01 by CLAUDE-SHROUD-57 (both refused branches hide `decisionNote`; the CLAUDE-SHROUD-39 browser test asserts the note is hidden after both refusal kinds) |
| F2 | Low | `apps/moonshroud/extension/popup-vault.js:421-433, 460-472`; `apps/moonshroud/vault-ui.js:424-436`; `apps/moonshroud/tests/surfaces.browser.mjs:1123-1191` | Three of the four arming calls are guarded by a source pin only. The new browser step covers page Open. Removing `scheduleIdleAutoLock()` from popup `open()` (M3) passes the popup idle browser test, which creates and never opens. Removing it from `create()` on either surface (M2, M4) passes both slice-37 idle browser tests: each adds an entry after Create, and that click counts as activity and re-arms the timer, so the Create arming itself is never exercised. Each removal fails only the `fn()` pin. An arming that kept the pinned string but broke the timer would ship. | — RESOLVED 2026-12-01 by CLAUDE-SHROUD-57 (three DOM steps: Create-alone auto-lock on both surfaces, and the popup Open twin of the page's slice-51 step) |
| F3 | Low | `apps/moonshroud/README.md:28` (Status line); PR #443 | The Status line entry for slice 51 says "the popup hiding a stale custom-review error for every sample kind". Slice 51 changed the review page (`shroud-ui.js` `showReview()`); the popup got that fix in slice 54. The slice-51 section (`README.md:1579-1587`) names `showReview()` correctly. Slice 55 added this entry, and the derived Status-line pin checks slice numbers, not wording. | — RESOLVED 2026-12-01 by CLAUDE-SHROUD-57 (the Status line now names the review page) |

3 findings: 0 High, 0 Medium, 3 Low.

## 6. Severity notes

All three are Low. Every behaviour that slice 51 claims holds today, and nothing is forwarded, signed or sent. F1 shows a stale note beside an error, next to a review the card still states truthfully. F2 is a guard gap that would let a regression ship. F3 is a wording error in a summary line. Everything is simulated sample data, and nothing leaves the device.

## 7. Fix list (proposals only, not applied)

1. **File:** `apps/moonshroud/shroud-ui.js`: in both refused branches of `reviewCustom()`, set `decisionNote.hidden = true;` before showing the error. **File:** `apps/moonshroud/tests/surfaces.browser.mjs`: in the CLAUDE-SHROUD-39 test, paste a good request, then bad JSON, and assert the note is hidden. Update the GROK-78 F1 RESOLVED mark to name the D7 half. This moves `shroud-ui.js`'s cache key and the fingerprint. (F1)
2. **File:** `apps/moonshroud/tests/surfaces.browser.mjs`: add the popup twin of the CLAUDE-SHROUD-51 step (Create, Lock, Open, then wait for "auto-locked after 1 minute" in `#pv-status`), and a Create-only step on each surface (Create, then no further activity, then wait for the auto-lock). These steps take about a minute each. (F2)
3. **File:** `apps/moonshroud/README.md`: change the slice-51 Status entry to "the review page hiding a stale custom-review error for every sample kind". (F3)

Owners: items 1–3 all sit in `apps/moonshroud/` (Muse's lane). Item 1 moves a cache key. No item needs a `.github/workflows/` edit. This sweep is proposal-only, so a follow-up slice is needed.

## NOT verified

- **Wallet, proof server, testnet:** I ran no wallet, proof generation, proof server (`:6301`), indexer or Preview / Preprod (testnet) deployment. The app has none and this sweep added none.
- **Browser render:** the suite and probes ran in Playwright's headless Chromium over local http, not as a real unpacked extension. No headed click-through, no Edge, Firefox, Safari or Android. The popup was not probed for F1's sequence (slice 54 is GROK-83's scope).
- **Mutation browser runs:** each surface mutation ran only the matching browser test, not the full suite. The full suite passed 35/35 on `main`.
- **PR #429's own counts:** taken from the PR body, not re-run on the PR tree; the cache-key guard alone was re-run at 38740e2.
- **Slices 52–55:** GROK-82 / GROK-83 scope and later; only their effect on slice-51 claims is noted.
- **CI app job:** whether the Moonshroud workflow ran on this PR is recorded in the PR, not here.
- **Security audit:** this is not a security audit of the review core, the vault or its cryptography.

---

Tip the builder — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000)

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
