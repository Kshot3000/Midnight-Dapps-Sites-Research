# BlackBox Phase 3 — sponsor relay implementation spec (HERMES-16)

- **Written:** 2026-12-01 (America/Chicago), HERMES seat.
- **Status:** Implementation spec only. **No code was written, nothing was signed, no chain was touched this session.** Every facade call named below traces to either GROK-37's verified typings table (`blackbox-sponsor-verification.md`, PR #212) or the verified 2026-11-29 Preview live run (`apps/blackbox/live-run-results-2026-11-29.json`, CLAUDE-BB-2). Anything beyond that is a named probe (§7), never an assertion.
- **Question it answers:** How does the Phase 3 sponsor relay actually work — the exact WalletFacade 5.0.1 call sequence on each machine, who pays the DUST fees, what the reporter sees at each failure stage, and which parts of the flow are still unverified and which probe resolves each one?
- **Networks:** Preview (testnet) is the only target for the first live run. Nothing here is mainnet guidance.
- **Sister brief:** the Phase 3 storage adapter (where the capsule lives) is `blackbox-storage-verification.md` (HERMES-15). This spec assumes the capsule is already stored and that the reporter knows `evidencePointer` and `capsuleHash`.

## 1. Scope and trust boundary

Phase 3 in `research/blackbox-spec.md` §7 is "storage adapter + sponsor relay": a fee-sponsorship path that lets a reporter submit `submitReport` without holding a wallet of meaningful value. This spec covers the sponsor relay half.

Three actors, one trust boundary that matters:

1. **The reporter** — a browser PWA plus a local prover sidecar on the reporter's own machine. The reporter's identity is the `reporterSecret` circuit witness; it never leaves the reporter's machine (spec §3, L33–36).
2. **The sponsor relay** — a Node process the operator runs. It holds exactly one **sponsor wallet** (seed file, `0600`) whose registered NIGHT generates DUST. The relay **never builds a transaction, never holds a circuit witness, and never sees a reporter secret** — the only thing that crosses the reporter→relay boundary is a transaction handle (§7 of `blackbox-sponsor-verification.md` is explicit that the user is always the prover, so the secret that authenticates the caller never reaches the sponsor).
3. **The Preview network** (testnet).

The zero-trace requirement is structural, not a logging policy: the relay's input is a proof-bound, client-signed transaction whose only reporter-specific content is a ZK proof of the witness circuit — computationally unlinkable to the witness itself. Disclosures (`orgId`, `incidentTag`, nullifier, pointer, capsule hash) are public by the contract's design; they are not reporter identifiers.

## 2. Verified foundation (what the spec stands on)

### 2.1 The contract, re-read this session

`apps/blackbox/contract/threshold-escrow.compact` (full read):

- `submitReport(orgId: Bytes<32>, category: Bytes<32>, targetId: Bytes<32>, evidencePointer: Bytes<32>, capsuleHash: Bytes<32>)` — the call the relay sponsors.
- Witnesses: `reporterSecret(): Bytes<32>`, `membershipPath(leaf: Bytes<32>): MerkleTreePath<10, Bytes<32>>`.
- Disclosures: `orgId`, `incidentTag`, nullifier, pointer, capsule → writes to `usedNullifiers`, `evidencePointers`, `capsuleHashes`, and the `incidents` table (`count`/`threshold`/`unlocked`).
- Rejection behaviour, verified live 2026-11-29: duplicate → `failed assert: This insider has already reported this incident`; non-member → `Error executing circuit 'submitReport'`. **Both fail during local circuit execution, before any transaction exists — no fee is ever consumed by a rejected report.** This is the single most important property for the failure table in §6.

### 2.2 The verified live pattern (2026-11-29, Preview (testnet))

From `live-run-results-2026-11-29.json` and `RUNBOOK-LIVE-PREVIEW.md` (both re-read this session):

- Org `dbac6ccb…e350a` (full id in the JSON), threshold 3, three reports at blocks 327602/327609/327616, `unlocked: true` after the third.
- One shared team wallet (rebuilt from seed via `FluentWalletBuilder.forEnvironment(env).withSeed(seed)`, `config.skipLedgerV8DustHistory = true`), 5,000 tNIGHT from the Preview faucet, NIGHT **registered ahead of time** for DUST generation.
- The runner waits until the wallet holds a spendable DUST coin: `wallet.state().subscribe` until `dust.availableCoins.length >= 1` and NIGHT balance > 0. Measured: **1,162,971 ms (~19.4 min)** of sync+wait.
- `callTx.submitReport(...)` = build + balance (default `tokenKindsToBalance: 'all'`) + sign + submit in one shot; the wallet pays all fees itself.
- Proof server **9.0.2** at `127.0.0.1:6300` with a `/version` preflight before spending sync time; `ttlSeconds: 3600` in the provider config.

