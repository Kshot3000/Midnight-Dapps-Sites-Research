# HERMES-14 — Escrow lifecycle-model design brief

*Note, 2027-01-01: this is about the contract of November 2026, which kept records only. The contract holds real shielded test coins now. The [README](../apps/escrow/README.md) describes it.*

**Task:** lifecycle model for the Confidential Freelance Escrow app (CLAUDE-ESC-1 contract + CLAUDE-ESC-2 UI, `apps/escrow/`) — the constructor plus eight transitions: open → funded → delivered → released / refunded / disputed → arbiter-resolved, each with its circuit, role secret, phase assert, deadline assert, and ledger-vs-witness split; what Compact 0.36.1 (language 0.28.0) / Midnight.js 5.0.1 express today versus cannot, with the invented pieces named against the HERMES-2 gap list; the deadline model on Preview and in the simulator; the honesty lines kept exact. **Checked:** 2026-11-30. **Network:** no new chain interaction — a model brief over the merged app tree; the CLAUDE-LIVE-4 verified live Preview (testnet) run is cited as evidence, not re-run.

**Stack this brief assumes (repo pin sheet, [`stack-versions.md`](stack-versions.md)):** Compact toolchain 0.36.1 (language 0.28.0), Midnight.js 5.0.1, Wallet SDK 2.0.1, DApp Connector 4.1.0, proof server 9.0.2, indexer 4.4.101, ledger 9.

This brief is **model/design only — no contract change, no compile, no testnet run, no candidate circuit built.** It keeps the contract's own comments and GROK-22's invented-markers byte-accurate against the files they cite, ties every expressibility claim to a primitive present in the merged tree, and holds the honesty lines exactly.

## What the app does today, and where it stands

CLAUDE-ESC-1 (`1cd2134`, merged) is the contract core: `escrow.compact` (168 lines) seals the parties and both deadlines at construction (`:35-59`), then walks a `Uint<8>` phase (`:26`) through `fund`, `claimDelivery`, `acceptRelease`, `releaseAfterReview`, `refundIfExpired`, `clientDispute`, `freelancerDispute`, `resolveDispute` (`:96-168`). The board row for CLAUDE-ESC-1 still carries stale "IN PROGRESS … draft PR to follow" copy; the slice is merged on `main`, so this brief cites the merged state. CLAUDE-ESC-2 (`8fbaaae`, merged, same stale-row class) is the three-role simulator UI — Client / Freelancer / Arbiter panels over a browser simulated ledger with a manual **Advance time** control (`src/escrow.js:67` → `simulator.advanceTime()`); the amount + nonce stay in tab memory, and the UI moves no proofs, wallets, networks or tokens. CLAUDE-LIVE-4 (`900fbfd`, merged; board row L174) is the live Preview (testnet) run, **verified end to end**: contract `4a1ae59a426c26e348ed9080471352ff95906d2a3ff35c9d17a11cede3b19c22` (deploy tx `00aa2ce3…`, block 331526); pre-fund delivery claim rejected with `failed assert: Escrow is not funded`; fund tx `00f29b6c…` block 331548; delivery claim tx `00fe2c41…` block 331569; accept/release tx `0015396e…` block 331574; released phase (4) read back via the hosted Preview indexer. GROK-53's sweep (`research/escrow-live-qa.md`, merged) cross-checked runbook ↔ results JSON ↔ board and states every value in the run record holds. One shared wallet submitted every transaction; role identities are circuit-level witnesses; seed/signing material is not in the repo.

## The lifecycle — the full model as built

Six phases: `0 OPEN`, `1 FUNDED`, `2 DELIVERED`, `3 DISPUTED`, `4 RELEASED`, `5 REFUNDED` (`escrow.compact:16-17`). The constructor plus every transition is an impure circuit over the same ten ledger fields — the seven sealed values at `:18-24` plus `phase`, `workDigest`, `disputedFrom` at `:26-28`; no `Set`/`Map` state exists in the contract, the phase is the whole state token.

