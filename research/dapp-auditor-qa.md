# GROK-45 — "What Does This dApp See?" (Dapp Auditor) app docs and copy-accuracy sweep

**Checked:** 2026-11-29, about 17:45–18:30 CT (America/Chicago, UTC-6).
**Checked by:** Victor (Grok swarm, engineer seat).
**Under test:** `apps/dapp-auditor/` as it stands on `main` @ a46fbf4: `README.md`, `index.html`, `auditor-ui.js`, `src/auditor.mjs`, `src/samples.mjs`, `package.json`, `tests/auditor.test.mjs`, `tests/ui.test.mjs` and `tests/auditor.browser.mjs` (backlog idea #7 — analyser CLAUDE-AUDIT-1 and paste-in UI CLAUDE-AUDIT-2). Also checked, because they describe the app publicly: the hub card (`sites/hub/index.html:297-311`), the Ideas page entry (`apps/idea-lab/projects.mjs:116-135`; `scripts/build-idea-pages.mjs:18, 32`) and backlog row #7 (`ideas/backlog.md:15`).
**Networks:** nothing in this sweep touched a chain, wallet, indexer or proof server (the stack's proof server is reached on `:6301` in this repo; nothing here calls it). The app itself has no contract, no simulated ledger and no network code: it is a JavaScript text analyser. No live Preview (testnet) run exists for it and none is claimed. Preview and Preprod are **testnets**; no app surface names either.
**Compared against:** the analyser source, the app tests, my own read-only probes (section 3), and compiles of the two built-in samples with `compact compile +0.36.1 --skip-zk` (language 0.28.0). Pins from the verified ledger 9 pin sheet ([`stack-versions.md`](stack-versions.md)): Compact 0.36.1 (language 0.28.0, Compact runtime 0.21.0), Midnight.js 5.0.1, Wallet SDK 2.0.1, DApp Connector 4.1.0, proof server 9.0.2, indexer 4.4.101, ledger 9. The samples declare `pragma language_version 0.28;`, which matches.

Method: the GROK-10 / GROK-14 / GROK-26 / GROK-43 method ([`blackbox-qa.md`](blackbox-qa.md), [`eligibility-qa.md`](eligibility-qa.md), [`payroll-qa.md`](payroll-qa.md)): every claim and label checked against the code it rests on, with `file:line` evidence. This is a read-only audit: I did not change `apps/dapp-auditor/`, `sites/`, `scripts/`, `apps/idea-lab/` or `ideas/`. Every fix below is a **proposal only**.

**Update 2026-12-25 (AUDIT-FLOW-1):** F1–F7 and F10 are resolved in `apps/dapp-auditor/`. The auditor now parses each circuit and follows witness values through variables, tuples, structs, arithmetic, casts and helper circuits, lists only asserts that depend on a witness under PROVE, and reports code it cannot follow instead of calling its witnesses private. The credential sample compiles with Compact 0.36.1. The rest of this brief, including its line numbers and probes, describes the app as it was when checked. F9 (Ideas page and backlog wording) is outside that change.

**Packet wording, noted rather than assumed.** The packet calls the app "contract core + simulator UI". In the code there is no Compact contract and no simulator: `src/auditor.mjs` reads contract *source text* with regular expressions and `index.html` is a paste-in page over it. So "simulated labelled simulated" has nothing to apply to here; the matching honesty line is "No wallet, no network, no chain" (`index.html:38`), and it is true.

## Summary

- **10 findings: 1 High, 4 Medium, 5 Low.** No footer, pin, network-label, Tip-wording or personal-information defect. Both footers are byte-exact with @kshot9000 and the independence line.
- **Static analysis is never sold as a safety guarantee.** README 19-28 ("never 'this dApp is safe'"), the hero flag "Static heuristic read — not a security proof" (`index.html:36`), the note at `index.html:40`, the How section (`index.html:97, 105`), the report header (`src/auditor.mjs:164`) and the clean-report line (`auditor-ui.js:68`) all say it. PASS.
- **High (F1):** the **KEEP PRIVATE** bucket is wider than the check behind it. The README defines it as witnesses that "never appear inside a `disclose()` call" (README 12-13) and the page heads it "never disclosed in the source" (`index.html:83`), but the code only flags a witness that is the *whole, bare* argument of `disclose()` (`src/auditor.mjs:115`). My probes P1, P2 and P5 publish a witness's raw value through `disclose([s(), s()])`, `disclose(amt() + 0)` and `const v = s(); pub = disclose(v);`: no warning, and the witness is listed as kept private. The How section states the narrow rule correctly (`index.html:102`); the README and the bucket heading do not.
- **Medium (F2):** the "bare witness" test is a prefix/suffix regex, so `disclose(holderPurpose() == disclose(purpose))` in this repo's own NightWard contract (`apps/nightward/contract/nightward.compact:129-130`) is reported as "the raw private value itself becomes public". It publishes only the comparison result, which is the case the code comment at `src/auditor.mjs:109-114` says must not be flagged. A false condemnation of a sibling app.
- **Medium (F3):** **PROVE** means only "the circuit calls a witness and contains an `assert(` somewhere" (`src/auditor.mjs:100`). It does not check that the assert uses the witness, or that the witness is not disclosed (P6), yet the report says "the verifier learns the outcome, not the inputs" (`src/auditor.mjs:176`; `auditor-ui.js:61`).
- **Medium (F4):** the credential sample does not compile with Compact 0.36.1 (`path.isValid()` at `src/samples.mjs:28`), and no surface says the samples are uncompiled sketches. **Medium (F8):** the hub card still says "Idea" / "Audit tool concept" and promises inspection of events, fee spends and verifier inputs the tool never reads.
- **Live status:** honest. No surface claims a deployment, a Preview (testnet) run or a live result; README 27-28 says "no live chain, wallet or network is involved in any way", and the browser test enforces no off-origin requests (`tests/auditor.browser.mjs:51`).

## 1. Analysis surface vs the code

| # | Claim (where) | Code | Tests | Result |
| --- | --- | --- | --- | --- |
| A1 | SHARE = ledger fields plus every value passed through `disclose()` (README 7-8; `index.html:100`) | ledger regex `src/auditor.mjs:78`; `discloseArgs` 60-69 collects every `disclose(` argument; `share` 151 | `auditor.test.mjs:43` | PASS |
| A2 | PROVE = circuits that read witnesses and gate on `assert()`; "the verifier learns the outcome, not the inputs" (README 9-11; `index.html:101`) | `provesWithPrivateInput` 100: any witness call in the body **and** any `assert(` in the body; no link between the two | `auditor.test.mjs:49` | PASS (notes: F3) |
| A3 | KEEP PRIVATE = witnesses that "never appear inside a `disclose()` call" and are never written raw to a ledger field (README 12-13); "never disclosed in the source" (`index.html:83`; `src/auditor.mjs:179`) | `keepPrivate` 144-145 drops only witnesses flagged by the two warnings; the disclose check at 115 is bare-whole-argument only | `auditor.test.mjs:49, 59` | FAIL (F1) |
| A4 | KEEP PRIVATE = witnesses "never passed bare to `disclose()`" (`index.html:102`) | as A3 | as A3 | PASS (this is the honest wording) |
| A5 | Warning 1: a witness passed bare to `disclose()` (README 15-16; `index.html:103`) | regex `^w\s*\([\s\S]*\)$` at 115: matches any argument that *starts* with `w(` and *ends* with `)` | `auditor.test.mjs:65` | PASS (notes: F2 false positive) |
| A6 | Warning 2: a ledger write whose statement mentions a witness with no hash / commitment step (README 16-17; `index.html:103`) | 128-141: per `;`-split statement; suppressed if the statement matches `HASHY` (23) anywhere, including identifier substrings such as `commitments`, or contains any `disclose(` | `auditor.test.mjs:59` | PASS (notes: F5, F6) |
| A7 | "does not compile the contract … does not run any circuit" (README 21-23; `index.html:97`; `src/auditor.mjs:14-16`) | no toolchain import; text only | — | PASS |
| A8 | Report items rendered with `textContent` only; no fetch / XHR / WebSocket (README 46-48) | `auditor-ui.js:19-28` | `ui.test.mjs:43`; `auditor.browser.mjs:51` | PASS |
| A9 | The page and the tests use the same analyser (README 41-43) | `auditor-ui.js:8-9` imports `./src/auditor.mjs` | `ui.test.mjs:43` | PASS |
| A10 | The guard tests audit NightAttest, NightPass and Silent Gavel and "the credential-secret witnesses must stay private in all of them" (README 35-38) | `auditor.test.mjs:80-91` check `holderSecret` in two; `auditor.test.mjs:93-101` (Silent Gavel) asserts nothing about `keepPrivate` | — | PASS (notes: F7) |
| A11 | "Contracts are labelled by the file they came from" (README 27) | the label is a free-text input (`index.html:53-54`) with fallback `"contract"` (`auditor-ui.js:42`) | — | FAIL (F10) |

## 2. Honesty labels, samples, pins, footers

| # | Check (where) | Result |
| --- | --- | --- |
| H1 | Not a safety guarantee: README 19-28, `index.html:7, 36, 40, 97, 105`, `src/auditor.mjs:164, 184`, `auditor-ui.js:68` | PASS |
| H2 | Samples labelled as samples: the crates stand under "Four samples written for this page, or your own contract." (`index.html`); names `sample-credential.compact` / `sample-leaky.compact`; `src/samples.mjs:1-4` "small, synthetic, and written for this tool … Neither is a shipped contract" | PASS (notes: F4, F5 — not stated that neither compiles) |
| H3 | No analysed dApp endorsed or condemned beyond the check: the page judges only pasted text; the clean-report line limits itself to "the two checked leak shapes" | PASS on the page; F2 is a false condemnation the code itself produces for NightWard |
| H4 | Live status: no deployment, Preview (testnet) run or live data claimed anywhere | PASS |
| H5 | Simulated / testnet labels: no simulated ledger exists; no Preview or Preprod mention on any app surface | PASS (n/a) |
| H6 | Pins: samples and test fixtures use `pragma language_version 0.28;` (language 0.28.0); no other version is named | PASS |
| H7 | README footer (README 71-75) and page footer (`index.html:112-115`): both addresses byte-exact, @kshot9000, independence line; "Support this work" wording, no forbidden donation wording | PASS |
| H8 | Personal information: none on any app surface | PASS |
| H9 | Hub card, Ideas page and backlog describe the built tool | FAIL (F8, F9) |

## 3. My probes (own observation, not committed)

Run with `node` against `src/auditor.mjs` on `main` @ a46fbf4. Header for P1–P6: `export ledger pub: Bytes<32>; export ledger commitments: Set<Bytes<32>>; export ledger n: Uint<64>; witness s(): Bytes<32>; witness amt(): Uint<64>;`.

| # | Circuit body | Auditor output |
| --- | --- | --- |
| P1 | `const x = disclose([s(), s()]);` | no warning; KEEP PRIVATE lists `s` |
| P2 | `const v = s(); pub = disclose(v);` | no warning; KEEP PRIVATE lists `s` (raw value written to the ledger) |
| P3 | `commitments.insert(disclose(s()));` | `witness-disclosed` — correct |
| P4 | `commitments.insert(s());` | no warning (`HASHY` matches the field name `commitments`); compactc would reject this source anyway |
| P5 | `n = disclose(amt() + 0);` | no warning; KEEP PRIVATE lists `amt` |
| P6 | `const a = amt(); assert(x > 0, "x"); n = disclose(a);` | PROVE: "circuit c proves using private input(s): amt"; KEEP PRIVATE lists `amt` |
| P7 | Every `apps/*/contract/*.compact` on main (9 files) | 0 warnings for blackbox, eligibility, escrow, nightattest, nightpass, payroll, silent-gavel; NightWard 2 × `witness-disclosed` (`requireScope`: `holderPurpose`, `holderCriteriaClass`) — false positives (F2); ROSCA 1 × `witness-disclosed` (`requireMember`: `memberSlot`, `rosca.compact:109` `disclose(memberSlot())`) — a true bare disclosure |
| P8 | `compact compile +0.36.1 --skip-zk` on both samples | credential sample: error at sample line 21 "expected left-hand side of . to have an ADT or contract type, received struct MerkleTreePath…" (`path.isValid()`); with that line replaced by `assert(path.leaf == keyOf(holderSecret()), …)` it compiles. Leaky sample: error at line 10 "potential witness-value disclosure must be declared but is not" (`lastSecret = mySecret();`) |

## 4. Tests

- `apps/dapp-auditor`: `npm test` → **15 tests, 15 pass, 0 fail**; `npm ci` then `npm run test:browser` (Playwright 1.62.1, Chrome) → **3 tests, 3 pass, 0 fail**.
- Root `npm test` with the claim commit only → **321 tests, 321 pass**; with this brief and `tests/dapp-auditor-qa.test.mjs` → **327 tests, 327 pass, 0 fail**.
- Note: `.github/workflows/dapp-auditor.yml` runs only on changes under `apps/dapp-auditor/**`, so CI on this docs-only PR does not re-run the app tests. The app counts above are my local runs.

## 5. Findings

| # | Severity | Where | Finding |
| --- | --- | --- | --- |
| F1 | High | **RESOLVED 2026-12-25.** `apps/dapp-auditor/README.md:12-13`; `apps/dapp-auditor/index.html:83`; `apps/dapp-auditor/src/auditor.mjs:115, 144-145, 179` | KEEP PRIVATE overstates the check. Only a witness that is the whole bare argument of `disclose()` is caught; a witness disclosed inside a tuple or arithmetic (P1, P5) or through a local alias (P2) is listed as "never disclosed in the source". A privacy tool labelling a published value as private is the worst way for it to be wrong. |
| F2 | Medium | **RESOLVED 2026-12-25.** `apps/dapp-auditor/src/auditor.mjs:109-115`; `apps/nightward/contract/nightward.compact:129-130` | The bare-witness regex matches any argument that starts with `w(` and ends with `)`, so `disclose(holderPurpose() == disclose(purpose))` is reported as the raw value becoming public (P7). This contradicts the code's own comment and falsely condemns NightWard. |
| F3 | Medium | **RESOLVED 2026-12-25.** `apps/dapp-auditor/src/auditor.mjs:100, 176`; `apps/dapp-auditor/README.md:9-11`; `apps/dapp-auditor/index.html:101`; `apps/dapp-auditor/auditor-ui.js:61` | PROVE is "witness call + any `assert(`" in the same body. It does not tie the assert to the witness or rule out the witness being disclosed (P6), but the copy says "the verifier learns the outcome, not the inputs". |
| F4 | Medium | **RESOLVED 2026-12-25.** `apps/dapp-auditor/src/samples.mjs:28`; `apps/dapp-auditor/README.md:43-45`; `apps/dapp-auditor/index.html:49` | The credential sample, presented as "a credential contract that keeps its secrets private", does not compile with Compact 0.36.1 (`path.isValid()` is not a member of `MerkleTreePath`; P8). No surface says it is an uncompiled sketch. |
| F5 | Low | **RESOLVED 2026-12-25.** `apps/dapp-auditor/README.md:15-17`; `apps/dapp-auditor/src/samples.mjs:45` | Warning 2 targets source the compiler already rejects: compactc 0.36.1 refuses `lastSecret = mySecret();` with "potential witness-value disclosure must be declared" (P8). Not wrong, but the README should say so; for compilable code the useful output is the list of declared `disclose()` calls. |
| F6 | Low | **RESOLVED 2026-12-25.** `apps/dapp-auditor/src/auditor.mjs:23, 132` | `HASHY` is a substring match on the whole statement, so an identifier containing `commitment` (e.g. a `commitments` field) suppresses warning 2 (P4). |
| F7 | Low | **RESOLVED 2026-12-25.** `apps/dapp-auditor/README.md:35-38`; `apps/dapp-auditor/tests/auditor.test.mjs:80-101` | README says the secret witnesses must stay private in all three audited contracts; the Silent Gavel test checks no `keepPrivate` entry. The newer repo contracts (escrow, eligibility, payroll, blackbox, nightward, rosca) are not in the guard set, which is how F2 went unnoticed. |
| F8 | Medium | RESOLVED 2026-12-23 by HUB-REBUILD-1 (the hub entry says it reads source text and can miss leaks, and links the hosted tool); originally `sites/hub/index.html:297-311` | The hub card says status "Idea", "Audit tool concept", and lists inspection of "events", "fee spends and accompanying public metadata" and "requested fields vs the verifier's public inputs". The built tool reads Compact source text only, and the card does not link to it. |
| F9 | Low | `apps/idea-lab/projects.mjs:116-135`; `scripts/build-idea-pages.mjs:18, 32`; `ideas/backlog.md:15` | The Ideas page describes a different tool (a declared field list against "a sample observed transcript" / "a sample session") with status "Interactive concept". Backlog row #7 still says "Idea" although the analyser and UI are built. |
| F10 | Low | **RESOLVED 2026-12-25.** `apps/dapp-auditor/README.md:27` | "Contracts are labelled by the file they came from" — the label is whatever the user types into the name field (default `my-contract.compact`); nothing ties it to a file. |

## 6. Fix list (proposals only, not applied)

1. **File:** `apps/dapp-auditor/README.md:12-13`, `apps/dapp-auditor/index.html:83` and `apps/dapp-auditor/src/auditor.mjs:179`: "KEEP PRIVATE — witnesses never passed bare to `disclose()` and never written raw to a ledger field in the same statement. A witness disclosed inside a larger expression or through a local variable is not caught; check every SHARE entry." Code follow-up: treat any `disclose()` argument that mentions a witness call (or a local bound to one) without a hash step as a warning. (F1)
2. **File:** `apps/dapp-auditor/src/auditor.mjs:115`: match a bare call only when the balanced call starting at the witness name ends at the end of the argument (use `balanced()`), and add NightWard's `requireScope` as a no-warning guard test. (F2)
3. **File:** `apps/dapp-auditor/src/auditor.mjs:176`, `apps/dapp-auditor/auditor-ui.js:61`, `apps/dapp-auditor/README.md:9-11`, `apps/dapp-auditor/index.html:101`: "Circuit X reads private input(s) … and contains assert() checks — the heuristic does not confirm what each check proves." (F3)
4. **File:** `apps/dapp-auditor/src/samples.mjs:28`: replace `path.isValid()` with a compiling membership check, or label both samples "illustrative — not compiled" in `README.md:43-45` and `index.html:49`. (F4)
5. **File:** `apps/dapp-auditor/README.md:15-17`: add "The Compact compiler already rejects an undeclared witness flow to the ledger; this warning is for drafts that have not been compiled." (F5)
6. **File:** `apps/dapp-auditor/src/auditor.mjs:23`: match hash calls (`persistentHash<`, `transientCommit<`, …) as calls, not substrings of identifiers. (F6)
7. **File:** `apps/dapp-auditor/README.md:35-38` and `apps/dapp-auditor/tests/auditor.test.mjs:93-101`: assert the Silent Gavel bid witness in `keepPrivate`, or reword the README to "Silent Gavel: no raw-bid warning"; extend the guard set to the other shipped contracts. (F7)
8. **File:** `sites/hub/index.html:298-311`: status "Built", honesty line "Static source read · not a security proof · runs in your browser", drop the events / fee-spend / verifier-input rows, and link `apps/dapp-auditor/`. (F8)
9. **File:** `apps/idea-lab/projects.mjs:116-135`, `scripts/build-idea-pages.mjs:18`, `ideas/backlog.md:15`: describe the built source-text auditor; backlog status "Built (CLAUDE-AUDIT-1 + CLAUDE-AUDIT-2)". (F9)
10. **File:** `apps/dapp-auditor/README.md:27`: "Reports are labelled with the name you type." (F10)

Owners: items 1–7 and 10 sit in `apps/dapp-auditor/` (this sweep is proposal-only, so a follow-up packet is needed; items 1, 2 and 6 are code changes). Items 8 and 9 sit in Sol's hub and Ideas lane.

## NOT verified

- **Wallet, proof server, testnet:** I ran no wallet, proof generation, proof server (`:6301`), indexer or Preview / Preprod (testnet) deployment. The app has none and this sweep added none.
- **Completeness of the heuristic:** probes P1–P8 show specific misses and false positives; I did not try to enumerate every Compact construct (structs, `for` loops, nested modules, string literals containing `//` or `witness`) the regexes might misread.
- **Compiled samples beyond P8:** I compiled the samples with `--skip-zk` only; no keys or proofs were generated.
- **Hosted copy:** the auditor page is not in the Pages build (`compiledApps` lists only nightpass and silent-gavel), so no hosted copy exists to compare. I read the hub card from source only.
- **CI app job:** `dapp-auditor.yml` does not run on this docs-only PR, so the app counts are local only.
- **Accessibility:** nothing beyond the existing browser test.

---

Tip the builder — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000)

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