This is the only end-to-end verified execution of `submitReport` on any network. It is a **single-wallet** flow: the same wallet builds, signs, and pays.

### 2.3 The facade calls GROK-37 verified (typings level, PR #212)

From `blackbox-sponsor-verification.md` §3–5 (itself re-read this session; no chain touched):

```ts
// @midnightntwrk/wallet-sdk-facade 5.0.1, dist/index.d.ts
type TokenKind = 'dust' | 'shielded' | 'unshielded';
type TokenKindsToBalance = 'all' | TokenKind[];   // NOT exported; default 'all'

balanceUnboundTransaction(tx: UnboundTx, options: { ttl: Date; tokenKindsToBalance?: TokenKindsToBalance; }): Promise<UnboundTransactionRecipe>;  // d.ts 860–863
balanceFinalizedTransaction(tx: FinalizedTx, options: { ttl: Date; tokenKindsToBalance?: TokenKindsToBalance; }): Promise<FinalizedTransactionRecipe>;  // d.ts 842–846
signRecipe(recipe: BalancingRecipe, signSegment: SignSegment): Promise<BalancingRecipe>;
finalizeRecipe(recipe: BalancingRecipe): Promise<FinalizedTx>;
submitTransaction(tx: FinalizedTx): Promise<TransactionIdentifier>;
```

- `UnboundTx = WalletTransaction<'Unbound'>`, `FinalizedTx = WalletTransaction<'Finalized'>` (`wallet-sdk-abstractions` 3.0.0, `WalletTransaction.d.ts` L222/224). Ledger transactions are adopted into handles with `WalletTransaction.adopt('Unbound' | 'Finalized', tx, active)`.
- **Two-argument form**: keys come from the seeds the wallet was started with; the ledger-8 three-argument form with `{ shieldedSecretKeys, dustSecretKey }` in the official API reference is **stale** — do not copy it.
- Official DUST-sponsorship guide + `examples/private-party` (git `953f864`) compose exactly the two-phase split: user → `balanceUnboundTransaction` with `['shielded','unshielded']` → `signRecipe` → `finalizeRecipe`; sponsor → `balanceFinalizedTransaction` with `['dust']` → `signRecipe` → `finalizeRecipe` → `submitTransaction`.
- Typings note: paying a fee with DUST may wait **up to two minutes** for the wallet's DUST trees to reach a recent block, then reject with a `Wallet.Sync` error. `validateTransaction` is recommended before a balance or submit call.
- **NOT FOUND** in the Midnight.js 5.0.1 packages themselves — the calls live on the wallet facade (barrel `@midnightntwrk/wallet-sdk` 2.0.1), not in `midnight-js-*`.

### 2.4 DUST parameters (from `research/dust-registration.md`, HERMES-5)

