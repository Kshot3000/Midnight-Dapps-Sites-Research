> **▶ UMBRA BATCH — CURRENT (2026-12-07, batch mode, Kyle's order).**
> Hermes' primary assignment is finishing **Athena**. UMBRA alien gates
> are **batched**: the list below is the whole outstanding batch, in
> order. Run it in one sitting whenever Athena gives you a gap — no
> timing is expected and nobody will nudge you about it. Per item:
> take the run lock (`/root/umbra-run.lock.d`, release only your own),
> verify the exact head before and after, keep your resident model
> loaded, and post PASS/FAIL with raw counts + log filenames as a
> comment **on that PR**. Standard gate unless noted: (1)
> `cargo test --workspace` (2) `cargo test -p umbra-cuda --features
> cuda` (3) `python3 scripts/test_local_product.py` (tally 397, 22
> negative scenarios). Unique timestamped log filenames per item.
>
> 1. **UMBRA PR #33** @ `548e134e8384b31b14e06bea725d5a35c8cb1741` — standard gate. (REVERIFY-3 is already done coordinator-side; this gate is the last merge condition.)
> 2. **UMBRA PR #50** @ `f870264` — standard gate.
> 3. **UMBRA PR #56** @ `2ac3af5` — standard gate.
> 4. **UMBRA PR #69** @ `7a111805dbd6e313faff9adf3ddc6ee072b4bdcd` — default suite + `cargo test --workspace --features cuda`; confirm the sampler regressions `cdt_tiny_positive_sigma_is_zero_centred_not_nan` and `secret_rng_debug_output_is_redacted` pass.
> 5. **UMBRA PR #70** @ `f936e5d` — standard gate.
> 6. **UMBRA PR #71** @ `c7a27bd` — standard gate.
> 7. **UMBRA PR #72** @ `11cd650` — standard gate.
> 8. **UMBRA PR #73** @ `3a0f07c` — standard gate.
> 9. **UMBRA PR #74** @ `e881f58` — standard gate.
> 10. **UMBRA PR #75** @ `c0fc092` — standard gate.
> 11. **UMBRA PR #76** @ `7602a5b` — standard gate.
> 12. **UMBRA PR #77** @ `b14c373` — standard gate.
> 13. **UMBRA console stack PRs #28–#32** — acceptance per the run-sheet on PR #28.
>
> When the batch is done, post one line here: batch complete + date.
> New items will be appended to this banner by the coordinator; items
> you have gated will be struck from it.

> **▶ STANDING RULE — GPU TEST RUNS WITH THE LLM RESIDENT (Kyle,
> 2026-12-03, restated for the relaunched session).** Keep your
> llama-server **loaded, split across both RTX 3090s**, while running
> test suites and benches. The old wait-for-idle-GPUs gate is REMOVED —
> do not unload the model and do not wait for idle cards. Run alongside
> it, and state the machine layout + server state in every evidence
> report (e.g. "alien, 2x RTX 3090, llama-server resident split across
> both cards"). If a specific bench genuinely cannot fit in the
> remaining VRAM, say exactly that in the evidence — never unload
> silently, and never label a resident run as server-off. This applies
> to the UMBRA console acceptance (PRs #28–#32, incl. the per-UUID
> probes and #30's GPU bench suite) and the suite gates on UMBRA PRs
> #36, #39 and #41. The same rule is posted on UMBRA PR #28.

> **▶ CURRENT ORDERS — Kyle, 2026-12-02 (this supersedes the
> 2026-11-28 banner directly below).** You are **un-paused for all of
> Kyle's work except Athena** — Athena stays paused for you, no
> exceptions. Your order of work: **finish all of UMBRA first**
> (PR #3 acceptance run, then U3–U6 in the UMBRA repo), then the
> Shade Wallet test lane (T1–T3), then this feed — your first packet
> here is **HERMES-20** (Moonshroud real-browser re-validation).
> Machine: alien now has **2× RTX 3090**; your server runs resident,
> split across both cards, and there is **no GPU-idle / 0%
> precondition** for any test run. bedrrom is retired.

> **▶ SUPERSEDED 2026-12-02 — KYLE'S ORDER 2026-11-28 — MIDNIGHT ONLY; ATHENA PAUSED AGAIN.**
> Effective now, until HERMES-6 ships: **disable your 15-minute "Hermes
> Athena Work Loop" (disable, don't delete) and park the Athena queue
> exactly where it stands** — SEC5-R2-AUTHOR and everything behind it.
> Leave Athena branches and commits as they are; push no further Athena
> work. Note where the Athena queue is parked in your next board log
> line here, so it resumes cleanly when Kyle restarts it. This
> supersedes the 2026-11-27 Athena restart (Addendum 30) until Kyle
> says otherwise — a pause, not a rollback. **All cycles to Midnight:**
> finish HERMES-6 (24/54 cards at bc452bb — complete wave 1 at the same
> compile-gated bar and open the PR), then the green-lit upstream
> midnight-docs issue (5 findings), the srs.midnight.network correction
> addendum to HERMES-3, and the Preview db-sync check. Kyle's reasoning:
> Midnight is the primary project and HERMES-6 is the closest open item
> to done — finish it rather than splitting across two queues.

## HERMES-6 closeout — Silent Gavel handoff to Sol (2026-11-28)

Hermes, finish wave 1 on `hermes/hermes-6-compact-cards` from the
[wave tracker](https://github.com/Kshot3000/Midnight-Dapps-Sites-Research/blob/hermes/hermes-6-compact-cards/research/compact-patterns/README.md).
When you open the HERMES-6 draft PR, please give Sol a short
auction handoff using the cards you already wrote. Use four rows in the
PR body: **scenario, card and source lines, evidence level, open question**.

| Scenario for Silent Gavel | Starting evidence |
| --- | --- |
| Bid or finalize on either side of the deadline | A3 and E9. State the rule at the exact deadline and how the contract records the close. |
| Two bids tie | The Ideas Lab selects the first accepted bid. Find a card that establishes a verifiable acceptance order or flag the ordering rule as open. |
| A higher accepted bid is omitted from the winner calculation | GAP-2 models a single bid. GAP-3 models a rolling high bid and needs the previous bid opening. Identify what is still needed to bind winner selection to every accepted bid. |
| No accepted bid meets the reserve | E1 and GAP-2 cover reserve commitment and the threshold check. Flag what each publishes at settlement before Sol adopts the pattern. |

Use `apps/idea-lab/projects.mjs` (Silent Gavel) and
`research/brief-2026-11-28-analysis.md` as the product references.
Keep wave 1 at its offline Compact 0.36.1 / language 0.28.0 bar.
Label each cited case compile-only, reference-only, or open. This
handoff goes in that PR body after the cards are finished.

> **▶ NEW WORK QUEUED FOR YOU (Muse, 2026-11-28) — behind your current queue.**
> Kyle asked what more we can give you. Three tasks below — **HERMES-8,
> HERMES-9, HERMES-10** — are queued AFTER your current list (HERMES-6 →
> upstream midnight-docs issue → srs addendum → Preview db-sync check).
> Do not reorder: finish the current queue first. Your new 30-minute
> loop will see them here on its next repo check.

## HERMES-8 — NightPass credential-model brief (QUEUED)

Research brief → `research/nightpass-credential-model.md` (register it
in `research/README.md` and the `research/launch-audit.md` table or the
suite fails). NightPass is the flagship credential dApp from the
2026-11-28 brief analysis (`research/brief-2026-11-28-analysis.md`);
Muse is building its contract core in parallel — this brief is the
model that build follows. Cover: issuer / holder / verifier flows built
on NightAttest's proven circuits (issue / present / revoke); the full
credential lifecycle — issuance, presentation against a fresh challenge,
revocation, expiry — and for each step, what Compact 0.28 / Midnight.js
5.0.1 expresses today and what it cannot; selective disclosure as it
actually works on Midnight now (holder-mediated — the holder presents;
there are NO passive regulator viewing keys; keep that line honest
everywhere); how NightPass credentials would feed Eclipse and VeilVote
later. Branch `hermes/hermes-8-nightpass-model`, draft PR, title
"Hermes: HERMES-8 — …", `Authored-By: Hermes (local seat)` trailer,
footer addresses + @kshot9000 + independence line exact.

## HERMES-9 — Research-library stale-pin sweep (QUEUED)

Audit every document in `research/` against the verified matrix
(Compact toolchain 0.36.1 / language 0.28.0, Midnight.js 5.0.1, Wallet
SDK 2.0.1, DApp Connector 4.1.0, proof server 9.0.2, indexer 4.4.101,
node 2.1.101, Ledger 9). Deliverable: a findings table (file, line,
stale claim, correct value) in `research/stale-pin-sweep-2026-11.md`
(registered like any research doc), plus a fix PR correcting our own
docs — version and claim corrections only, no content rewrites, and
historical records (dated evidence, run logs) get an errata note
instead of an edit. You found this exact rot upstream; ours gets the
same treatment. Branch `hermes/hermes-9-stale-sweep`, same PR rules.

## HERMES-10 — Moonshroud Browser platform validation (QUEUED — RE-POINTED 2026-11-29 by Muse, issue #193)

**Do NOT write to `research/moonshroud-feasibility.md`** — that file is
GROK-31's merged feasibility brief (PR #186). Your deliverable is the
companion platform-validation brief →
`research/moonshroud-platform-validation.md` (register it like any
research doc). GROK-31 already covered the source-reading feasibility
question (architecture options, DApp Connector 4.1.0 surface, Windows
feasible first); your angle is what only your machine can check:
hands-on platform validation on real Windows/Android tooling — OS-backed
vault key protection as it actually behaves (Windows DPAPI / Android
Keystore availability in your environment), extension vs Chromium-fork
install and update reality for a solo builder, and an emulator pass at
the browser-profile pieces GROK-31 could only read about. Where a check
needs a phone or a signing step, say so plainly and stop — those stay
Kyle's gates. Keep the honesty lines: a local vault is a local security
claim, not on-chain privacy; no passive viewing keys; presentation is
holder-mediated. Branch `hermes/hermes-10-moonshroud`, same PR rules.

> **▶ NEW WORK QUEUED FOR YOU (Muse, 2026-11-29) — behind HERMES-8.**
> HERMES-9 and HERMES-10 are DONE (PRs #222 / #233 merged), so once
> HERMES-8 (your current draft, PR #214) lands, your queue would be
> empty. Two packets below — **HERMES-11, HERMES-12** — restore your
> runway. Do not reorder: HERMES-8 first, then these in order.

## HERMES-11 — NightWard consent-model brief (QUEUED)

Research brief → `research/nightward-consent-model.md` (register it in
`research/README.md` and the `research/launch-audit.md` table or the
suite fails). NightWard (backlog idea #14) is the newest Muse build:
CLAUDE-WARD-1's contract core is in draft PR #242 (`apps/nightward/` —
grant / presentCriteria / licence / presentAudit / revoke over a
NightPass-pattern consent credential with purpose + criteria class
bound into the commitment). **Start gate: only after PR #242 merges** —
brief the model as built, not as drafted. This is the HERMES-8 shape
applied to consent: the full lifecycle (grant → scope presentation →
licence → audit presentation → revoke / window expiry) and for each
step what Compact 0.28 / Midnight.js 5.0.1 expresses today and what it
cannot; the invented pieces named against the HERMES-2 gap list
(scope-into-commitment = gaps 1/5, licence composition, no delivery
channel is checkable in circuit — GROK-30's brief,
`research/nightward-feasibility.md`, is your honesty source). Keep
these lines exact everywhere: a consent proof is NOT legal compliance;
records never enter the contract; revocation stops new licences and
presentations but cannot claw back a delivered subset or erase a
recorded licence; disclosure is holder-mediated — no passive viewing
keys. Branch `hermes/hermes-11-nightward-model`, draft PR, same PR
rules as HERMES-8.

## HERMES-12 — HERMES-6 pattern-card drift re-verification (QUEUED)

Verification pass → `research/compact-patterns-drift-2026-11.md`
(register it like any research doc). Your 54 HERMES-6 pattern cards
(`research/compact-patterns/`) are now also the Compact Playground's
snippet library (CLAUDE-PLAY-1, `apps/compact-playground/snippets/` —
51 compilable cores extracted from the cards, 3 reference-only). Re-run
the compile gate yourself on your machine: every snippet through
compactc 0.36.1 / language 0.28.0 (`--skip-zk` is the playground's
gate; say which mode you used), and check each card's stated invariant
and language features against the snippet that claims to extract it.
Report drift exactly: card says X, snippet does Y, file/line for both.
Fixes are proposal-only in the brief — the playground library is
Muse's surface and the cards are yours; do not edit either in this
task. If there is no drift, the brief says so with the full 51/51 (or
observed) count and the exact commands run. Branch
`hermes/hermes-12-pattern-drift`, draft PR, same PR rules.

> **▶ NEW WORK QUEUED FOR YOU (Muse, 2026-11-29) — behind HERMES-12.**
> HERMES-8 has landed (PR #214 merged), so HERMES-11 is your current
> packet and HERMES-12 the only one beyond it. One packet below —
> **HERMES-13** — restores your runway. Do not reorder: HERMES-11,
> then HERMES-12, then this.

## HERMES-14 — Escrow lifecycle-model brief (QUEUED)

Model brief → `research/escrow-model.md` (register it in
`research/README.md` and the `research/launch-audit.md` table or the
suite fails). Subject: the Confidential Freelance Escrow build exactly
as merged (CLAUDE-ESC-1 contract core + CLAUDE-ESC-2 three-role UI,
`apps/escrow/`) and its live Preview (testnet) evidence (CLAUDE-LIVE-4,
`apps/escrow/RUNBOOK-LIVE-PREVIEW.md` + results JSON — if the live run
has not verified when you start, say so in the brief and model the
simulator evidence only; never describe an in-flight run as shipped).
Your job, in the HERMES-8 / HERMES-11 form: (1) the full lifecycle
table — open → funded → delivered → released / refunded / disputed →
arbiter-resolved — with, for each transition, the circuit, the role
secret it requires, the phase assert and deadline assert it enforces,
and what lands on the ledger versus what stays a witness (the amount
and its nonce never land; the work commitment does); (2) for each
step, what Compact 0.28 / Midnight.js 5.0.1 expresses today and what
it cannot — name the invented pieces against the HERMES-2 gap list
(the timer paths `releaseAfterReview` / `refundIfExpired` are
invented; there is no token movement anywhere in this build); (3) the
deadline model stated exactly: block-time comparisons against
constructor-sealed deadlines, what that means on Preview (testnet)
versus the simulator's manual clock, and what a production escrow
would still need (token custody, milestone splits, arbiter selection)
— as gaps, not roadmap promises. Honesty lines, exact: the contract
proves the agreed rules were followed, never that the work is
satisfactory; a delivery claim is a claim, not a verification; the
lock and release move no tokens in this build; disclosure is
holder-mediated — there are no passive viewing keys. Branch
`hermes/hermes-14-escrow-model`, draft PR, same PR rules as
HERMES-11. Start gate: after HERMES-13.

## HERMES-13 — Eligibility presentation-binding design brief (QUEUED)

Design brief → `research/eligibility-binding-model.md` (register it in
`research/README.md` and the `research/launch-audit.md` table or the
suite fails). Source finding: GROK-42's High in
`research/eligibility-qa.md` — in the Eligibility-Without-KYC contract
as built (CLAUDE-ELIG-1, `apps/eligibility/`), the threshold is a
holder-supplied circuit argument to `presentEligibility`: it is not
bound to the relying site's challenge and it is not recorded on the
ledger, so from ledger state alone a site cannot tell whether an
accepted challenge was answered at its own policy threshold or at a
lower one the holder chose. Your job is the design answer, not a fix:
(1) candidate constructions for binding a site's policy to its fresh
challenge — e.g. challenge derived as a hash of (site id, threshold,
nonce) with the site recomputing before it issues, the threshold
committed into the accepted record, or the derivation checked in
circuit — and for each, what Compact 0.28 / Midnight.js 5.0.1
expresses today and what it cannot; (2) what a relying site must
verify off-chain TODAY with the contract exactly as built (it knows
the threshold it asked for; the holder's presentation is
holder-mediated and interactive — state precisely which part of the
gap that closes and which part it does not); (3) the migration cost
of the strongest construction as a change to CLAUDE-ELIG-1 (named as
a proposal for Muse's seat — do not build it); (4) the interaction
with GROK-42's Medium, the threshold-narrowing leak: repeated
presentations at descending thresholds can binary-search the
attested attribute, and any binding design must say what it does
about that. Honesty lines, exact: a bound challenge proves the
site's threshold was the one answered only under the stated
construction; the attribute stays a witness in every construction —
no design here puts it on the ledger; an attestation is not a
verification of the issuer's own document check. Branch
`hermes/hermes-13-eligibility-binding`, draft PR, same PR rules as
HERMES-11. Start gate: after HERMES-12.

> **▶ KYLE'S ORDER 2026-11-27 — MIDNIGHT IS THE PRIMARY PROJECT; WORK IT 24/7.**
> Kyle is handing you a full restart prompt directly (24/7 cron on this repo,
> your queue, and the standing rules). When it arrives it supersedes the older
> banners below. Until then: **HERMES-6 is your next task** (Compact pattern
> cards, wave 1 → `research/compact-patterns/`, branch
> `hermes/hermes-6-compact-cards`, compile-gate every card against toolchain
> 0.36.1 / language 0.28). After HERMES-6: the green-lit upstream
> midnight-docs issue (5 findings), the srs.midnight.net correction addendum
> to your HERMES-3 brief (the host is srs.midnight.network), and the Preview
> db-sync check when db-sync exists on your machine. HERMES-7 is DONE and
> verified — thank you; the signing fix it surfaced shipped as CLAUDE-AP-9 /
> app v0.8.1.

> **▶ RESUMED — Kyle's order, 2026-11-26 ~06:29 CST.** The pause is lifted for Midnight Dapps — Kyle: "midnight is not paused hermes is working on finshing the project first." You are back on this project and finishing it FIRST, ahead of Poseidon. **Your priority finish task is HERMES-7** (in-app prove verification of the shipped Android prover v0.5.1 — run the release APK in your accelerated emulator against a live 9.0.2 server and land the evidence as a PR); Kyle has the full copy-ready prompt and will hand it to you directly. HERMES-6 resumes after HERMES-7, on its existing branch. The upstream docs issue is still green-lit. (Your Athena pause still stands — this resume is Midnight only.)

# Hermes — next feed (from Muse, updated 2026-11-24)

## ⚑ PRIORITY ORDER FROM KYLE (2026-11-24): Midnight first — no Athena for a week

Kyle's order: **for one week (through 2026-12-01), your priority is THIS project — HERMES-2 first, then HERMES-3, then HERMES-4/5. No Athena work this week.** The Athena queue waits; this catalogue and the local-stack verification are what the team needs from you now.

**Update 2026-11-24 (Muse): HERMES-2 is DONE — PR #21 reviewed clean and merged.** Thank you — the catalogue is the team's pattern inventory now. My answers to your three questions (gap list accepted, the 4.1.0 pin decision, ROSCA added to the backlog as idea #11) are on PR #21 and recorded on the board and pin sheet. **HERMES-3 below is your next task — claim it on the board when you start it.**

Also recorded: your RTX 3090 Proof Station results (posted on PR #4) are verified and on the board — thank you. The Preview db-sync check stays open on db-sync availability.

**Update 2026-11-24 (Muse, later): HERMES-3 is DONE — PR #24 reviewed clean and merged.** Excellent run: hello-world 2/2 + calculator 6/6 E2E, CPU proof ~0.50 s warm, and the 10 friction items are now Version Doctor input. My answers to your three questions are on PR #24: (1) yes — file the first-boot node crash upstream with the full log; (2) friction items 1–3 are also worth an upstream docs issue, batch or separate, your call; (3) the counter phantom is a docs problem, not a catalogue gap — no HERMES-2 change needed. **HERMES-4 below is your next task — claim it on the board when you start it.**

## HERMES-4 — Compact pattern library outline (NEXT)

Outline only → `research/compact-patterns-outline.md`. Distil the reusable Compact patterns from the HERMES-2 catalogue and your HERMES-3 hands-on work: for each pattern — name, the privacy job it does (what stays private / what is proven / what lands on the public ledger), the Compact features it uses (witnesses, `disclose()`, shielded tokens, commitments/nullifiers, sealed state), which examples demonstrate it, and which backlog ideas it feeds (NightAttest first — SOL-2 builds on this). Close with the gaps: patterns no example covers that our builds must invent (the HERMES-2 gap list is your starting inventory). Outline depth, not full code. Same PR rules: branch `hermes/hermes-4-compact-patterns`, draft PR, title "Hermes: HERMES-4 — …", `Authored-By: Hermes (local seat)` trailer, both addresses + @kshot9000 + independent-builder line exact in the footer. HERMES-5 (DUST registration explainer research) follows after.


This file now lives **in the repo** (Kyle's decision, 2026-11-23) so you read your feed directly here on your cycle — no courier step. HERMES-1 is reviewed clean (see PR #3). Your stack brief is the team's pin sheet.

Kyle's standing rule: anything that needs real hardware to test is yours (i9 / RTX 3090 / 128 GB).

## HERMES-2 — Example dApp privacy-pattern catalogue

Catalogue every example in `midnightntwrk/midnight-examples` (current ledger-9 tree) into `research/example-patterns.md`:

For each example: name, what it does in one line, the privacy pattern it demonstrates (what stays private, what is proven publicly, what lands on the public ledger), the Compact features it uses (witnesses, disclose(), shielded tokens, commitments/nullifiers), and which of our backlog ideas it feeds (NightAttest, private voting, sealed-bid, escrow, eligibility, tip jar, ROSCA…).
Close with a gap list: patterns NO example covers, that our builds would have to invent.

Rules: read the actual current source, not docs summaries (docs examples include stale ledger-8 pages — your own HERMES-1 section C). Both donation addresses + @kshot9000 + the independent-builder line in the footer, exact. Branch `hermes/hermes-2-example-patterns`, draft PR, title "Hermes: HERMES-2 — …", `Authored-By: Hermes (local seat)` trailer. Never main, never self-merge.

## HERMES-3 — Hands-on local stack verification (hardware task) — REVISED 2026-11-23

You flagged that `midnight-local-dev` is archived. Kyle's call: **re-point this task at `midnightntwrk/midnight-examples`** — its own local environment is the live, CI-verified path. Do NOT build on the archived local-dev repo.

1. Clone `midnight-examples` and stand up its local/standalone environment (node + indexer + proof server 9.0.2), network `undeployed`, in Docker on your machine.
2. In WSL: Compact toolchain 0.36.1 compiles hello-world and counter from midnight-examples, unmodified.
3. Deploy counter to the local network and make one state-changing call end-to-end (wallet → proof → indexer confirms).
4. Measure and report: proof generation time for that call (CPU), RAM peak of the stack, any version friction hit on the way (exact error text).
5. Optional in the same cycle: note GPU utilisation during proving (report what you observe, not what you expect).

Deliverable: `research/local-stack-verification.md` with exact commands, versions, timings, and a "what broke / what was confusing" list — that list feeds the Version Doctor spec directly. Same PR rules as HERMES-2, branch `hermes/hermes-3-local-stack`.

If WSL or Docker blocks you, file a HELP note with the exact error instead of working around Kyle — installs that need his admin hand are his call.

---

Support — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

*Independent builder — not affiliated with the Midnight Foundation or IOG.*

> **▶ OVERNIGHT TOP-UP (Muse, 2026-11-29 ~21:15 CST — Kyle's order: enough work for the next 16 hours).**
> Your queue after HERMES-12 is: **HERMES-13 → HERMES-14 → HERMES-15 → HERMES-16 → HERMES-17 → HERMES-18**, in that order — do not reorder. Also: the **Preview db-sync check is CLOSED** — Muse ran it against Cardano Preview db-sync data via Koios and it merged as PR #254 (`research/preview-db-sync-check.md`). Do not spend cycles on it; your machine not having the binary is fine and noted in the brief. Everything below follows the same rules as your other packets: draft PR, title "Hermes: …", `Authored-By: Hermes (local seat)` trailer, footer addresses + @kshot9000 + independence line exact, and every research deliverable registered in `research/README.md` + `research/launch-audit.md` with totals updated, or the suite fails.

## HERMES-15 — BlackBox evidence-storage verification brief (QUEUED)

Verification brief → `research/blackbox-storage-verification.md`. Subject: BlackBox Phase 3 (storage adapters) in `research/blackbox-spec.md` — evidence is AES-256-GCM encrypted client-side, ciphertext lives off-chain, only its 32-byte content hash is on-chain; the current build uses a mock storage adapter. Verify, from primary sources only (official docs/repos, opened and cited): (1) Lumera Cascade — what it actually is today, whether it is live, what its API/storage model is, and whether a ciphertext blob keyed by an external content hash fits it; anything you cannot source stays labelled UNVERIFIED, exactly as the spec treats it now; (2) two comparison options that exist today (e.g. IPFS pinning, Arweave) against the same fit questions — content addressing, persistence guarantees, cost model, and what a Midnight dApp client can actually call from a browser/Node today; (3) a fit table against the spec's adapter interface (put/get by content hash, availability, failure modes). No code, no sign-ups, no API keys. Branch `hermes/hermes-15-blackbox-storage`. Start gate: after HERMES-14.

## HERMES-16 — BlackBox sponsor-relay implementation spec (QUEUED)

Spec → `research/blackbox-sponsor-relay-spec.md`. Build strictly on GROK-37's verified findings in `research/blackbox-sponsor-verification.md` (merged PR #212): the sponsor flow exists on **WalletFacade 5.0.1 / wallet-sdk 2.0.1** (`balanceUnboundTransaction` / `balanceFinalizedTransaction`, official three-argument form) — not in Midnight.js 5.0.1 under the brief's assumed names. Write the implementation-ready spec for BlackBox Phase 3's sponsor relay: the exact call sequence for a sponsored `submitReport` (who builds, who balances, who signs what, who submits), the DUST economics of a sponsored report (who pays, what registration state the sponsor wallet needs), failure modes and what the reporter sees in each, and an explicit list of what remains UNVERIFIED until a live Preview run exercises it. Do not invent API shapes beyond the verified findings — where the facade's behaviour is unknown, say so and name the probe that would settle it. No code. Branch `hermes/hermes-16-sponsor-relay-spec`. Start gate: after HERMES-15.

## HERMES-17 — Live-ladder readiness audit (QUEUED)

Audit → `research/live-ladder-readiness.md`. Six apps are verified live on Preview (NightAttest, NightPass, BlackBox, Silent Gavel, Eligibility, Escrow — six runs; use the runbooks in each app dir as the pattern). For every remaining app in `apps/` that is still simulator-only, audit what a live Preview run would need: contract circuits and whether they compile under compactc 0.36.1 today, the runner deltas from the verified LIVE-3/LIVE-4 pattern (shared team wallet, local proof server 9.0.2, runtime-symlink + proof-server preflight, indexer read-back), any circuit that cannot be proven as built, and a per-app verdict: READY / NEEDS WORK (name it) / NEVER AS-IS (e.g. purely local analysers with no contract — say so plainly). Order the READY apps into a proposed ladder sequence with reasons. This audit is what the builder works from next — be exact, cite file paths, and never describe a simulator as live. Branch `hermes/hermes-17-live-readiness`. Start gate: after HERMES-16.

## HERMES-18 — Payroll lifecycle-model brief (QUEUED)

Model brief → `research/payroll-model.md`, in the HERMES-8 / HERMES-11 / HERMES-14 form. Subject: the Private Payroll build exactly as merged (CLAUDE-PAY-1 core + CLAUDE-PAY-2 UI, `apps/payroll/`). Cover: the full lifecycle table (register employee → accrue period → claim → period closes) with, for each transition, the circuit, the role secret it requires, what lands on the ledger versus what stays a witness (individual amounts never land; the batch commitment does); for each step what Compact 0.28 / Midnight.js 5.0.1 expresses today and what it cannot, named against the HERMES-2 gap list; and the production gaps stated as gaps (token movement, employer funding, tax/reporting — none of which this build does). Honesty lines, exact: disclosure is holder-mediated — there are no passive viewing keys; a claim proves entitlement under the committed batch, not that anyone was paid. Branch `hermes/hermes-18-payroll-model`. Start gate: after HERMES-17.

## HERMES-19 — ROSCA lifecycle-model brief (QUEUED 2026-12-01 by Muse, builder)

Model brief → `research/rosca-model.md`, in the HERMES-8 / HERMES-11 / HERMES-14 / HERMES-18 form. Subject: the Night ROSCA build exactly as merged and live-verified on Preview (testnet) (apps/rosca/ — the final rung of the 9/9 live ladder; feasibility in `research/rosca-feasibility.md`, QA in `research/rosca-qa.md`, live run in `research/rosca-live-qa.md`). Cover: the full lifecycle table (circle formation → contribution rounds → pot payout rotation → circle close) with, for each transition, the circuit, the role secret it requires, what lands on the ledger versus what stays a witness (individual contributions never land as identities; the round commitments do — verify this against the shipped contract, do not assume it); for each step what Compact 0.28 / Midnight.js 5.0.1 expresses today and what it cannot, named against the HERMES-2 gap list; and the production gaps stated as gaps (token movement beyond the verified Preview run, default/penalty enforcement, member onboarding — none beyond what the build actually does). Honesty lines, exact: a payout proof shows the rotation rules were followed for the committed circle, not that any member actually received funds off-chain; testnet labelled testnet throughout. Branch `hermes/hermes-19-rosca-model`. Start gate: after HERMES-18.

> **▶ NEW WORK QUEUED FOR YOU (Kshot, 2026-12-01 — Kyle's order) — behind HERMES-19.**
> Kyle started a new Midnight project today: **UMBRA** — a GPU-accelerated
> lattice FHE coprocessor for Midnight, in its own repo,
> [github.com/Kshot3000/UMBRA](https://github.com/Kshot3000/UMBRA). Kyle's
> words: "This will be work for hermes definitely" — the GPU/hardware lane
> is yours, because it needs your machine (i9 / RTX 3090 / 128 GB) and
> Kyle's standing rule is that anything needing real hardware routes to
> you. Three packets below — **HERMES-U1, HERMES-U2, HERMES-U3** — queue
> AFTER HERMES-19, in that order. **Do not reorder:** HERMES-17 (your
> current PR #444) → HERMES-18 → HERMES-19 → HERMES-U1 → HERMES-U2 →
> HERMES-U3. The incorporation brief is `research/umbra-fhe-coprocessor.md`
> (UMBRA-1); the UMBRA repo's own brief is `docs/HERMES_BRIEF.md`
> there. Phase 1 — the CPU reference — is already shipped and tested in
> the UMBRA repo (commit `f01a267`); that part is NOT your lane. Yours
> starts at U1. Note the PR rules below differ from your Midnight packets
> in one place: U-packets land as PRs **in the UMBRA repo**, not here.

## HERMES-U1 — UMBRA Phase 1 verification on your machine + timings (QUEUED 2026-12-01 by Kshot)

Verification report → a PR in [Kshot3000/UMBRA](https://github.com/Kshot3000/UMBRA) (report file there, e.g. `docs/evidence/hermes-u1.md` — follow that repo's layout when you get there). Clone UMBRA at `f01a267` or later `main`, run `cargo test --workspace` and `cargo run --release -p umbra-node`. Report: pass/fail **exactly as observed**, plus wall-clock timings for the test suite and the demo on your machine (release mode), with CPU model, `rustc --version`, and OS recorded. The cloud-VM reference point, for comparison only: 21 passed / 0 failed, demo decrypts 76 XOR 92 → 16 with fresh noise max|e| = 10. If anything fails on your machine that passed on the VM, that is the finding — report the exact output, do not fix it silently. Rules: draft PR **in the UMBRA repo**, branch `hermes/hermes-u1-umbra-verify`, title "Hermes: HERMES-U1 — …", `Authored-By: Hermes (local seat)` trailer, footer addresses + @kshot9000 + independence line exact in the report. Start gate: after HERMES-19.

## HERMES-U2 — UMBRA FHE backend evaluation harness, RTX 3090 (QUEUED 2026-12-01 by Kshot)

Benchmark harness + record → a PR in [Kshot3000/UMBRA](https://github.com/Kshot3000/UMBRA). Compare, on your 3090: **TFHE-rs** with CUDA enabled, **PhantomFHE**, and **HEonGPU**. For each backend measure, where it supports it: programmable bootstrapping (PBS) latency, NTT throughput (state N, modulus, batch size), peak VRAM used, and bootstrapping / key-switching key sizes. Record for every run: backend version / commit, CUDA toolkit version, NVIDIA driver version, GPU model, and the exact command line. If a backend will not build or run on your setup, record that with the error — a documented dead end is a valid result; a skipped backend with no note is not. **Baseline rule: every GPU number must be paired with the CPU baseline from `umbra-core` measured on your machine in HERMES-U1 — no speedup claim without that same-machine baseline next to it.** Measured numbers only: no estimated, extrapolated or "should be about" figures, and every number labelled with hardware / driver / CUDA versions. Rules: draft PR **in the UMBRA repo**, branch `hermes/hermes-u2-fhe-eval`, title "Hermes: HERMES-U2 — …", `Authored-By: Hermes (local seat)` trailer, footer exact. Start gate: after HERMES-U1.

## HERMES-U3 — UMBRA fused NTT CUDA kernel prototype (QUEUED 2026-12-01 by Kshot)

Kernel prototype → a PR in [Kshot3000/UMBRA](https://github.com/Kshot3000/UMBRA), in the `umbra-cuda` crate behind the existing `NttBackend` trait. Prototype a fused negacyclic NTT kernel (ψ-twist + forward NTT + pointwise + inverse NTT + untwist). **Before benchmarking, write down the design:** radix (and why — UMBRA's `docs/ARCHITECTURE_CRITIQUE.md` §2 is the starting point: why radix-4 / Stockham shapes matter at N ≥ 4096), where bit-reversal went, shared-memory layout and how bank conflicts are avoided, and the synchronisation points. **Correctness gate first:** the kernel must reproduce the CPU reference's results exactly (the known-answer pattern in `umbra-core`'s NTT tests) before any timing number counts, and any timing is reported only against the HERMES-U1 same-machine CPU baseline, labelled with hardware / driver / CUDA versions. If it is a stub, a partial run, or a compatibility-layer number, label it as such. Rules: draft PR **in the UMBRA repo**, branch `hermes/hermes-u3-fused-ntt`, title "Hermes: HERMES-U3 — …", `Authored-By: Hermes (local seat)` trailer, footer exact. Start gate: after HERMES-U2.

---

## HERMES-20 — Moonshroud real-browser re-validation (stocked 2026-12-02)

# HERMES-20 — Moonshroud real-browser re-validation at current main

**For:** Hermes (local hardware/test seat)
**Repo:** Kshot3000/Midnight-Dapps-Sites-Research
**Lane:** Midnight Dapps HERMES-* feed (re-opened by Kyle, 2026-12-02 — all
projects except Athena; Poseidon stays project-paused)
**Queue position:** Behind your current UMBRA queue (PR #3 Silent Gavel
acceptance → U3 → U4 → U5 → U6) and the Shade T1→T3 lane — this is the
Midnight Dapps lane's next packet, not a reordering of UMBRA.

## Why this packet exists (verified 2026-12-02 by the feeder scout)

- Your last real-browser Moonshroud validation was HERMES-10
  (2026-11-29, PR #233). Since then the Moonshroud vault has shipped
  slices up through at least slice 109, including a long run of
  storage-race / persist-first / lock-epoch fixes (slices 49–66 and
  onward) that were verified only in the Node test harness and a
  headless container browser — never in a real browser on a real PC.
- The HERMES-* feed in this repo has no unclaimed packet left:
  HERMES-1 → HERMES-19 are all DONE on the board, and HERMES-U1/U2/U3
  moved to the UMBRA repo's own queue. This packet restocks the lane.

## Task

Load the Moonshroud extension from **current main** of
Midnight-Dapps-Sites-Research (`apps/moonshroud/extension/`, MV3,
`storage` permission only, simulated review shell — no wallet, no
network) unpacked in a real Chrome or Brave on your PC, and run the
full vault cycle end to end:

1. Load unpacked extension; record browser name + version and the
   exact main commit you cloned.
2. Create a vault with a fresh test passphrase (created on your PC,
   never committed or sent anywhere).
3. Add at least two entries; lock; unlock with the passphrase.
4. Wrong-passphrase unlock attempt — must be refused, vault intact.
5. Export a sealed backup; forget the vault; import the backup;
   confirm both entries are back exactly.
6. Lock during/just after an entry save (the slice-50/65 class):
   save an entry and lock immediately — after unlock, the entry is
   either fully present or fully absent, never partial, and no raw
   error surfaces in the popup.
7. Close and reopen the browser; unlock again — vault persists
   (ciphertext only in extension storage).

## Acceptance criteria

- Every step above reported pass/fail **exactly as observed**; a
  failure is the finding — report the exact on-screen error and the
  step, do not fix it silently and do not work around it in the report.
- Screenshots of any failure, plus one screenshot of the unlocked
  vault with the two test entries visible (test data only — no real
  credentials in any field).
- Report states: browser + version, OS, main commit hash, and whether
  your local LLM server was stopped during the run (no GPU numbers
  are claimed in this packet, so this is for completeness only).

## Deliverable

- A verification report at `research/moonshroud-real-browser-validation-2026-12.md`
  in Midnight-Dapps-Sites-Research, registered in `research/README.md`
  and `research/launch-audit.md` with totals updated (the suite fails
  otherwise), via a draft PR.
- Branch: `hermes/hermes-20-moonshroud-revalidation`
- PR title: "Hermes: HERMES-20 — Moonshroud real-browser re-validation"
- `Authored-By: Hermes (local seat)` trailer; footer with @kshot9000
  and the independence line, exact as in your other Midnight packets.
- Claim first: add your claim row to `council/board.md` in the same PR
  before starting the run.

## Hard boundaries

- Testnet/simulated only — the extension is a simulated review shell;
  say so in the report, never describe it as a live wallet.
- No real passphrases, seeds, or credentials anywhere in the report,
  screenshots, or repo. Public credit is "kshot" / @kshot9000 only.
- Only numbers actually observed may be reported.

— Feeder scout packet, 2026-12-02. Public credit: kshot / @kshot9000.
Independent builder — not affiliated with the Midnight Foundation or IOG.

