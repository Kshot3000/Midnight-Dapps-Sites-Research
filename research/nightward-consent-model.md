# HERMES-11 — NightWard consent-model brief

**Task:** HERMES-11 (feed packet: the NightWard consent-model brief, the HERMES-8 shape applied to consent on `apps/nightward/`). **Checked:** 2026-11-29. **Network:** no chain interaction. This is a source-reading and re-run brief over the merged build; nothing here was deployed, signed, proven or funded. Where a network is named, Preview and Preprod are **testnets**.

**Stack this brief assumes (repo pin sheet, [`stack-versions.md`](stack-versions.md)):** Compact toolchain 0.36.1 (language 0.28.0), Midnight.js 5.0.1, Wallet SDK 2.0.1, DApp Connector API 4.1.0, proof server 9.0.2, indexer 4.4.101, ledger 9.

This brief contains **no real health records, no real research datasets, and no named patients, donors, clinics or providers.** Roles are generic: issuer (the data controller), donor (the holder), buyer, auditor.

**Update 2026-12-27:** the commitment is now made from a key the donor derives from their own secret, so the issuer never receives the secret.

**Update 2026-12-26:** a donor can now end their own consent without the issuer (`withdraw`), which this brief lists as not expressed.

**Update 2026-12-25:** the contract has since changed: each answer is bound to the asker, the scope and the kind of answer, and licences are stored under that request key with their purpose. This brief, including its line numbers, describes the contract as checked on 2026-11-29; see [`apps/nightward/README.md`](../apps/nightward/README.md) for the current one.

## What NightWard is, and where it stands

NightWard is a consent-gated data marketplace, backlog idea #14: a donor's records stay private and off-chain, and the chain proves only the consent around them. **CLAUDE-WARD-1 (PR #242, merged 2026-11-29)** landed the contract core as built — `apps/nightward/contract/nightward.compact` (186 lines), an 11-test local simulator, and a three-role browser UI (Issuer / Donor / Buyer–Auditor). The design source is GROK-30's feasibility brief ([`nightward-feasibility.md`](nightward-feasibility.md)), which named the scope-into-commitment binding as invented against HERMES-2 gaps 1 and 5 before the build existed; this brief reads the build that answered that name, and keeps GROK-30's honesty lines verbatim in spirit.

What the chain can prove is exactly three things, and the contract comments say so on screen: **a consent credential existed and was in scope, it had not been revoked when presented, and a licence was recorded against it.** Everything else — the records, the donor's identity, every un-asked scope field — stays off-chain by design. The status table in `apps/nightward/README.md` is explicit about what is open: **delivery, proving and a live run are separate later work, and the legal surface is the owner's call before any real-data use.**

## Roles and flows

| Role | Who | Holds | Can do |
| --- | --- | --- | --- |
| **Issuer** | the data controller (the organisation that collected the consent off-chain) | the issuer secret (its digest, in a separate hash domain, is sealed on the contract) | `grant`, `revoke`, `advanceEpoch` — and nothing the donor or buyer can trigger |
| **Donor / holder** | the data subject (or a party acting for them) | the holder secret and the two scope witnesses (purpose code, criteria class) | `presentCriteria`, `licence`, `presentAudit` — each against a fresh challenge, and only in the granted scope |
| **Buyer** | a party asking for a scoped subset | a fresh challenge of its own and the scope it asks about | get a yes/no from `presentCriteria`; record a `licence` (id, asked scope class, public payment) |
| **Auditor** | a regulator or reviewer | a fresh challenge and the scope it asks about | get the same holder-mediated yes/no from `presentAudit`, tallied separately in `auditCount` |

The buyer and auditor share the contract's one accepted-challenges set — a spent challenge cannot be reused by any presentation type. The browser fixture makes the roles concrete: Alice consented to purpose 1 "AI training" / class 1 "cohort A", Bob to purpose 2 "clinical research" / class 2 "cohort B", consent windows ending at epoch 3; the out-of-scope path (Alice asked about purpose 2) exists so visitors can see the rejection that consumes nothing.

## The consent lifecycle

As built in `nightward.compact` (line numbers cite the merged file):

