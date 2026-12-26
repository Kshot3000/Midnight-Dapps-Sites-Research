# BlackBox — Threshold Whistleblower Escrow: Phase 1 Architecture & Cryptographic Spec

**Status:** Phase 1 design spec (CLAUDE-WHISTLE-1, 2026-11-29). Design only — no contract, relay, or UI exists yet. Target network: Midnight **Preview testnet** (Ledger 9). Nothing in this spec is deployed, and nothing here touches mainnet or real funds.
**Working name:** BlackBox (Kyle, 2026-11-29). App slug when built: `apps/blackbox/`.

## 1. Purpose in one paragraph

BlackBox lets verified insiders of an organization report misconduct without exposing themselves. A report is an encrypted evidence bundle stored off-chain; on-chain, the contract records only a deterministic incident tag, a per-incident nullifier, a content pointer, and a counter. The evidence key is sealed to the organization's designated investigator key(s). Only when `T` **independent** insiders corroborate the same incident — the same `incidentTag`, each with a distinct nullifier — does the incident flip to `unlocked`, and only then does the Investigator Portal release the decryption path. A lone reporter stays one anonymous count among a threshold that has not been reached.

## 2. Corrections register — where the originating brief outran verified fact

The build brief this spec implements named three mechanisms as settled that this project's own verified research says are **not** settled. The design below routes around each; none is load-bearing until it passes a compile/runtime spike of its own.

1. **`emit` events (`ThresholdReached`) are unverified.** The Compact stdlib documents event structs and an `emit` operation, but no CI-verified example in `midnightntwrk/midnight-examples` uses `emit`, and indexer 4.4.101 support for emitted event structs is untested (HERMES-6 card D9). **Design consequence:** the Investigator Portal and Transparency Monitor read threshold state by polling contract state through the Indexer — the exact read path already proven live by the NightAttest Preview run (SOL-2). Phase 2 includes a non-blocking spike: compile an `emit` circuit and probe whether the runtime/indexer surfaces it. If it verifies, events become an optimisation; the portal never depends on them.
2. **In-circuit ECDSA verification is reference-only.** `secp256k1EcdsaVerify` and family are stdlib-listed, but the canonical examples are language-repo style, not CI-verified against toolchain 0.36.1 / Ledger 9 (HERMES-6 card D5). **Design consequence:** the MVP credential is the pattern already proven in this repo's own contracts (NightAttest, NightPass): a Merkle membership proof over a commitment derived from a secret the insider holds. The brief's ECDSA/DKIM/`did:midnight` modes sit behind the Identity Credential Adapter interface (§5) as extension points, each gated on its own verification spike before any claim is made for it.
3. **Version drift.** The brief pins "Compact.js 3.0.2", which is not in this project's verified matrix and is not what the sibling apps build against. **Design consequence:** BlackBox pins the verified matrix — Compact toolchain 0.36.1 (language 0.28.0, runtime 0.21.0), Midnight.js 5.0.1, Wallet SDK 2.0.1, DApp Connector API 4.1.0, proof server 9.0.2, indexer 4.4.101, Ledger 9. Any other pin must be verified against the installed packages before it is written into a `package.json`.

Two brief claims check out and are adopted as hard rules: **never authenticate with `ownPublicKey()`** (it is an unverified prover-chosen witness), and **NIGHT must be registered for DUST generation** or the sponsor wallet generates no fees (§7).

## 3. Architecture

```
Reporter browser (PWA)                Investigator browser
  ├─ credential check (local)           ├─ portal: threshold watch (Indexer poll)
  ├─ metadata scrub + AES-256-GCM       ├─ fetch ciphertext (storage adapter)
  ├─ key capsule → investigator key     └─ unseal capsule + decrypt LOCALLY
  ├─ Local Proof Server (prove)    Sponsor Relay (Node, zero-log)
  └─ bound tx ───────────────────►  ├─ policy/rate checks (no IP/UA retained)
                                    ├─ adds 'dust' via balanceFinalizedTransaction
                                    └─ submits to Preview node
Storage adapter (mock | Cascade)   Midnight Preview (Ledger 9)
  └─ ciphertext only, content-id     └─ escrow contract: orgs, incidents, nullifiers
Transparency Monitor (read-only) ──► Indexer 4.4.101 (contract state reads)
```

