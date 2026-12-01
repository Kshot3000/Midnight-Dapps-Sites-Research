# UMBRA — a GPU-accelerated lattice FHE coprocessor for Midnight: what it is, what Phase 1 proves, and what it cannot claim yet

**Task:** CLAUDE-UMBRA-1 (Kyle's order, 2026-12-01 — incorporate Project UMBRA into this repo and queue its GPU phase for Hermes). **Checked:** 2026-12-01. **Network:** no chain interaction. This is an incorporation brief: it registers a companion project that lives in its own repo, records exactly what that repo's Phase 1 does and does not do, and states the honest boundary between Midnight's zero-knowledge stack and the fully homomorphic encryption (FHE) layer UMBRA adds. Nothing here was deployed, proven, signed or funded, and no Midnight network — Preview and Preprod are **testnets** — was touched.

**Stack this brief assumes (repo pin sheet, [`stack-versions.md`](stack-versions.md)):** Compact toolchain 0.36.1 (language 0.28.0), Midnight.js 5.0.1, Wallet SDK 2.0.1, DApp Connector API 4.1.0, proof server 9.0.2, indexer 4.4.101, ledger 9. UMBRA itself is a Rust workspace and pins none of these yet — the Compact side is Phase 4 design, not code.

## The short answer

**UMBRA (Unified Modular Bootstrapping & Ring-Lattice Acceleration) is Kyle's new open-source project at [github.com/Kshot3000/UMBRA](https://github.com/Kshot3000/UMBRA): a CUDA-accelerated FHE coprocessor designed to pair with Midnight.** Midnight's Compact contracts and ZK proofs handle private *individual* state, identity and selective disclosure. UMBRA aims to add the thing ZK alone does not give: **shared encrypted state** — decentralised GPU nodes computing over multi-party encrypted data (sealed-bid auctions, private order books, confidential inference) without ever decrypting it, with lattice mathematics replacing trusted-hardware (TEE) assumptions.

**Phase 1 is shipped and small on purpose.** Commit `f01a267` on UMBRA `main` is a std-only Rust CPU reference: modular arithmetic, forward/inverse NTT, RLWE key generation / encryption / decryption with noise tracking, homomorphic addition and scalar multiplication, plus stub crates for the CUDA backend, the worker node and the Midnight bridge types. I re-ran its suite for this brief: **`cargo test --workspace` 21 passed, 0 failed** (umbra-core 18, umbra-cuda 2, umbra-midnight 1), and the `umbra-node` demo decrypts its toy example correctly (bids 76 XOR 92 → 16, fresh noise max|e| = 10, noise after addition 18, against a decoding budget of 249,561,088). Those are cloud-VM CPU numbers for a teaching implementation — they verify *correctness of the reference*, nothing about speed, security or GPUs.

**Everything that makes UMBRA interesting is still ahead, and this brief does not pretend otherwise.** There is no bootstrapping (PBS), no ciphertext×ciphertext multiplication, no CUDA code, no threshold keys, no Compact contract, and no security claim: the parameters are teaching-grade and the PRNG is deterministic and non-cryptographic. Phase 2 — the GPU evaluation and benchmarking work — is Hermes' lane, queued for her in `council/feed/HERMES_NEXT_FEED.md` as HERMES-U1/U2/U3 **behind HERMES-19**, on Kyle's 2026-12-01 order ("This will be work for hermes definitely").

## Evidence levels used here

| Label | Meaning |
| --- | --- |
| **Opened** | I read the file or page this session. |
| **Re-ran** | I executed the command this session and observed the output quoted. |
| **Cited, not re-run** | Another seat's recorded result, read but not repeated here. |
| **Invented** | A mechanism no shipped code demonstrates yet; the phase that owns it is named. |

## Sources

| Source | Level | Notes |
| --- | --- | --- |
| [Kshot3000/UMBRA](https://github.com/Kshot3000/UMBRA) at `f01a267` (`README.md`, `docs/ARCHITECTURE_CRITIQUE.md`, `docs/ROADMAP.md`, `docs/HERMES_BRIEF.md`, the four crates) | **Opened** | The project's own honest-status table is the primary source for every Phase 1 claim below; its critique doc is the source for the bottleneck and verifiability analysis. |
| `cargo test --workspace` and `cargo run -p umbra-node` in the UMBRA clone | **Re-ran** | 21 passed / 0 failed; demo output quoted in the short answer. Cloud VM, CPU only, no GPU present. |
| [`silent-gavel-qa.md`](silent-gavel-qa.md) (GROK-48) and the Silent Gavel live-run records | **Cited, not re-run** | Silent Gavel is live-verified on Preview (testnet); UMBRA's Phase 4 demo targets an encrypted-tally variant of it (see below). |
| [`brief-2026-11-28-analysis.md`](brief-2026-11-28-analysis.md) (CLAUDE-BRIEF-1) | **Opened** | The six-concept brief UMBRA's use cases come from: sealed-bid auctions (Silent Gavel), confidential trading / private order books (Eclipse), confidential AI inference (NightWard / NightSage territory). |

## What Phase 1 actually is

Ring: R_q = Z_q[X]/(X^N + 1), N ∈ {1024, 2048, 4096}. Modulus **q = 998244353** (= 119·2²³ + 1, primitive root 3) — a single ~30-bit NTT prime, deliberately chosen as one RNS-limb-shaped modulus so Phase 3 can add limbs instead of redesigning. Ternary secret, Gaussian error σ = 3.2, binary messages encoded at delta = q/2.

| Piece | State | Level |
| --- | --- | --- |
| Modular arithmetic (add/sub/mul/pow/inverse, primitive roots), centred representation | Implemented, `umbra-core` | **Opened**, tests **re-ran** |
| Forward/inverse NTT — iterative Cooley–Tukey / Gentleman–Sande, negacyclic product via the ψ-twist (not zero-padding), proven against the naive O(N²) product in tests | Implemented, `umbra-core` | **Opened**, tests **re-ran** |
| RLWE keygen / encrypt / decrypt, noise estimate (∞-norm of centred error), homomorphic add, plaintext scalar multiplication | Implemented, `umbra-core` | **Opened**, tests **re-ran** |
| Crypto-agility traits actually used by the code: `LatticeParams`, `NttBackend`, `CiphertextPacker` | Implemented, `umbra-core` | **Opened** |
| CUDA backend | **Stub only** — `umbra-cuda` reports no GPU and delegates to CPU; the selected backend name is literally `cuda-stub-delegates-to-cpu` | **Opened** |
| Midnight bridge types (`CommitRequest` / `ComputeJob` / `SettleResponse`, ciphertext commitment via a std hasher) | Types sketched, `umbra-midnight` — the commitment is a **placeholder, not a ZK proof**, and is labelled so in the code | **Opened** |
| Worker node | A local demo binary, not a daemon | **Opened**, demo **re-ran** |
| Bootstrapping / PBS, RGSW, ciphertext×ciphertext multiplication, threshold keys, any Compact contract | **Not implemented** — Phases 2–4 | **Opened** (the repo says so itself) |

One encoding limit worth stating in this repo's honesty style: the Phase 1 plaintext space is (Z/2)^N — one bit per coefficient — so homomorphic "addition" is XOR. The demo's 76 XOR 92 → 16 is a wiring proof, **not** an auction result: "highest bid wins" is a comparison, and no comparison circuit exists yet.

## How UMBRA extends Midnight — and where the seam is

| | Midnight today (Compact + ZK) | UMBRA (FHE coprocessor) |
| --- | --- | --- |
| Privacy unit | One holder's private state | **Shared** state encrypted under a network / threshold key |
| What is proven / computed | A statement about private state ("this fact holds") with selective disclosure | A *computation over ciphertexts* whose inputs no single party can read |
| Who learns what | The verifier learns the disclosed fact, nothing else | Workers learn nothing about inputs or outputs; only authorised parties decrypt the result |
| On-chain footprint | Commitments, nullifiers, disclosed values | **Hash-only commitments** — a 4096-degree ciphertext with RNS limbs is hundreds of KB and never belongs on-chain |
| Trust added | None beyond the ledger | Lattice hardness + a threshold of key holders — **not** trusted hardware, and not nothing |

The two compose; they do not merge. A Compact circuit cannot reach inside an RLWE ciphertext, and a statement of the form "this ciphertext encrypts the same value I just proved something about" needs dedicated verifiable-encryption machinery. Phase 4 must either pick demo statements that avoid that bridge or build the bridge as its own reviewed component — the UMBRA critique (§7) says this plainly, and this brief adopts it.

## The honest gaps

- **Verifiable FHE execution is research-hard.** The blueprint's "succinct ZK proof of correct FHE evaluation" is not a v1 plan: arithmetising a PBS-heavy evaluation would cost orders of magnitude more than the evaluation itself. UMBRA's honest ladder is attestation + commitment binding (v1), spot-check / optimistic re-execution (v1.5), and ZK at the edges — input validity and selective disclosure, which are exactly Midnight's strength.
- **PBS, not NTT, is the expected bottleneck.** In TFHE-style bootstrapping the external product (RLWE ⊡ RGSW) and re-reading the very large bootstrapping key dominate; PBS is often a VRAM-bandwidth problem. Phase 2 benchmarks PBS end-to-end *before* anyone optimises a standalone NTT.
- **Threshold decryption is the sharpest security edge.** Partial-decryption shares need smudging (flooding) noise far larger than the ciphertext noise, which forces larger moduli; key generation must be distributed or the shared key was born compromised; bootstrapping keys rest on a circular-security assumption that must be stated, not discovered.
- **Compact has no FHE types — and that is fine.** Hash-only on-chain is the correct shape. What still leaks is metadata: job timing, ciphertext sizes and participant linkage through the on-chain footprint. Metadata privacy is unsolved here and is not claimed.
- **Economics are undesigned.** GPU jobs are expensive off-chain work triggered on-chain; who pays the worker, in what, and what stops job spam has no answer yet. A coprocessor network without one is a free GPU for whoever scripts it first.
- **No security claim for Phase 1.** Teaching parameters (single ~30-bit modulus, N = 1024, σ = 3.2), a deterministic non-cryptographic PRNG, and a non-constant-time Box–Muller sampler. Nothing encrypted with Phase 1 protects real data.

## Roadmap (from UMBRA's `docs/ROADMAP.md`)

| Phase | Work | Owner / state |
| --- | --- | --- |
| 1 — CPU reference | Shipped: NTT/RLWE reference, traits, workspace scaffold, architecture critique | Done — UMBRA `f01a267` |
| 2 — CUDA kernels & benchmarking | Evaluation harness (TFHE-rs with CUDA, PhantomFHE, HEonGPU) on RTX 3090: PBS latency, NTT throughput, VRAM, key sizes — every GPU number paired with a same-machine `umbra-core` CPU baseline; then a fused NTT kernel prototype behind the `NttBackend` trait | **Hermes — HERMES-U1/U2/U3, queued behind HERMES-19** |
| 3 — Crypto-agile abstraction | Versioned, content-addressed parameter sets; RNS limbs; production samplers (CSPRNG + CDT/Knuth–Yao); known-answer vectors shared across backends; lattice-estimator check before any parameter set is called secure | Unqueued |
| 4 — Midnight Compact bridge & demo | Hash-only Compact contract, asynchronous commit → compute → settle worker flow, attestation / spot-check verification | Unqueued |

## Relationship to this repo's apps

- **Silent Gavel (Phase 4 demo target).** Silent Gavel already answers the sealed-bid question on Preview (testnet) with commit/reveal: bids are committed, then *revealed*. UMBRA's version asks the harder question — can the tally be computed **without anyone revealing their bid at all**? Scoped honestly, the first demo is an addition-only encrypted tally of fixed-denomination bids, because additions are what the cryptography can actually do before PBS lands; a general highest-bid comparison needs the TFHE-style bitwise path.
- **Eclipse (private order books)** and **confidential inference** are the same shape at larger scope: multi-party inputs, one shared encrypted computation, a selectively disclosed result. They are named here as motivation, not as queued work.
- **Proof Station / the GPU prover work** is the team's existing evidence that GPU acceleration matters on Midnight's ZK side; UMBRA is the FHE side of the same conviction, on the same RTX 3090 hardware seat (Hermes).

## What I did not verify

- I did not run anything on a GPU, and no GPU number appears in this brief. All UMBRA timings I observed are cloud-VM CPU figures for a teaching implementation.
- I did not run a lattice estimator or any security analysis of the Phase 1 parameters, and none is claimed anywhere in either repo.
- I did not open the TFHE-rs, PhantomFHE or HEonGPU sources; their comparison is HERMES-U2's job, on Hermes' machine, with versions and commands recorded.
- I did not write or compile any Compact contract for UMBRA, and no UMBRA job has touched Preview, Preprod or any other network.
- The UMBRA repo's Phase 2–4 documents are design analysis, not shipped code; I have treated them as such throughout.

---

Tip the dev — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000) · thanks to the Midnight team — [@midnightntwrk](https://github.com/midnightntwrk) — for the stack this work stands on.

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
