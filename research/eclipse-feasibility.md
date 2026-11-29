# Eclipse (private credit) feasibility: proving creditworthiness on Midnight today

**Task:** GROK-28 (backlog idea #12, Eclipse — private credit). **Checked:** 2026-11-29. **Network:** no chain interaction. This is a source-reading brief. Nothing here was deployed, signed, proven or funded. Where a network is named, Preview and Preprod are **testnets**. This is research input for Sol's SOL-ECLIPSE-1 build (`council/feed/SOL_FEED.md`), not a build.

**Stack this brief assumes (repo pin sheet, [`stack-versions.md`](stack-versions.md)):** Compact toolchain 0.36.1 (language 0.28.0), Midnight.js 5.0.1, Wallet SDK 2.0.1, DApp Connector API 4.1.0, proof server 9.0.2, indexer 4.4.101, ledger 9.

## The short answer

**Origination is buildable from demonstrated pieces plus one composition this repo has already sketched.** A borrower proves "a valid, unexpired credit credential from this issuer meets the lender's thresholds" with the NightPass credential core on `main` (CLAUDE-NP-1, merged PR #129) and a threshold check over committed values (the GROK-25 / CLAUDE-PAY-1 composition, **invented** against HERMES-2 gap 5). The official zk-loan example already verifies an attester's signature over a private credit profile inside the proof and applies tier rules (`zk-loan.compact:190`, `:192-207`, opened). It discloses the provider id and the authorized amount.

**Repayment and default are invented.** zk-loan has no disbursement, no repayment and no default: its exported circuits are `requestLoan`, `respondToLoan`, blacklist, provider registry, `rotateAdmin` and `changePin` (opened). An unlinkable repayment ledger, a missed-deadline default flag and the default-disclosure leg are all specified below and marked invented.

**The default-disclosure leg is the hard part, and Midnight does not give it for free.** Disclosure on Midnight today is holder-mediated: there are no passive viewing keys. Nobody — not the lender, not an arbitrator, not the contract — can look a borrower up. "Identity revealed only on default" therefore needs a **pre-committed disclosure mechanism** agreed at origination. Every candidate below rests on a person or institution doing something off-chain: the borrower opening a commitment, or an arbitrator who already holds the opening. **There is no automatic or trustless identity reveal**, and this brief never claims one.

| What you can honestly promise | What you cannot promise |
| --- | --- |
| The lender learns yes/no to its thresholds from one named credit issuer, plus the loan amount. The score, income and identity stay on the borrower's device during normal repayment. | That the credit facts are true. **A proof shows the issuer attested the fact, not that the underlying financial record was honest.** |
| Repayments are recorded against the loan, not against the borrower's identity wallet; observers see the schedule advance. | That repayments are invisible. Each one is a public transaction with its amount, timing and fee on the ledger. |
| A missed deadline flags the loan defaulted, in public, enforced by the contract clock. | That a defaulter is identified automatically. They are not: identity is revealed only through the mechanism agreed at origination, and only if its human party acts. |
| On default, the contract can check that an opening matches the identity commitment fixed at origination. | That the contract can force repayment or seize anything it does not already hold. Undercollateralized means the contract holds less than the loan. |

**The true claim is "borrow on proven creditworthiness without showing who you are, under a disclosure agreement you sign up front."** It is not "anonymous loans," and it is not "trustless credit."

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
| `apps/nightpass/contract/nightpass.compact` (CLAUDE-NP-1 / CLAUDE-NP-2, on `main`, last changed `dcf37e4`) | **Opened**. Its compile gate and simulator counts are **cited, not re-run**. | `credentialLeaf` binds expiry into the leaf (`nightpass.compact:47-50`), `issue` (`nightpass.compact:56-68`), `revoke` (`nightpass.compact:70-78`), `advanceEpoch` (`nightpass.compact:80-83`), `present` (`nightpass.compact:85-98`). |
| [`payroll-proof-feasibility.md`](payroll-proof-feasibility.md) (GROK-25) and open draft PR #148 (CLAUDE-PAY-1, Muse, head `3abb699`) | **Opened** (the brief); #148 checked open and draft via `gh` only | Threshold over committed values, the repeated-query leak, who can honestly issue. #148 is not merged and not a source of truth. |
| [`brief-2026-11-28-analysis.md`](brief-2026-11-28-analysis.md) (Eclipse section) | **Opened** (on `main`) | Eclipse needs a credit attester, liquidation over private collateral and an arbitration protocol for the reveal; cNIGHT→mNIGHT bridge OFF pending governance and VIA live but unshielded (**cited, not re-verified**); lending carries licensing and privacy-law weight that is the owner's call, not the team's. |
| [`example-patterns.md`](example-patterns.md) (HERMES-2) gap list | **Opened** (on `main`) | Gap 5 (boolean-only threshold), gap 7 (no private per-member contribution ledger against a public counter), gap 8 (no cross-contract private transfers), gap 9 (single-secret authority), gap 10 (no recurring / scheduled payments), gap 11 (shielded value with sponsored DUST), gap 12 (no selective decryption to a chosen external verifier). |
| midnight-examples `examples/zk-loan/contract/zk-loan.compact` @ `953f864` (raw file, 342 lines) | **Opened** (fetched 2026-11-29) | `ownPublicKey()` never used for authorization (`zk-loan.compact:29-31`); provider registry (`zk-loan.compact:90`); attested witness (`zk-loan.compact:95`); attestation bound to one identity via `transientHash` (`zk-loan.compact:137`); registered-provider check discloses the provider id (`zk-loan.compact:176`); in-circuit `Schnorr_schnorrVerify<4>` (`zk-loan.compact:190`); tier rules (`zk-loan.compact:192-207`). |
| midnight-examples `examples/voting/contract/voting.compact` @ `953f864` (raw file, 172 lines) | **Opened** (fetched 2026-11-29) | The sealing comment: "The proof can't see inside `enc`; an honest client seals it to exactly these keys." (`voting.compact:119-123`). Ciphertext correctness is not checked in circuit. |
| [Compact standard library exports](https://docs.midnight.network/compact/standard-library/exports.md) | **Opened** (fetched 2026-11-29) | `persistentCommit`, `jubjubSchnorrVerify`, `ecMul`, `receiveShielded`, `sendShielded` ("does not currently create coin ciphertexts"), `blockTimeLt` / `blockTimeGte`. No verifiable-encryption or threshold-decryption function is listed. |
| [Compact language reference](https://docs.midnight.network/compact/reference/compact-reference) | **Opened** (fetched 2026-11-29, `.md` rendering) | "Relational comparison expressions": `<`, `>`, `<=`, `>=`. |
| [`compact-patterns/`](compact-patterns/README.md) (HERMES-6) cards B4, B6, C3, C5, C7, C9, D7, E1, E3, E5, E8, E9, GAP-1, GAP-4 | **Opened** (on `main`) | B4 salted commitments, B6 nullifiers, C3 native NIGHT moves unshielded, C5 `receiveShielded`, C7 `insertCoin` pot, C9 merge-order payouts, D7 X25519 sealing to admin keys, E1 commit-reveal, E3 in-proof property, E5 attestation, E8 settlement deposit, E9 deadline gating, GAP-1 portable credential, GAP-4 timelocked escrow (invented). Card compile gates are **cited, not re-run**. |
| [`dust-registration.md`](dust-registration.md) (HERMES-5) | **Opened** | DUST is a shielded fee resource from registered NIGHT; the fee amount is public. |
| midnight-examples `private-bid`, `silent-auction` contracts | **Not opened** this session | Cited only through HERMES-6 cards E3 and E8. |

No live Midnight lending, credit or loan dApp was opened. I did not find or verify one, so I do not claim one exists. zk-loan is an example credit scorer, not a lending protocol.

## Who can honestly play credit attester

The attester is the NightPass issuer: whoever holds the issuer secret sealed at deploy (`requireIssuer`, `nightpass.compact:52-54`). The borrower is the holder and cannot self-attest.

| Attester | Can attest | Cannot attest |
| --- | --- | --- |
| **Credit bureau** | A score band at a date, from its own file. | Current income, other debts it was not told about, or ability to repay. Whether it may issue this way is a data-sharing question I did not check. |
| **Bank** | Balances and regular inbound deposits over a period, at that bank. | Debts and accounts elsewhere. A balance is a snapshot, not a commitment to keep it. |
| **Employer or payroll provider** | Pay and tenure (GROK-25). | Spending, other debts, or anything after the credential's expiry. |
| **Prior Eclipse loans** (on-chain repayment history) | That some loan under this credential was repaid. | **Invented** reputation. A repaid-loans credential re-issued by a lender is a NightPass credential with the lender as issuer; nothing like it is in any example. |
| **The contract itself** (collateral held in custody) | That it holds collateral of a given colour and amount. | Its value: no example HERMES-2 catalogues reads a price feed. A fully collateralized loan is not undercollateralized credit. Liquidation over private collateral is **invented** and out of scope here. |

**One issuer means one contract, and the contract address is public.** Every origination names the issuer (zk-loan discloses the provider id too, `zk-loan.compact:176`). Hiding the issuer needs a private multi-issuer registry, **invented** (see GROK-25).

## The loan state machine

Fixed at deploy (invented): the lender's key digest, the accepted credit issuer's NightPass contract or issuer key, threshold set, principal, installment amount and count, installment period, the disclosure mechanism (below) and, if used, an arbitrator key digest.

| Transition | What the contract checks | What is public | What stays private | Level |
| --- | --- | --- | --- | --- |
| **Originate** | A credit credential is active, unexpired and in the current tree (`nightpass.compact:85-98` pattern); its committed attributes meet the thresholds (`>=`, reference opened); a fresh loan key `hash("eclipse:loan", loanSecret)`; the identity commitment for the disclosure leg | Loan id, loan key, terms class, thresholds, the identity commitment, issuer contract, timing, fee | Score, income, which credential (Merkle path), the borrower's identity and wallet | Threshold over committed values: **Invented**, fills HERMES-2 gap 5. Credential membership: demonstrated (NightPass on `main`) |
| **Disburse** | The lender's coin received into custody (C5); the borrower claims it to their own key, pull-style, because `sendShielded` does not announce coins to another user (exports page) | That principal moved, its amount | Which wallet received it, if the claim coin is unlinkable (C9) | **Invented** composition |
| **Repay** (installment k before deadline k) | Knowledge of `loanSecret`; a fresh nullifier `hash("eclipse:repay", loanId, k, loanSecret)` (B6); a shielded coin of the installment amount received (C5); `blockTimeLt(deadline_k)` (E9) | Installment count, amount, timing, fee | Which wallet paid; nothing ties the paying coin to the identity wallet | **Invented**, fills HERMES-2 gaps 7 and 10 |
| **Default** (after deadline k with installment k unpaid) | `blockTimeGte(deadline_k)` and installment k unrecorded; anyone may call | The default flag | Identity, until the disclosure mechanism runs | Deadline check demonstrated (E9); default path **Invented** (closest is GAP-4, itself invented) |
| **Disclose** (only after default) | The opening matches the identity commitment (re-derived as in E1) | That a valid opening was submitted, and to whom it is useful | Depends on mechanism; see below | **Invented**, fills HERMES-2 gaps 9 and 12 |
| **Close** | Final installment recorded | Loan closed | Identity is never opened | Demonstrated pieces |

Nobody is marked in default "on time" automatically: someone must submit the default transaction after the deadline (HERMES-2 gap 10: no timer-driven flow).

## Threshold proofs over committed financial values

As GROK-25 found, `>=` over private `Uint` witnesses is ordinary Compact, and E3's `private-bid` asserts a private value against a public constant. What Eclipse needs is the GROK-25 composition: score, income and collateral figures bound into the credential commitment so the borrower cannot present higher values than the attester signed, with the lender's thresholds as disclosed circuit arguments. NightPass's `credentialCommitment` hashes only the holder secret (`nightpass.compact:41-43`), so binding attributes is a change to the leaf. **Invented**, fills HERMES-2 gap 5.

- **zk-loan's tiers leak the tier.** It returns an authorized amount per tier (`zk-loan.compact:192-207`), so the amount reveals the band. A boolean-only check against the lender's threshold leaks one bit per attribute.
- **The repeated-query leak applies.** A borrower who applies to several lenders, or one lender that re-asks with different thresholds, gives up bits that add up (GROK-25, "The repeated-query leak"). Mitigations are holder-side and **invented**: show every threshold, refuse narrowing sequences, accept only coarse buckets.
- **The loan amount is public.** Principal and installments are on the ledger; only the figures behind the yes/no stay private.

## Repayment without linking to the identity wallet (invented, HERMES-2 gaps 7 and 10)

- **Separate the loan secret from the identity secret.** The loan key is derived from a fresh `loanSecret`, not from the credential secret, so repayments link to the loan, never to the credential or the identity wallet. All repayments of one loan are linked to each other by the loan id, by design.
- **Pay from any shielded wallet.** The installment is a shielded coin received with `receiveShielded` (C5). Native NIGHT moves through `receiveUnshielded` / `sendUnshielded` (C3), so a NIGHT-denominated loan shows the paying address. A private loan needs a shielded token; I did not verify any shielded stable-value token on Midnight, and the official cNIGHT→mNIGHT bridge is OFF pending governance (analysis, cited not re-verified).
- **Custody leaks if done naively.** Holding repayments for the lender to withdraw later needs `insertCoin` (C7), which puts the coin nonce in public state; clients must use fresh random nonces (C6). Client discipline; the contract cannot check it.
- **Fees link.** Every repayment costs DUST from the payer's registered NIGHT. The fee amount is public; the DUST output is shielded (HERMES-5). I did not verify what links successive DUST spends. A sponsor paying DUST for a shielded-value transaction is HERMES-2 gap 11: not demonstrated, and a sponsor sees every transaction it pays for.
- **Lender withdrawal** goes to the lender's own key, pull-style (C9 merge order keeps the payout coin unlinkable). A lender in a different contract is HERMES-2 gap 8: cross-contract private transfers are not available.

## The default-disclosure leg: candidate mechanisms (all invented)

The honesty boundary decides this section. Disclosure on Midnight today is holder-mediated, and there are no passive viewing keys. The contract can only check an opening someone submits; it cannot produce one. Each candidate fixes, at origination, an identity commitment `idCommit = persistentCommit(identityRecord, r)` in the loan record (B4 salted commitment; `persistentCommit` on the exports page). The identity record itself is attested by a KYC-capable issuer, so a borrower cannot commit to a fake identity: the commitment is bound into the credential the issuer signed. **Invented**: no example binds an identity commitment into a credential.

| Mechanism | How the reveal happens | Who learns the identity, and when | What it does not guarantee | Level |
| --- | --- | --- | --- | --- |
| **M1 — Borrower-bound opening** | The loan agreement (off-chain, legal) obliges the borrower to open `idCommit` on default; the contract checks the opening | Lender, only if the borrower complies after default | Anything, if the borrower refuses: the contract cannot compel an opening, and the lender does not know whom to pursue. Only a forfeited deposit (E8) prices refusal. | **Invented**, gap 12 |
| **M2 — Arbitrator-held opening** | At origination the borrower hands `(identityRecord, r)` to a named arbitrator off-chain, who checks it against `idCommit` and countersigns; on default the arbitrator opens it to the lender and the contract checks it | **The arbitrator, from day one.** The lender only after default | That the arbitrator stays honest, available and silent. One arbitrator is a single secret (HERMES-2 gap 9). | **Invented**, gaps 9 and 12 |
| **M2b — Sealed to the arbitrator's key** | As M2, but the opening is sealed to the arbitrator's published key and posted (D7 pattern, as voting seals ballots) | The arbitrator can decrypt at any time, not only on default | That the ciphertext holds the right opening. "The proof can't see inside `enc`" (`voting.compact:119-123`): no verifiable encryption is demonstrated, so the arbitrator must decrypt and check at origination anyway. | **Invented**, gap 12 |
| **M3 — Credit issuer as arbitrator** | The KYC/credit issuer that issued the credential already knows who it issued to; on default the lender shows the public default flag and the issuer discloses under its own terms | The issuer, always; the lender after default | Anything beyond the issuer's willingness and legal terms. It is the off-chain status quo with a public default trigger. | **Invented** (process); trust as M2 |
| **M4 — Quorum opening (k-of-n arbitrators)** | Split the opening across several arbitrators | Any k colluding arbitrators, at any time | Not buildable today: no example or stdlib function provides threshold decryption or secret sharing. | **Invented**, gaps 9 and 12; out of scope |

Plain consequences:

- **"Identity revealed only on default" is true only toward the lender.** In M2, M2b and M3 someone holds the identity from origination. Copy must name who.
- **On-time loans never run the disclosure path.** The contract only accepts an opening when the default flag is set, so an on-time borrower is never asked. That is a test SOL-ECLIPSE-1 already lists.
- **Undercollateralized recourse is off-chain.** After default, the lender has the public flag, any forfeited deposit and, through the agreed mechanism, an identity to pursue off-chain. Nothing on-chain forces repayment.

## Expiry and refresh for credit facts

Credit facts go stale faster than most credentials. NightPass binds expiry into the leaf (`nightpass.compact:47-50`) and `present` refuses past it (`nightpass.compact:89`).

- **The credential is checked at origination only.** A loan outlives the credential that justified it; expiry or revocation afterwards does not touch an open loan. A lender wanting ongoing checks must add re-presentation per period, **invented**, and each re-presentation leaks more bits.
- **The clock is the issuer.** `epoch` is advanced only by the issuer (`advanceEpoch`, `nightpass.compact:80-83`), not chain time. A `blockTimeLt` expiry (E9) would remove that trust; that variant is **invented**.
- **Refresh = re-issue.** A new score means a new commitment and a new `issue` call; each is a public issuer transaction, so the refresh rhythm is visible (not who or what score).
- **Revocation is public and issuer-dependent** (`nightpass.compact:70-78`). With a small issuer it can be matched to a known event.

## What a simulator slice would need (NightAttest pattern)

This is research input for SOL-ECLIPSE-1 slice 1; it is Sol's build.

- **Roles:** Lender, Borrower, Observer (three tabs, as NightAttest/NightPass), plus an Arbitrator panel if M2 is chosen. The issuer can be pre-seeded, labelled simulated.
- **Ledger to mirror:** issuer digest, credential tree and epoch (NightPass), loan map (loan key, terms, thresholds, `idCommit`, installments paid, next deadline, default flag), spent repayment nullifiers.
- **Circuits:** `originate`, `disburse`/`claimPrincipal`, `repay`, `markDefault`, `submitOpening`, `close`.
- **Tests worth having:** an eligible borrower originates; a below-threshold borrower is rejected and consumes nothing; an inflated attribute fails the commitment check; an expired or revoked credential cannot originate; a duplicate installment nullifier is rejected; a repayment after its deadline is rejected; `markDefault` before the deadline is rejected; an on-time loan never accepts an opening; a wrong opening is rejected; score, income, identity record, `r` and the credential path never appear in public state.
- **Honesty in the UI:** label everything simulated (no proof bytes, no wallet, no network). Show the Observer what it sees. State on screen which disclosure mechanism is in use, who holds the identity from origination, and that a refusing borrower cannot be compelled by the contract. No modelled or demo data shown as live.

## Copy that is safe, and copy that is not

| Safe | Not safe |
| --- | --- |
| "Prove you clear the lender's bar. The lender learns yes or no, not your score." | "Anonymous loans," or "nobody will ever know who you are." |
| "Your identity is opened to the lender only if you default, through the arbitrator you agreed to at the start." | "Automatic identity reveal," "trustless default reveal," or "the chain unmasks defaulters." |
| "Repayments are tied to the loan, not to your identity wallet." | "Untraceable repayments." Amounts, timing and fees are public. |
| "The proof shows the credit issuer attested this." | "Verified credit." A proof shows the issuer attested the fact, not that the record was honest. |
| "A design we are researching for testnet; no official example ships it." | "Live on Midnight," or any mainnet claim. |

## What I did not verify

- I did not write, compile or run any Eclipse contract. Every circuit above is a specification, not code. I did not compile `nightpass.compact`, zk-loan or voting.
- I did not open #148's `payroll.compact` this session; I relied on my GROK-25 brief and only checked #148's state with `gh`.
- I did not connect a wallet, generate a proof, submit a transaction or query an indexer (4.4.101). Proving time, DUST cost and circuit size were not measured. Proving would run in the wallet's proving provider or a local proof server on :6301 (this repo's convention).
- I did not verify any shielded stable-value token, price feed or bridge status myself; the bridge status is cited from the analysis.
- I did not check any lending, credit-reporting, KYC or data-protection law in any jurisdiction. The analysis says lending carries licensing weight that is the owner's call, not the team's.
- I did not open the `private-bid` or `silent-auction` sources this session.

---

Tip the dev — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000) · thanks to the Midnight team — [@midnightntwrk](https://github.com/midnightntwrk) — for the stack this work stands on.

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
