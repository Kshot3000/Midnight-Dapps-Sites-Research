# Eligibility-Without-KYC widget feasibility: what "prove one fact, reveal nothing else" takes on Midnight today

**Task:** GROK-24 (backlog idea #5, Eligibility-Without-KYC). **Checked:** 2026-11-29. **Network:** no chain interaction. This is a source-reading brief. Nothing here was deployed, signed, proven or funded. Where a network is named, Preview and Preprod are **testnets**.

**Stack this brief assumes (repo pin sheet, [`stack-versions.md`](stack-versions.md)):** Compact toolchain 0.36.1 (language 0.28.0), Midnight.js 5.0.1, Wallet SDK 2.0.1, DApp Connector API 4.1.0, proof server 9.0.2, indexer 4.4.101, ledger 9.

## The short answer

Half of the widget exists in this repo today. NightPass's `present` circuit (on `main`) already proves one boolean to one verifier: "a valid, unrevoked, unexpired credential from this issuer answered your fresh challenge." It reveals no holder key, no credential commitment and no Merkle path. If a site only needs "this issuer vouches for you" (for example, an issuer that only issues to adults), that is the whole proof.

The other half is **invented**. A widget that asks "is the attested age ≥ 21?" needs the attribute bound into the credential and compared in-circuit, and HERMES-2's gap list, item 5 (opened on `main`) says no example does that: "no example does a pure 'value ≥ threshold ⇒ true, nothing else' disclosure." The cross-site embed protocol (how a host page hands a challenge to the holder and reads the answer back) is also not in any official example or doc I opened. It is invented too.

| What you can honestly promise | What you cannot promise |
| --- | --- |
| The host site learns one boolean: its own challenge was answered by a holder of a valid, unrevoked, unexpired credential. | That the person at the keyboard is the holder. A credential holder can answer a challenge for someone else. Proofs are not liveness or personhood checks. |
| The holder's credential secret, attribute value and Merkle path stay on the holder's device; the contract never stores them. | That the attested fact is true in the world. The proof shows the issuer attested it, not that the issuer checked honestly. |
| A challenge can be used once; a replayed or zero challenge is rejected by the contract. | That presentations are invisible. Each one is a public transaction: the challenge, the contract (so the issuer and the fact), the timing and the fee are on the ledger. |
| Disclosure is holder-mediated: the widget asks, the holder consents in their wallet and proves. | Passive viewing keys or a silent background check. There is no passive viewing key and no silent background check in this design, and the host cannot look a visitor up without the visitor proving. That is a platform limit, and copy that promises more is ahead of the platform. |

**The true claim is "the site learns the boolean only, and only when the holder chooses to prove it."** It is not "anonymous KYC," and it is not "the site verified your age." The issuer did the checking, off-chain, once.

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
| `apps/nightpass/contract/nightpass.compact` and `apps/nightpass/README.md` (CLAUDE-NP-1 / CLAUDE-NP-2, on `main` at `f2e1d82`) | **Opened**. The compile gate (compactc 0.36.1) and simulator test counts are **cited, not re-run**. | `issue` (`nightpass.compact:56-68`), `credentialLeaf` (`nightpass.compact:47-50`), `revoke` (`nightpass.compact:70-78`), `advanceEpoch` (`nightpass.compact:80-83`), `present` (`nightpass.compact:85-98`). |
| `apps/nightattest/contract/nightattest.compact` (on `main`) | **Opened** | The original credential core: `present(challenge)` (`nightattest.compact:60-71`), no expiry. NightAttest's live Preview (testnet) run (PR #117) is **cited, not re-run**. |
| npm package `@midnight-ntwrk/dapp-connector-api@4.1.0` (`dist/api.d.ts`, `README.md`) | **Opened** (downloaded and read 2026-11-29) | `connect(networkId)` (`api.d.ts:37`), `balanceUnsealedTransaction` (`api.d.ts:109`), `signData` (`api.d.ts:161`), `submitTransaction` (`api.d.ts:167`), `getProvingProvider` (`api.d.ts:175`), `getConfiguration` (`api.d.ts:181`), `hintUsage` (`api.d.ts:197`), `keyType: 'unshielded'` (`api.d.ts:289`). |
| [DApp connector API reference](https://docs.midnight.network/api-reference/dapp-connector) | **Opened** (fetched 2026-11-29) | Its header still reads v4.0.1 while npm and the support matrix list 4.1.0, as HERMES-1 already recorded. The method list matches the 4.1.0 typings for everything this brief uses. |
| [`example-patterns.md`](example-patterns.md) (HERMES-2) | **Opened** (on `main`) | Gap 1 (portable reusable credentials, since filled in this repo by NightAttest/NightPass), gap 5 (boolean-only threshold disclosure), gap 12 (selective decryption to a chosen verifier), and the zk-loan attestation pattern. |
| [`brief-2026-11-28-analysis.md`](brief-2026-11-28-analysis.md) (CLAUDE-BRIEF-1) §2 | **Opened** | NightPass architecture; holder-mediated disclosure, no passive viewing key. |
| [`dust-registration.md`](dust-registration.md) (HERMES-5) | **Opened** | DUST is a shielded fee resource; the fee amount is public. |
| Open draft PRs #147 (CLAUDE-ELIG-1, contract core) and #149 (CLAUDE-ELIG-2, UI) by Muse | **Opened** read-only (head `400e530` for #147) | Not merged and not a source of truth. Read only to keep this brief consistent with the build in progress. Their tests were not run by me. |
| midnight-examples `zk-loan` contract | **Not opened** this session | Cited only through HERMES-2's catalogue entry (in-circuit Schnorr attestation; discloses the tier and the provider). |

No live Midnight eligibility widget, age-proof dApp or third-party embed was opened. I did not find or verify one, so I do not claim one exists.

## What the NightAttest/NightPass pattern actually gives you

### 1. One issuer, one opaque commitment per holder

The issuer proves its role with a secret whose hash is sealed at deploy (`requireIssuer`). `issue(commitment, expiresAtEpoch)` puts `credentialLeaf(commitment, expiry)` into a depth-10 Merkle tree and records the commitment in a public map (`nightpass.compact:56-68`). The commitment is a hash of the holder's secret, so the ledger learns that *a* credential was issued, not to whom. The issuer, who handled issuance off-chain, does know which commitment it gave to which person.

### 2. A presentation is a boolean, bound to one challenge

`present(challenge, expiresAtEpoch)` (`nightpass.compact:85-98`) checks, in order: the challenge is nonzero and unused; the epoch has not passed the expiry; the holder's secret hashes to a commitment whose expiry-bound leaf sits on a Merkle path; that path's root is the **current** root of the active tree (so a revoked credential's saved path fails). Then it inserts the challenge into `acceptedChallenges`.

What reaches the ledger: the challenge, the boolean results of the `disclose`d checks, and the current root. What does not: the holder secret, the commitment, the leaf, the path. Nothing in `present` names the holder, so two presentations by the same holder are not linked by anything the contract writes. That is from reading the circuit; I did not inspect a real transaction.

### 3. Expiry and revocation

Expiry is bound into the leaf, so a holder cannot claim a later expiry than the issuer granted (`nightpass.compact:47-50`). The clock is an issuer-advanced `Counter` (`advanceEpoch`, `nightpass.compact:80-83`), an honest stand-in for wall-clock time that the NightPass README says plainly is not the chain's block time. Revocation zeroes the leaf (`nightpass.compact:70-78`).

### 4. What the pattern does not give you

- **No attribute.** `present` proves membership, not a value. "Over 18" works only if the issuer's policy *is* the fact (one contract per fact, or per issuer).
- **No verifier binding.** Any party can choose any nonzero challenge. Nothing ties a challenge to the site that asked for it.
- **No holder-to-visitor binding.** The circuit proves knowledge of a credential secret, not who is browsing.

## The embed flow (host site → challenge → holder proof → boolean back)

Steps marked **Invented** are the cross-site protocol; no official source I opened defines one.

1. **Host makes a challenge.** 32 random bytes from a CSPRNG, nonzero, stored server-side against the visitor's session with a short time-to-live. **Invented:** the contract has no time limit on a challenge, so the TTL lives on the host only. Deriving the nonce as a hash of the host's origin, the session and randomness keeps two sites from colliding; the contract cannot check this either.
2. **Host hands the challenge to the holder.** A top-level redirect or popup to the holder's widget page, with the challenge, the contract address, the network id and (for a threshold variant) the threshold. **Invented:** the message format. A third-party iframe is possible but may lose access to the holder's stored credential under browser storage partitioning; I did not test it.
3. **Holder connects a wallet.** `connect(networkId)` (`api.d.ts:37`); the docs say the promise may wait on a wallet authorisation dialog. `hintUsage` (`api.d.ts:197`) lets the widget declare the methods it will use so the wallet can ask permission up front. The widget should read `getConfiguration` (`api.d.ts:181`) and use the wallet's own indexer and prover URIs; the docs call that a privacy matter.
4. **Holder proves locally.** The widget runs `present` with the credential secret and Merkle path as witnesses from the holder's own storage (the path is rebuilt from the public tree via the indexer). Proving goes through the wallet's `getProvingProvider` (`api.d.ts:175`) or a local proof server on :6301 (this repo's local convention).
5. **Holder pays and submits.** `balanceUnsealedTransaction` (`api.d.ts:109`) adds the DUST fee from the holder's wallet; `submitTransaction` (`api.d.ts:167`) sends it. The holder sees and approves this in their wallet. That approval is the consent step.
6. **Host reads the boolean.** The host queries an indexer (4.4.101, its own or a provider's) for the contract's public state and checks `acceptedChallenges` contains its challenge before the TTL ran out. Yes = eligible. The host needs no wallet, no proof server and no secret.

**The host trusts the chain, not the proof bytes.** The host does not verify a ZK proof itself; validators did when the transaction was accepted. A host that reads a third-party indexer also trusts that indexer's answer. Running its own indexer and node removes that trust, at a cost.

**What the DApp Connector does not give, and should not be asked for:** there is no method that hands a dApp a viewing key, the wallet's private state or a background feed. `signData` signs with an **unshielded** key only (`api.d.ts:161`, `api.d.ts:289`); using it in the widget would attach a stable public key to the presentation and undo the privacy. Do not use it here. The credential secret is the widget's private state, not something Lace holds today. A holder who switches browsers needs a backup or a re-issue, which is **invented** and unsolved.

## Freshness and replay rules

| Rule | Where it is enforced | Level |
| --- | --- | --- |
| A challenge can be accepted once | `acceptedChallenges` set (`nightpass.compact:88`, `:97`) | From the contract, on `main` |
| Zero challenge rejected | `nightpass.compact:87` | From the contract, on `main` |
| Expired credential rejected | `nightpass.compact:89` (epoch counter) | From the contract, on `main`; the clock is issuer-advanced |
| Revoked credential rejected | current-root check, `nightpass.compact:96` | From the contract, on `main` |
| Challenge expires after N minutes | host server only | **Invented** (off-chain) |
| Challenge belongs to this host | host-side nonce derivation only | **Invented** (off-chain; the contract cannot check it) |
| The answer came from this visitor | nowhere | **Not achievable** with this pattern. A holder can answer for someone else (lending or a relay); a griefer with a credential can answer a challenge it sees first. Say so. |

The `acceptedChallenges` set grows with every presentation and is never pruned. I did not measure what that costs.

## Which facts are provable as booleans over a committed credential

| Fact | How | Level |
| --- | --- | --- |
| "Holds a valid, unrevoked, unexpired credential from issuer X" | NightPass `present`, as is | From the contract, on `main` |
| "Issuer X's policy fact" (over 18, resident of Y, licence held) | One contract per fact or per issuer; the contract address *is* the fact, and it is public | From the contract, on `main`; the issuer's policy is off-chain |
| "Attested attribute ≥ threshold" (age ≥ 21, licence class ≥ 2) | Bind the attribute into the commitment; compare in-circuit; disclose only the comparison | **Invented**, fills HERMES-2 gap 5. Draft PR #147 sketches it; not merged |
| "Attribute in a set" (residency in one of several regions) | Equality per region, or Merkle membership of the attribute | **Invented**, gap 5 |
| Combined facts (over 18 *and* resident) | Several attributes in one commitment, one circuit | **Invented**, gap 5 |
| That the attribute is true in the world | Not provable. The proof is only as good as the issuer's check | Platform limit |
| That the visitor is the holder, or is a unique human | Not provable with this pattern | Platform limit |
| Anything the issuer did not attest | Not provable | Platform limit |

**A threshold leak to watch:** in a threshold variant the threshold is public (draft PR #147 discloses it as the site's policy). A host that asks "≥ 18?", then "≥ 19?", then "≥ 20?" learns the attribute one step at a time, because a missing answer reads as "no." The widget must show the threshold and refuse narrowing sequences, and the copy must say "each proof reveals one yes/no to one site." HERMES-2 also notes zk-loan discloses the tier *and* the provider; the boolean-only variant must disclose neither beyond what the contract address already reveals.

## What a simulator slice would need (NightAttest pattern)

- **Roles:** Issuer, Holder, Host site (verifier), as three tabs, the same layout as NightAttest and NightPass.
- **Ledger to mirror:** issuer digest, issued count, epoch, credential map, active tree, accepted challenges. A threshold variant adds nothing public beyond the disclosed threshold.
- **Circuits to mirror:** `issue`, `revoke`, `advanceEpoch`, and `present` or a `presentEligibility(challenge, threshold, expiry)` variant with the attribute as a witness.
- **Host-side pieces to simulate, labelled as off-chain:** challenge generation with a TTL, the indexer read that turns `acceptedChallenges` membership into yes/no, and a narrowing guard.
- **Tests worth writing first:** a fresh challenge is accepted once; a reused or zero challenge is rejected; an expired or revoked credential is rejected; an attribute below the threshold is rejected; a self-raised attribute fails the commitment check; the holder secret, attribute, commitment and path never appear in public state (`assertNotInPublicState` style); a host TTL expiry turns an on-chain acceptance into "no".
- **Honesty in the UI:** show what the host learns (one boolean, the contract, the timing) and what it cannot know (who the holder is, whether the holder is the visitor). Label everything simulated: no proof bytes, no wallet, no network.
- **Not claimed:** I did not write this contract, compile it, or run Muse's draft (#147, #149). That work is Muse's.

## Copy that is safe, and copy that is not

| Safe | Not safe |
| --- | --- |
| "Prove you qualify. The site learns yes or no, nothing else about you." | "Anonymous KYC" or "KYC-free compliance." The issuer still checks you; the site just doesn't. |
| "You approve every proof in your wallet. Nothing is shared in the background." | "Sites can verify you automatically," or any mention of a viewing key except to say there is none. |
| "Each proof is for one site's one-time challenge." | "Untraceable." The presentation is a public transaction with a timing and a fee. |
| "The proof shows a trusted issuer attested this fact." | "Verified age." The proof is only as good as the issuer's check. |
| "The threshold variant is a design we are building; no official example ships it yet." | "Midnight already supports private age checks for any site." |

## What I did not verify

- I did not compile `nightpass.compact` or `nightattest.compact`, or run their tests. Line numbers are from reading the files on `main` at `f2e1d82`.
- I did not run or compile Muse's draft eligibility contract or UI (PR #147, PR #149), and this brief does not depend on them merging.
- I did not connect a wallet, generate a proof, submit a transaction or query an indexer. I did not check which DApp Connector `apiVersion` Lace 2.5.2 reports.
- I did not test iframe storage partitioning, a cross-origin message protocol, proving time, DUST cost, or the cost of a growing `acceptedChallenges` set.
- I did not open the zk-loan source this session.

---

Tip the dev — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000) · thanks to the Midnight team — [@midnightntwrk](https://github.com/midnightntwrk) — for the stack this work stands on.

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