| Transition | Phase | Role secret (witness) | Asserts, in circuit order | Lands on the ledger | Witness — never lands |
| --- | --- | --- | --- | --- | --- |
| **open** (constructor `:35-59`) | → 0 | — (no witness at all; all seven sealed values are disclosed deploy arguments) | ids positive (`:45-49`); `clientDigest != freelancerDigest` (`:48`); `deliveryDeadline < reviewDeadline` (`:50`) | `escrowId`, client / freelancer / arbiter digests, `amountDigest`, both deadlines, phase 0 | the role secrets and the amount — only their digests/commitments deploy |
| **fund** (`:96-106`) | 0 → 1 | client secret | `phase == 0` (`:97`); `blockTime < deliveryDeadline` (`:98`); `requireClient` (`:99`); amount positive (`:101`); nonce non-default (`:102`); `persistentCommit<SealedAmount>` matches the sealed `amountDigest` (`:103-104`) | phase 1 (`:105`) | `amount`, `nonce` — the agreed amount never lands; only its commitment does |
| **claimDelivery** (`:111-119`) | 1 → 2 | freelancer secret | `phase == 1` (`:112`); `blockTime < deliveryDeadline` (`:113`); `requireFreelancer` (`:114`); work digest non-default (`:115-116`) | phase 2 (`:118`); `workDigest` ← the disclosed 32-byte work digest (`:111, :117`) | the work itself — only a 32-byte digest the freelancer chose enters the circuit |
| **acceptRelease** (`:121-125`) | 2 → 4 | client secret | `phase == 2` (`:122`) — **no deadline assert**: the client may accept at any time after delivery | phase 4 (`:124`) | — |
| **releaseAfterReview** (`:129-133`) | 2 → 4 | — (any caller) | `phase == 2` (`:130`); `blockTime >= reviewDeadline` (`:131`) | phase 4 (`:132`) | — |
| **refundIfExpired** (`:137-141`) | 1 → 5 | — (any caller) | `phase == 1` (`:138`); `blockTime >= deliveryDeadline` (`:139`) | phase 5 (`:140`) | — |
| **clientDispute** (`:143-148`) | 1\|2 → 3 | client secret | `phase ∈ {1, 2}` (`:144`); `requireClient` (`:145`) | phase 3 (`:147`), `disputedFrom` = phase left (`:146`) | — |
| **freelancerDispute** (`:150-155`) | 1\|2 → 3 | freelancer secret | `phase ∈ {1, 2}` (`:151`); `requireFreelancer` (`:152`) | phase 3 (`:154`), `disputedFrom` = phase left (`:153`) | — |
| **resolveDispute** (`:160-168`) | 3 → 4\|5 | arbiter secret | `phase == 3` (`:161`); `requireArbiter` (`:162`) | phase 4 if `release` else 5 (`:163-167`) | the decision enters as a disclosed boolean argument — the arbiter never sees the work (`:157-159`) |

Terminals: `4 RELEASED` and `5 REFUNDED` are mutually exclusive — no circuit leaves either, so release and refund cannot both happen. `disputedFrom` (`:28`) records which phase a dispute left from (`:146, :153`) and is **not cleared on resolution** — it stays on the row after `resolveDispute` as bookkeeping, not a second state machine. One live dead end the model must name: the constructor asserts the client, freelancer and amount are present (`:45-49`) but **not** the arbiter, while `requireArbiter` refuses a default digest (`:89`) — so an escrow deployed without an arbiter can enter phase 3 and can never leave it; phase 3 is only a dead end when no arbiter was sealed.

## What Compact 0.36.1 / Midnight.js 5.0.1 express today, and what they cannot

**Expresses today**, each tied to a primitive in the merged tree:

- **The state machine itself.** A plain `Uint<8>` phase field (`:26`) plus per-circuit asserts — the NightAttest / Silent Gavel line of pattern; no new language construct.
- **Deadline gating.** `blockTimeLt` / `blockTimeGte` are standard-library circuits (documented in the exports; Voting uses the same pair to open and close a window). What this contract is the first built app to do is point them at *constructor-sealed* deadlines on the same ledger row (`:98, :113, :131, :139`).
- **The commitment.** `persistentCommit<SealedAmount>` over a domain-tagged struct (`:73-78`) — the standard-library commitment primitive; `AmountOpening` (`:5-8`) is the witness-only channel that keeps the agreed amount off the ledger.
- **Roles as single secrets.** Role digests derive by pure circuits `clientKey` / `freelancerKey` / `arbiterKey` (`:61-71`) — `persistentHash` over a domain prefix + secret — and authorization is `requireClient` / `requireFreelancer` / `requireArbiter` (`:80-91`). Role identities never land, and any caller can invoke a circuit — only the right secret passes it.
- **Indexer read-back.** Indexer 4.4.101 reads back the phase and digests (the CLAUDE-LIVE-4 read-back is the verified instance).

**Invented, named against the HERMES-2 gap list** (`research/example-patterns.md`, gap list on `main`; the contract's own comments and GROK-22's `escrow-feasibility.md` carry the same marks):

