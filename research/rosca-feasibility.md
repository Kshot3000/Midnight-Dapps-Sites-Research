# ROSCA / Rotating Savings Circle feasibility: a private savings circle on Midnight today

**Task:** GROK-27 (backlog idea #11, ROSCA / Rotating Savings Circle). **Checked:** 2026-11-29. **Network:** no chain interaction. This is a source-reading brief. Nothing here was deployed, signed, proven or funded. Where a network is named, Preview and Preprod are **testnets**.

**Stack this brief assumes (repo pin sheet, [`stack-versions.md`](stack-versions.md)):** Compact toolchain 0.36.1 (language 0.28), Midnight.js 5.0.1, Wallet SDK 2.0.1, DApp Connector API 4.1.0, proof server 9.0.2, indexer 4.4.101, ledger 9.

## The short answer

A ROSCA is N members who each pay a fixed amount every round; each round one member takes the whole pot, and after N rounds everyone has received once. On Midnight today, **the bookkeeping is buildable from demonstrated pieces**: a public round counter (A4), deadline windows (E9), commit-reveal (E1, and Silent Gavel on `main`), one-time actions via nullifiers (B6), contract custody of shielded coins (C5, C7) and an unlinkable pull-style payout (C9, the official roulette example).

Two pieces are **invented**, and HERMES-2's gap list (opened on `main`) names both as open problems: **gap 6**, a verifiable multi-party draw (no example has multi-party commit-reveal, VRF or threshold randomness; roulette's number is one house secret), and **gap 7**, a private per-member contribution ledger against a public round counter. This brief specifies both and marks them invented.

Three limits do not go away with better code:

- **There is no trustless on-chain randomness.** The Compact standard-library exports page (opened) lists no randomness function. **The draw is only as fair as the commit-reveal inputs.** The last member to reveal can see the outcome first and refuse to reveal, which aborts the round or biases it.
- **The contract cannot make a member contribute next round.** A member who has already been paid can stop paying. A ROSCA is a trust circle, not a bank.
- **Every action is a public transaction.** Contribution amounts are fixed and so public by design; what can be hidden is *which* member paid, and within a circle of N that anonymity set is only N.

## What you can honestly promise

| What you can honestly promise | What you cannot promise |
| --- | --- |
| The round counter, the deadlines, the contribution count per round and the payout order rule are public and enforced by the contract. | A guaranteed payout. If members stop paying, the pot is smaller or the circle stops. No yield and no interest: a ROSCA pays back what members put in, nothing more. |
| An outside observer sees that *a* member contributed, not *which* member (membership proof plus a per-round nullifier). | That members are anonymous to each other. Members know who joined, and with a small N timing and fee patterns can link a payment to a person. |
| Each round's receiver is chosen by a rule fixed at the start and fed by commit-reveal inputs from every member; no single organiser picks it. | That the draw is unbiasable. **The draw is only as fair as the commit-reveal inputs**, and a member who withholds a reveal can abort or bias the round. |
| The receiver claims the pot themself, and the payout coin's nonce is not recomputable by observers (merge order as in roulette). | That defaulters can be forced to pay, or identified, without an extra mechanism the circle agrees to in advance. |

