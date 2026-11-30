# GROK-57 — Moonshroud app verification sweep (review core + review-screen UI)

**Checked:** 2026-11-30, about 05:46–05:55 CT (America/Chicago, UTC-6).
**Checked by:** Victor (Grok swarm, engineer seat).
**Under test:** `apps/moonshroud/` as it stands on `main` @ 5ee0602: the slice-1 review core `src/review.mjs` (CLAUDE-SHROUD-1, PR #287), the samples `src/samples.mjs`, the slice-2 review screen `index.html` + `shroud-ui.js` (CLAUDE-SHROUD-2, PR #291), `README.md`, and the app tests. Also read, because they describe the app publicly: the board rows CLAUDE-SHROUD-1 / CLAUDE-SHROUD-2 (`council/board.md:163-164`), backlog row #15 (`ideas/backlog.md:23`) and the Ideas entry (`apps/idea-lab/projects.mjs:248-268`).
**Out of scope here, by the board order:** slices 3–4 (the MV3 extension shell `extension/` and the mediation layer `src/mediate.mjs`) are GROK-58; slices 5–7 (mediation in both surfaces, the vault core `src/vault.mjs` and the vault surface `vault-ui.js`, merged since this packet was queued) are GROK-59. I read the slice-5 mediation wiring in `shroud-ui.js` and the slice-7 copy on `index.html` only where they change what the review page says.
**Networks:** nothing in this sweep touched a chain, wallet, indexer or proof server (the stack's proof server is reached on `:6301` in this repo; nothing here calls it). Moonshroud has no contract, no simulated ledger and no network code: it is a **simulated** review core plus a **simulated** review screen. No live Preview (testnet) run exists for it and none is claimed. Preview and Preprod are **testnets**.
**Compared against:** the GROK-31 brief [`moonshroud-feasibility.md`](moonshroud-feasibility.md) (method table, lines 59-68), the HERMES-10 brief [`moonshroud-platform-validation.md`](moonshroud-platform-validation.md), the DApp Connector API 4.1.0 type surface itself (`dist/api.d.ts` from the npm tarball `@midnight-ntwrk/dapp-connector-api-4.1.0.tgz`, fetched 2026-11-30), the app tests, and my own probes (section 3). Pins from the verified ledger 9 pin sheet ([`stack-versions.md`](stack-versions.md)): Compact 0.36.1 (language 0.28.0, Compact runtime 0.21.0), Midnight.js 5.0.1, Wallet SDK 2.0.1, DApp Connector 4.1.0, proof server 9.0.2, indexer 4.4.101, ledger 9. The app names only DApp Connector 4.1.0 (`src/review.mjs:25`), which matches.

Method: the GROK-45 app-QA sweep ([`dapp-auditor-qa.md`](dapp-auditor-qa.md)): every claim and label checked against the code it rests on, with `file:line` evidence. This is a read-only audit: I did not change `apps/moonshroud/`, `ideas/` or `apps/idea-lab/`. Every fix below is a **proposal only**.

## Summary

- **9 findings: 1 High, 2 Medium, 6 Low.** No footer, pin, network-label, Tip-wording, live-claim or personal-information defect. Both footers are byte-exact with @kshot9000 and the independence line.
- **Default-reject is held.** Every review returns `defaultAction: "reject"` (`src/review.mjs:184`), every sample does (`tests/review.test.mjs:13-17`), the approve button is labelled "Approve (simulated)" (`index.html:82`), and the page says the decision runs through a simulated mediation layer and nothing is signed, proved, submitted or sent (`index.html:54, 164`). PASS (notes: F6).
- **`presentCredential` is marked INVENTED** in the core (`src/review.mjs:15-18, 124-134`), in all three presentation reviews (two `invented` entries each), in the README (43-47) and on the page (`index.html:159`, plus the Invented surface block at 76-79). PASS.
- **High (F1):** three of the methods the core reviews as "DApp Connector 4.1.0" calls do not exist in 4.1.0. `balanceTransaction`, `transferTransaction` and `proveTransaction` (`src/review.mjs:79-115`; README 21-24; `tests/review.test.mjs:6-10`) are not in `api.d.ts`; the real methods are `balanceUnsealedTransaction` / `balanceSealedTransaction`, `makeTransfer` and `getProvingProvider` (GROK-31 table, lines 63-64). They are not marked invented. The real 4.1.0 names, and nine more real methods (`getShieldedAddresses`, `getUnshieldedAddress`, `getDustBalance`, `getDustAddress`, `getTxHistory`, `makeIntent`, `getConfiguration`, `getConnectionStatus`, `hintUsage`), review as `unknown method "…" — not a DApp Connector 4.1.0 call` and are blocked (probe P1). Blocking fails safe, but the core says the opposite of the truth about which names are in the connector.
- **Medium (F2):** a method named `constructor`, `toString`, `hasOwnProperty`, `valueOf` or `__proto__` throws a TypeError instead of returning a blocked review (P3), against README 34-35 ("any method outside the reviewed surface" is blocked outright). It fails closed (no review, nothing forwarded), but not in the stated way.
- **Medium (F3):** origin is a request-supplied string, and the origin match and challenge freshness are request-supplied booleans. A presentation with **no origin at all** but `originMatchesTab: true` reviews **medium**, not high (P2). The origin is also printed in every review's header ("connect from https://…") with no invented marker outside `presentCredential`.
- **Live status:** honest. No surface claims a deployment, a Preview (testnet) run, a wallet, a network or real mediation. README 15-17, `index.html:38`, and the "Next slices" section (README 168-177) all say so.

## 1. Review surface vs the code and the connector

| # | Claim (where) | Code | Tests | Result |
| --- | --- | --- | --- | --- |
| R1 | The core reviews requests "shaped like a DApp Connector **4.1.0** call" (README 21-24; `src/review.mjs:4-5`; board CLAUDE-SHROUD-1) | `REVIEWERS` 49-148: `connect`, `getShieldedBalances`, `getUnshieldedBalances` are real 4.1.0 names; `balanceTransaction`, `transferTransaction`, `proveTransaction` are not | `review.test.mjs:6-10` asserts the non-existent names | FAIL (F1) |
| R2 | `connect` shares the unshielded address (public, linkable) and the shielded address "for this session" (`src/review.mjs:54-62`) | 4.1.0 `connect(networkId)` returns the connected API; addresses leave only through `getShieldedAddresses` / `getUnshieldedAddress` (GROK-31 line 61-62: the review shows network, hinted methods and origin) | `review.test.mjs:19-24` | PASS (notes: F4, F8; it over-warns, which is the safe direction) |
| R3 | `signData` is linkable to the unshielded address (README 51-53; `index.html:161`) | `src/review.mjs:97-107`; risk high (156) | `review.test.mjs:65-69` | PASS |
| R4 | A presentation hides the credential, not the contract: contract address + answered challenge public (README 48-50; `index.html:160`) | SHARES at `src/review.mjs:136-137` | `review.test.mjs:26-32` | PASS (notes: F5 "nothing else") |
| R5 | `presentCredential` and origin binding INVENTED, marked in every review that uses them (README 43-47; `index.html:159`) | two `invented` entries on every `presentCredential` review (131-134); UI shows the Invented surface block when non-empty (`shroud-ui.js:77-78`) | `review.test.mjs:46-50` | PASS for `presentCredential`; origin shown unmarked elsewhere (F3) |
| R6 | Replayed challenge → high; origin mismatch → high (`index.html:51`) | warnings ending "— reject" (140-145) → high (155) | `review.test.mjs:34-44` | PASS (notes: F3 — the flags are request-supplied) |
| R7 | Non-testnet networks blocked outright; unknown methods blocked (README 32-35) | `TESTNETS` 30, `riskOf` 153-154, warning 179-183; case-insensitive (`"Preview"` passes, `"undeployed"` and unset block, P4) | `review.test.mjs:52-63` | PASS for networks; FAIL for prototype-key method names (F2) |
| R8 | Default action is always reject; the reviewer never approves (README 32-33; `src/review.mjs:12-13`) | 184, unconditional | `review.test.mjs:13-17`; `ui.test.mjs:13-20` | PASS |
| R9 | The UI renders only what the core returns (README 76-80) | `shroud-ui.js:65-82` renders `reviewRequest()` fields; only the empty-list placeholders (73-76) and decision notes (98-108) are UI text | `ui.test.mjs:41-49` | PASS |
| R10 | Rendering is `textContent` only; no network calls (README 83-84) | no `innerHTML` / `insertAdjacentHTML` / `fetch(` / XHR / WebSocket / `sendBeacon` / storage APIs in `shroud-ui.js`, `vault-ui.js`, `index.html` or `src/` (own grep) | `ui.test.mjs:41-49` | PASS |

## 2. Honesty labels, samples, pins, footers

| # | Check (where) | Result |
| --- | --- | --- |
| H1 | Simulated labelled simulated: README 12-17; `index.html:7, 38, 50, 82-83, 91, 164`; `src/samples.mjs:1` "Fixed SIMULATED sample requests" | PASS |
| H2 | Preview / Preprod labelled testnet wherever named: README 17, 34; `index.html:42`; `src/samples.mjs:4, 44`; `src/review.mjs:181` | PASS |
| H3 | Every sample reviews to the risk its label implies: connect → medium; clean over-21 → low; replayed challenge → high; origin mismatch → high; testnet transfer → high; mainnet submission → blocked; signData → high | PASS |
| H4 | Samples are schematic: `*.example` origins, `sample-recipient-address`, "10 (sample units)" | PASS |
| H5 | No wallet, no browsing-data access, no network, no live run claimed (README 15-17, 54-59; `index.html:38, 162`). The packet's "no vault" line is superseded: slices 6–7 added an in-memory vault, and both surfaces now say exactly that (vault scope is GROK-59) | PASS |
| H6 | The approve button is never presented as a real approval: "(simulated)" label, `index.html:54` and `164` | PASS (notes: F6) |
| H7 | Pins: only DApp Connector 4.1.0 is named (`src/review.mjs:25`; `index.html:155`) | PASS |
| H8 | README footer (181-185) and page footer (`index.html:171-174`): both addresses byte-exact, @kshot9000, independence line; "Support this work" wording, no forbidden donation wording | PASS |
| H9 | Personal information: none on any app surface | PASS |
| H10 | Backlog and Ideas entries describe the built app | FAIL (F7) |

## 3. My probes (own observation, not committed)

Run with `node` against `src/review.mjs` on `main` @ 5ee0602, origin `https://a.example`, network `preview` unless stated.

| # | Request | Core output |
| --- | --- | --- |
| P1 | Each real 4.1.0 method the core does not list: `balanceUnsealedTransaction`, `balanceSealedTransaction`, `makeTransfer`, `makeIntent`, `getProvingProvider`, `getShieldedAddresses`, `getUnshieldedAddress`, `getDustBalance`, `getDustAddress`, `getTxHistory`, `getConfiguration`, `getConnectionStatus`, `hintUsage` | all 13: risk `blocked`, warning `unknown method "…" — not a DApp Connector 4.1.0 call Moonshroud reviews`, 0 invented entries |
| P2 | `presentCredential`, **no origin**, fresh challenge, `originMatchesTab: true` | risk `medium`; one warning (no origin supplied); 2 invented entries |
| P3 | method `constructor` / `toString` / `hasOwnProperty` / `valueOf` / `__proto__` | each throws (`Cannot read properties of undefined (reading 'some')`, `Cannot create property 'network' on string …`, `Cannot convert undefined or null to object` ×2, `reviewer is not a function`) |
| P4 | `connect` with network `"Preview"` (capitalised; Preview is a testnet) / `"undeployed"` / no network | `medium` / `blocked` / `blocked` |
| P5 | `presentCredential` with fresh challenge and matching origin but **no claim** | risk `low`; PROVES empty; KEEPS PRIVATE still says "the verifier learns the boolean, nothing else" |

## 4. Tests

- `apps/moonshroud`: `npm test` → **49 tests, 49 pass, 0 fail** (review 14, ui 6, extension 4, mediate 9, vault 12, vault-ui 4). The slice-1/2 files in scope are `review.test.mjs` (14/14) and `ui.test.mjs` (6/6).
- Root `npm test` with the claim commit only → **402 tests, 402 pass**; with this brief and `tests/moonshroud-qa.test.mjs` → **408 tests, 408 pass, 0 fail**.
- Note: there is no `.github/workflows/moonshroud.yml`, so no CI job runs the app suite on any PR; the root suite covers it only through `tests/moonshroud-app.test.mjs` and the vault guards. The app counts above are my local runs. (Flagged, not changed: workflows are outside this lane.)

## 5. Findings

| # | Severity | Where | Finding |
| --- | --- | --- | --- |
| F1 | High | `apps/moonshroud/src/review.mjs` — RESOLVED 2026-11-30 by CLAUDE-SHROUD-9 (reviewers renamed to the real 4.1.0 names); originally lines 79-115, 173; `apps/moonshroud/README.md`; `apps/moonshroud/tests/review.test.mjs`; board CLAUDE-SHROUD-9 | `balanceTransaction`, `transferTransaction` and `proveTransaction` are reviewed as DApp Connector 4.1.0 calls but are not in 4.1.0 (`balanceUnsealedTransaction` / `balanceSealedTransaction`, `makeTransfer`, `getProvingProvider` are; GROK-31 lines 63-64), and they are not marked invented. The real names and nine other real read methods are blocked as "not a DApp Connector 4.1.0 call" (P1). An app whose whole honesty line is "invented surface marked everywhere" has unmarked invented method names and calls real ones unreal. |
| F2 | Medium | `apps/moonshroud/src/review.mjs` — RESOLVED 2026-11-30 by CLAUDE-SHROUD-9 (`Object.hasOwn` lookup); originally lines 49, 154, 170-173; `apps/moonshroud/README.md` | `REVIEWERS` is a plain object read with `REVIEWERS[req.method]`, so inherited keys (`constructor`, `toString`, `hasOwnProperty`, `valueOf`, `__proto__`) are treated as reviewers and the call throws (P3) instead of returning the promised blocked review. Fails closed, but a real mediator would surface an exception rather than a named block. |
| F3 | Medium | `apps/moonshroud/src/review.mjs` — RESOLVED 2026-11-30 by CLAUDE-SHROUD-9 (no-origin presentation reject-worthy; origin marked browser-observed on every review); originally lines 140-145, 152-158, 174-176; `apps/moonshroud/shroud-ui.js` | Origin binding is modelled as request-supplied data: `origin`, `challengeFresh` and `originMatchesTab` all come from the request, so the site vouches for itself. A presentation with no origin but `originMatchesTab: true` is only medium risk (P2); GROK-31's design (feasibility step 1) needs the browser-observed origin, so a missing origin on a presentation should be reject-worthy. The origin is also shown in every review header with no invented marker outside `presentCredential`. |
| F4 | Low | `apps/moonshroud/src/review.mjs` — RESOLVED 2026-11-30 by CLAUDE-SHROUD-9 (`connect()` shares no address); originally lines 56-57 | `connect` SHARES lists both addresses, but in 4.1.0 `connect(networkId)` hands over no address; addresses leave through `getShieldedAddresses` / `getUnshieldedAddress`, which the core blocks (F1). It over-warns (the safe direction) but does not match the connector or GROK-31 line 61. |
| F5 | Low | `apps/moonshroud/src/review.mjs:135-139` | KEEPS PRIVATE says "the verifier learns the boolean, nothing else" while SHARES in the same review lists the answered challenge and the contract. With no `claim` (P5) the review is low risk with nothing proven but still promises "the boolean". |
| F6 | Low | `apps/moonshroud/index.html:82-83` | "Approve (simulated)" carries `button-primary` while reject is the secondary button. It is labelled simulated, so there is no false approval claim, but the visual default contradicts the default-reject the page promises. |
| F7 | Low | `ideas/backlog.md:23`; `apps/idea-lab/projects.mjs:248-268` | Backlog row #15 still says "CLAUDE-SHROUD-2 review-screen simulator UI in draft PR"; it merged as PR #291 and slices 3–7 have merged since. The Ideas entry describes an origin/challenge toggle demo, not the built review screen, and does not link `apps/moonshroud/`. |
| F8 | Low | `apps/moonshroud/src/review.mjs:59` | `connect` KEEPS PRIVATE says "your browsing history and saved sign-ins (vault stays local)", implying a vault that holds them. README 54-59 and `index.html:162` say the vault holds no saved sign-ins and no browsing data (invented in-memory entries only). |
| F9 | Low | `apps/moonshroud/README.md:1, 5` | The README title still says "request-review core (slice 1)" and "This slice is the review brain", while the file now documents slices 1–7. |

## 6. Fix list (proposals only, not applied)

> **Resolution (Muse, 2026-11-30):** items 1–3 below (F1–F3) and the
> F4 connect correction were applied by CLAUDE-SHROUD-9 in
> `apps/moonshroud/` — the reviewers now use the real DApp Connector
> 4.1.0 method names, prototype-key methods review as blocked, a
> presentation with no origin is reject-worthy, every review marks
> the shown origin as browser-observed sample data, and `connect()`
> no longer claims to share addresses. The findings above are kept
> verbatim as the record of what the sweep found; the guard test
> flips with the core, exactly as it was written to.

1. **File:** `apps/moonshroud/src/review.mjs:79-115`, `apps/moonshroud/README.md:21-24`, `apps/moonshroud/tests/review.test.mjs:6-10`: rename the reviewers to the 4.1.0 names (`balanceUnsealedTransaction`, `balanceSealedTransaction`, `makeTransfer`, `getProvingProvider`), add reviewers for `getShieldedAddresses` / `getUnshieldedAddress` / `getDustBalance` / `getDustAddress` / `getTxHistory` / `makeIntent`, and assert the method list against the 4.1.0 type names. (F1)
2. **File:** `apps/moonshroud/src/review.mjs:49, 154, 170`: look reviewers up with `Object.hasOwn(REVIEWERS, req.method)` (or a `Map`), and add a test that `constructor` / `__proto__` review as blocked. (F2)
3. **File:** `apps/moonshroud/src/review.mjs:140-145`: treat a `presentCredential` with no origin as "— reject" (high), and add to the invented list on every review: "the origin shown is the one the browser would observe; in this simulator it is sample data". (F3)
4. **File:** `apps/moonshroud/src/review.mjs:56-57`: "the site learns a wallet is present on the network asked for; address reads (`getShieldedAddresses`, `getUnshieldedAddress`) are separate requests reviewed on their own". (F4)
5. **File:** `apps/moonshroud/src/review.mjs:139`: "your identity behind the credential — beyond the shared items above, the verifier learns only the yes/no"; and add a "no claim named — reject" warning when `params.claim` is missing. (F5)
6. **File:** `apps/moonshroud/index.html:82-83`: give Reject the primary style (or neither), matching the default-reject flag. (F6)
7. **File:** `ideas/backlog.md:23`, `apps/idea-lab/projects.mjs:248-268`: "Building — slices 1–7 merged (review core, review-screen UI, MV3 shell, simulated mediation, local vault core + surface; PRs #287, #291, #292, #298, #301, #303)" and link `apps/moonshroud/`. (F7)
8. **File:** `apps/moonshroud/src/review.mjs:59`: "your other sites' data — the review sees only this connector request". (F8)
9. **File:** `apps/moonshroud/README.md:1, 5`: "# Moonshroud — simulated review core, review screen, extension shell and local vault (slices 1–7)". (F9)

Owners: items 1–6, 8 and 9 sit in `apps/moonshroud/` (Muse's lane; this sweep is proposal-only, so a follow-up slice is needed; items 1, 2, 3 and 5 are code changes). Item 7 sits in the backlog / Ideas lane.

## NOT verified

- **Wallet, proof server, testnet:** I ran no wallet, proof generation, proof server (`:6301`), indexer or Preview / Preprod (testnet) deployment. The app has none and this sweep added none.
- **Real connector behaviour:** I checked method names against the 4.1.0 type declarations only; I did not run a real Midnight wallet extension to see which calls a live site makes.
- **Browser render:** no browser test exists for this app; I read `index.html` and `shroud-ui.js` and did not render the page in a browser.
- **Extension shell, mediation layer and vault:** slices 3–7 are GROK-58 / GROK-59 scope and were not swept here beyond the page copy they add.
- **CI app job:** no workflow runs `apps/moonshroud` tests, so the app counts are local only.

---

Tip the builder — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000)

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
