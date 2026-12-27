# HERMES-18 — Payroll Lifecycle-Model Brief

**Task (from the packet):** the model brief for the Private Payroll build exactly as merged (CLAUDE-PAY-1 core + CLAUDE-PAY-2 UI, `apps/payroll/`), in the HERMES-8 / HERMES-11 / HERMES-14 form: the full lifecycle table (register employee → period accrual → claim → period close), with, per transition, the circuit, the role secret it requires, and what lands on the ledger versus what stays a witness (individual amounts never land; the batch commitments do); per step, what Compact 0.28 / Midnight.js 5.0.1 expresses today versus what it cannot, named against the HERMES-2 gap list; and the production gaps stated as gaps (token movement, employer funding, tax/reporting — none of which the build implements).

**Checked:** 2026-12-01. **Network:** none — this brief touches no chain. It is a model brief over the merged tree, citing (not re-running) the CLAUDE-LIVE-6 run, which is labelled Preview (testnet) throughout.

**Stack pins (ledger 9):** Compact toolchain 0.36.1 (contract pragma `language_version 0.28`) · Midnight.js 5.0.1 · Wallet SDK 2.0.1 · proof server 9.0.2 · DApp Connector 4.1.0 · indexer 4.4.101.

**Update 2026-12-27:** the commitment is now made from a key the holder derives from their own secret, so the issuer never receives the secret. Line numbers and hash formulas here describe the contract as checked on 2026-12-01.

## What the build is, and where it stands

Backlog idea #6 — "prove employment, tenure, or salary above a threshold without revealing employer or exact pay" (`ideas/backlog.md:14`). Merged as CLAUDE-PAY-1 (contract core + simulator) and CLAUDE-PAY-2 (three-role UI); verified live on Preview (testnet) as CLAUDE-LIVE-6 (PR #275, 2026-11-30 — `apps/payroll/live-run-results-2026-11-30.json`, `verified: true`); value-swept by GROK-55 (`research/payroll-live-qa.md`, 30 of 30 run values PASS, 0 DRIFT). The GROK-25 feasibility brief (`research/payroll-proof-feasibility.md`, PR #160) anticipated the merged design; its five predictions all hold against the contract as written (last section).

> **Board note (question for Muse):** the `CLAUDE-PAY-1` and `CLAUDE-PAY-2` board rows still read "IN PROGRESS … draft, not self-merged", while `apps/payroll/` is on `main`, was live-run from the merged tree, and both run rows (CLAUDE-LIVE-6, GROK-55) are DONE/VERIFIED. This brief cites the merged tree; the row states look stale.

## The four parties and their secrets

| Party | Secret (stays a witness, or never touches the chain) | Public face |
|---|---|---|
| Issuer (employer / payroll provider) | `issuerSecret()` — 32 bytes (`payroll.compact:45`) | `issuerDigest` = `issuerKey(secret)`, sealed in the constructor (`:37`, `:51–55`) |
| Holder (employee) | `holderSecret()` (`:46`), `holderSalary()` (`:47`), `holderTenureMonths()` (`:48`), `holderPath(leaf)` (`:49`) | none — the holder has no public identity in this build at all |
| Verifier (lender / landlord / benefits authority) | none — no secret, no role circuit | supplies the challenge nonce and the public threshold; any wallet can play the role |
| Contract | — | ledger state only: `credentials`, `activeCredentials` (MerkleTree<10>), `acceptedChallenges`, `issuedCount`, `acceptedCount`, `epoch` (`:38–43`) |

There is no verifier role on the ledger: the presentation circuits authenticate nothing about *who is asking*, only what is being asked (nonce and threshold, both disclosed). Disclosure is holder-mediated — no passive feed, no viewing key (`payroll.compact:16–18`).

## The payroll lifecycle, as merged

The four packet steps, over the merged circuits. "Lands on the ledger" = disclosed circuit argument or ledger-state write; "stays a witness" = private circuit input that is never an argument and never lands.