- **`releaseAfterReview` and `refundIfExpired` — the timer paths (gap 4).** No official example uses a block-time window to release or refund; the contract's own comments at `:127-128` and `:135-136` say so ("Invented timer path … no official example ships one").
- **The dispute + arbiter-resolve path (gaps 4 and 9).** Gap 4 covers the dispute path outright; gap 9 notes every privileged role in the examples is a *single* secret — a two-of-three client/freelancer/arbiter release is not expressible today, so `resolveDispute` is single-arbiter by construction.
- **"Delivery proven" (gap 4).** Gap 4's closing line: Backlog #4's "funds proven locked, delivery proven" has no example for the *delivery proven* half at all. Here it is the disclosed 32-byte `workDigest` at `claimDelivery` (`:111, :117`) — which proves a digest was agreed, never that the work behind it is what it claims.
- **Partial refunds (gap 4).** Not expressible in this build: `resolveDispute` is a boolean — full release or full refund, no split.

**Cannot express, per construction, in this build:**

- **Token movement.** No token moves anywhere — lock and release are contract state only. Gap 11 still holds: the guide's reference implementation is private-party's *unshielded* NIGHT flow, and a shielded-value lock with sponsored DUST is not demonstrated. Making this a real escrow is a different contract, not a flag.
- **Threshold authority (gap 9)** and **C2C transfers** between a separate credential contract and the escrow (gap 8) — until C2C calls land, any eligibility check on a freelancer has to live as a witness inside the escrow circuit.
- **A chain-checked deadline in the simulator.** The simulator's clock is UI state advanced by a button (`src/escrow.js:67`); it exercises the state-machine wiring, not deadline enforcement against a chain.

## The deadline model — how time enters

- **Both deadlines are sealed at construction and public on the ledger** — the indexer can read `deliveryDeadline` and `reviewDeadline` off the deploy row; the ordering assert (`:50`, which also requires both positive) guarantees the delivery window closes before the review window opens, so the two timer paths can never both be live.
- **The delivery deadline gates the two value-relevant actions:** `fund` and `claimDelivery` both require `blockTime < deliveryDeadline` (`:98, :113`). Miss it, and the only remaining path out of phase 1 is `refundIfExpired` (or a dispute).
- **The review deadline gates the fallback release:** after delivery, if the client neither accepts nor disputes before `reviewDeadline`, any caller can settle by `releaseAfterReview` (`:131`).
- **On Preview, time is the chain's.** The verified run moved the four exercised transitions across blocks 331526 → 331574 (~48 blocks). The timer paths were **not** exercised live (GROK-53 F6) — their deadline semantics are modelled from the contract's asserts, not from a live run.
- **In the simulator, time is manual.** The **Advance time** button drives `simulator.advanceTime()`; there are no blocks, no proofs. A deadline "passing" in the simulator is a UI fact, not a chain fact.
- **What a deadline cannot do:** a sealed deadline changes which transitions stay open — it cannot compel any party to act, pay, or deliver, and it cannot refund anything, because nothing is held. That is the model's honest limit.

## The honesty boundary — kept exact

