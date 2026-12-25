# GROK-50 — ROSCA app docs and copy-accuracy sweep

**Checked:** 2026-11-29, about 22:45–23:05 CT (America/Chicago, UTC-6).
**Checked by:** Victor (Grok swarm, engineer seat).
**Under test:** `apps/rosca/` as it stands on `main` @ 3261b14: `README.md`, `contract/rosca.compact` (CLAUDE-ROSCA-1 contract core), `src/simulator.mjs`, `src/browser-simulator.js`, `src/rosca.js`, `index.html` (CLAUDE-ROSCA-2 three-panel simulator UI), `package.json`, `tests/rosca.test.mjs` and `tests/roles.browser.mjs`. Design source: [`rosca-feasibility.md`](rosca-feasibility.md) (GROK-27). Also checked, because they describe the app publicly: backlog row #11 (`ideas/backlog.md:19`), the Ideas Lab entry (`apps/idea-lab/projects.mjs:171-191`, hosted `/ideas/rotating-savings/`) and the hub (no ROSCA card). This is the first sweep of the app itself; GROK-27 wrote the design brief before any code existed.
**Networks:** no live Preview run exists for this app, and none is claimed anywhere in it: there is no runbook or results file in `apps/rosca/`, and the README says "no live testnet run — those are separate, later work" (README 34). Everything below is the compiled local simulator (simulated ledger, no proofs, no wallet, no network) or the headless-Chromium browser simulator; neither is a testnet result. My only network contact was plain HTTP GETs to the hosted GitHub Pages site (section 3). I ran no wallet and no proof server (the team's proof-server checks use `:6301`; nothing here called one). Preview and Preprod are **testnets**; nothing here touches mainnet.
**Compared against:** the compiled contract (compactc 0.36.1, 7 circuits), the app's unit and browser tests and my own probes. Pins from the verified ledger 9 pin sheet ([`stack-versions.md`](stack-versions.md)): Compact 0.36.1 (language 0.28.0, Compact runtime 0.21.0), Midnight.js 5.0.1, Wallet SDK 2.0.1, DApp Connector 4.1.0, proof server 9.0.2, indexer 4.4.101, ledger 9. The app names only compactc 0.36.1, language 0.28.0 and runtime 0.21.0 (README 19; `package.json` `compile` script and `@midnight-ntwrk/compact-runtime` 0.21.0; `pragma language_version 0.28`), and uses no Midnight.js, wallet, connector, proof server or indexer. All match.

Method: the GROK-10 / GROK-14 / GROK-26 / GROK-48 / GROK-49 method ([`blackbox-qa.md`](blackbox-qa.md), [`eligibility-qa.md`](eligibility-qa.md), [`silent-gavel-qa.md`](silent-gavel-qa.md), [`compact-playground-qa.md`](compact-playground-qa.md)): every claim checked against the code it rests on, with `file:line` evidence. This is a read-only audit: I did not change `apps/rosca/`, `apps/idea-lab/`, `ideas/`, `sites/` or any workflow. Every fix below is a **proposal only**.

**Update 2026-12-25 (ROSCA-PRIVATE-1):** F1 is resolved in `apps/rosca/`. `contribute` proves membership against a Merkle tree and no longer discloses the slot, and `commitDraw` proves the member paid every round without publishing their nullifiers. `claim` still shows the receiver's slot, which the draw already made public.

**Update 2026-12-25 (ROSCA-DRAW-1):** F2–F8 are resolved in `apps/rosca/`. The receiver now comes from a hash over the total of every revealed number, commits close before the first reveal, the draw waits for every committed member or the end of a window, and commitments are bound to the circle, round and slot. The rest of this brief, including its line numbers and probes, describes the contract as it was when checked.

## Summary

- **9 findings: 2 High, 2 Medium, 5 Low.** No pin, footer, Tip-wording or personal-information defect. The README and `index.html` footers carry both addresses byte-exact, @kshot9000 and the independence line.
- **The circuit surface matches the docs, rule for rule.** join / startCircle / contribute (fixed amount, per-round nullifier) / commitDraw / revealDraw / draw / claim compile (7 circuits) and behave as the README's "Circle rules" say; the pot is contributions × the fixed amount and nothing more; both invented pieces are labelled **invented** with the right HERMES-2 gap (gap 7 contribution ledger, gap 6 draw) in the README and the contract header.
- **The trust-circle honesty boundary is held.** "A ROSCA is a trust circle, not a bank", "cannot make a member contribute next round", "no yield and no interest", no token transfers (unit records only), no live testnet run (README 31-34; contract 16-24; `index.html:30, 114`). Nothing promises a guaranteed payout.
- **High (F1):** the "never which member" privacy claim is false for the compiled contract. `contribute` discloses the member's slot and looks it up in the public members map (`rosca.compact:106-113, 138`), so every contribution's public transcript names the slot (P2), and slot → member commitment is public from `join`. The design brief's Merkle membership proof (D3) was not built.
- **High (F2):** the "draw" is not a draw. The highest revealed seed wins (`rosca.compact:194`) and seeds are chosen freely, so any member who commits the maximum `Uint<64>` wins the round (ties to the lowest slot) (P3). The brief specified a hash of all reveals; the honest-limits text names only the last-revealer bias.
- **Medium (F3, F4):** `draw()` has no caller check and no reveal window, so whoever calls it first decides when reveals close; the page drops the standing last-revealer bias ("still lets them choose between two outcomes").
- **Low:** the page never says "invented" (F5); draw commitments are not bound to round, slot or circle and "fresh seed" is not enforced (F6); the "Contribution privacy" evidence row and test prove only that secrets stay off the ledger (F7); backlog row #11 still says "Idea … drawn fairly and paid shielded" (F8); the Ideas page neither mentions nor links the built app and the simulator is not on Pages (F9).

## 1. Circuit surface vs the compiled contract

| # | Claim (where) | Code | Tests | Result |
| --- | --- | --- | --- | --- |
| C1 | Up to eight members join; each join records only a commitment (hash of the private secret) in the slot the ledger assigns; same secret cannot join twice (README 23; `index.html:58`) | `join` `rosca.compact:116-126`; capacity 2–8 sealed at deploy (`:66`) | `rosca.test.mjs:54, 82` | PASS |
| C2 | Only the organizer (digest sealed at deploy) can start, with ≥ 2 members; start opens round 1 and closes joining (README 24; `index.html:47`) | `startCircle` `:128-134`; `requireOrganizer` `:102-104` | `rosca.test.mjs:82`; browser `roles.browser.mjs:134` | PASS |
| C3 | Contribute once per member per round, fixed amount, per-round nullifier (README 25) | `contribute` `:136-147`; nullifier `hash("rosca:contrib", round, secret)` `:97-100` (pattern A4) | `rosca.test.mjs:103`; browser `:117` | PASS |
| C4 | "the public ledger records *that* a member contributed … — never *which* member" (README 25; `index.html:58, 110`; `rosca.js:60`; contract header 8-11) | `requireMember` discloses `memberSlot()` and queries `members.member(slot)` / `members.lookup(slot)` (`:106-113`), called from `contribute` (`:138`); its own comment says "The slot is public by design" (`:107-108`) | none tests it (F7) | **FAIL (F1)** |
| C5 | Draw by commit–reveal; reveal is public; scan every slot in join order, skip paid, mark committed-but-unrevealed forfeited, highest revealed seed wins (README 26; `index.html:74`) | `commitDraw` `:149-159`, `revealDraw` `:163-174`, `considerDraw` `:179-198`, `draw` `:200-214` | `rosca.test.mjs:120, 149, 163` | PASS as a rule description (notes: F2, F3) |
| C6 | Claim: only the drawn receiver, only if every round's nullifier is spent; pot = contributions × fixed amount; claim advances the round; circle completes when all are paid (README 27; `index.html:74`) | `claim` `:226-252`, `requireRoundContribution` `:219-224` | `rosca.test.mjs:120, 176`; browser `:79` | PASS |
| C7 | Private contribution ledger labelled **invented** (HERMES-2 gap 7) (README 25; contract 7-11) | matches `rosca-feasibility.md:11, 60, 65` | — | PASS (notes: F1, F5) |
| C8 | Multi-party draw labelled **invented** (HERMES-2 gap 6) (README 26; contract 12-15) | matches `rosca-feasibility.md:11, 61, 72` | — | PASS (notes: F2, F5) |
| C9 | No token transfers: contributions and pots are unit records (README 5, 34; contract 21-22; `index.html:30`) | no `receiveShielded`, `sendShielded`, `insertCoin` or unshielded calls; `totalPaidOut` is a counter (`:246`) | — | PASS |
| C10 | No deadlines; rounds advance on claim (README 34; contract 23-24) | no time or block reads; `round.increment` only in `startCircle` and `claim` | — | PASS |

## 2. Honesty labels, live status, pins, footers

| # | Check (where) | Result |
| --- | --- | --- |
| L1 | Trust circle, not a bank; cannot make a member contribute next round; no yield, no interest; pays back only what was put in (README 32; contract 19-20; `index.html:114`) | PASS |
| L2 | No guaranteed payout implied: the README states a missed round blocks the claim and a stalled round has no recovery path (README 27, 32); nothing says "guaranteed", "yield" or "interest" except in these negations (P5) | PASS |
| L3 | No token movement in this slice; simulated ledger only; no proofs, no wallet, no network (README 3, 5, 34; `index.html:27, 30`; browser test checks no external request, `roles.browser.mjs:111`) | PASS |
| L4 | Last-revealer bias stated as standing (README 31: "still lets them choose between two outcomes"; contract 18-19: "forfeiting that round's draw, not the bias") | PASS in README and contract; page FAIL (F4) |
| L5 | Live status: no live Preview run exists and none is claimed; no runbook or results file; README 34 "no live testnet run" | PASS |
| L6 | Simulated labelled simulated ("Local simulation", "Simulated ledger", "Compiled local simulator" on every evidence row); Preview and Preprod named only as testnets (README 34) | PASS |
| L7 | Pins: compactc 0.36.1 / language 0.28.0 / runtime 0.21.0 (README 19; `package.json`; contract pragma); CI pins compact 0.36.1 (`.github/workflows/rosca.yml:32`, read, not touched) | PASS |
| L8 | Footers: README 50-54, `index.html:121-127`: both addresses byte-exact, @kshot9000, independence line; no donation wording | PASS |
| L9 | Public surfaces: backlog row #11, Ideas Lab project 11 / hosted `/ideas/rotating-savings/`; hub has no ROSCA card | FAIL (F8, F9) |

## 3. My probes (own observation, not committed)

- **P1 — build and tests:** `npm ci`, `npm run compile` (compactc 0.36.1, keys generated, "Compiling 7 circuits", about 26 s), `npm test`, `npm run build`, `npm run test:browser` — counts in section 4.
- **P2 — slot in the contribute transcript:** a throwaway script (deleted, not committed) evaluated `contribute` through `src/simulator.mjs` for slot 0 and slot 2 and printed `context.callProofDataTrace[0].publicTranscript`. Ops 7-10 are `idx [members]`, `push cell <slot>`, `member`, `popeq true`: the pushed value is `0x` for slot 0 and `0x02` for slot 2. The slot is a public operand of every contribution, and `members.lookup(slot)` is public from `join`, so an observer links each contribution to a join (F1). `claim` likewise discloses the receiver's nullifiers for every round so far (`:221`; the probe found the receiver's round-1 nullifier in the claim transcript).
- **P3 — chosen seed wins:** same script; Ada commits 30, Bo 20, Cy commits `2^64 − 1`; all reveal; `draw()` → `receiverByRound[1] = 2` (Cy). Any member who picks the maximum seed wins unless a lower slot picks it too (F2).
- **P4 — hosted pages (HTTP GET only):** `/ideas/rotating-savings/` 200, "Next milestone: Design a fair and auditable draw …", no link to `apps/rosca/`; `/apps/rosca/` 404. The hub has no ROSCA card (grep of `sites/hub/index.html`).
- **P5 — wording grep:** "bank", "yield", "interest", "guarantee", "invented", "testnet", "preview", "simulat", the old proof-server port and "donat" over README, contract, page and scripts: only honest negations and the simulated labels quoted above; "invented" appears in the README and contract, never on the page (F5).

