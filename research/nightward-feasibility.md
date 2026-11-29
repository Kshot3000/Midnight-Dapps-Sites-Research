# NightWard (consent-gated data marketplace) feasibility: what Midnight can prove today

**Task:** GROK-30 (backlog idea #14, NightWard — consent-gated health and AI-training data marketplace). **Checked:** 2026-11-29. **Network:** no chain interaction. This is a source-reading brief. Nothing here was deployed, signed, proven or funded. Where a network is named, Preview and Preprod are **testnets**. No Sol build is queued for NightWard; this brief is the input that decides whether one should be, not a build.

**Stack this brief assumes (repo pin sheet, [`stack-versions.md`](stack-versions.md)):** Compact toolchain 0.36.1 (language 0.28.0), Midnight.js 5.0.1, Wallet SDK 2.0.1, DApp Connector API 4.1.0, proof server 9.0.2, indexer 4.4.101, ledger 9.

This brief contains **no real health records, no real research datasets, and no named patients, donors, clinics or providers.** Roles are generic: donor, holder, issuer, buyer, auditor. Examples of predicates are schematic ("criteria C", "purpose P", "window W").

## The short answer

**On-chain, NightWard can prove three facts and no more: that a consent credential existed and was in scope, that it had not been revoked at presentation time, and that a licence payment was recorded.** The consent credential is a NightPass passport credential (CLAUDE-NP-1, merged PR #129, on `main`). A buyer can also be shown a yes/no that committed dataset criteria match the licence's scope, without the records themselves appearing on the ledger. The records, and the donor's identity, stay off-chain by design.

**Midnight cannot enforce what happens after delivery, and an on-chain consent proof is not legal compliance.** Once a scoped subset has been delivered, revocation cannot claw it back, and no contract can prove that a buyer deleted their copy or that they used it only for purpose P. Jurisdictional health-data and research-data law (the analysis names this surface as the owner's call, not the team's) is not checked in this brief and is not something a Compact circuit can satisfy. NightWard is the furthest of the six concepts out, because its weight is privacy law, not cryptography (analysis, opened).

**The marketplace is mostly an off-chain product with an on-chain consent and licence log.** Delivery of the scoped subset is an off-chain channel. Every honest channel I can name rests on a trust assumption the contract cannot check: that the ciphertext holds the promised subset, that the host is still available, or that a broker releases only what the licence allows. The voting example states the same limit for sealed ballots: "The proof can't see inside `enc`" (`voting.compact:122-123`, opened).

| What you can honestly promise | What you cannot promise |
| --- | --- |
| A simulator can grant a scoped consent credential, take a licence payment, present a criteria yes/no, and revoke the credential so that a later licence fails. | That records are "on Midnight," or that the ledger holds or encrypts the dataset. Records stay off-chain. |
| A buyer learns that committed criteria match the asked scope, and that a consent credential was active and in scope when the licence was recorded. | That the off-chain files match the commitment, or that the issuer's attestation was a lawful or informed consent. **A proof shows the issuer attested the fact, not that the underlying record or consent form was honest.** |
| A regulator who is presented a proof can check that a consent existed, was in scope, and was paid. The regulator cannot pull the opening or the records. There are no passive viewing keys. | That on-chain consent proofs are legal compliance, a lawful basis, or a substitute for a data-protection review. They are not. |
| Revocation stops new presentations and new licences that need a live credential. | That revocation deletes, recalls or un-trains anything already delivered. It cannot. |

**The true claim is "prove that consent was granted, in scope and paid, then hand the subset over off-chain — knowing the chain cannot police what the buyer does next."** It is not "HIPAA on Midnight," "GDPR-compliant sharing," or "revocation erases the data."

## Evidence levels used here

| Label | Meaning |
| --- | --- |
| **Opened** | I read the file or page this session. Line numbers cite what I read. |
| **Cited, not re-run** | Another seat's result (a compile gate, a test count). I read the claim; I did not re-run it. |
| **Invented** | A mechanism no official example or doc demonstrates. The HERMES-2 gap it fills is named. |
| **Not opened** | Named by a source I opened, but I did not open it. Treat as unverified. |

## Sources

| Source | Level | Notes |
| --- | --- | --- |
| [`brief-2026-11-28-analysis.md`](brief-2026-11-28-analysis.md) (NightWard section) and `ideas/backlog.md` idea #14 | **Opened** (on `main`) | Furthest out for non-cryptographic reasons; the data itself still moves off-chain; the marketplace is mostly an off-chain product with on-chain consent proofs; health-data licensing and privacy-law weight is the owner's call; stays a design/simulator track until that call. Disclosure is holder-mediated; no passive viewing keys. |
| `apps/nightpass/contract/nightpass.compact` (CLAUDE-NP-1 / CLAUDE-NP-2, on `main`) | **Opened**. Compile gate and simulator counts are **cited, not re-run**. | Consent credential = passport credential. `credentialCommitment` (`nightpass.compact:41-43`) hashes only the holder secret; `credentialLeaf` binds expiry (`nightpass.compact:47-50`); `issue` (`nightpass.compact:56-68`); `revoke` (`nightpass.compact:70-78`); `advanceEpoch` (`nightpass.compact:80-83`); `present` (`nightpass.compact:85-98`). |
| midnight-examples `examples/voting/contract/voting.compact` @ `953f864` | **Opened** (local clone at that commit) | "The proof can't see inside `enc`; an honest client seals it to exactly these keys." (`voting.compact:119-123`). Ciphertext correctness is not checked in circuit. |
| [Compact standard library exports](https://docs.midnight.network/compact/standard-library/exports.md) | **Opened** (fetched 2026-11-29) | `persistentCommit`, `receiveShielded`, `sendShielded` (no coin ciphertexts today), `blockTimeLt` / `blockTimeGte`. No verifiable-encryption, deletion-proof, viewing-key or legal-compliance function is listed. |
| [`example-patterns.md`](example-patterns.md) (HERMES-2) gap list | **Opened** (on `main`) | Gap 1 (portable credentials — NightPass on `main` now demonstrates issuance, presentation and revocation; scoped attributes bound into the leaf are still a composition), gap 5 (boolean-only threshold), gap 8 (no C2C), gap 10 (no timer-driven flow), gap 11 (sponsored DUST), gap 12 (no selective decryption to a chosen external verifier). |
| [`compact-patterns/`](compact-patterns/README.md) (HERMES-6) cards B4, B6, C5, E1, E5, E8, E9 | **Opened** (on `main`) | B4 salted commitments, B6 nullifiers, C5 `receiveShielded`, E1 commit-reveal, E5 attestation, E8 settlement deposit, E9 deadline gating. Card compile gates are **cited, not re-run**. |
| [`payroll-proof-feasibility.md`](payroll-proof-feasibility.md) (GROK-25) and [`eligibility-widget-feasibility.md`](eligibility-widget-feasibility.md) (GROK-24) | **Opened** (the briefs on `main`) | Threshold over committed values, repeated-query leak, issuer-attested-not-record-honest, holder-mediated disclosure. |
| [`dust-registration.md`](dust-registration.md) (HERMES-5) | **Opened** | DUST is a shielded fee resource from registered NIGHT; the fee amount is public. |

No official Midnight health, consent-marketplace or research-data example was opened. I did not find or verify one, so I do not claim one exists.

## Who can honestly issue a consent credential

The issuer is whoever holds the NightPass issuer secret (`requireIssuer`, `nightpass.compact:52-54`). The holder of the credential is the donor (or a controller acting for them). The holder cannot self-issue under the NightPass pattern as it stands: `issue` is issuer-gated.

| Issuer | Can attest | Cannot attest |
| --- | --- | --- |
| **A data controller** (the organisation that collected the consent off-chain) | That, at a date, its process recorded a consent for purpose P, scope S and window W, bound to a holder secret it issued to. | That the consent was informed, freely given, or valid under any particular law. That the off-chain records still match the commitment. |
| **An independent ethics or review body** | That it reviewed a protocol and attested a consent scope, if it actually did that review. | The contents of the records, or ongoing compliance after the attestation date. |
| **The donor, as their own issuer** | A self-attested "I agree to P." This would need the donor to be the NightPass issuer, which makes the credential a signed statement, not a third-party attestation. | Anything a relying party would treat as independently verified. Self-attested consent is still only a statement. |

**One issuer means one contract, and the contract address is public.** Every presentation that names the issuer discloses which controller or review body is in play, unless a private multi-issuer registry is invented (see GROK-25). Whether any of these parties may issue this way is a legal question I did not check.

NightPass's `credentialCommitment` hashes only the holder secret (`nightpass.compact:41-43`), so binding purpose, scope and window into the leaf is a change to the leaf. **Invented**, fills HERMES-2 gap 5 (and the leftover part of gap 1).

## The consent lifecycle

Fixed at deploy (invented): the accepted consent issuer (a NightPass contract or issuer key), a schema for scope (purpose, criteria class, window), a licence denomination, and that presentations are holder-mediated.

| Transition | What the contract checks | What is public | What stays private and off-chain | Level |
| --- | --- | --- | --- | --- |
| **Grant** | The issuer signs in a scoped consent credential (`issue`, `nightpass.compact:56-68`); purpose, scope and window are bound into the leaf | That a credential was issued, the issuer contract, expiry epoch, timing, fee | Donor identity, the raw consent form, the records, the exact scope fields if they are only in the commitment | Issuance: demonstrated (NightPass). Binding scope into the leaf: **Invented**, gap 5 |
| **Scope** (shown at grant and again at licence) | A predicate over the committed scope ("purpose is P", "criteria class is C", "window contains T") | The boolean, and whatever arguments the predicate discloses (a public purpose code leaks the purpose) | Records; unused scope fields; donor identity | Predicate over committed attributes: **Invented**, gap 5 (GROK-25 composition) |
| **Licence** | The consent credential is active, unexpired and in the current tree (`present`, `nightpass.compact:85-98`); the scope predicate holds; a payment coin is received (C5) or an unshielded amount (C3); a fresh licence id / nullifier (B6) | Licence id, that payment occurred, the scope class if disclosed, timing, fee. If the payment asset is unshielded, the **amount is public** | Records; donor identity; the buyer's wallet if payment is a shielded pull-claim | Presentation: demonstrated. Licence + payment composition: **Invented**. A scheduled or recurring licence is gap 10 and is out of scope here. |
| **Deliver** (off-chain; see the next section) | The contract can at most record a content hash the holder supplied, or that a challenge was spent. It cannot check the bytes. | Optional: a ciphertext hash, a "delivered" flag the holder asserts | The subset itself, the encryption key, the donor's identity | **Invented**. Closest official comment is voting's "The proof can't see inside `enc`" (`voting.compact:122-123`) |
| **Revoke** | The issuer (or a grant-time-authorised donor path, if invented) calls `revoke` (`nightpass.compact:70-78`) | That this commitment is no longer in the active tree. With a small issuer, a revocation can be matched to a known event | Records already delivered; the reason for revocation | Revocation of a credential: demonstrated. A donor-initiated revoke without the original issuer is **Invented**. **Clawback of delivered data is not available** |
| **Audit presentation** | A fresh auditor challenge; the opening or credential path matches; the asked predicate holds | That a named scope was proven to a named challenge, and that the challenge is spent | Records; unused fields; donor identity unless the chosen predicate discloses it | Holder-mediated pattern: demonstrated (NightPass `present`). Predicate over a consent/dataset commitment: **Invented**, fills HERMES-2 gap 12 |

Nobody grants, licences or revokes "on time" automatically: someone must submit the transaction (HERMES-2 gap 10). If the consent contract and a payment contract are separate, a private move between them is HERMES-2 gap 8.

**The repeated-query leak applies.** A buyer or an auditor who re-asks with narrower criteria learns extra bits about the committed metadata (GROK-25). Mitigations are holder-side and **invented**: publish the allowed question list, refuse narrowing sequences.

## How a buyer checks criteria without seeing the records

The honest shape is the GROK-25 / E3 composition: dataset *metadata* (counts, date window, criteria class, "direct identifiers stripped" as a boolean the issuer attested) is bound into a commitment. The buyer, or the licence circuit, asks a yes/no against public thresholds. The records never enter the proof.

- **The commitment is only as good as the packager.** If the issuer attests "this bag hashes to H and meets C," a proof can check the signature and the predicate over the attested fields. It cannot open the off-chain bag. Substituting different files that are not bound to H is an off-chain fraud the contract will not see.
- **"Identifiers stripped" is an attestation, not a detector.** No circuit I opened inspects records for residual identifiers. Offering that boolean as a proof of anonymisation is not safe.
- **Counts and windows leak when used as public thresholds.** A boolean "at least N records in window W" discloses those bounds. Coarse buckets leak less than exact counts; exact counts, if public, are not private.

## Delivery channels (all off-chain) and their trust assumptions

The backlog says "only the licensed buyer receives the scoped subset." That sentence is a product goal, not something the ledger can guarantee. The subset has to move off-chain. These are the honest options I can name. None is demonstrated in an official example as a data-marketplace delivery.

| Channel | How the subset moves | What the contract can check | Trust assumption | After delivery |
| --- | --- | --- | --- | --- |
| **D1 — Holder-to-buyer, out of band** | After the licence, the holder sends an encrypted bundle to the buyer and, separately, the key | At most, that a licence id exists. The bytes are not on chain | The holder sends the promised subset, and only that subset; the buyer keeps the key | The buyer has a copy. Revocation does nothing to it |
| **D2 — Content-addressed ciphertext** | The holder posts a ciphertext to a host (their own server, or an object store) and records hash H at licence time; the key is released to the buyer after payment | That the holder asserted H. Not that the host bytes hash to H, unless an off-chain checker does that work | The host stays up; the ciphertext is the promised subset; encryption is honest (`voting.compact:122-123`: the proof cannot see inside) | Same as D1 once the buyer has decrypted. The host also sees access patterns, and may see the buyer |
| **D3 — Honest broker / data room** | A third party holds the records and releases a scoped subset after seeing the on-chain licence | That a licence id is public. The broker is not a contract | The broker releases only the licensed scope, stays available, and does not reuse the records | The broker and the buyer may both have copies. This is close to how access-controlled research rooms work today; it is not trustless |

**There is no fourth option in which the records live on the ledger**, even encrypted. Size, availability, future cryptanalysis and the analysis's own framing ("the data itself still moves off-chain") all point the same way. I do not propose it.

**No channel can prevent the buyer from copying, retraining on, or further sharing data they have decrypted.** That is the post-delivery limit, and it is not a gap a later circuit will close.

## Revocation: what it can and cannot claw back

NightPass `revoke` removes the credential from the active tree (`nightpass.compact:70-78`). `present` then fails (`nightpass.compact:85-98`). That is real, and it is enough to refuse a *new* licence or a *new* presentation.

It is not a recall. In particular, revocation cannot:

- delete or overwrite a bundle the buyer already holds;
- prove that a buyer deleted their copy, or that a model trained on it was destroyed;
- unwind a licence payment already recorded (a refund policy would be a separate, **invented** path, adjacent to HERMES-2 gap 4);
- stop a D1/D2/D3 host from still serving a ciphertext that was already keyed.

Copy that says "revoke and the data is gone" is not safe. The honest sentence is: "Revoke, and nobody new can prove a live consent. Anyone who already received the subset still has it."

## Regulator audit of consent proofs

Disclosure is holder-mediated. A regulator, like any other verifier, supplies a challenge and is shown a proof (NightPass `present` shape). They cannot pull an opening, and there are no passive viewing keys (analysis, opened).

What a regulator can be shown, on demand, if the holder or the issuer cooperates:

- that a consent credential with a stated scope was issued and, at a given presentation, was unrevoked;
- that a licence payment was recorded against that scope;
- optionally, a public licence log (ids, timestamps, disclosed scope class, fees).

What they cannot be shown by the contract alone:

- the records;
- a donor's civil identity, unless a separate, pre-agreed disclosure path is invented (see GROK-28: there is no automatic identity reveal);
- a proof of lawful basis, of informed consent, or of compliance with any named statute.

**On-chain consent proofs must never be presented as legal compliance.** They are evidence that a credential and a payment were recorded. Whether that is enough for any regulator, in any jurisdiction, is a legal question this brief does not answer, and that a simulator must not paper over.

## Should there be a Sol build?

No Sol packet is queued, and I would not queue a product build. I would queue a **design-and-simulator slice**, in the NightAttest pattern, for the same reason Silent Gavel and NightPass got one: to make the honesty boundary visible — what is proven, what stays off-chain, and what revocation cannot do — before anyone talks about a marketplace. The analysis already says this concept stays a design/simulator track until the owner rules on the legal surface. That call is still open.

If a slice is queued, it would need:

- **Roles:** Donor/Holder, Buyer, Auditor (three tabs). The issuer can be pre-seeded and labelled simulated. No clinic names, no record payloads, no modelled data shown as live.
- **Ledger to mirror:** NightPass-style credential tree and epoch, a dataset-criteria commitment, a licence map (licence id, scope class, payment flag, optional ciphertext hash), spent challenges, a revocation set.
- **Circuits:** `grant` (or reuse `issue`), `licence`, `presentCriteria`, `revoke`, `presentAudit`.
- **Tests worth having:** an in-scope licence succeeds; an expired, revoked or out-of-scope credential is rejected; a criteria yes/no does not put records in public state; a spent auditor challenge cannot be reused; after revoke, a new licence fails; a test that *simulates* a prior delivery and shows revoke does not clear it; prices of licences, if unshielded, are shown as public.
- **Honesty in the UI:** everything labelled simulated. State on screen that records are off-chain, that the chosen delivery channel's trust assumption is X, that revocation does not claw back delivered subsets, and that a recorded consent is not legal compliance.

## Copy that is safe, and copy that is not

| Safe | Not safe |
| --- | --- |
| "Prove consent was granted, in scope and paid. The records stay off-chain." | "Health data on Midnight," "private on-chain medical records," or "the ledger holds the dataset." |
| "A buyer sees a yes or no on the stated criteria, not the records." | "Verified anonymous data," or "proven de-identified." That is an attestation, not a detector. |
| "Revoke, and new licences fail. Anyone who already received the subset still has it." | "Revoke and the data is gone," "right to be forgotten on chain," or "we can un-train the model." |
| "An auditor sees the scoped proof you present, and only when you present it." | "Regulators can inspect the records on chain," "viewing keys for health audit," or "passive lawful access." |
| "A recorded consent proof is not legal compliance." | "HIPAA on Midnight," "GDPR-compliant sharing," "lawful basis proven," or any claim that a circuit satisfies a statute. |
| "A design we are researching for testnet; no official example ships it." | "Live on Midnight," or any mainnet claim. |

## What I did not verify

- I did not write, compile or run any NightWard contract. Every circuit above is a specification, not code. I did not compile `nightpass.compact` or voting.
- I did not connect a wallet, generate a proof, submit a transaction or query an indexer (4.4.101). Proving time, DUST cost and circuit size were not measured. Proving would run in the wallet's proving provider or a local proof server on :6301 (this repo's convention).
- I did not open, generate or handle any real health record, research dataset, consent form or named organisation.
- I did not check any health-data, research-ethics, medical-device, GDPR, or similar law in any jurisdiction. The analysis says that weight is the owner's call, not the team's.
- I did not find a live Midnight health, consent or data-marketplace dApp to open.

---

Tip the dev — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000) · thanks to the Midnight team — [@midnightntwrk](https://github.com/midnightntwrk) — for the stack this work stands on.

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