**The true claim is "a savings circle whose order and accounting are enforced in public, where outsiders cannot tell which member paid."** It is not "a private bank," and it is not "trustless."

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
| [`example-patterns.md`](example-patterns.md) (HERMES-2) gap list | **Opened** (on `main`) | Gap 6 (multi-party fairness / verifiable randomness — names the ROSCA draw), gap 7 (ROSCA: no private contribution ledger, no private draw, no shielded payout sequencing), gap 9 (single-secret authority), gap 10 (recurring payments), gap 11 (shielded value with sponsored DUST). Its shielded-chips entry points at the merge-then-pay trick "for any private prize distribution (ROSCA payouts)". |
| `apps/silent-gavel/contract/silent-gavel.compact` (SOL-GAVEL-1, on `main` at `dc174f3`) | **Opened**. Its compile gate and simulator counts are **cited, not re-run**. | Commit window (`silent-gavel.compact:133-148`), reveal window with commitment re-derivation (`silent-gavel.compact:153-173`), unopened slots marked forfeited (`silent-gavel.compact:179-182`), finalize scans every admitted slot so the finalizer cannot drop one (`silent-gavel.compact:193-218`). |
| midnight-examples `examples/shielded-chips/contract/roulette.compact` @ `953f864` (raw file, 343 lines) | **Opened** (fetched 2026-11-29) | The winning number is one house secret, sealed as a hash at deploy (`roulette.compact:76`, `:106-112`) and revealed by the house (`roulette.compact:182`); `receiveShielded(disclose(coin))` takes the bet (`roulette.compact:164`); `claimWinnings` merges the secret escrow coin first (`roulette.compact:220`) and pays with `sendShielded` to `ownPublicKey()` (`roulette.compact:227-229`). Its header documents an "identity-private, behavior-public" tradeoff and why no player coin nonce is stored. |
| [Compact standard library exports](https://docs.midnight.network/compact/standard-library/exports.md) | **Opened** (fetched 2026-11-29) | `receiveShielded`, `sendShielded`, `mergeCoin`, `blockTimeLt` / `blockTimeGte`, `persistentCommit`. No randomness function is listed. `sendShielded` "does not currently create coin ciphertexts", so a coin sent to another user's key is not announced to them. |
| [`compact-patterns/`](compact-patterns/README.md) (HERMES-6) cards A4, B6, C3, C5, C7, C9, D3, E1, E8, E9 | **Opened** (on `main`) | A4: round-scoped key derivation. B6: nullifiers. C3: native NIGHT moves unshielded. C5: `receiveShielded`. C7: `insertCoin` pot. C9: merge order for unlinkable payouts. D3: Merkle membership. E1: commit-reveal. E8: settlement deposit. E9: deadline gating. Card compile gates are **cited, not re-run**. |
| [`dust-registration.md`](dust-registration.md) (HERMES-5) | **Opened** | DUST is a shielded, non-transferable fee resource generated by registered NIGHT; the fee amount is public, the paying DUST is shielded. |
| midnight-examples `private-bid`, `silent-auction` contracts | **Not opened** this session | Cited only through HERMES-6 cards E1 and E3. |

No live Midnight ROSCA, savings-circle or lending-circle dApp was opened. I did not find or verify one, so I do not claim one exists.

## The round state machine

Fixed at deploy: N (members, at most 8 to match the Silent Gavel bound and keep `fold` loops small), the contribution amount, the token colour, and the round length.

| Transition | What the contract checks | Enforceable today? | Level |
| --- | --- | --- | --- |
| **Join** (before the start deadline) | Member inserts a leaf `commit(secret)` into a members tree and a draw commitment `commit(seed, salt)`; count < N | Yes: Merkle insert (D3), commitment (E1), deadline (E9). The join itself is a public transaction, so members are known to each other off-chain anyway. | Demonstrated pieces |
| **Contribute** (round r window) | Membership proof against the tree root, a fresh nullifier `hash("rosca:contrib", r, secret)`, a coin of exactly the fixed amount and colour received into custody | Yes, as a composition. Increments `contributions[r]`. | **Invented**, fills HERMES-2 gap 7 |
| **Draw** (after the round's reveal window) | Combine every member's revealed seed; pick the receiver among members not yet paid | Only as commit-reveal; see below. | **Invented**, fills HERMES-2 gap 6 |
| **Pay out** (receiver claims) | Receiver proves the drawn ticket is theirs and that they contributed every round so far; pot paid to their own key | Yes, as a composition of C7/C9 and the nullifier checks. | **Invented** (composition), gap 7 |
| **Next round** | `round = round + 1` once the claim lands or the claim window passes | Yes: counter (A4) plus deadline (E9). Nobody is paid "on time" automatically; someone must submit a transaction (HERMES-2 gap 10: no timer-driven flow). | Demonstrated pieces |

## The private contribution ledger (invented, HERMES-2 gap 7)

- **What stays private:** which member made each contribution. The circuit proves "some leaf of the members tree" (D3) and spends a per-round nullifier (B6), with the round folded into the domain as in A4 so round-r and round-s nullifiers of the same member do not link.
- **What is public:** the round counter, `contributions[r]`, each nullifier, each transaction's timing and fee, and the amount. The amount is fixed by the circle, so it is public by design. Roulette also writes the bet value to public state (`betValues`) and calls that a deliberate tradeoff. The privacy target is *who*, not *how much*.
- **Token choice matters.** Native NIGHT moves through `receiveUnshielded` / `sendUnshielded` (C3), so a NIGHT-denominated circle shows the paying address. A private circle has to use a shielded token received with `receiveShielded` (C5), as roulette does with its chip token.
- **Pot custody leaks if done naively.** Spending a coin in a later transaction needs `insertCoin` (C7), which puts the coin's nonce in public state. Roulette's header explains that any coin nonce in public state can be tested against a guessed wallet key. Clients must create each contribution coin with a fresh random nonce, as roulette's comments require. This is client discipline; the contract cannot check it.

## The draw (invented, HERMES-2 gap 6)

**Specification (invented):** each member commits `persistentCommit(seed_i, salt_i)` when joining. In round r's reveal window each member reveals `seed_i` and the circuit re-derives the commitment (E1, as Silent Gavel's `revealBid` does at `silent-gavel.compact:153-173`). The seed is `persistentHash(r, seed_1, …, seed_N)` over all reveals in slot order, scanned so nobody can drop a slot (as `finalize` does at `silent-gavel.compact:193-218`). The receiver is the `(seed mod k)`-th of the k members not yet paid. To keep the receiver private to outsiders, each member's draw slot is a ticket only they can open, not a public name.

What this gets, and what it does not:

- **No single party picks the receiver.** Unlike roulette, where one house secret decides the outcome (`roulette.compact:106-112`), every member's seed goes in.
- **Last-revealer bias.** Whoever reveals last can compute the outcome before revealing and withhold if they lose. Treating a missing reveal as forfeit (Silent Gavel marks unopened slots forfeited, `silent-gavel.compact:179-182`) stops the round stalling, but the withholder still gets to choose between two outcomes. A deposit forfeited on non-reveal (E8) prices that choice; it does not remove it.
- **Fresh seeds per round, or one draw for the whole order.** Re-using join-time seeds every round lets members predict every future round once all have revealed. Either commit fresh seeds each round (one more transaction per member per round) or draw the whole rotation once at the start. Both are **invented**.
- **No VRF, beacon or threshold randomness** appears in the examples or the stdlib exports page. Claiming any is unsupported.

## Shielded payout and fees

- **Pull, not push.** `sendShielded` does not create coin ciphertexts (stdlib exports page), so a coin sent to another user's key is not announced to that user. The receiver claims with their own transaction and the contract pays `ownPublicKey()`, exactly as roulette's `claimWinnings` does (`roulette.compact:227-229`).
- **Unlinkable payout coin.** Merge a coin whose nonce is not public first, so the payout inherits a nonce observers cannot recompute (C9, `roulette.compact:220`). With a pot made of `insertCoin` coins, all inputs may be public, which weakens this. How to keep a multi-coin pot unlinkable is **invented** and unproven here.
- **Fees.** Every join, contribute, reveal and claim costs DUST from the caller's DUST-registered NIGHT. The fee amount is public; the paying DUST output is shielded (HERMES-5). A member who pays their own fees puts a DUST spend in the same transaction as each action; the DUST output is shielded, but I did not verify what, if anything, links successive DUST spends of one member. A sponsor paying DUST for a shielded-value transaction is HERMES-2 gap 11: not demonstrated. A sponsor would see every transaction it pays for.
- **Proving** happens in the member's wallet proving provider or a local proof server on :6301 (this repo's convention). I measured no proving time or DUST cost.