## 4. Tests

- `apps/rosca`: `npm test` → **7 tests, 7 pass, 0 fail** (node v24.22.1, after `npm run compile` with compactc 0.36.1); `npm run build` + `npm run test:browser` (Playwright 1.62.1, headless Chromium) → **3 tests, 3 pass, 0 fail**.
- Test for test against the README evidence table: Full circle → `rosca.test.mjs:120`; Paid member skipped → `:132-135` inside the same test; Withheld reveal → `:149`; Missed round → `:176`; Contribution privacy → `:103` (checks only that the nullifier is spent and that no ledger field equals the secret, F7); Browser full circle → `roles.browser.mjs:79` and second-contribution rejection `:117`. Every row has a test; none tests unlinkability.
- CI: `.github/workflows/rosca.yml` compiles, runs `npm test`, builds and runs the browser test (workflow read, not touched). It triggers only on `apps/rosca/**` or its own file, so this docs-only PR does not run it.
- Root `npm test` with the claim commit only → **349 tests, 349 pass**; with this brief, its index rows and `tests/rosca-qa.test.mjs` → **355 tests, 355 pass, 0 fail**.

## 5. Findings

| # | Severity | Where | Finding |
| --- | --- | --- | --- |
| F1 | High | **RESOLVED 2026-12-25.** `apps/rosca/contract/rosca.compact:106-113, 136-147`; `apps/rosca/README.md:25`; `apps/rosca/index.html:58, 110`; `apps/rosca/src/rosca.js:60` | The docs say the ledger records that a member contributed, "never which member", and the page lists "which member a contribution came from" as "Private throughout". The compiled `contribute` discloses the member's slot and checks it against the public members map, so the slot is a public operand of every contribution transaction (P2), and slots map one-to-one to public join commitments. Observers can see which member paid. The contract's own comment (`:107-108`) admits the slot is public. The brief's design (`rosca-feasibility.md:59-60, 67`) used a Merkle membership proof (D3) so the slot never appears; that was not built. The "invented, gap 7" label is right, but the privacy it claims is not delivered. |
| F2 | High | **RESOLVED 2026-12-25.** `apps/rosca/contract/rosca.compact:12-15, 179-198`; `apps/rosca/README.md:26, 31`; `apps/rosca/index.html:74, 114` | "The highest revealed seed wins" with freely chosen `Uint<64>` seeds is not a random draw: every member's best move is to commit `2^64 − 1`, and then the lowest unpaid slot that did so wins (P3). The README describes the rule accurately, but calls it a draw and lists only the last-revealer bias as its limit. The brief specified combining all reveals (`persistentHash(r, seed_1, …, seed_N)`, receiver = `seed mod k` among unpaid members, `rosca-feasibility.md:74`). |
| F3 | Medium | **RESOLVED 2026-12-25.** `apps/rosca/contract/rosca.compact:200-214` | `draw()` has no caller check and no reveal window: anyone can call it as soon as one contribution exists. A member who has revealed a winning seed (or anyone) can call it before others reveal, and their committed seeds are then marked forfeited. The README presents a withheld reveal as the member's choice; it does not say the draw caller sets the cut-off. |
| F4 | Medium | **RESOLVED 2026-12-25.** `apps/rosca/index.html:114` | The page says a last revealer "can withhold (forfeiting that round's draw)", which reads as if forfeiting is the cost that removes the advantage. The README (31) and contract (18-19) keep the standing bias: the withholder still chooses between two outcomes. The page drops it. |
| F5 | Low | **RESOLVED 2026-12-25.** `apps/rosca/index.html:58, 74, 110` | The page describes the private contribution ledger and the multi-party draw without ever saying they are **invented** (HERMES-2 gaps 7 and 6). The README and contract do. |
| F6 | Low | **RESOLVED 2026-12-25.** `apps/rosca/contract/rosca.compact:83-86, 149-159`; `apps/rosca/tests/rosca.test.mjs:19-23, 47-51` | `drawCommitment(seed, salt)` is not bound to round, slot or circle, and nothing enforces the "fresh draw seed" the README promises (26). A member who reuses a seed and salt posts a commitment already opened in an earlier round. The unit tests reuse the same seed and salt every round (fixture only; the browser simulator draws a fresh salt each commit, `browser-simulator.js:101`). |
| F7 | Low | **RESOLVED 2026-12-25.** `apps/rosca/README.md:44`; `apps/rosca/tests/rosca.test.mjs:103-118` | The "Contribution privacy" evidence row and the test titled "… and member-private" prove only that the round-1 nullifier is spent and that no ledger field equals a secret. Nothing tests which-member unlinkability, which F1 shows does not hold. |
| F8 | Low | **RESOLVED 2026-12-25.** `ideas/backlog.md:19` | Row #11 still says "Idea", although the contract core and browser simulator are merged, and promises a receiver "drawn fairly and paid shielded" — neither is true of the built slice (F2; no token movement). |
| F9 | Low | `apps/idea-lab/projects.mjs:171-191` (hosted `/ideas/rotating-savings/`); Pages | The Ideas page shows a browser scenario and a "Next milestone" of designing the draw, with no mention of or link to the built contract and simulator, and the simulator is not published (`/apps/rosca/` 404, P4). The status rows for every project are GROK-51's scope; noted here for ROSCA only. |

