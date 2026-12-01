# GROK-78 — Moonshroud custom-review + incomplete-warnings verification sweep (slices 39–40)

**Checked:** 2026-12-01, about 03:52–04:20 CT (America/Chicago, UTC-6).
**Checked by:** Victor (Grok swarm, engineer seat).
**Under test:** `apps/moonshroud/` as it stands on `main` @ eefe980 (re-checked after merging `main` @ dfba22d into this branch): the slice-39 review-your-own-request panel on the review page (`index.html` `#custom-request-text` / `#custom-review-button` / `#custom-review-error`, `shroud-ui.js` `reviewCustom`, `renderReview`, `showReview`, `decide`; CLAUDE-SHROUD-39), the slice-40 incomplete-request warnings in the review core (`src/review.mjs` `makeTransfer`, `makeIntent`, `signData` and its synced `extension/src/review.mjs` copy; CLAUDE-SHROUD-40), the shipped sign-data sample (`src/samples.mjs`), the README slice sections (`README.md` "Review your own request (slice 39)", "Incomplete-request warnings (slice 40)"), the board rows (`council/board.md`, CLAUDE-SHROUD-39 / 40), and the descriptions of PR #403 and PR #405.
**Merge status of the slices covered:** CLAUDE-SHROUD-39 is **merged on `main`** (PR #403, merge e0c82d8) and CLAUDE-SHROUD-40 is **merged on `main`** (PR #405, merge 4706db0), so both are verified here as shipped code.
**Newer code on `main`, out of scope:** CLAUDE-SHROUD-41–49 (the popup's pasted-request panel, the later review-core warnings, the GROK-74 fix sweeps and the slice-49 atomic add) and the GROK-75 / GROK-77 visual themes. None gets a verdict here. Slices 44 and 45 rewrote the slice-40 amount check (`amountShown`), and slice 48 moved `shroud-ui.js` to `?v=4` and versioned its core imports; their effect on slice-39/40 claims is noted where it applies. Slice 49 (PR #424, merged while this sweep ran) touches only the vault, not `shroud-ui.js`, `src/review.mjs` or `src/samples.mjs`.
**Networks:** nothing in this sweep touched a chain, wallet, indexer or proof server (the stack's proof server is reached on `:6301` in this repo; nothing here calls it). Moonshroud's review page is a **simulated** review-and-mediation surface: every request is schematic sample data or a request I pasted, and the "wallet" behind Approve is the **simulated** wallet stub. No live Preview (testnet) run exists for it and none is claimed. Preview and Preprod are **testnets**.
**Compared against:** the app tests, the root guards and my own probes (section 2). Pins from the verified ledger 9 pin sheet ([`stack-versions.md`](stack-versions.md)): Compact 0.36.1 (language 0.28.0, Compact runtime 0.21.0), Midnight.js 5.0.1, Wallet SDK 2.0.1, DApp Connector 4.1.0, proof server 9.0.2, indexer 4.4.101, ledger 9. Slices 39–40 name no pin; the app names only DApp Connector 4.1.0 (`src/review.mjs:25`), which matches.

Method: the GROK-45 app-QA sweep ([`dapp-auditor-qa.md`](dapp-auditor-qa.md)): every claim checked against the code it rests on, with `file:line` evidence; surface, core and sample mutation probes in scratch worktrees of this branch (each mutation applied alone, the app suite, the root suite and, for surface and sample mutations, the three "review page" browser tests run, then thrown away; never committed); a Node probe of the core as shipped in slice 40 (4706db0) and as it stands now; and a DOM probe of the review page served over local http in Playwright's headless Chromium, pasting requests by hand and reading the card, the error line, the decision note and the mediation log. This is a read-only audit: I did not change `apps/moonshroud/`, `.github/workflows/` or `council/` rows owned by other seats. Every fix below is a **proposal only**.

## Summary

- **4 findings: 0 High, 0 Medium, 4 Low.** No footer, pin, network-label, Tip-wording, live-claim or personal-information defect.
- **Slice 39 holds as built.** A pasted request renders the same shares and warnings the core returns for it, in the same card. With a sample shown first, a paste cleared it: Approve and Reject afterwards left the mediation log at "No mediated requests yet this session." Invalid JSON, an empty box, `null`, `[]`, a bare string, a number, a method-less object, `{"method": ""}` and `{"method": null}` were each refused with the error line. No page error, no request left the page origin, and a pasted `<img onerror>` message rendered as text (0 `img` nodes).
- **Slice 40 holds on current `main`.** Missing and blank recipients and amounts warn at reject level for `makeTransfer` and `makeIntent`; an amount of 0 still lists. `signData` lists the exact message under Shares, and warns "never sign what you cannot read — reject" when the message is missing, blank or not a string. The shipped sign-data sample now shows that warning on the page. The core and its `extension/src/` copy are identical, the drift check is clean, and slice 40 moved no surface or cache key.
- **As shipped in slice 40, a blank amount still counted as shown** (Node probe on 4706db0: `"  "`, `NaN`, `true` and `{}` each listed as "the amount: …"). CLAUDE-SHROUD-44 and 45 fixed this before this sweep, and the current core warns on every one. It is noted, not counted.
- **The tests do not hold everything the code does (Lows).** A refused paste's error line stays on screen over a later sample review (F1). Two slice-40 transfer/intent cases pass every behaviour test when mutated (F2). The sign-data sample's new warning is guarded only by the root cache fingerprint (F3). The sample-then-paste clear is held only by a string pin; no DOM test shows a sample first (F4).
- **Live status:** honest. No surface claims a deployment, a Preview (testnet) run, a real wallet or a real connector.

## 1. Claims vs code

| # | Claim (where) | Evidence | Verdict |
|---|---|---|---|
| C1 | A pasted request is reviewed through the same slice-1 `reviewRequest` core and rendered in the same review card (board CLAUDE-SHROUD-39; README slice 39; PR #403) | `shroud-ui.js:117, 127, 135` (parse → `reviewRequest` → `renderReview`, the function the samples use at `:95-98`); probe D1: on-screen shares and warnings equal `reviewRequest()`'s for the same object, risk high both ways | PASS |
| C2 | Showing a custom review clears the current sample, so Approve / Reject cannot act on it (board; README) | `shroud-ui.js:134-135, 145`; probe D3: sample shown, then a paste, then Approve → log still empty; U1 / U2 (clear removed, or moved after render) → app 145/146 (string pin only) | PASS (notes: F4) |
| C3 | A pasted request is never handed to the simulated mediator; the mediation log stays untouched (board; README; PR #403) | `reviewCustom` (`shroud-ui.js:113-140`) has no `mediator` call; probes D2 / D9: Approve and Reject after pastes left "No mediated requests yet this session."; U4 (paste forwarded to the mediator) → app 145/146, browser 2/3 | PASS |
| C4 | Invalid JSON and method-less objects are refused with an error line and review nothing; the previous review stays as it was (board; README) | `shroud-ui.js:114-132`; probe D4: nine bad inputs, each with the error line shown; D5 / D7: the previous card stays; U3 (error not re-hidden) and U5 (no return after a parse error) → browser 2/3 | PASS (notes: F1) |
| C5 | Cache key `shroud-ui.js` ?v=2→3 in the HTML, the app pin and the root guard (board; README slice 39) | `git show e0c82d8^1:apps/moonshroud/index.html` → `?v=2`, `e0c82d8` → `shroud-ui.js?v=3`; `tests/moonshroud-cache-keys.test.mjs:47` history line; now `?v=4` (`index.html:12`, slice 48) | PASS |
| C6 | `makeTransfer` / `makeIntent` with no recipient shown (missing or blank — blank counts as none) warn at reject level (board CLAUDE-SHROUD-40; README slice 40; PR #405) | `src/review.mjs:203-204, 215-216`; probe D8: missing and `"  "` / `""` recipients warn "— reject" on both methods; R1 → app 145/146; R2 (intent recipient back to truthy) and R3 (transfer warning loses "— reject") pass every behaviour test | PASS (notes: F2) |
| C7 | … or no amount shown warn at reject level; an amount of 0 still lists (board; README) | `src/review.mjs:52-56, 205-206, 217-218`; probe D8 / Node N: missing, `null`, `""`, `"  "`, `NaN`, `true`, `{}`, `[]` warn; `0` and `"5"` list; R4 / R8 → app 144/146. As shipped (4706db0) a blank, `NaN`, boolean or object amount listed as shown; fixed by CLAUDE-SHROUD-44 / 45 | PASS (notes) |
| C8 | `signData` lists the exact message under Shares when the request carries one, and warns "never sign what you cannot read" at reject level when it does not (board; README; PR #405) | `src/review.mjs:226-241`; probe D8: message listed verbatim; missing, and an object message, warn "— reject"; R5 / R6 / R7 → app 145/146 | PASS |
| C9 | The shipped sign-data sample carries no message, so its review now shows that warning (board; README) | `src/samples.mjs:58-60`; probe D8: the "A site asks for a data signature" sample shows the warning on the page; S1 (sample given a message) passes every behaviour test | PASS (notes: F3) |
| C10 | The core and its synced `extension/src/` copy are identical; the drift check is clean (board; README) | `diff src/review.mjs extension/src/review.mjs` → identical; `node scripts/sync-extension-src.mjs` then `git status --porcelain -- apps/moonshroud/extension/src` printed nothing | PASS |
| C11 | Core-only: no surface changed, no cache key moved in slice 40 (board; README) | PR #405's files: README, the two `review.mjs` copies, `tests/review.test.mjs`, the board; `git diff --stat 4706db0^1 4706db0 -- '*.html'` is empty | PASS |
| C12 | Slice tests: PR #403 app 131/131, browser 26/26, root 519/519; PR #405 app 136/136, root 519/519 (board rows and PR bodies) | the CLAUDE-SHROUD-39 / 40 board rows quote no count that disagrees with the PR bodies (the 40 row cites root 519/519 on merged main) | PASS |

## 2. Probes run

- **Review-page DOM probe (headless Chromium, local http):** D1 paste a Preview (testnet) transfer, compare the card with `reviewRequest()`; D2 Approve and Reject after it; D3 show the connect sample, paste a connect, Approve; D4 paste nine bad inputs; D5 show a sample, paste bad JSON, read the card, Approve; D6 paste bad JSON, then click a sample; D7 paste a good request, then bad JSON; D8 paste blank / missing / zero transfer and intent requests, signData with a message, without one, with an object message and with markup, then click the shipped sign-data sample; D9 read the log.
- **Node probe of the core:** N, `makeTransfer` amounts `undefined`, `null`, `""`, `"  "`, `0`, `NaN`, `true`, `{}`, `[]`, `"5"` on current `main`; the same four edge amounts on the slice-40 core (`git show 4706db0:apps/moonshroud/src/review.mjs`).
- **Mutations:** 14 mutations, one each in a scratch worktree of this branch (unmutated baseline there: app 146/146, root 542/542, review-page browser subset 3/3). Core mutations were applied to both `review.mjs` copies, so the extension-sync check cannot be what catches them. Every mutation also fails exactly one root test, the CLAUDE-SHROUD-48 cache fingerprint guard ("an asset or core-module change forces the cache keys to move"). That guard catches any edit, so it is not counted as a behaviour catch below.

## 3. What holds

- Every slice-39 claim in C1–C5 held at DOM level, and every slice-40 claim in C6–C11 held on current `main`.
- No page error in any probe; no request left the page origin; pasted markup rendered as text.

## 4. Mutation results

- **Caught by a behaviour test:** U1 (clear removed) / U2 (clear moved after render) → app 145/146. U3 (error not re-hidden) → browser 2/3. U4 (paste forwarded to the mediator) → app 145/146, browser 2/3. U5 (no return after a parse error) → browser 2/3. R1 (transfer recipient back to truthy) → app 145/146. R4 (intent amount warning loses "— reject") → app 144/146. R5 (signData warning loses "— reject") / R6 (message check back to truthy) / R7 (message not listed) → app 145/146. R8 (intent amount back to the slice-40 check) → app 144/146.
- **Passing every behaviour test (root fingerprint only):** R2 (`makeIntent` recipient back to `if (p.recipient)`; F2), R3 (`makeTransfer` "no recipient is shown" loses "— reject"; F2), S1 (the sign-data sample given a message; F3).

## 5. Findings

| # | Severity | Where | Finding |
|---|---|---|---|
| F1 | Low | `apps/moonshroud/shroud-ui.js:95-98, 114`; `apps/moonshroud/tests/surfaces.browser.mjs` (CLAUDE-SHROUD-39 test) | The error line is hidden only when Review is clicked again. Probe D6: paste `{not json`, then click the connect sample. The card shows the sample's review, and "That is not valid JSON, so nothing was reviewed" stays on screen above it. D7: after a good paste then bad JSON, the earlier "Your pasted request, reviewed only" note stays beside the error. The README says the previous review stays, so the card itself is by design; the leftover error line is not. Nothing is forwarded that the card does not show (D5: Approve then forwards the sample on screen). | — RESOLVED 2026-12-01 by CLAUDE-SHROUD-51 (the D6 half — the stale error line); the D7 half (the reviewed-only note left beside a refused paste's error) was named by GROK-81 F1 and is RESOLVED 2026-12-01 by CLAUDE-SHROUD-57
| F2 | Low | `apps/moonshroud/tests/review.test.mjs:103-122`; `apps/moonshroud/src/review.mjs:204, 215` | Two slice-40 cases are not guarded. The blank-recipient test uses `makeTransfer` only, so R2 (reverting `makeIntent`'s recipient check to `if (p.recipient)`, which lists `"  "` as the recipient) passes every behaviour test. Nothing checks that `makeTransfer`'s "no recipient is shown" ends in "— reject", so R3 passes too: the test checks `includes("no recipient is shown")` and `risk === "high"`, and transfers are always high. | — RESOLVED 2026-12-01 by CLAUDE-SHROUD-51
| F3 | Low | `apps/moonshroud/src/samples.mjs:58-60`; `apps/moonshroud/tests/review.test.mjs:97-101`; `apps/moonshroud/tests/surfaces.browser.mjs` (review-page sample test) | "The shipped sign-data sample carries no message, so its review now shows that warning" holds (D8), but no behaviour test reads that warning on the sample. Giving the sample a message (S1) passes every app and browser test; only the root cache fingerprint fails. | — RESOLVED 2026-12-01 by CLAUDE-SHROUD-51
| F4 | Low | `apps/moonshroud/tests/ui.test.mjs:57-74`; `apps/moonshroud/tests/surfaces.browser.mjs` (CLAUDE-SHROUD-39 test) | "Showing a custom review clears the current sample" holds (D3), but only a source-string pin guards it. The DOM test pastes before any sample is shown, so `currentSample` is already `null` when it clicks Approve. U1 / U2 pass the browser subset 3/3 and fail only the string pin. | — RESOLVED 2026-12-01 by CLAUDE-SHROUD-51

4 findings: 0 High, 0 Medium, 4 Low.

## 6. Severity notes

All four are Low: every behaviour the slices claim holds today, and nothing is forwarded, signed or sent. F1 shows a stale error line beside a correct review. F2–F4 are guard gaps that would let a regression ship. Everything is simulated sample data, and nothing leaves the page.

## 7. Fix list (proposals only, not applied)

1. **File:** `apps/moonshroud/shroud-ui.js`: hide `#custom-review-error` in `showReview()` (and clear the custom-review note there, which `renderReview` already does). Add a DOM step to the CLAUDE-SHROUD-39 browser test: bad JSON, then click a sample, and assert the error line is hidden. This moves `shroud-ui.js`'s cache key. (F1)
2. **File:** `apps/moonshroud/tests/review.test.mjs`: run the blank-recipient case for both `makeTransfer` and `makeIntent`, and assert the recipient and amount warnings end in "— reject" for both methods. (F2)
3. **File:** `apps/moonshroud/tests/review.test.mjs` (and/or the review-page browser sample test): assert the shipped `sign-data` sample's review carries "never sign what you cannot read — reject" and lists no "the message being signed". (F3)
4. **File:** `apps/moonshroud/tests/surfaces.browser.mjs`: in the CLAUDE-SHROUD-39 test, show the connect sample first, then paste, click Approve and Reject, and assert the mediation log is still empty. (F4)

Owners: item 1 touches `shroud-ui.js`; items 2–4 sit in `apps/moonshroud/` tests (Muse's lane). No item needs a `.github/workflows/` edit. This sweep is proposal-only, so a follow-up slice is needed.

## NOT verified

- **Wallet, proof server, testnet:** I ran no wallet, proof generation, proof server (`:6301`), indexer or Preview / Preprod (testnet) deployment. The app has none and this sweep added none.
- **Browser render:** the probe ran in Playwright's headless Chromium over local http. No real unpacked extension load, no headed click-through, no Edge, Firefox, Safari or Android, and no visual layout or screen-reader check of the error line (`role="alert"`).
- **Mutation browser runs:** each surface and sample mutation ran only the three "review page" browser tests, not the full suite of 34. A mutation caught only by a test outside that subset would be reported as passing here. Core mutations ran no browser tests.
- **Real connector behaviour and real mediation:** a pasted request is schematic; I did not check its shape against a real DApp Connector 4.1.0 call, and no real wallet was mediated.
- **Slices 41–49:** the popup's pasted-request panel and the later review-core and vault changes are GROK-79 or later scope; only their effect on slice-39/40 claims is noted.
- **CI app job:** whether the Moonshroud workflow ran on this PR is recorded in the PR, not here.
- **Security audit:** this is not a security audit of the review core, the JSON parsing or the page.

---

Tip the builder — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000)

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