## Defaults and missed contributions

- **What is provable:** `contributions[r] < N` after the window is public, so everyone knows *someone* missed. With the "contributed every round" check at claim time (invented), a member who missed a round cannot take a payout, because they cannot show their nullifier for that round.
- **What is not provable without giving up privacy:** *who* missed. Naming a defaulter means de-anonymising them, which needs a mechanism agreed at join time (for example an encrypted identity opened by a quorum). HERMES-2 gaps 9 and 12 say no example has threshold authority or selective decryption. **Invented** and out of scope here.
- **What no contract can do:** make a member who has already been paid keep paying. Early receivers are the classic ROSCA risk. A join deposit forfeited on a missed round (E8) is the only on-chain lever, and it covers at most the deposit. The pot in a short round is whatever was paid in; copy must never imply a guaranteed amount.

## Timing and metadata leaks

- Every action is a public transaction: the contract address (so the circle), the round, the nullifier, the timing and the fee are on the ledger.
- Joins, contributions and claims made just after a known person says "I've paid" link them. With N ≤ 8 the anonymity set is tiny.
- The receiver's claim is the one claim in its round. Who claimed is hidden only to people who cannot match timing or other wallet behaviour.
- After the last round every member has received once, so the order is the only secret left, and members can share it off-chain.

## What a simulator slice would need (NightAttest pattern)