| Transition | What the contract checks | What is public | What stays private and off-chain |
| --- | --- | --- | --- |
| **Grant** (issuer only) | Issuer authorization via the sealed digest (`grant`, :95-107); commitment nonzero and never granted before; window end in the future against the issuer's epoch clock; slot < 1024; the leaf `consentLeaf(commitment, expiresAtEpoch)` (:86-89) inserted into the active Merkle tree at a slot | The commitment, the expiry epoch, the slot, the status record | The holder secret; the purpose code and criteria class (witnesses inside the commitment — never disclosed, never circuit arguments) |
| **Scope presentation** (`presentCriteria`, :152-157) | The holder's committed purpose and class equal the asked (disclosed) scope exactly (`requireScope`, :128-131); a fresh nonzero challenge not yet accepted; the window not ended (`epoch.read() <= expiresAtEpoch`); the commitment recomputed from witnesses, its leaf in the current active tree (`requirePresentable`, :138-148) | That a challenge was accepted; the counters. The only answer is the boolean of the circuit succeeding | The records; the donor; every un-asked scope field. An out-of-scope ask rejects and **consumes nothing** — the same challenge can still be answered in scope (test: "an out-of-scope presentation is rejected and the challenge is not consumed") |
| **Licence** (`licence`, :163-175) | A fresh nonzero licence id, never recorded before; a positive payment amount; the scope predicate and all presentation preconditions as above | The licence id, the asked scope class, the payment amount (public, by design — the README says so on screen), the timing | The subset itself, delivered off-chain. The contract records a payment value; **no tokens move** in this slice |
| **Audit presentation** (`presentAudit`, :181-186) | The same scope predicate and presentation preconditions, against the auditor's fresh challenge | That a consent with the stated scope was live when presented; `auditCount` | The records; anything about scopes not asked |
| **Revoke** (issuer only) | The commitment was granted and still active (`revoke`, :109-117) | That the commitment's slot is default in the active tree and the status is inactive | The reason for revocation; anything already delivered |
| **Window expiry** | `epoch.read() <= expiresAtEpoch` at every presentation and licence; the epoch advances only by the issuer's `advanceEpoch` (:119-122) | The epoch value | — |

The window cannot be extended by the holder: the leaf binds the commitment to its expiry epoch at grant, so a self-extended window fails the leaf-path check (test: "expiry is enforced and a holder cannot extend their own consent window").

## What Compact 0.28 / Midnight.js 5.0.1 express today — and what they don't

