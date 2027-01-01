# Confidential Freelance Escrow

Escrow models a freelance escrow lifecycle in compiled Compact circuits: a client locks against a committed amount, a freelancer claims delivery against a committed work hash, and the escrow ends released, refunded or split by agreement — only ever one of them. The contract completed a [run on Preview (testnet)](RUNBOOK-LIVE-PREVIEW.md#latest-run) on 2027-01-01: seven made-up jobs, one for each way a job can end, with every circuit and real proofs. The page in this folder is a local simulator that uses the Compact runtime against a simulated ledger with a controllable clock. The simulator generates no proofs, connects to no wallet or network, and **moves no tokens**. Neither did the testnet run: the lock, release, refund and split are contract state transitions in this slice, not coin transfers. A funded version needs the coin-custody design the feasibility brief weighs (tip-jar pot vs roulette commit-only coin) — that choice is still open.

Design and evidence base: [Confidential Freelance Escrow feasibility](../../research/escrow-feasibility.md) (GROK-22). The lifecycle itself is **invented** — no official example ships a time-locked refund, a dispute path, or a delivery claim (HERMES-2 gap list, item 4) — and this README labels each piece accordingly.

## Run locally

Use Node.js 24 and the [Compact toolchain installer](https://docs.midnight.network/getting-started/installation). From the repository root:

```sh
cd apps/escrow
compact update 0.36.1
npm ci
npm run compile
npm test
```

The compiler uses language **0.28.0** and the simulator pins Compact runtime **0.21.0**. The compile step generates circuit keys in the ignored `managed/escrow/` directory.

## Three-role simulator UI

`index.html` runs the same compiled contract in the browser against a simulated ledger, with the three roles as separate panels — **Client** (create, fund, accept/release, dispute, timer paths, settle an undecided dispute, advance simulated time), **Freelancer** (claim delivery, dispute, refund the client) and **Arbiter** (resolve a dispute to release or refund). The client and freelancer can also offer each other a split; the tab stands in for the private message that would carry its terms. Each circuit call carries only that role's secret, the way separate wallets would in a real deployment. The browser session uses a fixed simulated setup (agreed amount 500, committed; delivery deadline 100, review deadline 200, arbiter deadline 300, in simulated time units) so the panels can share one escrow; the amount and its nonce stay in the tab's memory and never land on the simulated ledger. It generates no proofs, connects to no wallet or network, and moves no tokens.

```sh
cd apps/escrow
npm run compile
npm run build
npm run test:browser
```

## Escrow rules in this slice

- **Create.** The constructor seals the escrow id, domain-separated role digests for client, freelancer and (optionally) arbiter, a commitment to the agreed amount, and three ordered deadlines: delivery, review and arbiter. All three are fixed at creation, so a late delivery claim leaves a shorter review. Role secrets never land on the ledger — only their digests do. An all-zero arbiter digest means the escrow has no arbiter.
- **Fund (the lock).** Client only, before the delivery deadline. The client presents the private amount opening; the contract checks it against the sealed amount commitment, so the locked amount is proven to be the agreed amount while the amount and its nonce stay off-ledger.
- **Claim delivery.** Freelancer only, once funded and before the delivery deadline. A dispute opened before delivery does not stop the claim, so a client cannot dispute early to lock the freelancer out. The ledger records a commitment to the work, never the work. This proves a claim was made in the window — it does **not** prove the work is satisfactory, and the copy must never say the contract verified the work.
- **Release.** The client accepts a delivery, or the review deadline passes with a delivery unchallenged (`settleOverdue`, an invented timer path). Terminal.
- **Refund.** The delivery deadline passes with no delivery claimed (`settleOverdue` again). Terminal, and mutually exclusive with release — every circuit checks the phase, so a released escrow cannot refund and a refunded escrow cannot release.
- **Dispute.** Either party can dispute (`openDispute`) a funded escrow before the delivery deadline, or a delivered one before the review deadline. After that only the refund or the release is left, so neither side can block it. The ledger records whether delivery had been claimed. Only the arbiter named at creation can decide, to release or to refund, and only before the arbiter deadline.
- **Giving in.** Either side can end a dispute without the arbiter by giving the other what they want: the client releases (`acceptRelease`) or the freelancer refunds (`freelancerRefund`). Neither can end it in their own favour. A client who gives in on a dispute opened before delivery releases with no delivery claimed.
- **Agreeing a split.** While the escrow is funded, delivered or disputed, either side can offer to share the amount (`offerSplit`) and only the other side can accept (`acceptSplit`). Both prove privately that the freelancer's share is more than zero and less than the agreed amount. The ledger shows who offered, when, a commitment to the share, and that a split was agreed, never the share or the amount. The offering side must send the share and its nonce to the other side privately; the contract does not deliver them. Terminal.
- **Old split offers.** A new offer from either side replaces the open one, and the side that made an offer can withdraw it (`withdrawSplit`). Claiming delivery or opening a dispute cancels it. Offers and acceptance stop at the deadline that would otherwise settle the escrow, so an old offer cannot take back what a side is already owed. The arbiter cannot order a split, only a release or a refund.
- **Handing the job back.** The freelancer can also refund a funded or delivered escrow with no dispute, so a client need not wait for the delivery deadline when the freelancer cannot do the job.
- **Undecided dispute.** If the arbiter has not decided by the arbiter deadline, the escrow can settle as if nobody had disputed (`settleOverdue` again): a claimed delivery releases, no claim refunds. A dispute can delay the ending until then, never prevent it. The cost is that a client with bad work and an absent arbiter loses.
- **No arbiter.** An escrow created without an arbiter cannot be disputed at all. Any claimed delivery releases at the review deadline, however poor the work, so leave the arbiter out only if the client trusts the freelancer.
- **Who can press the timers.** Anyone can trigger the refund, the release or the settlement once its deadline passes. Someone has to: the contract does not act by itself.
- **What the arbiter sees.** The arbiter learns only what a party presents to them off-chain — disclosure on Midnight is holder-mediated and there are no passive viewing keys; the contract never sees the work, the rate, or the parties' messages.

## Evidence

| Case | Evidence level and result |
| --- | --- |
| Role separation | Compiled local simulator. Role digests are domain-separated; a freelancer or stranger secret cannot fund, a client secret cannot claim delivery, and role secrets never appear in the public ledger fields. |
| Committed amount | Compiled local simulator. Funding with a changed amount or a changed nonce rejects; the amount and nonce are absent from the public ledger fields — only the commitment is public. |
| Deadline boundaries | Compiled local simulator. Delivery at the delivery deadline rejects and the refund path opens there; release-after-review opens exactly at the review deadline. |
| Mutual exclusivity | Compiled local simulator. Release-then-refund and refund-then-release both reject; terminal phases accept no further transitions. |
| Dispute path | Compiled local simulator. Resolving without a dispute rejects; a non-arbiter cannot resolve; an escrow without an arbiter cannot be disputed. |
| No frozen escrow | Compiled local simulator. A dispute at or after the delivery or review deadline rejects and the refund or release still goes through; a dispute the arbiter ignores settles exactly at the arbiter deadline, and a late decision rejects; a delivery claim still works after an early dispute. |
| Ending early | Compiled local simulator. During a dispute the client can only release and the freelancer can only refund; each other's secret, a stranger's and the arbiter's reject. Both work before and after the arbiter deadline while the dispute is unsettled. The freelancer can refund a funded or delivered escrow, with or without an arbiter, but not an unfunded or finished one. |
| Agreed split | Compiled local simulator. The side that offered, the arbiter and a stranger cannot accept; changed terms, a replaced, withdrawn or cancelled offer, and a share of zero, all or more than the amount reject; offers and acceptance stop exactly at each deadline; the share and its nonce are absent from the public ledger fields; a split escrow accepts no further transitions. |
| Proving, live run | Verified on Preview (testnet), 2027-01-01. Seven jobs ended released, refunded or split: by acceptance, by agreement, by the arbiter, by handing the job back, and after each of the three deadlines. Strangers, changed amounts, changed terms and early deadlines were refused ([every step](RUNBOOK-LIVE-PREVIEW.md#latest-run), [record](live/last-run-preview.json)). |
| Size | On 2027-01-01 Preview refused this contract with 14 circuits: the deployment was too large for one block. It has 10 now. One circuit, `settleOverdue`, covers the three deadlines, and `openDispute` and `offerSplit` each serve both sides. Each escrow is its own contract, so it has to fit. |
| Proving, live run (earlier contract) | Verified on Preview (testnet), 2026-11-29: a delivery claim before funding was refused, then fund, delivery claim and client acceptance went through ([runbook](RUNBOOK-LIVE-PREVIEW.md), [results](live-run-results-2026-11-29.json)). Refunds, release after the review deadline and disputes were not part of that run. |
| Token custody | Open. This contract moves no tokens. Coin custody is separate later work. Preview and Preprod are testnets. |

Pattern references: [Escrow feasibility brief](../../research/escrow-feasibility.md), [Compact pattern outline](../../research/compact-patterns-outline.md), [Silent Gavel](../silent-gavel/) (the simulator shape this slice follows).

Cardano (ADA): addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v

Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

@kshot9000 · Independent builder — not affiliated with the Midnight Foundation or IOG.