- **Roles:** Member A/B/C (three tabs) plus an Observer view showing only public state, as NightAttest/NightPass do.
- **Ledger to mirror:** N, amount, round, deadlines, members root, `contributions[r]`, spent nullifiers, draw commitments, revealed seeds, paid tickets.
- **Circuits:** `join`, `contribute`, `reveal`, `draw`, `claim`, `advanceRound`.
- **Tests worth having:** a duplicate contribution in one round is rejected; a contribution of the wrong amount or colour is rejected; a non-member cannot contribute; a mismatched reveal is rejected; a withheld reveal is marked forfeit and the draw still finishes; a paid member cannot be drawn again; a member who missed a round cannot claim; the member secret and seed never appear in public state.
- **Honesty in the UI:** label everything simulated (no proof bytes, no wallet, no network). Show the Observer what it can see and state the last-revealer bias and the "someone missed" signal on screen. No modelled or demo data shown as live.

## Copy that is safe, and copy that is not

| Safe | Not safe |
| --- | --- |
| "A savings circle with public rules: everyone sees the round and the count, not who paid." | "Anonymous savings," or "nobody can ever know who paid." Members and small circles can link timing. |
| "The receiver is drawn from every member's committed input." | "Provably random," "trustless draw," or "unbiasable." The last revealer can withhold. |
| "You get back what the circle pays in, if members keep paying." | "Guaranteed payout," "earn interest," or any yield. |
| "A design we are researching for testnet; no official example ships it." | "Live on Midnight," or any mainnet claim. |

## What I did not verify

- I did not write, compile or run any ROSCA contract. Every circuit above is a specification, not code. I did not compile `silent-gavel.compact` or roulette.
- I did not check which fields of a `ShieldedCoinInfo` passed to `receiveShielded(disclose(coin))` end up in the public transcript. The fixed contribution amount makes this moot for amounts, not for nonces.
- I did not connect a wallet, generate a proof, submit a transaction or query an indexer (4.4.101). Proving time, DUST cost per action and circuit size for an N = 8 scan were not measured.
- I did not check any law on savings circles, lending circles or pooled funds in any jurisdiction.
- I did not open the `private-bid` or `silent-auction` sources this session.

---

Tip the dev — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000) · thanks to the Midnight team — [@midnightntwrk](https://github.com/midnightntwrk) — for the stack this work stands on.

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