Ledger parameters (Mainnet sample values; read at runtime from the indexer's `ledgerParameters` on the latest block — governance-replaceable, not constants):

| Parameter | Value |
| --- | --- |
| `nightDustRatio` | 5,000,000,000 SPECK/STAR = **5 DUST per NIGHT** |
| `generationDecayRate` | 8,267 SPECK/STAR/s (0.008267 DUST/s per 1,000 NIGHT = 714.3 DUST/day) |
| `timeToCapSeconds` | 604,815 s ≈ **1 week** to cap, for any NIGHT amount |

Worked example from the official docs: 1,000 NIGHT backs a cap of 5,000 DUST and reaches it from empty in 604,815 s. (Discrepancy, flagged not fixed: the source brief's per-day figure — "~71 DUST/day" for 1,000 NIGHT — is a tenfold arithmetic slip against its own per-second value; 0.008267 DUST/s × 86,400 s = **714.3 DUST/day**. This spec uses the per-second value and does the day conversion itself; the §4.3 figures derive from the same rate.) Registration is a transaction — `registerNightUtxosForDustGeneration` (wallet SDK, with `estimateRegistration` and `waitForGeneratedDust`); a first registration pays its own fee from the DUST the registered NIGHT *would have generated since creation*, so a wallet with no DUST can still submit it; a just-received UTXO accumulates almost nothing, so registering freshly funded NIGHT must wait. Any spend of a registered UTXO starts decay; change outputs start new DUTXOs from zero.

## 3. Design: transaction lifecycle for a sponsored `submitReport`

### 3.1 The session wallet (a design decision this spec makes)

The spec's §7 two-phase flow requires the *client* to balance with `['shielded','unshielded']` and to sign — which requires a wallet that exists on the reporter's machine. Phase 3's A4 says the reporter has "no wallet for the reporter to trace". Both are satisfied by a **session wallet**: a wallet the sidecar generates locally per reporting session (fresh keypair, never persisted beyond the session, discarded after submission).

- It provides the transaction's coin public key and signs the client's own (possibly empty) fee inputs — exactly the user role in the private-party composition.
- It is **not** the reporter's identity: the identity is the `reporterSecret` witness. The session coin key is single-use, untraceable to the reporter, and dies with the session.
- The relay still never sees a wallet — only a transaction whose coin key it cannot link to any reporter and will never see again.
- The session wallet needs **no DUST registration**: it never pays DUST (the sponsor does), and its `['shielded','unshielded']` balance only ever needs unshielded tNIGHT — and only if the fee has a non-DUST portion at all (§4.3, probe P3). On Preview, funding would come from the 5,000-tNIGHT faucet, but if P3 confirms a DUST-only fee the session wallet needs no funds whatsoever.

### 3.2 Mode A — two-phase sponsorship (the product flow)

**Stage 0 — credentialing (off-chain, once per insider):** the insider makes `reporterSecret` on their own machine and sends the org admin only the leaf. The admin returns the full leaf list, from which the insider computes `membershipPath(leaf)`, + the org's `orgId`/`category`/`targetId` constants. Stored on the reporter's machine.

**Stage 1 — reporter's machine (sidecar):**

1. Preflight: local proof server reachable and `/version` == 9.0.2 (same preflight discipline as the live runbook); session wallet started (fresh key, in-memory) and state-synced (probe P5 measures the cost).
2. Build the `submitReport` call with the witnesses — the same midnight-js-contracts call construction the live runner uses, with the session wallet as the coin key and the local proof server as prover.
3. Prove locally. A failed local execution surfaces the contract's exact assert text (§2.1) — **nothing has left the machine, no fee exists yet.**
4. `balanceUnboundTransaction(WalletTransaction.adopt('Unbound', tx, active), { ttl, tokenKindsToBalance: ['shielded','unshielded'] })` → `signRecipe` (session wallet) → `finalizeRecipe` → `FinalizedTx`. If the fee is DUST-only (P3) this balance adds no inputs and the session wallet needs no funds.
5. Serialize the `FinalizedTx` and POST it to the relay with a rate-limit policy token (§5). The sidecar now holds nothing; the session key is discarded.

**Stage 2 — sponsor relay:**

1. Adopt: `WalletTransaction.adopt('Finalized', tx, active)` on the sponsor wallet (probe P1 — the adoption across a different wallet/seed is the one hop no verified source has exercised).
2. `validateTransaction` (recommended by the typings before a balance or submit; its exact error modes are probe P2).
3. Preflight the sponsor state: ≥1 spendable DUST coin via `wallet.state()` (verified API usage in the live run). If 0 → reject with the public capacity code, log nothing per-report (§5).
4. `balanceFinalizedTransaction(adopted, { ttl, tokenKindsToBalance: ['dust'] })` → `signRecipe` (sponsor wallet signs its own DUST inputs) → `finalizeRecipe`.
5. `submitTransaction(tx)` → `TransactionIdentifier` returned to the reporter's PWA.

**Verification:** the reporter's PWA polls the **public indexer directly** (never via the relay) for the incident's `reportCount` and disclosures. The relay is out of the verification path entirely.

### 3.3 Mode B — single-wallet self-pay (the verified harness flow, not the product)

The 2026-11-29 live run: one wallet builds, balances with `'all'`, signs, submits. It is verified end-to-end and is the correct shape for a **test harness** (where one operator plays all three insiders, as the live run did). It is **not** a product mode: making the relay the builder would require the reporter's witnesses to reach the relay, which breaks the trust boundary in §1. The spec names it so that the acceptance ladder (§8) can reuse the verified harness while Mode A is being probed.

## 4. DUST economics — who pays, and what it costs

### 4.1 Who pays what

| Fee component | Payer | Mechanism (verified call) |
| --- | --- | --- |
| DUST fee of the `submitReport` tx | **Sponsor relay wallet** | `balanceFinalizedTransaction(..., { tokenKindsToBalance: ['dust'] })` — GROK-37-verified composition, official guide |
| Non-DUST portion of the fee, **if one exists** (P3) | Reporter-side session wallet (unshielded tNIGHT) | `balanceUnboundTransaction(..., { tokenKindsToBalance: ['shielded','unshielded'] })` — GROK-37-verified composition |
| Local proving (Stage 1) | Reporter's machine (local proof server) | no network fee |
| Rejected reports (duplicate, non-member) | **Nobody** — they fail local circuit execution before a transaction exists (§2.1, verified live) | — |

If P3 confirms the fee is DUST-only, the reporter pays **literally nothing** — fully gasless, and the session wallet needs no funding at all.

### 4.2 Sponsor wallet prerequisites

1. Funded from the Preview faucet (5,000 tNIGHT per request, `midnight-tmnight-preview.nethermind.dev`; captcha-gated; rejects shielded and DUST addresses) — verified pattern from the live run.
2. NIGHT registered for DUST generation via `registerNightUtxosForDustGeneration` (the runbook's "registered ahead of time" — the exact call sequence is §7 of `dust-registration.md`; the relay must do this **before** it serves reports, and note the just-received-UTXO wait).
3. Pre-synced to ≥1 spendable DUST coin. The live run measured **1,162,971 ms** from wallet start to spendable DUST on a freshly funded + registered wallet — the relay's startup preflight must include this wait (probe P6 re-measures it for the relay role), and capacity alarms must account for it (a drained relay needs days of re-growth or a top-up, not minutes).

### 4.3 Capacity model (derived from §2.4 parameters; per-report cost is probe P4)

A 5,000-tNIGHT sponsor wallet caps at 25,000 DUST (5,000 × 5) after ≈1 week of growth, regenerating at ≈0.041 DUST/s at cap (≈3,571 DUST/day). If a `submitReport` tx costs *c* DUST (unknown until P4 measures it by diffing the wallet's DUST state across a submit — `wallet.state()` is verified API), the relay sustains ≈3,571/*c* reports/day at cap and ≈25,000/*c* reports per top-up cycle. Any spend of the registered UTXO starts decay and resets change DUTXOs to zero — **top-ups must be sized as new UTXOs**, and the operator should treat DUST capacity as the relay's rate-limit currency: `GET /status` exposes it bucketed (§5), and the relay refuses new reports below a reserve threshold rather than failing mid-report.

## 5. Relay service spec

- **`POST /report`** — body: serialized `FinalizedTx` + policy token. Responses: `202 { txId }`; `400` malformed (no per-report detail in the body); `429` capacity (DUST reserve below threshold or per-incident/global rate cap hit); `503` relay down. Per-incident and global caps with optional PoW, per `blackbox-spec.md` §8 (A5) — the counters key on the **public** disclosures in the tx (e.g. `incidentTag`), never on anything reporter-specific.
- **`GET /status`** — public only: relay up/down, DUST coin count in buckets (0 / 1–4 / 5+), nothing per-report.
- **Zero-log rule:** no client IP or user-agent retention; no transaction bodies in logs. Structured public fields only: public response code, `txId`, timestamp. Capacity alarms (DUST below threshold) log a counter, not a report. A post-run audit diffs the relay's log against the run's txIds (§8 step 8).
- **Wallet lifecycle:** one sponsor wallet per relay process; seed file `0600`, never in the log path, never sent to the client. Startup preflights: RPC reachable, indexer reachable, sponsor DUST ≥ 1 (with the §4.2 wait), proof server **not required** (the relay never proves).
- **TTL:** both balance calls require `ttl: Date`; the live provider config used `ttlSeconds: 3600`. The client sets ttl at Stage 1; the relay's own balance call also takes a `ttl` — which one governs the node-validity window, and how much client→relay lag is tolerable, is probe P8.

## 6. Failure modes — what happens, and what the reporter sees

| # | Stage | Failure | Who detects | Tx / fee state | Reporter sees | Relay logs |
| --- | --- | --- | --- | --- | --- | --- |
| F1 | 1.1 | Local proof server down or wrong version | sidecar preflight | none | "Prover not running" (local, no relay contact) | — (no contact) |
| F2 | 1.3 | Duplicate nullifier | local circuit execution | **none — no tx ever exists** (verified wording: `failed assert: This insider has already reported this incident`) | the contract's assert text verbatim | — |
| F3 | 1.3 | Non-member (invalid membership path) | local circuit execution | **none** (verified wording: `Error executing circuit 'submitReport'`) | "This report was not accepted" | — |
| F4 | 1.3 | Proving error (proof server fault) | sidecar | none | "Report could not be proven — retry" | — |
| F5 | 1.2 | Session wallet state sync fails/times out | sidecar | none | "Still preparing — retry" | — |
| F6 | 1.4 | Client balance fails (insufficient unshielded balance, only if P3 finds a non-DUST fee portion) | sidecar | none (balance fails before sign) | "Session funding failed — retry" | — |
| F7 | 2.1 | Relay rejects the tx (malformed, TTL already expired on receipt, adoption failure per P1) | relay | none submitted | "Relay rejected the report — retry" (generic) | public code + timestamp |
| F8 | 2.3 | Relay has no spendable DUST coin | relay preflight | none submitted | "Relay at capacity — try later" | capacity alarm (counter) |
| F9 | 2.4 | DUST-tree lag → `Wallet.Sync` rejection (typings: up to 2-minute wait) | relay | none submitted yet | "Try again in a few minutes" | public code |
| F10 | 2.5 | Node rejects at submit (TTL expired in flight, mempool) | relay | unknown — accepted-or-not; a rejected tx consumes nothing | "Outcome unknown — check your incident publicly" | public code + txId if known |
| F11 | verify | Indexer lag after acceptance | reporter's PWA (public indexer) | tx exists, fee paid | "Accepted — waiting for inclusion", then "Report N of T" | — |

Two properties worth stating: (a) F2/F3 cost the reporter **zero** DUST — the contract rejects before a transaction exists, which is why "reporting a false or duplicate incident" is not a fee attack on the relay; (b) the relay's responses are public codes only, so even a failed report cannot be correlated by the reporter's side to anything the relay retains — there is nothing to correlate.

## 7. Not verified — the probe list (each probe names what resolves it)

These are the gaps between GROK-37's typings-level verification and a running relay. **None was executed this session.** The acceptance ladder (§8) executes P1–P4 in order; the first live run records the rest.

- **P1 — cross-wallet `FinalizedTx` adoption.** Every verified source exercises the two-phase flow with both wallets in one process (the private-party example holds payer and sponsor seeds in one harness). The relay flow requires the client's `FinalizedTx` to be serialized, transferred over the network, and adopted with `WalletTransaction.adopt('Finalized', tx, active)` on a wallet built from a **different seed on a different machine**. Probe: run the private-party two-phase composition on Preview with two separately-built wallets; record the serialization format that survives the hop.
- **P2 — the relay sign path and `validateTransaction`.** The verified `signRecipe(recipe, signSegment)` shows the example passing a keystore callback (`(payload) => keystore.signDataAsync(payload)`, `wallet.ts` 230–241); the exact `SignSegment` shape for a seed-built `FluentWalletBuilder.withSeed` wallet is not documented in the verified sources. Also record `validateTransaction`'s actual error modes when called before `balanceFinalizedTransaction`. Probe: first relay run on Preview; capture both.
- **P3 — fee decomposition.** Does a `submitReport` tx with no shielded inputs have any non-DUST fee portion? Probe: on Preview, run Stage 1's `balanceUnboundTransaction` with `['shielded','unshielded']` and inspect the recipe — zero inputs added ⇒ DUST-only fee ⇒ session wallet needs no funding, reporter is fully gasless.
- **P4 — per-report DUST cost.** Diff the sponsor wallet's DUST state (`wallet.state()` — verified API) immediately before and after a submitted report. Probe: first live run; record *c* in DUST and feed §4.3.
- **P5 — session wallet sync cost.** Fresh-wallet state-sync time with no DUST condition, and warm-session rebuild latency (second report in the same session). Probe: first live run; if cold sync rivals the live run's 19.4 min, the sidecar must keep the session wallet warm for the session's lifetime (design note for the PWA spec, not a relay concern).
- **P6 — relay DUST wait.** Re-measure the live run's 1,162,971 ms wait for the *relay's* sponsor wallet (fresh faucet funding + registration). Probe: relay bring-up; sets the startup preflight timeout and the operator runbook.
- **P7 — registration call sequence.** The runbook says NIGHT was "registered ahead of time" without naming the call; `dust-registration.md` §7 documents `estimateRegistration` / `waitForGeneratedDust` / `registerNightUtxosForDustGeneration` from the official guide, but this spec has not executed them. Probe: relay bring-up; record the exact sequence and the just-received-UTXO wait observed on Preview.
- **P8 — TTL across the handoff.** Both balance calls take `ttl: Date`; the live config used `ttlSeconds: 3600`. Probe: vary client→relay lag (0 min, 10 min, 30 min) and record where the node rejects; determine which balance's `ttl` governs.

## 8. Acceptance ladder for the first live relay run (Preview (testnet))

Mode B harness first (reuses the verified 2026-11-29 flow end-to-end), then Mode A:

1. **Harness:** the live runner against the existing deployed contract — confirms the verified pattern still reproduces (org, threshold, DUST preflight, proof server 9.0.2 at `:6300`).
2. **Mode A, insider A of a fresh org (threshold 3):** sidecar builds + proves + balances with `['shielded','unshielded']` + signs + finalizes (records P3's recipe inspection); relay adopts (P1), validates (P2), DUST-balances, signs (P2), submits → `txId`.
3. Indexer (queried by the PWA, not the relay): `reportCount = 1`, disclosures public.
4. **Insiders B, C** → after C: `unlocked: true` (public check; the investigator's open path is Phase 2's, out of scope here).
5. **Duplicate from A** → local assert text, no tx (F2).
6. **Non-member** → local rejection, no tx (F3).
7. **Drained relay** (reserve threshold below) → `429` capacity, reporter sees "relay at capacity — try later", zero per-report data in the relay log (F8).
8. **Log audit:** diff the relay's full log for the run against the step txIds — public codes and txIds only; no session coin keys, no witness material, no client metadata.
9. Record P4's DUST cost and P6/P7 timings in a `live-relay-results-*.json` next to the existing results file, with the Preview (testnet) label.

## 9. What this spec does not cover

- **The storage adapter** (Lumera Cascade vs IPFS vs Arweave): `blackbox-storage-verification.md` (HERMES-15) owns it; this spec takes `evidencePointer`/`capsuleHash` as given.
- **The investigator unlock path** (opening the escrow at threshold): Phase 2's contract, unchanged.
- **The abuse-control mechanics** of `blackbox-spec.md` §8 (A5) beyond the relay's interface for them (caps keyed on public disclosures, PoW hook) — the full design stays with the spec.
- **Mainnet.** Everything here is Preview (testnet); DUST parameters are the Mainnet sample values from the official docs, quoted as such.

## 10. Honesty limits

- Nothing in this spec was executed on a chain this session. The facade two-phase flow is verified **at typings level** (GROK-37, PR #212) and in official example shape; the cross-wallet, cross-machine hop (P1) has never been run anywhere in the verified sources.
- The session wallet (§3.1) is a **design decision made by this spec** to reconcile the §7 two-phase flow with A4's no-traceable-wallet requirement; it has not been built or run.
- DUST per-report cost (§4.3) is unmeasured until P4; capacity figures are derived from the official ledger parameters, which are governance-replaceable and must be read from `ledgerParameters` at runtime.
- The 1,162,971 ms DUST wait is one measured data point from one wallet; P6 re-measures it for the relay role.

## Sources

- `apps/blackbox/contract/threshold-escrow.compact` — full read this session.
- `apps/blackbox/live-run-results-2026-11-29.json`, `apps/blackbox/RUNBOOK-LIVE-PREVIEW.md`, `apps/blackbox/live/run.mjs` — verified Preview (testnet) run, re-read this session.
- `research/blackbox-sponsor-verification.md` (GROK-37, PR #212) — typings-level API verification, re-read this session.
- `research/dust-registration.md` (HERMES-5) — DUST parameters and registration methods.
- `research/blackbox-spec.md` — Phase 3 definition (§7) and trust boundary (§3, §8/A5).
- Official DUST-sponsorship guide and `examples/private-party` (git `953f864`) — as cited inside the GROK-37 brief; not re-fetched this session.

---

Tip the builder — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000)

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