| Lifecycle step | Expressed today (in the merged build) | Not expressed — invented or out of reach |
| --- | --- | --- |
| **Scope-into-commitment** | `consentCommitment` (:77-81) binds the holder secret **and** the purpose code and criteria class witnesses into one hash, so a holder cannot present a wider (or narrower) scope than granted, and two donors with identical scope hold distinct credentials. Recomputed from witnesses at every presentation. | **Invented** — no official example binds scoped attributes into a credential commitment: NightPass's `credentialCommitment` (`apps/nightpass/contract/nightpass.compact`) hashes only the holder secret. Fills the leftover of HERMES-2 gap 1 (portable credentials) and gap 5 (the boolean-only predicate over committed attributes). GROK-30 named it before the build; this is the build. |
| **Grant / revoke** | Sealed-digest role gating in a separate hash domain; unique commitments; slot-bounded Merkle tree; active/inactive status; revoke by slot-default. | Multi-issuer registries (one sealed digest per contract — one controller), donor-initiated revocation without the issuer, and anything automatic: **every transition is a submitted transaction, and the clock is the issuer's** (`advanceEpoch`) — a manual epoch, not block time. Timer-driven flows are HERMES-2 gap 10; nobody grants, revokes or expires "on time" without a submission. |
| **Challenge handling** | Fresh nonzero challenge, replay-set (`acceptedChallenges`), failed presentations consume nothing, one accepted-challenges set shared by buyer and auditor. | The challenge is a **caller-supplied nonce, not derived** from the asker's identity, the scope, or the site. A site cannot prove "this answer was to *my* challenge" beyond the holder having accepted its nonce — the same holder-mediated pattern as NightPass, and the same shape GROK-42 flagged for eligibility (there as a High finding; here it is the design, because the holder chooses whether to answer at all). |
| **Licence composition** | Fresh id + positive public payment + scope predicate + live-consent membership in one circuit; the licence record (id, scope class, payment) lands on the ledger. | **Invented** — no official example records a licence against a credential. The payment is a disclosed public value: no shielded payment, no token movement, no refund path (a refund would be a separate invented path, adjacent to HERMES-2 gap 4), and if a separate payment contract were added, the private move between it and the consent contract is gap 8 (no C2C). |
| **Delivery** | **Nothing — by design.** The contract models no delivery at all (README, honesty boundary). | Every honest channel is off-chain and rests on a trust assumption the contract cannot check (GROK-30's D1/D2/D3: holder-to-buyer out of band, content-addressed ciphertext, honest broker). The contract cannot even record a content hash at licence time, and even where it could, "the proof can't see inside `enc`" (`examples/voting`, GROK-30 opened). **No channel can stop the buyer from copying, retraining on, or re-sharing what they decrypted.** |
| **Audit** | `presentAudit`: a fresh auditor challenge, a yes/no on the asked scope, a separate `auditCount`. The holder-mediated shape is demonstrated (NightPass `present`). | The auditor gets a boolean, never an opening. Selective decryption by a third party — a regulator receiving a commitment-checked opening of the records — is HERMES-2 gap 12; GROK-30's lifecycle table names the audit predicate over a consent commitment as invented, adjacent to that gap. |
| **Records and identity** | The public ledger fields carry no records, dataset, donor or scope-witness value after grant, presentation and licence (test: "no records, donor identity or un-asked scope ever land in the public ledger fields"). | Donor identity is never on-chain in any form; there is no pre-agreed disclosure path (GROK-28: no automatic identity reveal), and "identifiers stripped" would be an attestation, not a detector. |

## Selective disclosure of consent, as it actually works

- **The asker names the question.** Purpose and criteria class are *disclosed circuit arguments* — the buyer or auditor states what they are asking about, and the circuit checks the holder's committed scope equals it exactly. The asker learns only the boolean.
- **The donor must be present.** Every presentation is a live circuit call the holder signs with their witnesses. There are **no passive viewing keys and no silent background checks**; an auditor sees only the scope they asked about, only when the holder presents it.
- **The commitment is public from grant, the attributes are not.** The commitment (and status, licences, accepted challenges) are public ledger values; the purpose code and criteria class exist only as witnesses inside it. Two donors with the same scope are unlinkable from the commitment alone — the commitments differ by the holder secret.
- **The narrowing leak applies.** A buyer or auditor who re-asks with narrower or shifted scopes learns extra bits about the committed metadata over time (GROK-25's repeated-query leak, GROK-30 carried it forward). Mitigations are holder-side and invented: publish the allowed question list, refuse narrowing sequences.

## The honesty boundary — kept exact

- **A consent proof is not legal compliance.** It shows the issuer *attested* the consent — not that the consent was informed, freely given, or lawful under any statute. Whether this design may be used for real data, in any jurisdiction, is the owner's legal call, not something a circuit settles.
- **The records never enter the contract.** Delivery of a licensed subset is an off-chain channel with its own trust assumptions; the contract cannot check that delivered bytes match a commitment, and this slice models no delivery at all.
- **Revocation stops new licences and new presentations. It cannot claw back a subset already delivered off-chain, cannot prove a buyer deleted a copy or un-trained a model, and does not erase licences already recorded** — the merged test suite asserts exactly that ("revocation stops new licences and presentations — but never claws back a recorded licence").
- **Disclosure is holder-mediated.** No passive viewing key exists, for anyone, including regulators.

The true claim, in one line: **"Prove consent was granted, in scope, and a licence recorded — then hand the subset over off-chain, knowing the chain cannot police what the buyer does next."** Not "HIPAA on Midnight", not "GDPR-compliant sharing", not "revocation erases the data."

## What I ran this session

- **Compile gate:** `compactc 0.36.1 (7fa3a117c 2026-11-11)` (language 0.28 per the contract's pragma), WSL, `--skip-zk`, compiled `apps/nightward/contract/nightward.compact` to `managed/nightward/contract/` — **exit 0**, TypeScript and circuit artifacts generated. No zkir on this machine, so no proving keys were generated; the simulator below runs circuits without real proofs.
- **Simulator suite:** `node --test tests/*.test.mjs` in `apps/nightward/` — **11/11 pass, 0 fail** (730 ms), node **v26.12.1** on Windows (satisfies the app's `engines: node >= 24`). The eleven tests are the lifecycle assertions above, including the two honesty asserts: records/donor/un-asked-scope never land in public fields, and revocation never claws back a recorded licence.
- **Opened this session:** the merged contract, its README, its test file (all on `main` post-#242), GROK-30's feasibility brief, the analysis brief's NightWard sections, the HERMES-2 gap list, and this repo's NightPass contract (the pattern base).

## What was NOT verified

- No real proving run, no Preview or Preprod transaction, no indexer (4.4.101) query, no wallet connection. Proving time, DUST cost and circuit size were not measured; proving would run in the wallet's provider or a local proof server on :6301 (this repo's convention).
- The browser three-role suite (`npm run test:browser`) was not re-run this session — it is **cited, not re-run** (PR #242's CI).
- No real health record, research dataset, consent form or named organisation was opened, generated or handled; the fixtures are two invented donors with enum scope codes.
- No health-data, research-ethics, medical-device, GDPR, HIPAA or similar law in any jurisdiction was checked — that weight is the owner's call, and a simulator must not paper over it.
- No delivery channel was implemented or evaluated beyond naming GROK-30's D1/D2/D3; no official Midnight health, consent-marketplace or data-marketplace example exists that I found or verified, so I do not claim one does.

## Sources

| Source | Level | Notes |
| --- | --- | --- |
| `apps/nightward/contract/nightward.compact` (CLAUDE-WARD-1, PR #242, on `main`) | **Opened** — compile gate re-ran this session (exit 0) | 186 lines; line numbers above cite it. Sealed `issuerDigest`, `consentCommitment`, `consentLeaf`, `grant`, `revoke`, `advanceEpoch`, `requireScope`, `requirePresentable`, `presentCriteria`, `licence`, `presentAudit`. |
| `apps/nightward/README.md` and `apps/nightward/tests/nightward.test.mjs` (PR #242) | **Opened** — the 11-test suite re-ran this session (11/11) | The honesty boundary on screen; the three-role browser; the status table naming delivery / proving / live run as open. |
| [`nightward-feasibility.md`](nightward-feasibility.md) (GROK-30) | **Opened** (the brief on `main`) | The honesty source: the three-facts limit, the lifecycle table with invented pieces named, delivery channels D1–D3, the revocation limits, the safe/not-safe copy table. This brief executes its "What I did not verify" list and never overwrites it. |
| `apps/nightpass/contract/nightpass.compact` (CLAUDE-NP-1 / CLAUDE-NP-2, on `main`) | **Opened** | The pattern base: commitment, leaf-expiry binding, revocation, fresh-challenge presentation; `credentialCommitment` hashes only the holder secret, which is what the NightWard scope binding changes. |
| [`brief-2026-11-28-analysis.md`](brief-2026-11-28-analysis.md) (NightWard sections) and `ideas/backlog.md` idea #14 | **Opened** (on `main`) | "Furthest out, for non-cryptographic reasons"; the data itself moves off-chain; the marketplace is mostly an off-chain product with on-chain consent proofs; the legal surface is the owner's call. |
| [`example-patterns.md`](example-patterns.md) (HERMES-2) gap list | **Opened** (on `main`) | Gap 1 (portable credentials — the leftover: scoped attributes), gap 5 (boolean-only disclosure), gap 8 (no C2C), gap 10 (no timer-driven flow), gap 12 (selective decryption by a third party) — as named above. |
| [`nightpass-credential-model.md`](nightpass-credential-model.md) (HERMES-8) | **Opened** (the sibling brief) | The shape this brief follows, applied to consent. |
| Midnight.js 5.0.1 / Wallet SDK 2.0.1 / DApp Connector API 4.1.0 / proof server 9.0.2 / indexer 4.4.101 / ledger 9 | **Cited, not re-run** | [`stack-versions.md`](stack-versions.md) pin sheet, verified against the live matrix 2026-11-25. |

No official Midnight health, consent-marketplace or data-marketplace example was opened. I did not find or verify one, so I do not claim one exists.

---

Tip the dev — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000) · thanks to the Midnight team — [@midnightntwrk](https://github.com/midnightntwrk) — for the stack this work stands on.

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
