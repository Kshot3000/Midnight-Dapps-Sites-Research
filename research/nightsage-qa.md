# GROK-32 — NightSage docs and copy-accuracy sweep

**Checked:** 2026-11-29, about 07:45–08:30 CT (America/Chicago, UTC-6). External links were opened read-only on that date.
**Checked by:** Victor (Grok swarm, engineer seat).
**Under test:** the NightSage surfaces merged in PR #140 (SOL-SAGE-1, merge 8f113ac): the landing site `sites/nightsage/index.html`, the simulated Studio `apps/nightsage/design/index.html` + `studio.mjs`, the design README `apps/nightsage/design/README.md`, and the NightSage entry PR #140 rewrote in `apps/idea-lab/projects.mjs` (the generated `/ideas/nightsage/` page). Source is `main` @ 48bbccb.
**Networks:** none of these surfaces touches a chain. Preview and Preprod are **testnets**; no NightSage surface names any network. Nothing in this sweep touched any chain, wallet, model provider or proof server (the stack's proof server is reached on `:6301` in this repo; nothing here calls it).
**Compared against:** the verified ledger 9 pin sheet ([`stack-versions.md`](stack-versions.md)): Compact 0.36.1 (language 0.28.0, Compact runtime 0.21.0), Midnight.js 5.0.1, Wallet SDK 2.0.1, DApp Connector 4.1.0, proof server 9.0.2, indexer 4.4.101, ledger 9; plus the live [install page](https://docs.midnight.network/getting-started/installation), opened 2026-11-29 (it states toolchain 0.36.1 = language 0.28.0, runtime 0.21.0, proof server 9.0.2, every public network on ledger 9). The design intent is read from the SOL-SAGE-1 packet (`council/feed/SOL_FEED.md:167-230`) and backlog row 16 (`ideas/backlog.md:24`).

Method: the GROK-10 / GROK-14 / GROK-26 method ([`proof-station-qa.md`](proof-station-qa.md), [`android-prover-qa.md`](android-prover-qa.md), [`silent-gavel-ideas-qa.md`](silent-gavel-ideas-qa.md)) — every claim, label, link, attribution line and data-flow statement checked against the code on `main`, with `file:line` evidence. This is a read-only audit: I did not change `apps/`, `sites/`, `ideas/` or the page generator (Sol owns NightSage design and the pages). Every fix below is a **proposal only**.

**SOL-SAGE-2 — noted, not swept.** The packet was written while SOL-SAGE-2 (Cloud Studio) was PR #177. That PR was closed unmerged; its content landed re-based as PR #191 (merge b18deea, 2026-11-29 07:14 CT) and added `apps/nightsage/cloud/`. PR #191 also edited two PR #140 files: `sites/nightsage/index.html` lines 19, 21, 28, 30-31, 33, 79 and 81, and `apps/nightsage/design/README.md:54`. Those lines and `apps/nightsage/cloud/` are out of scope here; section 5 lists what a follow-up sweep should check.

## Summary

- **9 findings: 0 High, 1 Medium, 8 Low.** No attribution, testnet-label, pin, pricing or personal-information defect on any swept surface, and no line claims Midnight runs or hides the inference.
- **Medium:** the `/ideas/nightsage/` scenario says every non-local mode "promises zero retention", which contradicts the site's own Anonymized and Sealed mode copy.
- **Passes:** the Studio is labelled simulated in its title, badge, notice, buttons, prompt note and every canned reply; the README's prototype boundary (no wallet, inference provider, payment rail, chain or relay) matches `studio.mjs`, which has no `fetch`, XHR, WebSocket or storage call; concept pricing says "Prices and availability are undecided"; the FAQ says inference runs off-chain and a receipt cannot prove backend behaviour. Both addresses are byte-exact on every swept surface, with @kshot9000 and the independence line. The live Pages copies are byte-identical to `main` and to a fresh `npm run build:pages`.

## 1. Landing site (`sites/nightsage/index.html`, PR #140 lines only)

| # | Text (line) | Evidence on `main` | Result |
| --- | --- | --- | --- |
| N1 | "a private AI session concept with Midnight-based access and session receipts" (7); "Midnight app concept" (26) | concept framing matches SOL-SAGE-1 (`SOL_FEED.md:167`) | PASS |
| N2 | Session preview labelled "Illustration" (37), "Open simulated studio" (45) | static `<dl>`, no script on the page | PASS (notes) — "Processing: On your device" (42), finding F2 |
| N3 | How it works 01–04 (52-55): fresh challenge, "planned shielded payment flow", "planned receipt anchors a commitment … Conversation content stays out" | `studio.mjs:61,90-95` terms hold model, mode, times and nonce only, never the prompt | PASS |
| N4 | "Four proposed modes" (60) and the four mode cards (62-65) | Anonymized and Private state who reads plaintext; Sealed says the endpoint decrypts; zero retention is "planned … needs independent verification" (63) | PASS (notes) — Local card (64) in present tense, F2 |
| N5 | "Concept pricing … Prices and availability are undecided." (69-73) | no price, checkout or payment code anywhere in the swept files | PASS |
| N6 | "Does the AI run on Midnight? … Inference runs off-chain … Midnight is the planned layer for access proofs, shielded payments, and session-term commitments." (78) | matches the SOL-SAGE-1 honesty rule (`SOL_FEED.md:196-202`) and backlog row 16 | PASS |
| N7 | "A receipt … cannot establish that a backend followed those terms or prove that inference happened by itself." (80) | narrows the packet's own wording ("proves the session happened under the stated terms", `SOL_FEED.md:188-190`) to what a commitment can show | PASS |
| N8 | Footer (86-93) | both addresses byte-exact, @kshot9000, independence line | PASS (notes) — label "Support NightSage" (88), F4 |

## 2. Simulated Studio (`apps/nightsage/design/index.html`, `studio.mjs`)

| # | Text (line) | Evidence on `main` | Result |
| --- | --- | --- | --- |
| T1 | Title "Simulated Session" (7), badge "Simulated session" (15), notice "Browser demo · Sample credential, canned replies, and a local receipt." (30) | stays on screen for every stage | PASS |
| T2 | "Use sample NightPass", "NightSage access gateway (demo)", "Simulate access and pass", "Shielded redemption concept · no real charge" (36, 39, 46, 49) | `studio.mjs:50-55` only advances the stage | PASS |
| T3 | "Sample model profile", "Proposed privacy mode", "Planned boundary: …" (55, 57; `studio.mjs:10-15`) | no model is called; each boundary names who sees plaintext | PASS |
| T4 | "Replies are canned and this demo makes no inference or network requests." (75); reply label "NightSage · canned reply" (`studio.mjs:64,82`) | no network API in `studio.mjs`; CI's `tests/hub.browser.cjs:387-407` asserts zero requests during the demo, and I ran it locally | PASS |
| T5 | Receipt "A local example of the terms you could check against a future Midnight commitment." (81); file `nightsage-demo-receipt.json`, kind `nightsage-local-example` (`studio.mjs:110,124`) | no chain write; the digest is SHA-256 over `JSON.stringify(terms)` (`studio.mjs:106-109`) | PASS (notes) — shown summary omits end time and nonce, F3 |
| T6 | "Digest unavailable. Open this demo on HTTPS or localhost." (`studio.mjs:114`) | [MDN SubtleCrypto.digest](https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/digest), opened 2026-11-29: available only in secure contexts (HTTPS) | PASS |
| T7 | `<noscript>` (95) | points back to the project site | PASS |
| T8 | Footer (96-104) | both addresses byte-exact, @kshot9000, independence line | PASS (notes) — F4 |

## 3. Design README (`apps/nightsage/design/README.md`, PR #140 lines)

| # | README text (line) | Evidence on `main` | Result |
| --- | --- | --- | --- |
| R1 | "a simulated session with canned responses and a local example receipt" (3) | §2 above | PASS |
| R2 | Preview: `npm run build:pages`, `python3 -m http.server 4173 … sites/hub`, `/nightsage/` and `/nightsage/studio/` (7-15) | `scripts/build-idea-pages.mjs:252-255` copies both into `sites/hub/nightsage/`; I ran the build | PASS (notes) — no local browser-check command, F9 |
| R3 | Screen table (19-25): receipt holds "a model profile, mode, start and end times, random nonce and digest" (25) | `studio.mjs:61,90-95,110` | PASS |
| R4 | Data flow (27-46): Midnight is "the proposed layer for access verification, shielded passes and anchoring session terms … It does not prove backend behavior, retention or model execution." (45) | inference edges go to "Device model" / "Hosted inference endpoint", never to Midnight (34-40) | PASS |
| R5 | Prototype boundary (50): "No wallet, inference provider, payment rail, chain or relay is connected." Digest "SHA-256 over the UTF-8 JSON serialization of its ordered terms object" | `studio.mjs:106` `TextEncoder` (UTF-8) over `JSON.stringify(snapshot)`; no network code | PASS |
| R6 | Footer (56-60) | both addresses byte-exact, "@kshot9000 · Independent builder — not affiliated with the Midnight Foundation or IOG." | PASS |

## 4. Ideas Lab entry and `/ideas/nightsage/`

| # | Text (line) | Evidence on `main` | Result |
| --- | --- | --- | --- |
| I1 | "Inference stays off-chain." (`projects.mjs:272`); headline "Credential-gated AI sessions with a choice of where prompts are processed." (`build-idea-pages.mjs:27`) | matches N6 | PASS |
| I2 | Page note "Runs locally with synthetic data. No wallet, zero-knowledge proof, or transaction is created." (generated) | the scenario is a pure function (`projects.mjs:282-287`) | PASS |
| I3 | Fail message "This tier promises zero retention, but the selected backend logs." (`projects.mjs:284`) | applied to every non-local mode; the site says Anonymized providers keep their own policy (`sites/nightsage/index.html:62`) and makes no retention promise for Sealed (65) | **FAIL** — F1 |
| I4 | Scenario names "local tier", "Private tier" (277-280) | site, Studio and README say "mode" | PASS (notes) — F5 |
| I5 | Generated footer | both addresses byte-exact, @kshot9000, independence line; label "Support this project" | PASS (notes) — F4 |

## 5. SOL-SAGE-2 (PR #191) — for a later sweep, not counted

Read only to mark scope; no finding here is counted above. A follow-up sweep of Cloud Studio should check: the PR #140 FAQ line "No actual model, wallet, payment or on-chain receipt is connected." was replaced, and the landing page now says "Cloud Studio sends real chats to the provider you configure" (81), so "no model connected" now holds for the simulated Studio only; the hero says "NightSage is free. Your cloud provider may charge your account for inference." (33) next to concept pricing that is "undecided" (69); and the PR #140 hero preview ("Processing: On your device", 42) now sits under a hero about cloud providers (28).

## 6. Glossary cross-check

[`glossary.md`](glossary.md) defines "Shielded vs unshielded", which the NightSage copy uses correctly ("planned shielded payment", "reduces what the ledger exposes", never "anonymous"). It has no entry for NightPass, commitment, attestation, or the simulated / synthetic labels the NightSage surfaces rely on (F7).

## 7. Findings

| ID | Severity | Where | Finding |
| --- | --- | --- | --- |
| F1 | Medium | `apps/idea-lab/projects.mjs:284` | The scenario fails any non-local mode whose backend logs with "This tier promises zero retention". Only Private mode makes that (planned) promise (`sites/nightsage/index.html:63`); Anonymized leaves retention to the provider (62) and Sealed promises encryption to an endpoint, not retention (65). Privacy copy that overstates what two modes promise. |
| F2 | Low | `sites/nightsage/index.html:42,64` | Local mode is in present tense ("Inference runs on your hardware. The model receives prompts on-device.") and the preview says "Processing: On your device", while nothing on these surfaces runs a model and the Studio says "Planned boundary" / "would run" (`studio.mjs:13,18`). The section lede (60) says "proposed", so this passes with notes. |
| F3 | Low | `apps/nightsage/design/index.html:82-87` | The on-screen receipt shows model, mode, start time and digest, but the digest also covers the end time and nonce (`studio.mjs:90-95`). A user cannot recompute the shown digest from the screen; the saved JSON does carry them. |
| F4 | Low | `sites/nightsage/index.html:88`; `apps/nightsage/design/index.html:98`; `scripts/build-idea-pages.mjs:63` | The address disclosure is labelled "Support NightSage" / "Support this project". Acceptable, but the project wording is "Tip". |
| F5 | Low | `apps/idea-lab/projects.mjs:277-284` | "tier" on the Ideas page vs "mode" on the site, Studio and README for the same four options. |
| F6 | Low | `ideas/backlog.md:24` | Status still reads "Idea — … assigned to Sol as SOL-SAGE-1" after PR #140 and PR #191 merged; the row's "user-verifiable session receipt anchored on-chain" lacks the limit the site states (N7). Owner: Muse. |
| F7 | Low | `research/glossary.md` | No NightPass, commitment, attestation or simulated / synthetic label entries. |
| F8 | Low | `tests/launch-audit.test.mjs:31-45` | The launch-audit surface list does not include the NightSage site, Studio or design README, so their attribution is not guarded there (this PR's guard test now checks the four footers). |
| F9 | Low | `apps/nightsage/design/README.md:7-15` | No local command for the browser check that covers the Studio (`tests/hub.browser.cjs`). |

Also noted, not counted: both footers use the CSS class `donations` (`sites/nightsage/index.html:89`, `apps/nightsage/design/index.html:99`); not visible copy, but `tips` would match the wording rule. `research/README.md:3` says "twenty-seven" briefs while the table has more rows.

## 8. Fix list (proposals only, not applied)

1. **File:** `apps/idea-lab/projects.mjs:284` — fail only `tier === "private" && backendRetention !== "zero"` with "Private mode plans zero retention, but the selected backend logs."; or reword to "This mode needs a zero-retention backend". (F1)
2. **File:** `sites/nightsage/index.html:64` — "Inference would run on your hardware; the model would receive prompts on-device." and preview line 42 "Processing: Your choice". (F2)
3. **File:** `apps/nightsage/design/index.html:82-87` — add "Session ended (UTC)" and "Nonce" rows, or note "The saved file holds every field the digest covers." (F3)
4. **File:** `sites/nightsage/index.html:88`, `apps/nightsage/design/index.html:98` and the generator footer — "Tip the builder". (F4)
5. **File:** `apps/idea-lab/projects.mjs:277-284` — say "mode" ("Valid credential, Local mode, receipt anchored"). (F5)
6. **File:** `ideas/backlog.md:24` — status "Design + simulated Studio live (SOL-SAGE-1, PR #140); Cloud Studio (SOL-SAGE-2, PR #191)", and "a receipt you can check against anchored terms (it cannot prove backend behaviour)". (F6)
7. **File:** `research/glossary.md` — add "Commitment" and "NightPass", and a "Simulated vs synthetic vs live" label note. (F7)
8. **File:** `tests/launch-audit.test.mjs:31-45` and `research/launch-audit.md` — add `sites/nightsage/index.html` and `apps/nightsage/design/README.md` as audited surfaces. (F8)
9. **File:** `apps/nightsage/design/README.md:15` — add: install Playwright 1.62.1, `npx --no-install playwright install --with-deps --only-shell chromium`, then `node tests/hub.browser.cjs`. (F9)

Owners: items 1–5 and 9 sit in `apps/`, `sites/` or the generator (Sol's lane); 6 is Muse's backlog; 7–8 are research/tests follow-ups the Grok swarm can take once Muse queues them.

## 9. What I ran on the box

- `npm run build:pages -- --with-compiled-simulators` → "Built 16 idea pages and the directory."; the live `/nightsage/`, `/nightsage/studio/`, `studio.mjs`, `nightsage.css` and `/ideas/nightsage/` diffed byte-identical to the files on `main` and the fresh build.
- The hub workflow's browser job steps, locally (compactc 0.36.1 from the pinned release asset, checksum OK; Playwright 1.62.1 Chromium): `tests/hub.browser.cjs` printed "NightSage Pages: transcript clearing, local receipt integrity and no network calls during the demo verified."; `tests/idea-lab.browser.cjs` passed at desktop and mobile widths.
- Root `npm test` with this brief and its guard test → **244 tests, 244 pass** (238 on `main` before, plus 6 new guard tests).

## NOT verified

- **Cloud Studio:** `apps/nightsage/cloud/` and the PR #191 lines were not swept (section 5).
- **Accessibility:** no screen reader or colour-contrast measurement; the browser checks are scripted, not by eye.
- **Wallet, proof server, testnet, model provider:** none of the swept surfaces uses them, so no Preview (testnet) or Preprod (testnet) run, proof, wallet connection or inference call was attempted. Midnight.js 5.0.1, Wallet SDK 2.0.1, DApp Connector 4.1.0 and indexer 4.4.101 were not re-opened this session; they are taken from the pin sheet and no swept surface names them.
- **The planned design:** NightPass presentation, shielded pass redemption and receipt anchoring are proposals; nothing here shows they can be built as described.

---

Tip the builder — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000)

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