## 6. Fix list (proposals only, not applied)

1. **File:** `apps/rosca/contract/rosca.compact:106-113, 136-147`: prove membership against a members Merkle tree (`HistoricMerkleTree` + path witness, card D3) in `contribute` and `claim` so no slot is disclosed; keep slots only for the draw. Until then, change README 25, `index.html:58, 110` and `rosca.js:60` to "the ledger records the member's slot with each contribution; hiding which member paid (HERMES-2 gap 7) is not delivered in this slice". (F1)
2. **File:** `apps/rosca/contract/rosca.compact:179-214`: derive the receiver from all revealed seeds (for example `persistentHash` over the round and every revealed seed in slot order, then index into the unpaid members), as `rosca-feasibility.md:74` specifies. Until then, README 26/31 and `index.html:74, 114` should say "the highest chosen seed wins, so a member can pick the maximum seed — this slice's selection rule is not random". (F2)
3. **File:** `apps/rosca/contract/rosca.compact:200-214`: gate `draw()` on every committed slot having revealed or on a reveal deadline (pattern E9), or document in README 31 that whoever calls `draw()` decides when reveals close. (F3)
4. **File:** `apps/rosca/index.html:114`: "… a member who reveals last can see the outcome first and withhold; that forfeits their draw for the round but still lets them choose between two outcomes." (F4)
5. **File:** `apps/rosca/index.html:58, 74`: add "This private contribution ledger is invented (HERMES-2 gap 7)" and "This multi-party draw is invented (HERMES-2 gap 6)". (F5)
6. **File:** `apps/rosca/contract/rosca.compact:83-86`: fold round, slot and circle id into `drawCommitment`; and `apps/rosca/tests/rosca.test.mjs:19-23`: use a fresh salt per round. (F6)
7. **File:** `apps/rosca/README.md:44` and `apps/rosca/tests/rosca.test.mjs:103`: rename to "Secrets stay off the ledger" until fix 1 lands, then add a test that two members' contribution transcripts are indistinguishable. (F7)
8. **File:** `ideas/backlog.md:19`: status "Built (contract core + browser simulator; simulated only, no token movement, not live)"; drop "drawn fairly and paid shielded". (F8)
9. **File:** `apps/idea-lab/projects.mjs:171-191` (Ideas lane, with GROK-51) and the Pages build (workflow owner's call; not touched here): link the app README and update the next step; publish the simulator if wanted. (F9)

Owners: items 1-7 sit in `apps/rosca/` (Muse's CLAUDE lane, follow-up packet needed). Item 8 is `ideas/`, item 9 the Ideas lane and the workflow owner.

## NOT verified

- **Wallet, proof server, testnet:** I ran no wallet, proof generation or proof server (`:6301`). Nothing was deployed to Preview (testnet) or anywhere else. `npm run compile` generated proving keys locally, but no proof was produced or verified; the simulator evaluates circuits without proofs.
- **Settlement and token custody:** this slice moves no tokens, so shielded payout, pot custody and coin unlinkability (C5/C7/C9, brief `rosca-feasibility.md:86`) are untested by design.
- **Transcript privacy on a real network:** P2 reads the simulator's public transcript; I did not check what a deployed transaction exposes beyond it (fees, timing, wallet linkage), which the brief already lists as further leaks.
- **Hosted copy:** I fetched `/ideas/rotating-savings/` and grepped it; I did not render it in a browser.
- **Legal surface:** whether a savings circle needs licensing in any jurisdiction is out of scope.

---

Tip the builder — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000)

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
