# Private Payroll Proof feasibility: proving employment facts on Midnight today

**Task:** GROK-25 (backlog idea #6, Private Payroll Proof). **Checked:** 2026-11-29. **Network:** no chain interaction. This is a source-reading brief. Nothing here was deployed, signed, proven or funded. Where a network is named, Preview and Preprod are **testnets**.

**Stack this brief assumes (repo pin sheet, [`stack-versions.md`](stack-versions.md)):** Compact toolchain 0.36.1 (language 0.28.0), Midnight.js 5.0.1, Wallet SDK 2.0.1, DApp Connector API 4.1.0, proof server 9.0.2, indexer 4.4.101, ledger 9.

## The short answer

The **threshold check itself is not invented.** Compact compares `Uint` values with `>=` inside a circuit (Compact reference, opened), and the official `private-bid` example already asserts `amount >= minimumBid` over a private value, so the network learns only that the comparison held (HERMES-6 card E3, opened). The NightPass credential core on `main` already gives issue → repeated private presentation → expiry → revocation.

What is **invented** is putting those together: a salary or tenure value bound into a reusable credential commitment and compared against a verifier's threshold, with only the yes/no disclosed. HERMES-2's gap list, item 5 (opened on `main`) says no example does a pure "value ≥ threshold ⇒ true, nothing else" disclosure; zk-loan discloses the tier *and* the provider. Muse's open draft PR #148 (CLAUDE-PAY-1) sketches exactly this composition. It is not merged.

**"Without revealing the employer" is the hard part, and the NightPass pattern does not give it.** One issuer means one contract, and the contract address is public. If an employer deploys its own contract, every proof against it says "an employee of this employer." Hiding the employer needs a pooled issuer (a payroll provider) or a multi-issuer registry. The registry is **invented** (see below).

| What you can honestly promise | What you cannot promise |
| --- | --- |
| A verifier learns one yes/no to its own fresh challenge: "a valid, unrevoked, unexpired credential from this issuer meets your threshold." The salary, tenure and holder secret stay on the employee's device. | That the payroll record is true. **A proof shows the issuer attested the fact, not that the underlying payroll record was honest.** |
| Disclosure is holder-mediated: the employee generates each proof for a specific verifier and approves it in their wallet. | A passive employer feed or a viewing key. There is no passive employer feed and no viewing key in this design. A verifier cannot look an employee up. |
| A stale credential stops working when its expiry epoch passes, and a revoked one stops at once. | That presentations are invisible. Each one is a public transaction: the challenge, the contract (so the issuer), the threshold if disclosed, the timing and the fee are on the ledger. |
| The employer cannot tell which of its credential holders presented (the Merkle path is private). | That the threshold reveals nothing. Repeated thresholds narrow the salary down (see "The repeated-query leak"). |

**The true claim is "the verifier learns yes or no to one threshold, from one issuer, only when the employee chooses to prove it."** It is not "anonymous income verification," and it is not "verified salary." The issuer did the attesting, off-chain.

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
| `apps/nightpass/contract/nightpass.compact` (CLAUDE-NP-1 / CLAUDE-NP-2, on `main` at `1cb68be`) | **Opened**. Its compile gate and simulator counts are **cited, not re-run**. | `credentialLeaf` binds expiry into the leaf (`nightpass.compact:47-50`), `issue` (`nightpass.compact:56-68`), `revoke` (`nightpass.compact:70-78`), `advanceEpoch` (`nightpass.compact:80-83`), `present` (`nightpass.compact:85-98`). |
| [`example-patterns.md`](example-patterns.md) (HERMES-2) | **Opened** (on `main`) | Gap 1 (portable credentials, since filled in this repo by NightAttest/NightPass), gap 5 (boolean-only threshold), gap 9 (single-secret authority), gap 10 (recurring/payroll payments), gap 12 (selective decryption to a chosen verifier); zk-loan entry names #6 directly. |
| [`compact-patterns/`](compact-patterns/README.md) (HERMES-6) cards E3, E5, D2, E9, GAP-1 | **Opened** (on `main`) | E3: in-proof property of a private value (`private-bid.compact:82`). E5: attestation registry + in-circuit Schnorr. D2: witness-assisted arithmetic. E9: `blockTimeLt`/`blockTimeGte` deadlines. GAP-1: invented portable-credential core. Card compile gates are **cited, not re-run**. |
| midnight-examples `examples/zk-loan/contract/zk-loan.compact` @ `953f864` (raw file, 342 lines) | **Opened** (fetched 2026-11-29) | Provider registry (`zk-loan.compact:90`), attested witness (`zk-loan.compact:95`), registered-provider check that discloses the provider id (`zk-loan.compact:176`), in-circuit `Schnorr_schnorrVerify<4>` (`zk-loan.compact:190`), tier rules from `zk-loan.compact:192`. |
| [Compact language reference](https://docs.midnight.network/compact/reference/compact-reference) | **Opened** (fetched 2026-11-29) | "Relational comparison expressions": `<`, `>`, `<=`, `>=` on `Field` and `Uint` values. |
| Open draft PR #148 (CLAUDE-PAY-1, contract core + simulator, head `efdab75`) and PR #151 (CLAUDE-PAY-2, UI, head `e9c9ad6`) by Muse | **Opened** read-only | Not merged and not a source of truth. #148's `payroll.compact` read to keep this brief consistent: salary + tenure bound into the commitment (`payroll.compact:65-69`), `presentCompensation` (`payroll.compact:132-140`), `presentTenure` (`payroll.compact:146-154`). Its counts (compile clean, 10/10 app tests, root 185/185) are **cited, not re-run**. I did not open #151's code beyond its file list. |
| [`dust-registration.md`](dust-registration.md) (HERMES-5) | **Opened** | DUST is a shielded fee resource; the fee amount is public. |
| midnight-examples `private-bid` contract | **Not opened** this session | Cited only through HERMES-6 card E3. |

No live Midnight payroll, income-proof or employment-proof dApp was opened. I did not find or verify one, so I do not claim one exists.

## Who can honestly play issuer

The issuer is whoever holds the issuer secret whose hash is sealed at deploy (`requireIssuer`, `nightpass.compact:52-54`). The employee is the holder. The employee cannot self-issue.

| Issuer | Can attest | Cannot attest | Employer hidden? |
| --- | --- | --- | --- |
| **Employer** | Employed now, start date (tenure), contracted salary. It is the source of the record. | That it is honest. An employer can over-attest a salary or keep a fired employee "active" by not revoking. It cannot attest pay from other jobs. | **No.** One contract per employer; the address names the employer to anyone who knows it. Its public `issuedCount` and the timing of `issue` / `revoke` calls also show hiring and leaving events (counts, not names). |
| **Payroll provider** (runs payroll for many employers) | Amounts it actually paid out, pay frequency, that a payee is on an active payroll it runs. | Off-payroll pay (cash, equity, contractor invoices), or anything the employer did not run through it. Whether it may share client data this way is a contract question I did not check. | **Partly.** The proof names the provider, not the employer. The anonymity set is the provider's active payees in that contract (at most 1,024 in the depth-10 tree), so a small provider hides little. |
| **Bank** | Regular inbound deposits ≥ X over a period, labelled as payroll by the payer. | Employment, employer, tenure or gross salary. A deposit is income, not a job. | Yes for the employer, but the bank is named, and the fact is weaker. |
| **Several employers under one registry** | Whatever each employer attests. | — | **Invented.** Needs a registry of issuer keys with the issuer's membership proven privately (Merkle membership of the issuer key, plus an in-circuit signature over the credential as in E5 instead of the issuer inserting a leaf). zk-loan's registry discloses the provider id (`zk-loan.compact:176`), so it does not hide the issuer; a hidden-issuer variant is in no example. It also fills HERMES-2 gap 9 only if registry admission is shared; otherwise one admin key controls who may issue. |

## Threshold proofs over a committed value

### What is demonstrated

- `>=` over private `Uint` witnesses inside a circuit is ordinary Compact (reference, opened). E3's `private-bid` asserts a private amount against a **public constant** set at deploy.
- E5's zk-loan verifies a provider signature over a private profile **in circuit**, then applies tier rules (`zk-loan.compact:190`, `:192`). It discloses the tier and the provider id.

### What must be invented

| Piece | How (as #148 sketches it) | Level |
| --- | --- | --- |
| Bind salary and tenure into the credential commitment | `credentialCommitment(secret, salary, tenure)` hashes both facts with the secret (`payroll.compact:65-69`), so a holder cannot present a higher value than the issuer attested | **Invented**, fills HERMES-2 gap 5 (on top of the NightPass answer to gap 1) |
| Verifier-chosen threshold per presentation | Threshold as a disclosed circuit argument; salary as a witness; `assert(disclose(salary >= minimum))` (`payroll.compact:132-140`) | **Invented**, gap 5. E3 only compares against a deploy-time constant |
| Un-asked fact stays private | Each presentation recomputes the whole commitment from both witnesses, so proving tenure reveals nothing about salary | **Invented**, gap 5 |
| Hide which employer attested | Pooled provider, or a private issuer registry | **Invented** (registry); pooled provider is a deployment choice |
| Bucketed or rounded thresholds | The holder's app accepts only round thresholds (e.g. multiples of 5,000) | **Invented**, off-chain policy only; the contract cannot enforce it |

**On "a no answer":** in #148's design a salary below the threshold makes the assertion fail while proving, so no transaction is sent. The verifier sees silence, which it can read as "no."

### The repeated-query leak

A threshold proof leaks one bit, but bits add up. A verifier, or several verifiers comparing notes, that asks "≥ 50,000?", then "≥ 75,000?", then "≥ 62,500?" binary-searches the salary. About 17 answers pin a value in a 0–100,000 range to within one unit. Because each yes is a public transaction with the threshold disclosed (as in #148), **anyone reading the chain** can collect the thresholds that one issuer's holders satisfied. Presentations are not linked by anything the contract writes, but timing, fee payer and verifier context can link them. Nothing in the contract limits how many thresholds a holder answers. The only mitigations are holder-side and **invented**: show every threshold to the employee, refuse narrowing sequences, and accept only coarse buckets. Copy must say "each proof reveals one yes/no to one verifier, in public."

## Expiry and refresh (CLAUDE-NP-1 pattern)

Payroll facts go stale: salaries change, people leave. NightPass binds the expiry epoch into the leaf (`nightpass.compact:47-50`) and `present` refuses once the ledger epoch passes it (`nightpass.compact:89`). #148 copies this unchanged.

- **The clock is the issuer.** `epoch` is a counter only the issuer advances (`advanceEpoch`, `nightpass.compact:80-83`), not chain time. An issuer that stops advancing it keeps every credential alive. A `blockTimeLt` expiry (E9) would remove that trust, but no credential example uses it; that variant is **invented**.
- **Refresh = re-issue.** A raise or a renewed period means a new commitment and a new `issue` call; the old one is revoked or left to expire. Each refresh is a public issuer transaction, so the refresh rhythm is visible (not who or how much).
- **Short expiry bounds staleness but costs DUST** for the issuer on every cycle. I did not measure it. Recurring scheduled issuance is HERMES-2 gap 10 territory; no example has a timer-driven flow.

## Revocation when employment ends

`revoke` zeroes the credential's leaf and marks it inactive (`nightpass.compact:70-78`); `present` checks the **current** root, so a saved path stops working (`nightpass.compact:96`). Limits, stated plainly:

- **It depends on the issuer acting.** An employer that never revokes leaves a former employee "employed" until expiry. Short expiry is the backstop.
- **It is public.** A `revoke` call shows the issuer ended a credential. With a small issuer, that can be matched to a known departure.
- **Proofs already accepted stay accepted.** Revocation does not undo a challenge recorded earlier.
- The issuer is a single secret (HERMES-2 gap 9): whoever holds it can issue, revoke and advance the clock.

## What the verifier runs

The same as the NightPass flow: generate a fresh nonzero 32-byte challenge, give it and the threshold to the employee, then read the contract's public state from an indexer (4.4.101) and check `acceptedChallenges` holds the challenge. The verifier needs no wallet, no proof server and no secret. The employee proves locally through the wallet's proving provider or a local proof server on :6301 (this repo's convention) and pays the DUST fee. The verifier trusts the chain (validators checked the proof) and, if it reads a third-party indexer, that indexer. Encrypting a salary to one chosen verifier, for a lender that needs the figure, is HERMES-2 gap 12 and out of scope.

## What a simulator slice would need (NightAttest pattern)

PR #148 already is most of this slice, and it is Muse's. This list is what the pattern needs, so a reviewer can check the draft against it.

- **Roles:** Issuer (employer or provider), Employee (holder), Verifier, as three tabs, as in NightAttest/NightPass. #151 builds this UI.
- **Ledger to mirror:** issuer digest, issued count, epoch, credential map, active tree, accepted challenges (#148 adds an accepted count).
- **Circuits:** `issue`, `revoke`, `advanceEpoch`, `presentCompensation`, `presentTenure`.
- **Tests worth having:** a fresh challenge is accepted once; reused or zero challenge rejected; salary or tenure below threshold rejected and consumes nothing; a self-raised salary fails the commitment check; expired and revoked credentials rejected; salary, tenure, secret, commitment and path never appear in public state; proving tenure does not need the salary disclosed.
- **Still missing from the pattern (not in #148 as far as I read):** a narrowing guard in the employee's view, a visible count of thresholds answered, and a label that the contract address names the issuer.
- **Honesty in the UI:** show what the verifier learns (one yes/no, the issuer contract, the threshold, the timing) and what it cannot know (the salary, which employee). Label everything simulated: no proof bytes, no wallet, no network.

## Copy that is safe, and copy that is not

| Safe | Not safe |
| --- | --- |
| "Prove your pay clears a bar. The verifier learns yes or no, not your salary." | "Anonymous income verification," or "your employer stays secret" (true only with a pooled or registry issuer). |
| "You approve every proof. Nothing is shared in the background." | "Lenders can check your employment automatically," or any viewing key except to say there is none. |
| "The proof shows your employer (or payroll provider) attested this." | "Verified salary." A proof shows the issuer attested the fact, not that the record was honest. |
| "Each proof answers one threshold for one verifier, as a public transaction." | "Untraceable," or "reveals nothing." Thresholds add up. |
| "A design we are building on testnet; no official example ships it." | "Live on Midnight," or any mainnet claim. |

## What I did not verify

- I did not compile `nightpass.compact` or #148's `payroll.compact`, or run any tests in them. Line numbers are from reading `main` at `1cb68be` and #148 at `efdab75`.
- I did not run Muse's drafts (PR #148, PR #151) and this brief does not depend on them merging. I did not edit their branches.
- I did not connect a wallet, generate a proof, submit a transaction or query an indexer. Proving time, DUST cost per presentation or per refresh, and circuit size for `>=` on `Uint<64>` were not measured.
- I did not check any payroll provider's or bank's terms on attesting client data, or any legal rule on income verification.
- I did not open the `private-bid` source this session.

---

Tip the dev — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000) · thanks to the Midnight team — [@midnightntwrk](https://github.com/midnightntwrk) — for the stack this work stands on.

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