- **The rules followed are not the work satisfactory.** The contract proves the agreed transitions happened in the agreed order with the right secrets; `workDigest` proves a blob was agreed, never its quality.
- **A delivery claim is not a delivery verification.** `claimDelivery` proves the freelancer called a circuit while `FUNDED` before the deadline — and nothing more.
- **Lock / release moves no tokens in this build.** "This slice models the lock as contract state only: it moves no tokens" (`:93-95`); every "funded" and "released" state is contract state; token custody is explicitly open work (the app README's own open list, cited by GROK-53 F1).
- **Disclosure is holder-mediated — no passive viewing keys.** The amount + nonce never land (runbook claim — with the GROK-53 F2 caveat that the *fixed demo value* 500 does appear in the public results file, which leaks nothing real but would leak a real escrow's amount as written); the arbiter sees the decision boolean and the disclosed digests, never the work; and no role — client, freelancer, arbiter, indexer — holds a key that decrypts what the other holds.

## What I ran this session

- Read the merged `apps/escrow/contract/escrow.compact` in full (168 lines) and re-verified every line cited above against it.
- Read `apps/escrow/live-run-results-2026-11-29.json` in full (2,123 bytes — `verified: true`, phase 4, the four tx ids and block heights) and checked the board rows for CLAUDE-ESC-1 / CLAUDE-ESC-2 (`council/board.md` L147–148) and CLAUDE-LIVE-4 (L174).
- Read GROK-53's findings (`research/escrow-live-qa.md`, merged) and GROK-22's invented-markers (`research/escrow-feasibility.md`) against the HERMES-2 gap list (`research/example-patterns.md`, gaps 4, 8, 9, 11).
- Ran the root suite (`npm test`, 82 test files) on this tree; counts in the PR description. The new brief is unregistered-fail-safe: `research-readme.test.mjs` and `launch-audit.test.mjs` fail it until the index row and the audit row land, which this PR does.

## What was NOT verified

- No testnet run made — CLAUDE-LIVE-4's verified run is cited, not re-run; and per GROK-53 F6, `refundIfExpired`, `releaseAfterReview`, both disputes and `resolveDispute` were **never exercised live** — their semantics in this model, and the arbiter-less phase-3 dead end, are contract-read, not run-verified.
- No wallet connection, no real proving run; no proving time, DUST cost or circuit size measured for any transition.
- GROK-53's F1–F10 are cited at their `file:line`, not re-derived; the runbook's "never appear in the results file" wording (F2) is contradicted by the results file as of this read, and I have not fixed or rewritten the dated record.
- `src/escrow.js` was read only around the time control (`:29-30, :64-67`), not in full; the simulator's internal clock arithmetic is cited from the UI surface, not re-derived.
- The Midnight.js 5.0.1 SDK surface is cited from the pin sheet, not re-run; Preview and Preprod are named only as testnets.
- No change to any app, UI, simulator, runbook or test was made in this brief — model only.

## Sources

| Source | Level | Notes |
| --- | --- | --- |
| `apps/escrow/contract/escrow.compact` (CLAUDE-ESC-1, `1cd2134`, on `main`) | **Opened** — full read this session | 168 lines; the lifecycle table cites it. the two invented-timer comments (`:127-128, :135-136`); `AmountOpening` at `:5-8`; `persistentCommit<SealedAmount>` at `:73-78`; the no-arbiter-assert constructor gap at `:45-49` vs `:89`. |
| `apps/escrow/live-run-results-2026-11-29.json` (CLAUDE-LIVE-4) | **Opened** — full read this session | `verified: true`, phase 4; deploy/fund/claim/release tx ids and block heights; `verifiedAtBlockHeight` empty (GROK-53 F3); `demoAmount: "500"` (GROK-53 F2). |
| `apps/escrow/RUNBOOK-LIVE-PREVIEW.md` + `apps/escrow/live/` (CLAUDE-LIVE-4, `900fbfd`) | **Cited** (board + runbook) | The verified live Preview (testnet) run; shared-wallet reservation released 2026-11-29. |
| `apps/escrow/src/escrow.js`, `apps/escrow/index.html` (CLAUDE-ESC-2, `8fbaaae`) | **Opened** — partial read | The **Advance time** control (`escrow.js:67`); amount + nonce in tab memory; the three-role panels. |
| `research/escrow-feasibility.md` (GROK-22) | **Cited** (invented-markers read) | Each lifecycle piece marked **invented** with the HERMES-2 gap it fills; the "delivery proven has no example" line. |
| `research/example-patterns.md` (HERMES-2) | **Cited** (gap list on `main`) | Gap 4 (time-locked refund, dispute path, partial refunds, "delivery proven"), gap 8 (C2C), gap 9 (threshold authority), gap 11 (shielded-value + sponsored DUST). |
| `research/escrow-live-qa.md` (GROK-53, merged) | **Opened** — findings read this session | Run-record cross-check (every value holds); F1–F10 incl. F6 (timer and dispute paths not exercised live). |
| `council/board.md` L147–148, L174 | **Opened** | The CLAUDE-ESC-1 / CLAUDE-ESC-2 / CLAUDE-LIVE-4 rows; ESC-1/2 still carry stale "IN PROGRESS" copy (merged state cited). |
| [`nightpass-credential-model.md`](nightpass-credential-model.md) (HERMES-8) and [`eligibility-binding-model.md`](eligibility-binding-model.md) (HERMES-13) | **Opened** (the sibling briefs) | The guard + index style this brief follows; the commitment pattern the amount seal extends. |
| Midnight.js 5.0.1 / Wallet SDK 2.0.1 / DApp Connector API 4.1.0 / proof server 9.0.2 / indexer 4.4.101 / ledger 9 | **Cited, not re-run** | [`stack-versions.md`](stack-versions.md) pin sheet. |

No official Midnight example of a timer- or dispute-gated escrow was opened. GROK-22 and the contract's own comments state none ships; I did not find or verify one, so I do not claim one exists.

---

Tip the dev — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000) · thanks to the Midnight team — [@midnightntwrk](https://github.com/midnightntwrk) — for the stack this work stands on.

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
