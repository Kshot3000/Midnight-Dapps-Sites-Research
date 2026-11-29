# GROK-38 — DUST Planner Pro app docs and copy-accuracy sweep

**Checked:** 2026-11-29, about 10:45–11:20 CT (America/Chicago, UTC-6). External sources were opened read-only on that date.
**Checked by:** Victor (Grok swarm, engineer seat).
**Under test:** `apps/dust-planner/` as it stands on `main` @ 2fac2bc: `README.md`, `index.html`, `planner.js`, `dust-model.js`, and `tests/dust-planner.test.mjs`. The app is GROK-2 (PR #14, 2026-11-23), with the grace-period follow-up (PR #35), the a11y fix (GROK-2-a11y, PR #36) and Muse's byline sweep (`30ea058`, 2026-11-29 07:53 CT). Also checked, because they describe the planner publicly: the hub card (`sites/hub/index.html:348-363`), the Ideas page entry (`scripts/build-idea-pages.mjs:21`, `apps/idea-lab/projects.mjs:165-170`) and backlog row #10 (`ideas/backlog.md:18`).
**Networks:** nothing in this sweep touched a chain, wallet, indexer or proof server (the stack's proof server is reached on `:6301` in this repo; nothing here calls it). Preview and Preprod are **testnets**. The planner is a static calculator. Its parameters are the documented initial ledger values, which the official guide also prints from a Mainnet read; neither the app nor I read live parameters from any network.
**Compared against:** the official docs, opened 2026-11-29: [Managing DUST for transaction fees](https://docs.midnight.network/guides/manage-dust) (parameter table, formula table, decay example, Ledger 9 note, error table), [DUST architecture](https://docs.midnight.network/concepts/dust-architecture) (units, initial parameters, spending rules, grace period, registrations and fees), [Ledger 9 upgrade](https://docs.midnight.network/relnotes/ledger-9) and the live [compatibility matrix](https://docs.midnight.network/relnotes/support-matrix); and the verified ledger 9 pin sheet ([`stack-versions.md`](stack-versions.md)): Compact 0.36.1 (language 0.28.0, Compact runtime 0.21.0), Midnight.js 5.0.1, Wallet SDK 2.0.1, DApp Connector 4.1.0, proof server 9.0.2, indexer 4.4.101, ledger 9.

Method: the GROK-10 / GROK-14 / GROK-26 / GROK-32 / GROK-33 / GROK-34 / GROK-35 method ([`blackbox-qa.md`](blackbox-qa.md), [`nightpass-app-qa.md`](nightpass-app-qa.md)) — every claim, number and label checked against the code and the source it rests on, with `file:line` evidence. This is a read-only audit: I did not change `apps/dust-planner/`, `sites/`, `scripts/`, `apps/idea-lab/` or `ideas/`. Every fix below is a **proposal only**.

**Surface state, noted rather than assumed.** No file in `apps/dust-planner/` changed after the packet was written (last commit `30ea058`, before Wave 22). The packet calls the planner a local tool. It is also served from GitHub Pages at `/ideas/dust-planner/planner/` (built by `npm run build:pages`). I fetched that copy on 2026-11-29: `index.html`, `planner.js`, `dust-model.js` and `planner.css` are byte-identical to `main` (see F6).

## Summary

- **7 findings: 0 High, 1 Medium, 6 Low.** No formula, parameter, unit, rounding, pin-number, network-label or personal-information defect. Every output the page shows carries "(modelled estimate)". Both tip addresses are byte-exact on the README and the page footer, with @kshot9000 and the independence line.
- **Medium:** the page footer calls the addresses "donation" addresses (visible text and both copy-button labels). The project wording is "Tip", not "donation". The bytes are right; the word is wrong.
- **Passes:** cap = NIGHT × 5,000,000,000 SPECK per STAR; generation = NIGHT × 8,267 SPECK per STAR per second; time to cap 604,815 s (ρ ÷ g rounded up); time from a value to cap rounded up exactly as the official formula table says; linear decay at the same rate from the spend second, with no grace-period offset, matching the official decay example; the 3-hour `dustGracePeriodSeconds` described as a transaction-timestamp window, which is what both official pages say. Four hand-worked examples match the code and the rendered page to the last SPECK.

## 1. Model vs the official formulas and the code

| # | Claim (where) | Code | Official source | Result |
| --- | --- | --- | --- | --- |
| M1 | Cap is 5 DUST per 1 NIGHT (README 22; `index.html:99`) | `capSpecks = nightStars * NIGHT_DUST_RATIO`, ratio `5_000_000_000n` (`dust-model.js:56, 82-84`) | Manage DUST formula table: cap = `night * nightDustRatio`; architecture: `night_dust_ratio = 5_000_000_000` (5 DUST per NIGHT) | PASS |
| M2 | Generation 8,267 SPECK per STAR per second (`index.html:104, 155`) | `generationPerSecond = nightStars * 8267n` (`dust-model.js:59, 86-88`) | Manage DUST: generation per second = `night * generationDecayRate`; architecture `generation_decay_rate = 8_267` | PASS |
| M3 | Linear ramp to the cap, then hold (README 23) | `min(rate × t, cap)` (`dust-model.js:90-97`) | Architecture: value is the smaller of `N × g × t` and `N × ρ` | PASS |
| M4 | 604,815 s to cap, "about 7 days plus 15 seconds" (`index.html:67, 109, 159`; README 23, 39) | `TIME_TO_CAP_SECONDS = 604815n` (`dust-model.js:62`) | ρ ÷ g = 604,814.6, rounded up to 604,815 (architecture; manage-dust `timeToCapSeconds`, Mainnet read at block 2,809,291). 604,815 = 7 × 86,400 + 15. | PASS |
| M5 | Remaining time to cap (`index.html:109`) | `ceil((cap − v) ÷ rate)` (`dust-model.js:99-110`) | Manage DUST: time from `v` to cap = `(night * nightDustRatio - v) / (night * generationDecayRate)`, rounded up | PASS |
| M6 | Decay at the same rate, starting at the spend instant; DUST still pays fees while it decays (README 25; `index.html:119`) | `secondsToZero = ceil(v ÷ rate)`; `decayedSpecks` subtracts from second 1 (`dust-model.js:112-134`) | Manage DUST decay example: cap at `spentAt`, cap − rate at `spentAt + 1`, zero at `2 * spentAt`; "DUST can still pay fees while it decays." Architecture: decay starts immediately, even mid-generation. | PASS |
| M7 | Grace period is a timestamp window, not a decay delay (README 26, 40, 45-52; `index.html:119, 145, 163`) | `DUST_GRACE_PERIOD_SECONDS = 10800n`, exported, not used in decay (`dust-model.js:71`) | Manage DUST field definition: "the maximum age, measured against the block time, of the time that a transaction's DUST spends and registrations declare"; architecture: accepted "if its timestamp is within this window relative to the block time". Error table: `OutOfDustValidityWindow` (171). | PASS |
| M8 | Units: 1 NIGHT = 1,000,000 STAR; 1 DUST = 10^15 SPECK (README 41) | `STARS_PER_NIGHT`, `SPECKS_PER_DUST` (`dust-model.js:52-53`) | Architecture units section; the whitepaper's 10^6 figure is called non-authoritative there, as the page says (`index.html:132`) | PASS |
| M9 | Spent **or deregistered** NIGHT starts decay (README 25) | — | Manage DUST: deregistration (`deregisterFromDustGeneration`) respends the NIGHT, and the DUST "decay[s] from the block that spent it" | PASS |
| M10 | Ledger 9 left the parameters unchanged (README 43; `index.html:140`) | — | Ledger 9 notes: "The DUST parameters stay the same: 5 DUST per NIGHT at the cap, and about 7 days to reach the cap." Manage DUST: "the grace period stays at 3 hours." | PASS |

### Hand-worked examples

Worked by hand from the official formulas (N in STAR, values in SPECK), then compared with `plan()` in `dust-model.js` and, for E1–E3, with the page rendered in headless Chromium from a local static server. Hand arithmetic, code and rendered page agree exactly.

| # | Input | By hand | Code and rendered page | Result |
| --- | --- | --- | --- | --- |
| E1 | 100 NIGHT, registered, 7 days, spend 0 (the page default) | N = 10^8. Rate = 10^8 × 8,267 = 826,700,000,000 SPECK/s = 0.0008267 DUST/s; × 86,400 = 71.42688 DUST/day. t = 604,800 s < 604,815, so value = 826.7 × 10^9 × 604,800 = 499.98816 DUST; cap 500 DUST; to cap ⌈1.184 × 10^13 ÷ 8.267 × 10^11⌉ = 15 s; to zero if spent now ⌈v ÷ rate⌉ = 604,800 s. | "499.98816 DUST", "500 DUST", "0.0008267 DUST/s, 71.42688 DUST/day", "15 seconds remaining", "604800 seconds (7 days) to zero", each "(modelled estimate)". Matches the architecture page's own 100 NIGHT example (about 827 billion SPECK/s, about 71 DUST/day, 500 DUST cap). | PASS |
| E2 | 1 NIGHT, registered, 3.5 days, planned spend 1 DUST | t = 302,400 s. Value = 10^6 × 8,267 × 302,400 = 2.4999408 DUST; after spend 1.4999408 DUST; to cap after spend ⌈(5 × 10^15 − 1.4999408 × 10^15) ÷ 8.267 × 10^9⌉ = 423,378 s; to cap now 302,415 s; to zero 302,400 s. | "2.4999408 DUST", "1.4999408 DUST", "302415 seconds (3 days, 12 hours, 15 seconds) remaining", "302400 seconds (3 days, 12 hours) to zero"; summary regeneration 423,378 s. | PASS |
| E3 | 250 NIGHT, **unregistered**, 2 days | Spendable value 0. Cap if registered 1,250 DUST; rate 0.00206675 DUST/s; time to cap from empty 604,815 s. | "0 DUST", "1250 DUST", "604815 seconds (7 days, 15 seconds) from empty, if registered", "No DUST to decay"; the "Unregistered NIGHT generates no DUST" alert is shown. | PASS |
| E4 | 10 NIGHT, registered, 14 days (code only) | At cap: 50 DUST. Decay to zero ⌈5 × 10^16 ÷ 8.267 × 10^10⌉ = 604,815 s, which equals `timeToCapSeconds`, as the official example (zero at `2 * spentAt`) requires. | `currentSpecks` 50 DUST, `atCap` true, `decaySecondsIfNightSpentNow` 604,815. | PASS |

Days are converted to whole seconds by truncation (`dust-model.js:226-236`), so 7.000174 days is 604,815 s. That is consistent with the formulas and is not counted as a finding.

## 2. Honesty labels, registration mechanics, pins, footers

| # | Claim | Evidence | Result |
| --- | --- | --- | --- |
| H1 | Every output is a modelled estimate, never live data, a wallet balance or a quote | Every result string ends "(modelled estimate)" (`planner.js:42-62`); banner "not a live wallet or network balance" (`index.html:84`); summary "not a live testnet or mainnet read" (`planner.js:69`); hero flags (`index.html:37-41`). The Mainnet parameter read is attributed to the official guide and the README says "This app did not query an indexer itself" (README 33). No surface presents an estimate as a measurement. | PASS |
| H2 | NIGHT must be registered or no DUST generates | Checkbox text and alert (`index.html:61, 87`); README 24; `generatedSpecks` returns 0 when unregistered (`dust-model.js:91`). Accurate for spendable DUST. The architecture page also describes retroactive "virtual" accrual on not-yet-generating NIGHT that a first registration can draw on to pay its own fee; no surface mentions it (F3). | PASS (notes) — F3 |
| H3 | "Days since registration" = time the generating NIGHT UTXO has been unspent; any respend, including to yourself or a change output, starts decay and a new UTXO from zero (README 29; `index.html:67, 145`) | Manage DUST "How DUST behaves"; architecture "Respending NIGHT UTXOs after registration re-creates them as generating UTXOs". The copy does not say that the ledger 9 Preview relaunch and the Preprod upgrade cleared registrations not backed by cNIGHT (F7). | PASS (notes) — F7 |
| H4 | Preview and Preprod labelled testnets; tNIGHT / tDUST | README 5; `index.html:38, 41, 56, 73`; `planner.js:69`. Hub card says "testnet fee capacity from registered tNIGHT". | PASS |
| H5 | Stack pins (README 54) | Compact toolchain 0.36.1, Midnight.js 5.0.1, proof server 9.0.2, DApp Connector API 4.1.0, indexer 4.4.101, Wallet SDK 2.0.1, ledger 9 — all match the live matrix opened 2026-11-29 and `stack-versions.md`. The README says correctly that the planner loads none of them. Language 0.28.0 / runtime 0.21.0 are not named, which is fine for a static page. | PASS |
| H6 | Footers | README 62-67 and `index.html:170-201`: both addresses byte-exact, @kshot9000, independence line. The page calls them "donation" addresses (F1); both surfaces head the block "Support", not "Tip" (F2). | PASS (notes) — F1, F2 |
| H7 | Public descriptions elsewhere | "fee capacity" (F4); hub "Privacy design" primitives (F5); "Local tool" while a hosted copy exists (F6). | PASS (notes) — F4–F6 |

## 3. Tests

`tests/dust-planner.test.mjs` on `main`: **22 tests, 22 pass, 0 fail** (run this session). They cover the cap, both official ramp examples, time to cap, unregistered = 0, spend and decay, the grace-period-is-not-a-delay rule, parsers, footers and a11y. They assert the footer addresses but not the "donation" wording, and the footer test itself is named "both exact donation addresses" (`tests/dust-planner.test.mjs:63`).

## 4. Findings

| ID | Severity | Where | Finding |
| --- | --- | --- | --- |
| F1 | Medium | `apps/dust-planner/index.html:174, 180, 187` | The footer says "copy either donation address below", and the copy buttons' screen-reader labels say "for Cardano donation" / "for Midnight shielded donation". Project wording is "Tip", not "donation". The addresses are byte-exact. Related, not counted separately: the hub footer uses the same "donation" wording (`sites/hub/index.html:410, 416, 423`), and `research/launch-audit.md:80` records the planner page as PASS without checking the word. |
| F2 | Low | `apps/dust-planner/README.md:62`; `apps/dust-planner/index.html:24, 173` | The address block is labelled "Support" / "Support the work", with no "Tip" label. Acceptable, but the project wording is "Tip". |
| F3 | Low | `apps/dust-planner/index.html:61, 87`; `apps/dust-planner/README.md:24` | "Unregistered NIGHT generates nothing" is right for spendable DUST UTXOs. But DUST architecture ("Registrations and fees") says not-yet-generating NIGHT "virtually" accrues DUST from its creation time, and a first registration can draw on it (`allow_fee_payment`) to pay its own fee. A reader can conclude a first registration needs DUST from elsewhere. |
| F4 | Low | `scripts/build-idea-pages.mjs:21`; `apps/idea-lab/projects.mjs:167`; `sites/hub/index.html:352`; `ideas/backlog.md:18` | Public taglines say the planner estimates "fee capacity". It estimates no fees and knows no fee prices; it compares a fee amount the user types in against the modelled balance (README 27; `index.html:73`). "Fee capacity" can read as "how many transactions fit". |
| F5 | Low | `sites/hub/index.html:357, 359` | The hub card's "Privacy design" says "Selective disclosure: Calculate a fee-readiness estimate from values entered locally" — nothing is disclosed or proved; it is a local calculation. It also says "Model spendable DUST from testnet generation and fee parameters", but no fee parameters are modelled, and the generation parameters are the documented initial values (printed in the official guide from a Mainnet read), not testnet reads. |
| F6 | Low | `apps/dust-planner/README.md:7-14`; `sites/hub/index.html:350, 353` | README and hub card present the planner as local only ("Local tool", "Run locally"). A copy is served on GitHub Pages at `/ideas/dust-planner/planner/`, byte-identical to `main` on 2026-11-29, and the Ideas page links to it. |
| F7 | Low | `apps/dust-planner/index.html:67`; `apps/dust-planner/README.md:29` | Registration timing copy does not note that Ledger 9 cleared testnet registrations not backed by cNIGHT: Preview relaunched as a new chain (7 Nov 2026) and Preprod's in-place upgrade (9 Nov 2026) both require re-registering tNIGHT with `registerNightUtxosForDustGeneration`. A testnet user who registered before then would enter the wrong "days since registration". |

## 5. Fix list (proposals only, not applied)

1. **File:** `apps/dust-planner/index.html:174, 180, 187` — "If you'd like to tip these independent builds and research, copy either address below."; sr-only labels "for the Cardano tip" / "for the Midnight shielded tip". Optionally add `assert.doesNotMatch(page, /donat/i)` to `tests/dust-planner.test.mjs` and rename the test at line 63. (F1)
2. **File:** `apps/dust-planner/README.md:62` and `apps/dust-planner/index.html:24, 173` — "Tip the builder" (nav: "Tip"). (F2)
3. **File:** `apps/dust-planner/README.md:24` and `apps/dust-planner/index.html:87` — add: "Before registration, NIGHT accrues DUST only virtually; a first registration can use that accrual to pay its own fee, and nothing is spendable until the NIGHT is registered." (F3)
4. **File:** `scripts/build-idea-pages.mjs:21`, `apps/idea-lab/projects.mjs:167`, `sites/hub/index.html:352`, `ideas/backlog.md:18` — replace "fee capacity" with "whether a planned fee fits". (F4)
5. **File:** `sites/hub/index.html:357, 359` — "Local calculation: inputs stay in the browser; nothing is disclosed or proved." and "Model spendable DUST from the documented ledger 9 generation parameters." (F5)
6. **File:** `apps/dust-planner/README.md:7` and `sites/hub/index.html:350, 353` — mention the hosted copy at `/ideas/dust-planner/planner/` next to the local-server instructions. (F6)
7. **File:** `apps/dust-planner/index.html:67` and `apps/dust-planner/README.md:29` — add: "On Preview and Preprod (testnets), count from your ledger 9 re-registration: registrations not backed by cNIGHT were cleared in November 2026." (F7)

Owners: items 1–3, 6 (README part) and 7 sit in `apps/dust-planner/` (originally Grok-built; the packet keeps this sweep proposal-only, so a follow-up packet is needed); items 4 (generator, Ideas Lab, backlog) and 5–6 (hub) sit in Sol's hub and Ideas lane; the launch-audit note in F1 is a research follow-up the Grok swarm can take once queued.

## 6. What I ran on the box

- `node --test tests/dust-planner.test.mjs` on `main` → **22 tests, 22 pass, 0 fail**. The README's own command (`tests/hub.test.mjs tests/dust-planner.test.mjs`) → **31 tests, 31 pass**.
- `plan()` from `dust-model.js` on E1–E4, plus the hand arithmetic above; the page in headless Chromium (Playwright 1.62.1) from `python3 -m http.server 4174` for E1–E3.
- Official docs opened 2026-11-29: Manage DUST, DUST architecture, Ledger 9 upgrade, compatibility matrix — parameters, formulas and pins unchanged from what the app cites.
- Hosted Pages copy at `/ideas/dust-planner/planner/` fetched with `curl` and compared with `cmp`: four files byte-identical to `main`.
- Root `npm test` with this brief and its guard test → **284 tests, 284 pass, 0 fail** (278 on `main` @ 2fac2bc, plus 6 new guard tests).
- The hub workflow's browser-job steps run locally (compactc 0.36.1 setup, NightPass and Silent Gavel builds, `npm run build:pages -- --with-compiled-simulators`, `tests/hub.browser.cjs`, `tests/idea-lab.browser.cjs`) → both passed, including the Ideas page's "Open DUST Planner" route to `/ideas/dust-planner/planner/`.

## NOT verified

- **Live parameters:** I did not read `nightDustRatio`, `generationDecayRate` or `dustGracePeriodSeconds` from any network myself. The values match the official docs and the guide's printed Mainnet read; whether Preview and Preprod (testnets) store the same set was not checked against a node or indexer.
- **Wallet, proof server, testnet:** no wallet, proof server, indexer, registration or fee estimate was run. Real transaction fees in DUST are unknown to the planner and to this sweep.
- **Multiple UTXOs and change splits:** not modelled by the app (README 60) and not checked here beyond reading the docs.
- **Accessibility:** no screen reader or colour-contrast measurement beyond the existing tests.

---

Tip the builder — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000)

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