Components and their trust posture:

| Component | Sees | Never sees |
|---|---|---|
| Reporter client | reporter's secret, plaintext evidence (in-browser only) | — |
| Local Proof Server | circuit witnesses (reporter's own machine) | anything off-device |
| Storage adapter | AES-256-GCM ciphertext, upload timing | keys, plaintext, identity |
| Sponsor relay | the bound transaction (public fields: tag, nullifier, pointer) | secrets, evidence, reporter IP/UA (stripped, not logged) |
| Contract / ledger | org roots, tags, counts, nullifiers, pointers, capsule hashes | names, emails, wallet addresses, plaintext |
| Investigator portal | capsules + ciphertext **after** unlock | anything before threshold (by policy — see §8, limit L2) |

## 4. Directory layout (repo-mapped, phases 2–5)

```
apps/blackbox/
  contract/threshold-escrow.compact      Phase 2
  src/
    simulator.mjs                        Phase 2 (contract driver for tests/UI)
    credentials.mjs                      Phase 2/4 (Merkle credential adapter + hooks)
    crypto.mjs                           Phase 4 (scrub, AES-256-GCM, capsule)
    storage.mjs                          Phase 3 (adapter interface: mock + Cascade)
    wallet-adapter.mjs                   Phase 4 (ephemeral | Lace/SDK | Passport seam)
  relay/sponsor-relay.mjs                Phase 3 (two-phase DUST sponsorship)
  ui/ (reporter flow, monitor, portal)   Phase 4
  tests/ (contract, adapter, relay, browser)
  README.md
research/blackbox-spec.md                this file (Phase 1)
```

Repo conventions govern where the brief differs: ESM JavaScript like every sibling app (not a separate TypeScript stack), and the Phase 5 runbook documents the local stack with the project's existing scripts rather than introducing docker-compose, which no sibling app uses.

## 5. Identity Credential Adapter

One interface, `verifyMembership(orgRecord, witness) → boolean in-circuit`, two modes:

- **MVP (default): Merkle org credential.** Each insider makes a random secret on their own device and sends the org's administrator only their leaf, `persistentHash(secret, orgId)`. The administrator gives every insider the full leaf list, and the org's Merkle root is registered on-chain (§6). The circuit proves membership of the leaf without disclosing which leaf — the NightAttest/NightPass pattern, compile-gated and simulator-tested in this repo today.
- **Extension hook (not MVP, no claims):** ECDSA/secp256k1 org credentials, DKIM header proofs, `did:midnight` VCs. Each lands only after its own spike verifies compile + runtime behaviour on the pinned matrix (correction 2, §2).

Enrolment honesty: the org admin learns who is enrolled and whose leaf is whose (off-chain, unavoidable in this mode). The chain never does. The admin must never hold the secrets: the nullifier is `persistentHash(secret, incidentTag)` and tags are guessable, so a list of secrets names every reporter. An earlier version of this spec had the admin issue them (corrected 2026-12-25, BB-ENROL-1). With only leaves, one insider's reports cannot be linked to another incident's reports by anyone without the secret (§8).

## 6. Contract specification (`threshold-escrow.compact`)

**Authorization rule (absolute):** every privileged action derives from proving knowledge of a secret against a stored commitment. `ownPublicKey()` is never used for authentication anywhere in this contract.

**Constructor state:** `registryAdminCommitment: Bytes<32>` — hash of the registry admin secret, set at deploy. (Preview-testnet MVP: the registry admin is the project operator; production governance is an open decision, §10.)

**Public ledger state (minimal, complete list):**

- `organizations: Map<Bytes<32>, OrgRecord>` where `OrgRecord = { insiderRoot: Bytes<32>, investigatorKeyHash: Bytes<32>, threshold: Uint<32>, active: Boolean }`. The investigator *public key itself* is distributed off-chain in the admin-signed org record; only its hash anchors on-chain.
- `incidents: Map<Bytes<32>, IncidentRecord>` where `IncidentRecord = { reportCount: Uint<64>, unlocked: Boolean, evidencePointers: Set<Bytes<32>>, capsuleHashes: Set<Bytes<32>> }`. The threshold is **copied from the org record at incident creation — never supplied by a reporter** (a first reporter choosing `T = 1` would self-unlock; this is the single most important line in the contract).
- `usedNullifiers: Set<Bytes<32>>`.

**Circuits:**

1. `registerOrg(orgId, insiderRoot, investigatorKeyHash, threshold)` — witness: `registryAdminSecret`. Asserts `persistentHash(registryAdminSecret) == registryAdminCommitment` and `threshold >= 2`. Writes the org record.
2. `submitReport(orgId, category, targetId)` — witnesses (private, never disclosed): `reporterSecret`, `membershipPath` (Merkle path for `persistentHash(reporterSecret, orgId)`), `evidenceKeyCapsuleHash` preimage material as required. In-circuit:
   - derive `incidentTag = persistentHash(orgId, category, targetId)` (structured inputs, §9);
   - assert org exists and is active; verify membership against `insiderRoot`;
   - derive `nullifier = persistentHash(reporterSecret, incidentTag)`; assert `nullifier ∉ usedNullifiers`;
   - disclose exactly: `incidentTag`, `nullifier`, `evidencePointer` (32-byte content id, §7), `capsuleHash`. Nothing else is disclosed — the membership path, the secret, and the leaf stay private;
   - ledger writes: insert nullifier; create the incident if absent (threshold copied from org); `reportCount += 1`; add pointer + capsule hash; if `reportCount >= threshold`, set `unlocked = true`.
3. Read paths are Indexer state reads, not circuits (monitor + portal, correction 1, §2).

**Phase 2 acceptance tests (simulator):** valid first report (count 1, locked); second *distinct* insider corroborates (count 2); duplicate nullifier rejected (same secret, same incident); same insider, *different* incident allowed (nullifiers are per-incident); non-member rejected; threshold crossing flips `unlocked` exactly at `T`; below-threshold state exposes no capsule-release path; reporter-supplied threshold is impossible by construction (no such parameter).

## 7. Evidence escrow & storage

Client-side, before any submission: strip metadata (images re-encoded via canvas; documents passed through a field scrubber — best-effort, and the UI says so), encrypt the bundle with AES-256-GCM under a random 32-byte `K`, upload ciphertext to the storage adapter, receive a content id. **On-chain pointer format is a 32-byte content hash** — exact for the hash-addressed local mock adapter. A Cascade adapter must map its CID scheme into this schema or the schema changes first; Cascade itself is an unverified external dependency and the MVP builds against the mock.

Key capsule: `K` sealed to the org's investigator public key (X25519 ECDH → HKDF → AES-256-GCM sealed box, WebCrypto/SubtleCrypto where available, audited fallback otherwise). Only `persistentHash(capsule)` goes on-chain, binding the capsule to the report so the portal can match off-chain capsules to on-chain corroboration. The capsule itself travels with the ciphertext bundle in storage — it is useless without the investigator private key.

**DUST sponsorship (Phase 3, verify-before-build):** the brief's two-phase flow — client proves locally, balances with `tokenKindsToBalance: ['shielded', 'unshielded']` (explicitly excluding `'dust'`), binds; relay adds `'dust'` via `balanceFinalizedTransaction`, signs, submits — is written against Midnight.js API names that Phase 3 must first verify against the installed 5.0.1 SDK in this repo's working examples. The sponsor wallet's NIGHT must be **registered for DUST generation** and its capacity monitored (cap 5 DUST per NIGHT, ~1-week ramp/decay per the verified DUST brief). Abuse control without identity is a genuinely hard sub-problem (§8, A5): the relay enforces coarse rate limits and may require a small client proof-of-work; it never logs IPs, user agents, or headers.

## 8. Threat model

**Adversaries & attacks:**

- **A1 — Retaliating organization.** Knows the structured tag space (org, category, target lists are public by design) and can dictionary-compute every plausible `incidentTag`, watching counts. *Mitigation:* none available within a deterministic-convergence design — this is inherent and disclosed (L1). What the org cannot learn from the chain, as long as insiders made their own secrets (§5): which enrolled insider reported, how many distinct insiders beyond the count, or any evidence content.
- **A2 — Curious or coerced investigator, pre-threshold.** Holds the private key every capsule is sealed to. *Reality (L2):* with a single investigator key, threshold enforcement is **portal policy, not cryptography** — a key-holder who obtains a capsule early can open it. *Mitigation (committee variant):* split `K` with Shamir `m`-of-`n` across a committee so no single holder can unseal before the portal assembles `m` shares against verified on-chain unlock. MVP ships the single-key mode **labelled as policy-enforced**, with the committee variant specified as the production path.
- **A3 — Sybil insider.** One person holding several enrolled secrets corroborates alone. Nullifiers stop the *same secret* twice; they cannot stop an org that enrolled five leaves for one person. *Mitigation:* taking one leaf per person is the org's job; the contract guarantees distinct-secret corroboration, and the spec says exactly that — never "distinct people."
- **A4 — Network/timing observer.** Correlates submission time with workplace events. *Mitigations:* zero-log relay (no IP/UA retention), optional submission jitter toggle, gasless flow (no reporter wallet to trace). Residual risk documented, not eliminated.
- **A5 — Sponsor-relay abuse.** Anonymous gasless submission invites spam that drains DUST capacity. *Mitigations:* per-incident and global rate ceilings, optional proof-of-work, capacity alarms; the relay can refuse service but can never identify a reporter.
- **A6 — Storage operator.** Sees ciphertext, sizes, timing. Content is AES-256-GCM sealed with keys it never holds; size/timing leakage accepted and documented.
- **A7 — Malicious reporter.** Files fabricated evidence. BlackBox proves *membership and corroboration*, never truth. The threshold is a credibility filter, not a verdict; the portal UI must say so.

**Honest limitations (ship in the README, not just here):** L1 — incident existence and counts are public, and structured tags are guessable. L2 — single-key mode is policy-enforced (A2). L3 — corroboration means distinct secrets, not proven distinct humans (A3). L4 — metadata scrubbing is best-effort; a reporter who uploads a self-identifying document defeats it. L5 — events, ECDSA credentials, and Cascade are unverified until their spikes pass (§2).

## 9. Input normalization

`orgId`, `category`, and `targetId` come from structured pickers fed by the org record and a fixed category taxonomy — never free text — so independent insiders converge on the same `incidentTag` without coordinating. Normalization (case, whitespace, code formats) happens in the client before hashing and is covered by unit tests with colliding-input cases.

## 10. Open decisions (Kyle's, flagged — not blocking Phase 2)

1. **Registry governance:** who may register an org beyond the MVP operator-admin (allowlist process, org verification) is a trust decision for launch, not for the testnet MVP.
2. **Committee mode timing:** build the Shamir committee variant in Phase 4, or ship single-key MVP first and harden after? (Spec author's lean: MVP first, labelled honestly per L2.)

## 11. Phased plan (repo slices, each verified before the next)

- **Phase 1 (this doc):** architecture, schemas, threat model, circuit I/O. ✅
- **Phase 2:** `threshold-escrow.compact` + simulator tests (§6 acceptance list), compile-gated on 0.36.1/0.28.0; `emit` spike reported separately, pass or fail.
- **Phase 3:** storage adapters (mock first) + sponsor relay, SDK flow verified against Midnight.js 5.0.1 before the relay is built on it.
- **Phase 4:** three-view UI (reporter flow, transparency monitor, investigator portal) over the simulator, then Preview wiring.
- **Phase 5:** E2E walkthrough — 3 reporters corroborate, 1 investigator unlocks — on Preview testnet with the shared team wallet, plus the runbook.

---

Tip the dev — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000) · thanks to the Midnight team — [@midnightntwrk](https://github.com/midnightntwrk) — for the stack this work stands on.

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
