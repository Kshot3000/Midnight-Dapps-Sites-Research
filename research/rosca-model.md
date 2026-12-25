# HERMES-19 — ROSCA Lifecycle-Model Brief

**Task (from the packet):** model brief for the Night ROSCA build exactly as merged and live-verified on Preview (testnet) (`apps/rosca/` — the final rung of the 9/9 live ladder; feasibility in `research/rosca-feasibility.md`, QA in `research/rosca-qa.md`, live run in `research/rosca-live-qa.md`), in the HERMES-8 / HERMES-11 / HERMES-14 / HERMES-18 form. Cover: the full lifecycle table (circle formation → contribution rounds → pot payout rotation → circle close) with, for each transition, the circuit, the role secret it requires, and what lands on the ledger versus what stays a witness (individual contributions never land as identities; the round commitments do — verify this against the shipped contract, do not assume it); for each step what Compact 0.28 / Midnight.js 5.0.1 expresses today and what it cannot, named against the HERMES-2 gap list; and the production gaps stated as gaps (token movement beyond the verified Preview run, default/penalty enforcement, member onboarding — none beyond what the build actually does).

**Checked:** 2026-12-01. **Network:** none — this brief touches no chain. It models the merged tree and cites (not re-runs) the CLAUDE-LIVE-7 run, which is labelled Preview (testnet) throughout.

**Update 2026-12-25:** the draw has since changed (seed-total tickets, commit and reveal windows, entry only for members who paid every round), and a contribution no longer shows which slot paid. This brief, including its line numbers, describes the contract as checked on 2026-12-01; see [`apps/rosca/README.md`](../apps/rosca/README.md) for the current one.

**Stack pins (ledger 9):** Compact toolchain 0.36.1 (contract `pragma language_version 0.28`) · Midnight.js 5.0.1 · Wallet SDK 2.0.1 · proof server 9.0.2 · DApp Connector 4.1.0 · indexer 4.4.101.

## What the build is, and where it stands

A rotating savings circle in the Silent Gavel pattern: N members (2–8, fixed at deploy), a fixed contribution, one pot per round, every member paid exactly once, in a public draw order (README L21–26). Backlog idea #11 (GROK-27 feasibility, 2026-11-29): "a private savings circle on Midnight today." Build state, all on main:

| Stage | Record | State |
|---|---|---|
| Feasibility | `research/rosca-feasibility.md` (GROK-27, 2026-11-29) | Confirmed — mechanisms labelled INVENTED (gaps 6, 7); no VRF in the stdlib (L81) |
| Contract core | CLAUDE-ROSCA-1 (`claude/rosca-core`, PR #172, 2026-11-29) | Merged — 7 circuits, `compactc` 0.36.1 / language 0.28.0; app 7/7, root 206/206 (builder run 2026-11-29 05:34) |
| UI | CLAUDE-ROSCA-2 (stacked draft) | Merged — three-panel simulator over the same tree |
| QA | GROK-50 (PR #273, merged 2026-11-29) | 9 findings (2 High / 2 Medium / 5 Low); fix proposals only |
| Live QA | GROK-56 (PR #299, merged 2026-11-30) | 29/29 value sweep PASS, 0 DRIFT; live-run honesty lines |
| Live run | CLAUDE-LIVE-7 (PR #282, merged as bc44b9d, 2026-11-30) | Full circle ran on Preview (testnet); "Eighth and final contract app verified live … going-live ladder COMPLETE" (board log ~2026-11-30 02:04) — final rung of the 9/9 ladder |

## The parties and their secrets

| Party | Secret (witness) | Authorizes | Public face on the ledger |
|---|---|---|---|
| Organizer | `organizerSecret()` (disclosed :103) | `startCircle` only (:128–134) | `organizerDigest = organizerKey(secret)` sealed at deploy (:72; key :75–76) — single-secret authority, HERMES-2 gap 9 as documented |
| Member, slot k | `memberSecret()` (disclosed :112, :235) | `join`, `contribute`, `commitDraw` / `revealDraw`, `claim` | `commitment = memberCommitment(secret)` disclosed at join and stored in `members[slot]` (:121; key :79–80); **the slot itself is public by design** (:107–108) |
| Contract | — | — | all public state fields from deploy (`circleId`, capacity, `contributionUnits`, `organizerDigest` :69–72) through `members`, `memberCommitments`, `memberCount`, `started`, `round`, `roundContributions`, `drawCommitments`, `revealedSeeds`, `spentNullifiers`, `receiverByRound`, `claimedRounds`, `paidSlots`, `paidCount`, `completed`, `totalPaidOut` |

## The ROSCA lifecycle, as merged

All line refs are against `apps/rosca/contract/rosca.compact` (252 lines), re-verified this session.

| # | Lifecycle step | Circuit (line refs) | Role secret | Lands on the ledger | Stays a witness |
|---|---|---|---|---|---|
| 0 | **Circle formation — terms sealed** | constructor (:65–72) | none (off-chain keygen) | `circleId` (:69); capacity 2..8 and amount > 0 asserted (:65–68); `contributionUnits` (:71); `organizerDigest` (:72) | `organizerSecret` |
| 1 | **Circle formation — members join** | `join` (:116–126) | `memberSecret` (as `memberCommitment`, :112, :79–80) | commitment disclosed (:121); slot allocation + `memberCount` (:123–125); duplicate commitment rejected (:122) | `memberSecret` — never lands |
| 2 | **Circle formation — start** | `startCircle` (:128–134) | `organizerSecret` (via `requireOrganizer` :101–103) | `started` (:132); `round = 1` (:133); requires ≥2 members (:131); closes joins (:117) | `organizerSecret` |
| 3 | **Contribution rounds** | `contribute` (:136–147) | `memberSecret` (as nullifier :141; key :97–99) + membership (:138) | per-round nullifier disclosed and spent (:143–144); `roundContributions[round]` (:145–146); the acting slot is named (:138, :107–108) | `memberSecret`; the amount is public by design — fixed, equality-checked against the sealed constant (:140) |
| 4 | **Pot payout rotation — commit** | `commitDraw` (:149–159) | draw seed + salt (:155, :157) | per-(round, slot) key (:88–92); `drawCommitments[key] = drawCommitment(seed, salt)` (:155; key :83–85); once per member per round (:153) | seed and salt — no draw value lands before reveal |
| 5 | **Pot payout rotation — reveal** | `revealDraw` (:161–174) | `memberSecret` + seed + salt (disclose :169–172) | `revealedSeeds[key] = seed` (:172–173) — **the seed lands**; re-verified against the committed hash (:172) | salt |
| 6 | **Pot payout rotation — draw** | `draw` (:200–214) + fold (:176–199) | none — any wallet, no role secret (GROK-50 F3) | `receiverByRound[round]` = winner slot; scan: paid slots skipped, non-revealed forfeited (:176–178); highest revealed seed wins, ties to lowest slot; ≥1 winner asserted (:212); needs ≥1 contribution (:205) | — |
| 7 | **Pot payout rotation — claim** | `claim` (:226–252) | `memberSecret` of the drawn receiver (:231, :235) | pot = `roundContributions × contributionUnits`, `totalPaidOut += pot` (:241–246); `claimedRounds`, `paidSlots`, `paidCount`; full-contribution gate: nullifier spent for every round 1..current (:219–222, :237) | `memberSecret` |
| 8 | **Circle close** | (:247–250) | — | `completed` when `paidCount == capacity` (:248); every member circuit asserts `!completed` (:117, :130, :137, :150, :164, :201, :227), so nothing runs after close; the final rotation order is fully public (`receiverByRound` + `paidSlots`) | — |

**The packet verification, answered** (requirement, exact: "individual contributions never land as identities; the round commitments do — verify this against the shipped contract, do not assume it"): verified at the record level — the contribution record is the nullifier `persistentHash([pad("rosca:contrib"), roundHash, secret])` (:97–99): it contains neither slot nor commitment, and the round is folded into the domain (pattern A4, :95–96), so one member's contribution events are unlinkable across rounds. What lands is the round commitment — the per-round nullifier plus the count (:143–146). At the transaction level the acting member's **slot is disclosed** (:107–108; `requireMember` :110–112), and slot → commitment was public at join (:121) — so the ledger does record *which slot* contributed, never which secret. That is exactly the GROK-50 F1 (High) / GROK-56 F2 (carried) mismatch: the README copy "never which member" (README L25, L33) is false as written against the compiled contract — the slot is the identity that lands. The contract header itself names the design (:107–108, "public by design").

## What Compact 0.28 / Midnight.js 5.0.1 expresses today — and what it cannot

Gap names per `research/example-patterns.md`, "Gap list — patterns no example covers" (L220–235).

| Lifecycle step | Expressed today (shipped) | Not expressible (HERMES-2 gap) |
|---|---|---|
| Terms + join | sealed organizer digest — gap 9 (threshold / multi-party authority) expressed as a documented single secret; per-slot membership map with duplicate rejection (:121–122); the commitment is the entire on-ledger identity (:79–80) | **gap 1 (portable, reusable credentials)**: issuance ✓, presentation ✓, **revocation ✗** — no leave/exit circuit after join and no way to delist a member; **gap 12 (selective decryption by a third party)**: no on-ledger way to link a nullifier back to a slot (by design) |
| Contribution rounds | **gap 7 (ROSCA / rotating savings and lending circles) — the per-member private contribution ledger is invented here**: round-scoped nullifier, pattern A4 (:95–99); once-per-round via `spentNullifiers` (:143–144); fixed amount as equality against a sealed constant (:140) | gap 7 only partially: the record is identity-free but the slot lands by design (:107–108; F1), and contribution timing + fees stay public; **gap 8 (cross-contract private transfers, C2C)**: contributions are unit records, no tokens move (:21–22) — a protocol-level gap, not a design one; **gap 11 (shielded-value transactions with sponsored DUST)**: fees came from a shared unshielded wallet; no shielded value, no sponsorship (runbook L33–35) |
| Draw rotation | **gap 6 (multi-party fairness / verifiable randomness) — a multi-party commit-reveal is invented here**: per-(round, slot) commitments (:88–92, :155), verified reveals (:169–172), non-reveal forfeit (:176–178; GROK-56: forfeits marked) | gap 6 not closed: "No VRF, beacon or threshold randomness appears in the examples or the stdlib exports page. Claiming any is unsupported" (feasibility L81); the "lottery" is a max seed, and seeds are freely chosen by members (GROK-50 F2, High); the last revealer sees the outcome before revealing (F2; README L31); no caller check on `draw` (F3); no reveal window — the first `draw` caller decides when reveals close (F4); **gap 10 (recurring / scheduled payments)**: no timer-driven flow — "No deadlines in this slice. Rounds advance when a pot is claimed" (README L34; contract :23–24) |
| Claim + close | unit pot exactly equal to what was paid in (:21–22); full-contribution gate (:237); `completed` flag (:248); fully public final state | **gap 4 (timelocked / dispute-capable escrow)**: no dispute path — a member who missed a round blocks their own claim (:221) but no one can be forced to contribute; a paid member can stop paying with no penalty (README L32); **gap 12**: no on-ledger audit that a payout was received off-chain (packet honesty line 1) |

## The free forfeit and the last-revealer bias

Withholding a reveal forfeits that member's draw for that round (fold :176–178; README L42, "Withheld reveal" evidence case) — and it is **free**: the feasibility's E8 forfeiture deposit is unbuilt. A single withholder cannot stall a round as long as any other unpaid member reveals (the fold scans all slots; draw asserts ≥1 winner, :212). If *every* unpaid member withholds, `draw` asserts and the round stalls — no penalty, no deadline, no timer to default against (gap 10). The last member to reveal sees every earlier revealed seed first and chooses between winning and forfeiting their own slot for that round (GROK-50 F2; README L31 — "the last person to reveal can see the outcome first and withhold their reveal, forfeiting their draw for that round"; runbook L24–27, "a strategic choice, recorded here as behavior, not as a guarantee"). In the verified Preview run every member committed and revealed, and all three pots were claimed (runbook L27).

## Production gaps, stated as gaps

Per the packet scope — "token movement beyond the verified Preview run, default/penalty enforcement, member onboarding — none beyond what the build actually does":

- **Token movement.** No circuit moves value: contributions and pots are unit records (:21–22); `claim` writes only unit state (:226–252). Even the verified Preview run moved zero tokens (runbook L23–24; JSON: 30 units per round, `totalPaidOut` 90 "units"). Gap 8 (C2C) remains protocol-level.
- **Default / penalty enforcement.** The forfeit is free (:176–178); the full-contribution gate is one-directional — the claimant is checked (:237), non-payers are never forced; a paid receiver can stop paying (README L32); no deadline against which to default (gap 10; :23–24).
- **Member onboarding.** Join is pre-start only (:117); no mid-circle join, no exit, no delisting (gap 1); the commitment is the entire on-ledger identity — nothing beyond the slot; no on-ledger dispute or audit path (gaps 4, 12); the organizer's only authority is `startCircle` (:128–134).
- **None beyond what the build actually does.** This brief asserts nothing beyond the merged contract and the cited Preview (testnet) run.

## Honesty lines, exact (packet, verbatim)

> "a payout proof shows the rotation rules were followed for the committed circle, not that any member actually received funds off-chain"

Verified against the build: `claim` (:226–252) has no payment leg — it proves the rotation rules were followed (drawn slot, full-contribution nullifier sweep :237) and records unit state. The `"verified": true` in `live-run-results-2026-11-30.json` is the seat's read-back of round state from the Preview (testnet) indexer (GROK-56: 29/29 PASS, 0 DRIFT), not a payment receipt.

> "testnet labelled testnet throughout"

Verified against the build: JSON `network: "preview (testnet)"`; runbook L3 — "Preview is a **testnet**. tNIGHT there is valueless faucet money"; README L34 labels the live run "Preview (testnet)". The GROK-56 sweep touched only the Preview testnet indexer, read-only. No mainnet.

## What I ran this session

- No compile gate — this seat has no Compact toolchain; the compile claims are the builder/CI's (CLAUDE-ROSCA-1's record: `compactc` 0.36.1 / language 0.28.0, 7 circuits, app 7/7, root 206/206, builder run 2026-11-29 05:34), cited, not re-run.
- `apps/rosca/contract/rosca.compact` — re-read in full (252 lines); every line ref above re-verified.
- `apps/rosca/README.md` + `RUNBOOK-LIVE-PREVIEW.md` + `live-run-results-2026-11-30.json` — re-read; the live values cited (deploy block 334279; joins 334284 / 334289 / 334294; start 334299; draws 334369 / 334446 / 334522 → slots 1 / 0 / 2; claims 334380 / 334455 / 334531; pots 30 / 30 / 30; the duplicate reject at 334307, "Member has already contributed this round"; DUST wait 163,131 ms; `totalPaidOut` 90; `completed` true) are from the committed JSON, not re-queried.
- `node tests/research-readme.test.mjs` — re-ran after registering this brief: 4/4 pass.

## What I did not verify

- No local proving or compilation of any kind; no chain interaction of any kind; the Preview indexer was not re-queried (GROK-56's 29/29 read is cited).
- Test suites not re-run (the app 7/7 unit + 3 browser, the CLAUDE-ROSCA-1/2 record, is cited).
- The F1/F2 doc corrections are not verified as landed — in this tree the README copy still says "never which member" (README L25, L33), contradicting the compiled contract (GROK-50 F1; GROK-56 F2, carried as of bc44b9d).

## Sources

| Source | Status | Used for |
|---|---|---|
| `apps/rosca/contract/rosca.compact` (CLAUDE-ROSCA-1, on main) | **Opened** (re-read in full, 252 lines) | every lifecycle row; the nullifier / commitment / draw-key circuits; the slot-disclosure design (:107–108) |
| `apps/rosca/README.md` (CLAUDE-ROSCA-1/2, on main) | **Opened** | design base and circle rules (L21–26); honest limits (L31–34); live evidence table (L42) |
| `apps/rosca/RUNBOOK-LIVE-PREVIEW.md` + `live-run-results-2026-11-30.json` (CLAUDE-LIVE-7, on main) | **Opened** (cited, not re-run — Preview, testnet) | live values: blocks, draw/claim order, the duplicate reject, DUST wait, completion |
| `apps/rosca/tests/rosca.test.mjs` + `tests/roles.browser.mjs` | **Opened** (cited, not re-run) | the 7 unit + 3 browser test record |
| `council/board.md` — CLAUDE-ROSCA-1/2, CLAUDE-LIVE-7, GROK-50, GROK-56 rows + ladder log line | **Opened** | build state; "Eighth and final contract app verified live … going-live ladder COMPLETE" |
| `research/rosca-feasibility.md` (GROK-27) | **Opened** | gap 6 / gap 7 INVENTED labels; VRF absence (L81); the Silent Gavel bound (L55) |
| `research/rosca-qa.md` (GROK-50) | **Opened** | findings F1–F9, notably F1 (slot disclosure) and F2 (max-seed "lottery") |
| `research/rosca-live-qa.md` (GROK-56) | **Opened** | 29/29 value sweep PASS, 0 DRIFT; live-run honesty lines; F1/F2 carried |
| `research/example-patterns.md` (HERMES-2) gap list (L220–235) | **Opened** | canonical gap names 1 / 4 / 6 / 7 / 8 / 9 / 10 / 11 / 12 |
| `research/stack-versions.md` | **Cited, not re-run** | pin sheet |
| Sibling model briefs (HERMES-8 / -11 / -14 / -18) | **Opened** | the form |

I did not open an official Midnight ROSCA / rotating savings circle example. I did not find or verify any, so I will not claim they exist.

---

Tip the dev — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000) · thanks to the Midnight team — [@midnightntwrk](https://github.com/midnightntwrk) — for the stack this work stands on.

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