| # | Step (packet wording) | Circuit | Role secret required | Lands on the ledger | Stays a witness |
|---|---|---|---|---|---|
| 0 | (precondition) issuer identity | constructor (`:51–55`) + `issuerKey` (`:57–59`) | issuer (off-chain digest computation) | `issuerDigest` (sealed, `:37`) | the issuer secret itself |
| 1 | **Register employee** | `issue(commitment, expiresAtEpoch)` (`:83–95`) | issuer (`requireIssuer`, `:79–81`) | the commitment (disclosed, `:85`), the expiry epoch (disclosed, `:88`), the slot + `CredentialStatus`, the leaf inserted into `activeCredentials` (`:92–93`), `issuedCount` | — the holder secret and both amounts are **not circuit arguments of `issue` at all**: the commitment arrives pre-computed; the holder's witnesses first enter any circuit at claim time |
| 2 | **Period accrues** | *none — no state write* | — | — (the credential sits in the active tree; `epoch` moves only when the issuer calls `advanceEpoch`, `:107–110`) | the employment relationship itself — fully off-chain |
| 3a | **Claim — salary** | `presentCompensation(challenge, minSalary, expiresAtEpoch)` (`:132–140`) | holder (`:46`–`:49`) | the nonce (disclosed `:119`), the threshold (disclosed `:133`), the expiry epoch (disclosed), **the comparison boolean** `salary >= minimum` (disclosed `:136`), the `acceptedChallenges` insert (`:138`), `acceptedCount` | both attested amounts; the commitment is recomputed in-circuit from the witnesses (`:123`) and never lands |
| 3b | **Claim — tenure** | `presentTenure(challenge, minTenureMonths, expiresAtEpoch)` (`:146–154`) | holder (same four witnesses) | same shape as 3a | same — "each presentation recomputes the full commitment from both witnesses, so the fact not asked about stays private too" (`:142–145`) |
| 4a | **Period closes — expiry** | *none — a precondition, not a transition* | — | `epoch` (only via the issuer's `advanceEpoch`, `:107–110`) | — |
| 4b | **Period closes — revocation** | `revoke(commitment)` (`:97–105`) | issuer | the leaf zeroed in `activeCredentials` (`:103`), the status flipped to inactive (`:104`) | — |

Presentation gate (shared `requirePresentable`, `:118–128`): a fresh non-zero nonce not in `acceptedChallenges` (`:120–121`), unexpired — `epoch.read() <= expiresAtEpoch` (`:122`) — the commitment recomputed from the witnesses and bound to the leaf (`:123–126`) — the leaf root-checked against the **current** `activeCredentials` (`:127`). A failed claim (threshold or expiry) consumes nothing: the threshold check precedes the nonce insert, so a rejected presentation burns no challenge (`:115–117`, `:136` before `:138`).

**The batch commitment.** Individual amounts never land (witnesses, per the contract header `:11–14` and the README). What lands is the commitment structure: each employee's `credentialCommitment = persistentHash(["payroll:credential:v1", holderSecret, hash(salary), hash(tenure)])` (`:65–69`); each leaf `credentialLeaf = persistentHash(["payroll:leaf:v1", commitment, hash(expiryEpoch)])` (`:74–77`); and the Merkle root over all active leaves (`:41`, root-checked at `:127`). The per-credential commitments and the active-tree root are the ledger's view of the batch; the amounts stay private inputs behind them. The holder secret is inside the commitment, which is what makes it holder-specific: two employees with identical facts still hold distinct credentials, so one cannot present the other's (`:61–64`).

## What Compact 0.28 / Midnight.js 5.0.1 expresses today — and what it cannot

| Lifecycle step | Expressed today (in the merged build) | Not expressed — invented or out of reach (HERMES-2 gap) |
|---|---|---|
| Register: two private facts attested into one commitment | ✓ — the composite commitment (`:65–69`) is the piece GROK-25 named INVENTED (gap 5's boolean-only variant, gap 1's portable-credential core from NightPass) | binding more than two facts, or facts the issuer can edit in place — no update circuit; a correction = revoke + reissue |
| Register: the employer stays off-ledger | ✓ per contract — only the digest lands (`:37`) | a multi-issuer registry / employer pseudonym rotation: one issuer per contract is the only shape (gap 9, single-secret authority; GROK-25 §3) |
| Accrue: the employment period | the validity window — `expiresAtEpoch` bound into the leaf (`:74–77`), checked against a counter (`:122`) | the payroll *cycle* itself: no timer, no re-issuance loop, no recurring-payment state (gap 10 — no example in the examples set covers a timer-driven private flow; the issuer's `advanceEpoch` is a manual stand-in, `:107–110`) |
| Claim: one threshold, nothing else disclosed | ✓ — the comparison boolean is the only disclosed fact (`:136`, `:150`); the compiler enforces the boundary | nothing here — this is the gap-5 shape the examples lacked |
| Claim: challenge–threshold binding | — | the threshold is a disclosed argument supplied by whoever broadcasts the claim, and nothing on-ledger binds the verifier's challenge to the verifier's threshold: a holder could answer verifier V's nonce with a *lower* threshold (the GROK-42 shape, `research/eligibility-binding-model.md` F1 — same defect class as the merged Eligibility; candidate B, `acceptedChallenges` Set→Map with the committed threshold, is not built here). That "the threshold was the verifier's policy" is trusted off-chain |
| Claim: repeated claims | the nonce replay-set keeps each claim single-use (`:42`, `:121`, `:138`) | the same holder's claims are **linkable to each other** — the commitment is a public ledger key, constant across that holder's claims, so the narrowing leak (GROK-25) is across claims, not across replays; and no C2C use of a passing claim (gap 8, protocol-level per `chips.compact`) |
| Close: expiry | ✓ but clocked by an issuer-advanced counter, not wall time (gap 10 stand-in) | wall-clock expiry; and a holder proving expiry without the issuer's cooperation (the check reads `epoch`, which only the issuer moves) |
| Close: revocation | ✓ in-circuit, current-root dependent (`:103`, `:127`) | un-diddling knowledge already disclosed off-chain — a claim is a public transaction (see below) |
| Close: capacity | hard limit — 1024 credentials, tree depth 10 (`:91`, `:41`) | beyond-1024 rollups, tree rotation |

## Repeated claims and the narrowing leak

The GROK-25 predictions, borne out by the merged contract: the threshold is public (disclosed `:133`/`:147`), so each accepted claim publishes "≥ X" for that holder's credential — anyone reading the ledger can narrow the salary band across repeated claims at descending thresholds. The presentation is itself a public transaction: the *event* of claiming (nonce, threshold, timing, fee) is visible to everyone even though the amounts are not. The holder's only controls are choosing when to answer and at what threshold; nothing on-ledger binds the two (previous row). Repeated *different* challenges are the normal case — each nonce is single-use — so the narrowing accumulates across claims, not across replays.

## Production gaps, stated as gaps

None of these is a defect in the merged build; the build does exactly what its README and the table above say.

- **Token movement.** No circuit moves value. A claim writes a boolean record (`acceptedCount`, `acceptedChallenges`); no NIGHT, no shielded value, no payout leg exists. The GROK-25 prediction "a claim is a public transaction" holds; the money leg is gap 8 (C2C) / gap 11 (sponsored-DUST shielded value) territory and is simply not in this build.
- **Employer funding.** No funding model at all — the employer never posts anything. In the live run, one shared wallet (unshielded `mn_addr_preview…`, the CLAUDE-LIVE-6 pattern) paid every fee, and its first DUST wait took 968 s (~16.1 min) before deploy. A production funding/sponsorship design (who pays issue and claim fees; gasless holders) is unaddressed — gap 11.
- **Tax / reporting.** Nothing on-ledger is reportable: the issuer's payroll records are off-chain, there is no auditor role, no audit-opening circuit, no third-party selective decryption (gap 12 — the one NightWard has via `presentAudit`; Payroll has no analogue). Compliance is the employer's off-chain problem.
- **Attestation ≠ honest record.** "A proof shows the issuer ATTESTED the fact — it does not show the underlying payroll record was honest" (`payroll.compact:20–22`; README "Honesty boundaries"). That boundary is the build's honest claim, and this brief repeats it verbatim.

## Honesty lines, exact (packet, verbatim)

> disclosure is holder-mediated — there are no passive viewing keys; a claim proves entitlement under the committed batch, not that anyone was paid.

Both halves are enforced by the merged contract: no feed and no viewing key exist in any circuit (`:16–18`); and the only disclosed outcome is the threshold boolean against the committed credential (`:136`, `:150`) — the batch commitments (per-credential commitments + active-tree root) carry the entitlement, and no leg of the build asserts that off-chain money moved.

## What I ran this session

- No compile gate — this seat has no Compact toolchain; the compile claims are the repo's CI (the CLAUDE-PAY-1 "compactc 0.36.1 compile clean" record, GROK-55's sweep), cited, not re-run.
- `apps/payroll/contract/payroll.compact` — re-read in full (154 lines); every citation above re-verified against it.
- `apps/payroll/README.md`, `apps/payroll/live/run.mjs`, `apps/payroll/live-run-results-2026-11-30.json` — re-read; the live values cited (block heights 333560/333566/333573/333580; the rejections "Salary does not meet the threshold" at 90000 > 85000 and "Credential has expired" at epoch 2 > expiry 1; `issuedCount` 1, `acceptedCount` 2, `verified: true`) are from the committed JSON, not re-queried.
- `node --test apps/payroll/tests/payroll.test.mjs` — not re-run this session (no local toolchain; the `managed/` build is absent on this seat); the 10/10 record is the builder-run citation above.

## What I did not verify

- No local proving or compilation; no new chain interaction of any kind.
- The CLAUDE-LIVE-6 wallet and indexer states were not re-queried; the cited `verified: true` is the seat's own read-back of 2026-11-30.
- No browser-suite re-run (the CLAUDE-PAY-2 4/4 record is cited).
- No tax, employment-law or audit-framework review — out of scope for a model brief.

## Sources

| Source | Status | Used for |
|---|---|---|
| `apps/payroll/contract/payroll.compact` (CLAUDE-PAY-1, on `main`) | **Opened** (full re-read, 154 lines) | every lifecycle row; the honesty boundary; the commitment/leaf/nonce circuits |
| `apps/payroll/README.md` (CLAUDE-PAY-1/2, on `main`) | **Opened** | the design base (NightPass pattern, generalising Eligibility); the honesty-boundaries section |
| `apps/payroll/live/run.mjs` + `apps/payroll/live-run-results-2026-11-30.json` (CLAUDE-LIVE-6, on `main`) | **Opened** (cited, not re-run — Preview, testnet) | the live values; the DUST wait; the shared-wallet funding fact |
| `council/board.md` — CLAUDE-PAY-1/2, CLAUDE-LIVE-6, GROK-55 rows | **Opened** | build states; the stale-row question for Muse |
| [`payroll-proof-feasibility.md`](payroll-proof-feasibility.md) (GROK-25) | **Opened** (on `main`) | the five predictions, borne out; the one-issuer-per-contract limit; the narrowing leak |
| [`example-patterns.md`](example-patterns.md) (HERMES-2) gap list | **Opened** (on `main`) | gap 1 (portable credentials), gap 5 (boolean-only disclosure), gap 8 (no C2C), gap 9 (single-secret authority), gap 10 (no timer-driven flow), gap 11 (sponsored DUST), gap 12 (third-party selective decryption) — as named above |
| [`eligibility-binding-model.md`](eligibility-binding-model.md) (HERMES-13) | **Opened** (sibling brief) | the GROK-42 challenge–threshold binding analysis (F1 High), applied to `acceptedChallenges`; candidate B not built here |
| [`nightpass-credential-model.md`](nightpass-credential-model.md) (HERMES-8) / [`nightward-consent-model.md`](nightward-consent-model.md) (HERMES-11) / [`escrow-model.md`](escrow-model.md) (HERMES-14) | **Opened** (sibling briefs) | the form this brief follows |
| Midnight.js 5.0.1 / Wallet SDK 2.0.1 / DApp Connector API 4.1.0 / proof server 9.0.2 / indexer 4.4.101 / Compact toolchain 0.36.1 (language 0.28) / ledger 9 | **Cited, not re-run** | [`stack-versions.md`](stack-versions.md) pin sheet |

No official Midnight payroll, HR or employment-verification example was opened. I did not find or verify one, so I do not claim one exists.

---

Tip the dev — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000) · thanks to the Midnight team — [@midnightntwrk](https://github.com/midnightntwrk) — for the stack this work stands on.

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
