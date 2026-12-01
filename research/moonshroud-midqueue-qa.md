# GROK-82 — Moonshroud mid-queue external-change verification sweep (slice 52)

**Checked:** 2026-12-01, about 07:45–08:30 CT (America/Chicago, UTC-6).
**Checked by:** Victor (Grok swarm, engineer seat).
**Under test:** `apps/moonshroud/` as it stands on `main` @ 42886df (first swept on fbf97be, then re-checked after CLAUDE-SHROUD-57 merged; slice 57 touched no storage file): the slice-52 mid-queue external-change fix in the chrome-storage adapter (`src/chrome-storage.mjs` and its synced `extension/src/` copy), its two regression tests in `tests/chrome-storage.test.mjs`, its cache keys (`extension/popup-vault.js`, `extension/popup.html`, `tests/vault-popup.test.mjs`, the root guard `tests/moonshroud-cache-keys.test.mjs`) and the README slice-52 section and Status entry.
**Merge status of the slice covered:** CLAUDE-SHROUD-52 (PR #432, merge 86a5d26) is **merged on `main`**, so it is verified here as shipped code, not as the draft that was open when the packet was queued.
**Later code on the same lines:** CLAUDE-SHROUD-53 (PR #437, drain-reconcile race), CLAUDE-SHROUD-55 (PR #443, GROK-80 fix sweep) and CLAUDE-SHROUD-56 (PR #447, refresh-reconcile race) changed `src/chrome-storage.mjs` after slice 52. Slice 54 (PR #439) changed popup surfaces only. The adapter they produced is what ships, so **every slice-52 claim below was swept on current `main`, not on 86a5d26**. To keep that honest, each probe also ran against the 86a5d26 adapter (slice 52 alone) and the 6e06a17 adapter (just before it). Slices 53–56 are not re-swept here: 53–54 are GROK-83's scope.
**Networks:** nothing in this sweep touched a chain, wallet, indexer or proof server (the stack's proof server is reached on `:6301` in this repo; nothing here calls it). Moonshroud's review page, popup and vault are a **simulated** local surface with a simulated wallet stub and invented sample entries only. The storage areas and change events in every test and probe are fakes. No live Preview (testnet) run exists for it and none is claimed. Preview and Preprod are **testnets**.
**Compared against:** the app tests, the root guards and my own probes (section 2). Pins from the verified ledger 9 pin sheet ([`stack-versions.md`](stack-versions.md)): Compact 0.36.1 (language 0.28.0, Compact runtime 0.21.0), Midnight.js 5.0.1, Wallet SDK 2.0.1, DApp Connector 4.1.0, proof server 9.0.2, indexer 4.4.101, ledger 9. Slice 52 names no pin and changes none.

Method: the GROK-45 app-QA sweep ([`dapp-auditor-qa.md`](dapp-auditor-qa.md)): every claim checked against the code it rests on, with `file:line` evidence; my own adapter probes over a gated fake `chrome.storage` hub; and adapter and cache-key mutations (each applied alone, to both adapter copies so the extension-sync check cannot be what catches it; the app suite, the probes and, for key mutations, the root suite run).

## Summary

- **3 findings: 0 High, 0 Medium, 3 Low.** No footer, pin, network-label, Tip-wording, live-claim or personal-information defect.
- **Slice 52 does what it says on current `main`.** A mid-queue external change fires `onExternalChange` exactly once and is not adopted (the cache keeps the queued value). When the queue drains, cache, persisted and queued all match what the area holds, on the landed path (1, 2 and 3 queued writes) and on the all-failed path. That includes the rollback target and the echo expectation, not just `read()`.
- **The pre-fix divergence cannot recur.** Gate a `set`, adopt an external value mid-queue, release, flush and echo: cache and area both hold `sealed-mine`. The same probe on the 6e06a17 adapter reproduces the original defect (cache `sealed-elsewhere`, area `sealed-mine`). A 400-interleaving randomized probe (writes, clears, external writes and removals, gated and failing operations) ends with cache == area every time on `main`, and fails 106 of 400 on 6e06a17.
- **Cache keys agree.** Slice 52 set `chrome-storage.mjs?v=2` and `popup-vault.js?v=20`. Slices 53 and 56 moved them on, and on `main` the import (`?v=4`), the popup HTML key (`?v=23`), the app pins, the root guard's `EXPECTED_IMPORTS` and its `CORE_FINGERPRINT` all agree. The extension copy is byte-identical to `src/`. Each key mutation (K1–K5) fails a guard.
- **The tests do not hold everything (Lows).** The drain reconcile's `queued = actual` has no test at all (F1). Slice 52's own all-failed test cannot tell the drain reconcile from `flush()`'s rollback, so dropping `cache = actual` passes both slice-52 tests (F2). The failed-reconcile-read branch is untested (F3).
- **GROK-79 F1–F5:** all five are marked RESOLVED by CLAUDE-SHROUD-54 (PR #439), and a status check agrees (section 3). Not re-swept: that is GROK-83's scope.
- **Live status:** honest. No surface claims a deployment, a Preview (testnet) run, a real wallet or a real connector.

## 1. Claims vs code

| # | Claim (where) | Evidence | Verdict |
|---|---|---|---|
| C1 | While the write queue is pending, an external change still fires `onExternalChange` (locking is the safe direction) (board CLAUDE-SHROUD-52; README slice 52; PR #432) | `src/chrome-storage.mjs:248-266`: the mid-queue branch sets `midQueueExternal` and falls through to the callback at `:262`. Probe P1: callback fired once with the external value for 1, 2 and 3 queued writes. M2 (return before the callback) → app suite fails (the slice-52 landed test's `external` assertion) | PASS |
| C2 | A mid-queue external change is NOT adopted into cache / persisted / queued (board; README; PR #432) | `:248-259`: adoption only in the `else` branch, when `pendingOps === 0` and no reconcile read is in flight. `pendingOps` counts in `enqueue` (`:174`, `:188`). P1: `read()` keeps the queued value mid-queue. M1 (always adopt, the pre-52 shape), M9 (`pendingOps++` removed) and M11 (`pendingOps > 1`) → app fails, probes fail | PASS |
| C3 | When the queue drains, all three reconcile against what the area actually holds; queued writes landed (board; README; PR #432) | `:189-218`: the drain loop re-reads the area and sets `cache` / `persisted` / `queued` (`:215-217`). P1: cache == area == last queued write after flush, and a later genuine external change is followed. M4 (no reconcile) → app fails | PASS |
| C4 | The drain also covers the all-failed case, where the area still holds the external value (board; README; PR #432) | Same loop: the failed op resets `queued = persisted` (`:182`), then the reconcile moves all three to the external value. P2 (1–3 writes): flush throws, cache == area == external, the next failed write rolls back to the external value (persisted reconciled), and P2c: re-writing the area's value leaves no stale echo (queued reconciled). P2b: the drain alone, without `flush()`, moves the cache. M3, M4, M6 → app fails. M5 → caught by a slice-53 test only (F2). M7 → **passes the app suite** (F1) | PASS (notes: F1, F2) |
| C5 | The pre-fix divergence cannot recur: gated `set` in flight, external adopted mid-queue, gate released → cache and area hold the same blob after the flush and its echo (board; PR #432 probe) | P3 on `main`: cache `sealed-mine`, area `sealed-mine`. On 6e06a17 the same probe gives cache `sealed-elsewhere`, area `sealed-mine`, matching the PR's own probe. P7 (400 seeded interleavings): 0 divergent on `main` and on 86a5d26, 106 on 6e06a17 | PASS |
| C6 | Regression tests pin both outcomes (landed and all-failed) (board; README; PR #432) | `tests/chrome-storage.test.mjs:424-439` (landed) and `:441-454` (all-failed). Both exist and pass. The all-failed test asserts after `flush()`, whose rollback (`cache = persisted`, `:316`) already moves the cache, so it does not pin the drain's own `cache = actual` (F2) | PASS (notes: F2) |
| C7 | Cache keys: `chrome-storage.mjs` import in `popup-vault.js` to `?v=2`, `popup-vault.js?v=20` in popup.html, app pins updated, root-guard `CORE_FINGERPRINT` re-pinned (board; PR #432) | At 86a5d26: `?v=2` / `?v=20`, fingerprint `9e68fda53999…` (was `?v=1` / `?v=19`, `a770e52655a6…` at 6e06a17). On `main` after slices 53 / 56: `extension/popup-vault.js:68` `?v=4`, `extension/popup.html:146` `?v=23`, `tests/vault-popup.test.mjs:52, 188`, `tests/moonshroud-cache-keys.test.mjs:135, 162` agree (root and app suites green). K1–K3 → root and app fail; K4 (core edit re-synced, keys unbumped) and K5 (root `EXPECTED_IMPORTS` drift) → root fails | PASS |
| C8 | The extension copy of the adapter is re-synced byte-identical (board; README; PR #432) | `cmp src/chrome-storage.mjs extension/src/chrome-storage.mjs` identical at 86a5d26 and on `main`. `tests/extension.test.mjs:61` checks bundled sources byte for byte; K3 (one-byte drift in the copy) → app and root fail | PASS |
| C9 | The README documents slice 52 (README slice-52 section and Status line) | `README.md:1589-1620` matches the board row and PR (historical keys `?v=2` / `?v=20` are correct for slice 52; the slice-53 section records the next move). The Status line (`README.md:28`) credits slice 52 with "an external change adopted mid-queue no longer diverges the adapter cache from the storage area", which matches | PASS |
| C10 | Slice tests: app 154/154, root 548/548, browser targeted 3/3, no full-file browser count claimed (PR #432 body) | PR body read; not re-run on the PR tree. The PR honestly says the full browser file was not run. On `main` I observed app 165/165 (fbf97be and 42886df) and the full browser file 35/35 on fbf97be, then 38/38 after merging 42886df (slice 57 added browser steps; local headless Chromium) | PASS (as reported) |

## 2. Probes run

- **Adapter probes** (Node 24, a gated fake `chrome.storage` hub that fires `onChanged` only on a real value change, as Chrome does): P1 landed drain (1–3 queued writes); P2 all-failed drain (1–3 writes; flush error, cache / area, rollback target, stale-echo check); P2b all-failed without `flush()`; P2c all-failed then a no-op re-write of the area's value, then another instance changes the key away and back; P3 the PR's pre-fix probe; P4 an external removal (Forget) mid-queue; P5 an own clear queued with an external write mid-queue; P6 first write fails, second lands; P8 the drain's reconcile read itself fails; P7 400 seeded random interleavings. 32 checks: **32/32 on `main`**, 32/32 on 86a5d26 (slice 52 alone), 21/32 on 6e06a17 (pre-fix).
- **Mutations:** 12 adapter mutations (M1–M12) applied to both copies, and 5 cache-key mutations (K1–K5). Unmutated baseline: app 165/165, root 566/566. Every adapter mutation also fails the root cache fingerprint, which catches any edit, so that guard is not counted as a behaviour catch below.

## 3. What holds

- Every slice-52 claim in C1–C10 held on current `main`, after slices 53, 55 and 56 rewrote the code around it. Slice 53's `reconciling` guard and slice 56's `queueSeq` widen the mid-queue rule, and do not narrow it.
- The mid-queue rule also holds for removals: an external Forget mid-queue notifies the surface, the queued write lands and cache == area (P4). An own clear with an external write mid-queue ends coherent (P5), and so does a partly failed queue (P6).
- **GROK-79 F1–F5, status only:** all five carry "RESOLVED 2026-12-01 by CLAUDE-SHROUD-54" in `research/moonshroud-unshown-detail-qa.md:64-68`. F3–F5 checked live against `src/review.mjs`: a `submitTransaction` with no transaction lists no share; a presentation without a contract says the contract "is not shown in this request"; `hintUsage` lists named methods and says none are shown otherwise. F1 / F2 have named popup browser steps (`tests/surfaces.browser.mjs:409-455`) that passed in the full 35/35 run. Slices 41–46 were not re-swept.
- No page error in any browser run. Everything handled was invented sample data and fake storage.

## 4. Mutation results

- **Caught by a slice-52 test:** M1 (always adopt), M2 (no callback mid-queue), M3 (never flag mid-queue), M4 (no drain reconcile), M6 (reconcile skips `persisted`), M9 (`pendingOps` never counted), M11 (mid-queue only above one pending op). M10 (drain flag never cleared) hangs the suite, so it is caught by timeout.
- **Caught only by a later slice's test:** M5 (reconcile skips `cache`) → only the CLAUDE-SHROUD-53 "re-read" test fails; both slice-52 tests pass (F2).
- **Caught by the cache-key guards:** K1–K5.
- **Passing every test:** M7 (reconcile skips `queued`; caught only by my probe P2c, F1) and M12 (a failed reconcile read resets the cache to `null`; caught only by my probe P8, F3).
- **Equivalent:** M8 (reconcile while one op is still pending). Slice 53's `pendingOps !== 0` re-check after the read defers it, so behaviour is unchanged. Probes and suite pass, as expected.

## 5. Findings

| # | Severity | Where | Finding |
|---|---|---|---|
| F1 | Low | `apps/moonshroud/src/chrome-storage.mjs:217`; `apps/moonshroud/tests/chrome-storage.test.mjs:441-454` | The drain reconcile's `queued = actual` is held by no test: removing it (M7, both copies) passes all 165 app tests. It matters on the all-failed path. The failed write resets `queued` to the pre-queue value, so without the reconcile a later write of the value the area already holds pushes an expected echo that never comes, because Chrome fires no event for a no-op set. That stale echo then swallows another instance's genuine change back to that value. Probe P2c on the mutant: cache `x2`, area `elsewhere`, a lasting divergence of the kind slice 52 fixed, until the next `refresh()`. The shipped code is correct. — RESOLVED 2026-12-01 by CLAUDE-SHROUD-60 |
| F2 | Low | `apps/moonshroud/tests/chrome-storage.test.mjs:441-454`; `apps/moonshroud/src/chrome-storage.mjs:215, 316` | Slice 52's all-failed regression test checks `read()` only after `flush()`. `flush()`'s rollback already sets `cache = persisted`, and the reconcile has moved `persisted` to the external value, so the test cannot see whether the drain itself reconciled the cache. Removing `cache = actual` (M5) passes both slice-52 tests. Only the slice-53 re-read test catches it. A caller that awaits the queue without `flush()` (P2b) would keep serving the failed write's value. — RESOLVED 2026-12-01 by CLAUDE-SHROUD-60 |
| F3 | Low | `apps/moonshroud/src/chrome-storage.mjs:196-201` | The failed-reconcile-read branch ("keeps the landed state; the next refresh() re-reads") has no test. A mutation that resets the cache there (M12) passes every app test. Probe P8 confirms the shipped branch keeps cache == area (`mine`) and `refresh()` then agrees. Because `midQueueExternal` is cleared before the read, nothing but a later `refresh()` re-reads after such a failure. That matches the comment, but nothing pins it. — RESOLVED 2026-12-01 by CLAUDE-SHROUD-60 |

3 findings: 0 High, 0 Medium, 3 Low.

## 6. Severity notes

All three are Low. Every behaviour slice 52 claims holds today, including on the paths it names (landed, all-failed) and on the removal and mixed paths I added. All three are guard gaps that would let a regression of slice 52's own class ship: a cache that disagrees with the storage area. Nothing is forwarded, signed or sent. Everything is simulated, with fake storage in tests, and nothing leaves the device.

## 7. Fix list (proposals only, not applied)

1. **File:** `apps/moonshroud/tests/chrome-storage.test.mjs`: after the slice-52 all-failed test's flush, write the area's current value (`"sealed-elsewhere"`) again and flush, then have another instance change the key away and back. Assert the cache follows both changes, which pins `queued = actual`. (F1)
2. **File:** `apps/moonshroud/tests/chrome-storage.test.mjs`: in the same test, before calling `flush()`, await the queue (for example, a gated hub hook that resolves when the failed `set` settles) and assert `read()` is already `"sealed-elsewhere"`. That pins the drain's `cache = actual` separately from `flush()`'s rollback. (F2)
3. **File:** `apps/moonshroud/tests/chrome-storage.test.mjs`: add a test where the drain's reconcile `get` throws once. Assert cache == area (the landed value), then that `refresh()` adopts the area. (F3)

Owners: items 1–3 all sit in `apps/moonshroud/tests/` (Muse's lane). They are test-only, so no cache key moves. No item needs a `.github/workflows/` edit. This sweep is proposal-only, so a follow-up slice is needed.

## NOT verified

- **Wallet, proof server, testnet:** I ran no wallet, proof generation, proof server (`:6301`), indexer or Preview / Preprod (testnet) deployment. The app has none and this sweep added none.
- **Real chrome.storage:** every probe and test drives a fake area and fake `onChanged`. Real Chrome event ordering, cross-window timing and quota errors were not observed. No real unpacked-extension load, no headed browser, and no Edge, Firefox, Safari or Android.
- **Browser runs under mutation:** the mutations ran the app suite and probes only. The full browser suite ran unmutated on `main` (35/35 on fbf97be, 38/38 on 42886df). No browser step drives a mid-queue external change through the popup itself.
- **PR #432's own counts:** taken from the PR body, not re-run on the PR tree. The 86a5d26 adapter was probed directly.
- **Slices 53–56:** read only where they touch slice-52 lines. Slices 53–54 are GROK-83's scope, and 55–56 are later waves. GROK-79 F1–F5 were status-checked, not re-swept.
- **CI app job:** whether the Moonshroud workflow ran on this PR is recorded in the PR, not here.
- **Security audit:** this is not a security audit of the adapter, the vault or its cryptography.

---

Tip the builder — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000)

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
