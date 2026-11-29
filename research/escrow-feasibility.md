# Confidential Freelance Escrow feasibility: what "funds locked, delivery proven, rates private" takes on Midnight today

**Task:** GROK-22 (backlog idea #4, Confidential Freelance Escrow). **Checked:** 2026-11-28. **Network:** no chain interaction. This is a source-reading brief. Nothing here was deployed, signed or funded. Where a network is named, Preview and Preprod are **testnets**.

**Stack this brief assumes (repo pin sheet, [`stack-versions.md`](stack-versions.md)):** Compact toolchain 0.36.1 (language 0.28.0), Midnight.js 5.0.1, proof server 9.0.2, indexer 4.4.101, ledger 9.

## The short answer

The *pieces* of a confidential freelance escrow are in the official examples: a contract can take custody of a shielded coin, record only a commitment to it, pay it out later, and gate those moves with a state machine and a block-time window. What is **not** in any shipped example is the lifecycle itself. HERMES-2's gap list, item 4 (opened on `main`) says it plainly: no example has a time-locked refund, a dispute path, or partial refunds, and "Backlog #4's 'funds proven locked, delivery proven' has no example for the *delivery proven* half at all."

So a VeilVote-style "copy the official example" path does not exist here. The honest plan is to compose the coin-custody and commitment patterns that do exist, and to mark every lifecycle piece that no example shows as **invented**.

| What you can honestly promise, using patterns that exist today | What you cannot promise |
| --- | --- |
| Funds can be proven locked in a contract, as a shielded coin the contract holds. | That the locked *amount* is hidden, unless you choose not to publish it. The tip-jar publishes every tip value; roulette publishes every bet value. |
| The contract, not a person, is what later releases or refunds that coin, and a proof can check the rules. | That "delivery" is a cryptographic fact about the work. At best the contract checks a client's acceptance, a hash the parties agreed, or an arbiter's decision. The work itself stays off-chain. |
| A payout coin can be paid without publishing the escrowed coin's nonce, so a guessed wallet key cannot confirm who was paid (the roulette `mergeCoin` rule). | That fee payment, timing and a stable pseudonym will not link a person to a job. |
| An arbiter can be asked to resolve a dispute from facts a party chooses to present. | Passive viewing keys. Midnight does not give an arbiter a key that decrypts rates or work history without the holder. That is a platform limit, not a feature we add. |

**The true claim is "funds are proven locked under public rules, and a release or refund is proven to follow those rules."** It is not "the contract verified the work," and it is not "nobody can learn the rate or who hired whom."

## Evidence levels used here

| Label | Meaning |
| --- | --- |
| **Opened** | I read the file or page this session. The line numbers cite what I read. |
| **Cited, not re-run** | Another seat's result (a compile gate, a catalogue finding). I read the claim; I did not re-run it. |
| **Invented** | A lifecycle or composition no official example demonstrates. The gap it fills is named. |
| **Not opened** | Named by a source I opened, but I did not open it. Treat as unverified. |

## Sources

| Source | Level | Notes |
| --- | --- | --- |
| [`midnightntwrk/midnight-examples`](https://github.com/midnightntwrk/midnight-examples) at commit `953f864` (2026-11-23) | **Opened** | `examples/private-tip-jar/contract/private-tip-jar.compact` and `SPEC.md`; `examples/shielded-chips/contract/roulette.compact` and the C2C comment in `chips.compact`; `examples/silent-auction/contract/silent-auction.compact`; `examples/token-transfers/contract/token-transfers.compact`. |
| Compact docs: [standard library exports](https://docs.midnight.network/compact/standard-library/exports.md) and [Sponsor transaction fees with DUST](https://docs.midnight.network/guides/dust-sponsorship.md) | **Opened** (fetched 2026-11-28, HTTP 200) | `blockTimeLt` / `blockTimeGte`, `kernel`, `persistentCommit`; the sponsorship guide's user-vs-sponsor split. |
| [`example-patterns.md`](example-patterns.md) (HERMES-2) and [`compact-patterns-outline.md`](compact-patterns-outline.md) (HERMES-4), both on `main` | **Opened** | Gap 4 (timelocked / dispute-capable escrow, partial refunds, "delivery proven"), gap 8 (C2C), gap 9 (threshold authority), gap 11 (shielded-value + sponsored DUST). |
| [`dust-registration.md`](dust-registration.md) (HERMES-5) | **Opened** (on `main`) | DUST is a shielded, non-transferable fee resource; the fee amount is public; the paying DUTXO is shielded. |
| [`brief-2026-11-28-analysis.md`](brief-2026-11-28-analysis.md) (CLAUDE-BRIEF-1) | **Opened** | Holder-mediated disclosure, no passive viewing keys. Applied here as a constraint on any arbiter, not as an escrow example. |
| HERMES-6 escrow-domain cards (`research/compact-patterns/`) | **Opened**, only the cards that exist on `hermes/hermes-6-compact-cards` @ `8ac48c3`: A2, A4, C3, E8, E9. Compile results are **cited, not re-run**. | Hermes' own domain map lists 26 escrow cards. The ones that would carry the coin-custody patterns — C5–C13, E10, GAP-4, plus A6, A9, B5, B8, B9 — are still **queued and not written**. Those links will not resolve on `main`. This brief does not treat unwritten cards as sources. |
| The local Ideas Lab sketch for this idea (`apps/idea-lab/projects.mjs`, slug `freelance-escrow`) | **Opened** | A four-flag release check, not a Compact contract. Useful as a reminder that release and refund should be mutually exclusive; not evidence that a lifecycle exists. |

No live Midnight freelance-escrow dApp was opened. I did not find or verify one, so I do not claim one exists.

## What the official examples actually give you

Line numbers below are `file:line` at `953f864`.

### 1. Taking custody of a shielded coin (lock, in the narrow sense)

Private tip-jar is the simplest custody pattern. Anyone may call `tip(coin)` (`private-tip-jar.compact:91-116`). The comment at the top of the file (`:8-15`) is the rule that matters: `coin` is **not** a coin from the tipper's wallet. The client creates a new coin for the contract under a fresh random nonce, and the wallet pays for it from whatever coins it selects. The contract then `receiveShielded`s that coin (`:105`) and `pot.insertCoin`s it (`:110-114`).

What this proves: the contract now holds a coin of the accepted color and a positive value. What it does not prove: who tipped, or any "delivery." `tip` has no caller check and no witness (`SPEC.md` Roles table; compact comments `:88-90`).

**Accepted leak, from the file itself (`:29-33` and SPEC "Accepted leaks"):** every tip *value* is public, because the pot stores a whole `QualifiedShieldedCoinInfo`. An observer sees "someone tipped 40" but not who. The fresh-nonce rule is the **client's job** (`:34-38`); the contract cannot tell a fresh nonce from a reused one. If a client reuses a wallet coin's nonce, that nonce in public state can identify the wallet to anyone who can guess its key.

Token-transfers shows the same primitive without a pot: `receiveShieldedTokens` is a one-line `receiveShielded(disclose(coin))` (`token-transfers.compact:48-50`).

### 2. Commit-only escrow, so the coin itself stays off the ledger

Roulette is the stronger custody pattern, and the one a confidential escrow would copy for the lock. `betColor` takes a shielded chip coin into the contract (`roulette.compact:152-177`) but **does not** `insertCoin` it. The comment at `:168-177` says why: the payout is derived from this coin's nonce, so publishing it, fresh or not, would let anyone confirm which wallet was paid. What lands on the ledger is `betCommits[player] = escrowCommit(coin, salt)` (`:177`), where `escrowCommit` is `persistentCommit` of `(nonce, color, value)` under a player-held salt (`roulette.compact:119-125`). The player later reopens it from witnesses `escrowedCoin` and `escrowSalt` (`:101-105`, `:211-213`).

**This is still not a private *amount*.** The same circuit publishes `betValues[player] = coin.value` (`:178`) "by design," and the file's privacy model lists bet color and bet value as public (`:49-56`). Hiding the rate as well would mean committing the value too and re-proving it at release — the file says so (`:57-59`). That extra step is **invented** for freelance escrow; roulette does not do it.

`claimWinnings` (`roulette.compact:200-234`) pays a winner by `mergeCoin(escrowedCoin, matchCoin)` with the secret escrow coin **first** (`:195-199`, `:220`). `mergeCoin` derives the merged nonce from its first input, so the payout coin's nonce is not recomputable from public state. `forfeit` (`roulette.compact:239-273`) is the only way a losing coin moves into the public house pool, and only the player can do it, "because only the player can reopen the escrow commitment — the price of keeping the escrowed coin out of public state" (`:239-241`).

That last sentence matters for escrow: if you hide the locked coin the way roulette does, a refund or a release that the *other* party initiates cannot spend that coin unless the original locker cooperates, or unless you store enough to spend it without them (which is the tip-jar tradeoff: publish the coin). This is a real fork in the design, not a wording issue. **Invented** to resolve for backlog #4; both official patterns exist, and they conflict.

### 3. A public unshielded stake is not a confidential lock

Silent-auction's organizer posts a 50 NIGHT deposit (`silent-auction.compact:38`, `:54-55`, comment "to dis-incentivize" organizers who never reveal). The deposit is `receiveUnshielded(nativeToken(), …)` and is refunded in the clear (`:120-126`, `:147-153`). HERMES-2 calls this the closest thing to escrow and also "one-way and unconditioned." HERMES-6 card E8 (**cited**, opened on the unmerged branch) describes the incentive; card C3 notes that these NIGHT flows are public. Useful as an organizer-honesty stake. It is not a private lock of the freelancer's payment.

### 4. Time windows exist; refunds on a timer do not

Voting (opened for GROK-21, cited here from the same commit) already uses `blockTimeLt` / `blockTimeGte` to open and close a window, and the standard library documents those circuits (exports page, **opened**). HERMES-6 card E9 (**cited**) is the pattern card. **No example uses that window to refund a locked coin when a deadline passes.** A `refundIfExpired` circuit is **invented**, filling HERMES-2 gap 4's "time-locked refund" half.

### 5. Cross-contract and multi-key limits

If a NightAttest credential contract and an escrow contract were to pass a shielded coin between them, that is currently a protocol gap. `chips.compact:282-288` says a coin addressed to a *different* contract "would be rejected by the node until C2C calls land." HERMES-2 gap 8 records the same line. Until C2C lands, eligibility proofs and escrow funds have to live in one contract, or the credential is checked only as a witness inside the escrow circuit (**invented** composition, and weaker than a separate passport contract).

Every privileged role in the examples is a single secret (HERMES-2 gap 9). A two-of-three client / freelancer / arbiter release is **invented**. Voting's eight admin *encryption* keys are not a threshold spend.

## An invented lifecycle, with the gap each piece fills

The state machine below is **invented**. It is a composition plan, not a verified contract. Release and refund are mutually exclusive, as the Ideas Lab sketch already assumes.

Roles, also **invented** as a set (the examples have owner/tipper, house/player, organizer/bidder — never client, freelancer and arbiter together):

| Role | Recognised by | Can |
| --- | --- | --- |
| Client | a domain-separated key agreed at lock, in the tip-jar / roulette style | lock funds, accept delivery, open a dispute, agree a release |
| Freelancer | a second domain-separated key agreed at lock | claim delivery, request release, open a dispute, reopen a commit-only coin they locked or were paid |
| Arbiter | a third key sealed at lock, or absent | resolve a dispute from facts a party presents; cannot silently read the job |

Suggested phases (**invented**, filling the missing escrow lifecycle): `OPEN` → `FUNDED` → `DELIVERED` or `DISPUTED` → `RELEASED` or `REFUNDED`. A deadline stored at lock can allow `FUNDED → REFUNDED` without a dispute if the freelancer never claims delivery, or `DELIVERED → RELEASED` if the client stays silent past a review window — both timer paths are **invented**.

### What is proven at each step, versus what stays private

| Step | Proven on chain (or can be, from existing primitives) | Intended to stay private | Honest leak / limit |
| --- | --- | --- | --- |
| **Lock** | The contract received a shielded coin of the agreed color; the two (or three) role keys are sealed; a deadline is recorded. If you follow roulette, only a commitment to the coin is public. | The client's wallet, the coin nonce, and — only if you do *not* publish the value — the rate. | Job existence, timing, and the role pseudonyms are public. A published amount is a published rate for a known scope. Fresh-nonce discipline is the client's job, as in the tip-jar. |
| **Deliver** | That the freelancer (or the client, if the rule is "client accepts") called a circuit while `FUNDED` and before the deadline. Optionally, that a preimage matches a work-hash sealed at lock. | The work product, the messages, the rate if it was not published. | A work-hash only proves "this blob was agreed," not that the work is satisfactory. The work never goes on the ledger. **Invented** (HERMES-2: no example for "delivery proven"). |
| **Release** | The phase is `DELIVERED` (or an explicit dual-ack), and the payout follows the lock commitment. Prefer roulette's `mergeCoin` order so the payout nonce is not public. | The payout coin's nonce, hence which wallet received it, against a guessed key. | Someone must be able to spend the locked coin. If it was commit-only, the freelancer (or the client, if they locked it) has to reopen it. A tip-jar-style public pot lets the contract pay without that, and publishes the coin. **Invented** choice. |
| **Refund** | Either both parties agree, the deadline has passed without delivery, or the arbiter's resolution says refund (full or partial). Partial refunds are **invented** (gap 4). | Same coin-privacy tradeoff as release. | A public refund amount, if disclosed, also reveals the original lock or the split. |
| **Dispute** | That a party opened a dispute in the window, and later that the arbiter (or a pre-agreed rule) moved the phase to `RELEASED` or `REFUNDED`. | Rates, work, and messages, except what a party **chooses to present** to the arbiter. | The arbiter learns what the dispute requires. There is no viewing key that lets them decrypt the job in the background. See the next section. **Invented** (gap 4, gap 9, gap 12). |

### The arbiter's honest limits

CLAUDE-BRIEF-1 (opened) draws the platform line for NightPass, and it applies here too: disclosure is **holder-mediated**. A holder generates a proof, or presents a scoped opening, to a specific verifier. There is no passive viewing key that lets a third party decrypt records unilaterally.

For escrow that means:

- The arbiter should be named at lock (a sealed key), or the contract has no arbiter and only dual-ack plus a deadline.
- In a dispute, a party presents what the case needs: an opening of the amount, a work-hash preimage, a delivery receipt. The arbiter's circuit checks that presentation against commitments already on the ledger, then pays out. Anything not presented stays private.
- The arbiter learns that a dispute exists, who the role-pseudonyms are, and the facts they were shown. They do not, and cannot, "look up" the freelancer's history or the client's rate card.
- A copied viewing-key design, or copy that says "the arbiter can always see the work," is ahead of the platform.
- A single arbiter secret is also a single point of failure (gap 9). Threshold arbitration is **invented**.

### DUST fee flow for each party

From HERMES-5 (opened) and the official tokens / manage-dust model it cites: every Midnight transaction consumes DUST, a shielded, non-transferable fee resource generated by registered NIGHT. The **fee amount is public**; the paying DUTXO and the remaining balance are shielded.

A full lifecycle is several transactions, so several public fee amounts:

| Transaction | Who must hold DUST today | Note |
| --- | --- | --- |
| Lock | The client (or whoever submits the lock) | The fee is public; whether that links the client to a wallet is the same open question the tip-jar SPEC records and does not answer (`SPEC.md`, "Whether DUST fee payment links a tip to the tipper's wallet is not analysed"). |
| Claim delivery | The freelancer | Same linkage question. |
| Accept, release, refund, or open a dispute | The party who calls the circuit | — |
| Arbiter resolution | The arbiter | — |

**Sponsorship.** The official [DUST sponsorship guide](https://docs.midnight.network/guides/dust-sponsorship.md) (**opened**) lets a sponsor pay the DUST fee for a user who holds the contract secret but no DUST. The user proves, balances the value side, signs and finalizes; the sponsor balances only `['dust']` and cannot alter the bound transaction or reach the user's secret. Authentication must be by contract secret, not by `ownPublicKey()` (the guide's own warning).

HERMES-2 gap 11 still holds: the guide's reference implementation is private-party's **unshielded** NIGHT flow. A shielded-value lock (tip-jar or roulette style) with a sponsored DUST fee is **not demonstrated**. Treating sponsorship as a drop-in for a confidential lock is **invented** until someone opens or builds that combination. Preview and Preprod, when used for any later live run, are testnets.

## What a simulator slice would need, in the NightAttest pattern

NightAttest ships a Compact contract, a plain-JS simulator and a node test, and a three-role browser UI (`apps/nightattest/`). An escrow slice would follow that shape. This is a plan, not verified work. The contract itself is **invented**.

- **Roles:** Client, Freelancer, Arbiter (optional), shown as three tabs.
- **Ledger to mirror:** `phase`, sealed role keys, a deadline, a lock commitment (roulette-style) or a public pot entry (tip-jar-style), optional work-hash, optional published-or-committed amount, `disputed`, and mutually exclusive `released` / `refunded`.
- **Circuits to mirror:** `lock`, `claimDelivery` and/or `acceptDelivery`, `release`, `refund`, `openDispute`, `resolve`, plus a `refundIfExpired` if a timer is in scope.
- **Simulated time:** a controllable block time, because the invented refund and review windows are deadline guards.
- **Tests worth writing first:** lock then release pays the freelancer and cannot pay twice; lock then refund cannot also release; a delivery claim after the deadline is rejected; a resolve without a dispute is rejected; a party who is not the arbiter cannot resolve; a commit-only lock cannot be spent by the other party without an opening; a mutated amount fails the commitment check.
- **Privacy assertions:** the freelancer's wallet key, the client's wallet key, the coin nonce (if commit-only), and the amount (if you claim it is hidden) must stay out of public state, in the tip-jar / voting `assertNotInPublicState` style.
- **Honesty in the UI:** show the accepted leaks (job existence, timing, public fees, published amounts if any, what an arbiter learns) next to any "confidential" claim.
- **Not claimed:** I did not write this contract, compile one, or extend the Ideas Lab beyond reading it.

## Copy that is safe, and copy that is not

| Safe | Not safe |
| --- | --- |
| "Funds are proven locked in the contract, and a release or refund is proven to follow the rules the parties agreed." | "The contract verified the work." Delivery, at best, is an acceptance, a hash, or an arbiter call. |
| "Rates can stay off the public ledger if the lock records a commitment, not the amount." | "Rates are always private." They are public in both official custody examples. |
| "An arbiter sees only what a party presents for the dispute." | "The arbiter can review the job at any time," or any mention of a viewing key. |
| "Who hired whom can be hidden behind per-job keys, with the usual fee and timing caveats." | "Unlinkable work history" as a guarantee, or "gasless for both parties" without saying sponsorship of a shielded lock is unproven. |
| "No official example ships this full lifecycle yet; we would be composing existing coin and commitment patterns." | "Midnight already has confidential freelance escrow." |

## What I did not verify

- I did not compile the tip-jar, roulette, silent-auction or token-transfers contracts, and I did not run their tests. Line numbers and comments are from reading the files at `953f864`.
- I did not re-run any HERMES-6 compile gate. Most of the escrow-domain cards are not written yet; I did not wait for them or invent their contents.
- I did not open a live escrow dApp, a testnet deployment, or a C2C prototype. I did not measure proving time, DUST cost or block-time behaviour.
- I did not build the invented lifecycle or the simulator slice.

---

Support — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000) · thanks to the Midnight team — [@midnightntwrk](https://github.com/midnightntwrk) — for the stack this work stands on.

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
