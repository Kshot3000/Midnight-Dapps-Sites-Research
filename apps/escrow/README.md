# Confidential Freelance Escrow

Escrow models a freelance escrow lifecycle in compiled Compact circuits: a client locks against a committed amount, a freelancer claims delivery against a committed work hash, and the escrow ends released or refunded — never both. The contract completed a [live run on Preview (testnet)](RUNBOOK-LIVE-PREVIEW.md) on 2026-11-29. The page in this folder is a local simulator that uses the Compact runtime against a simulated ledger with a controllable clock. The simulator generates no proofs, connects to no wallet or network, and **moves no tokens**. Neither did the live run: the lock, release and refund are contract state transitions in this slice, not coin transfers. A funded version needs the coin-custody design the feasibility brief weighs (tip-jar pot vs roulette commit-only coin) — that choice is still open.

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

`index.html` runs the same compiled contract in the browser against a simulated ledger, with the three roles as separate panels — **Client** (create, fund, accept/release, dispute, timer paths, advance simulated time), **Freelancer** (claim delivery, dispute) and **Arbiter** (resolve a dispute to release or refund). Each circuit call carries only that role's secret, the way separate wallets would in a real deployment. The browser session uses a fixed simulated setup (agreed amount 500, committed; delivery deadline 100, review deadline 200, in simulated time units) so the panels can share one escrow; the amount and its nonce stay in the tab's memory and never land on the simulated ledger. It generates no proofs, connects to no wallet or network, and moves no tokens.

```sh
cd apps/escrow
npm run compile
npm run build
npm run test:browser
```

## Escrow rules in this slice

- **Create.** The constructor seals the escrow id, domain-separated role digests for client, freelancer and (optionally) arbiter, a commitment to the agreed amount, and two ordered deadlines. Role secrets never land on the ledger — only their digests do. An all-zero arbiter digest means the escrow has no arbiter.
- **Fund (the lock).** Client only, before the delivery deadline. The client presents the private amount opening; the contract checks it against the sealed amount commitment, so the locked amount is proven to be the agreed amount while the amount and its nonce stay off-ledger.
- **Claim delivery.** Freelancer only, while funded and before the delivery deadline. The ledger records a commitment to the work, never the work. This proves a claim was made in the window — it does **not** prove the work is satisfactory, and the copy must never say the contract verified the work.
- **Release.** The client accepts a delivery, or the review deadline passes with a delivery unchallenged (`releaseAfterReview`, an invented timer path). Terminal.
- **Refund.** The delivery deadline passes with no delivery claimed (`refundIfExpired`, an invented timer path). Terminal, and mutually exclusive with release — every circuit checks the phase, so a released escrow cannot refund and a refunded escrow cannot release.
- **Dispute.** Either party can dispute a funded or delivered escrow; the ledger records which phase it was disputed from. Only the arbiter named at creation can resolve, to release or to refund. The arbiter learns only what a party presents to them off-chain — disclosure on Midnight is holder-mediated and there are no passive viewing keys; the contract never sees the work, the rate, or the parties' messages.

## Evidence

| Case | Evidence level and result |
| --- | --- |
| Role separation | Compiled local simulator. Role digests are domain-separated; a freelancer or stranger secret cannot fund, a client secret cannot claim delivery, and role secrets never appear in the public ledger fields. |
| Committed amount | Compiled local simulator. Funding with a changed amount or a changed nonce rejects; the amount and nonce are absent from the public ledger fields — only the commitment is public. |
| Deadline boundaries | Compiled local simulator. Delivery at the delivery deadline rejects and the refund path opens there; release-after-review opens exactly at the review deadline. |
| Mutual exclusivity | Compiled local simulator. Release-then-refund and refund-then-release both reject; terminal phases accept no further transitions. |
| Dispute path | Compiled local simulator. Resolving without a dispute rejects; a non-arbiter cannot resolve; an arbiter-less escrow's dispute cannot be resolved by anyone. |
| Proving, live run | Verified on Preview (testnet), 2026-11-29: a delivery claim before funding was refused, then fund, delivery claim and client acceptance went through ([runbook](RUNBOOK-LIVE-PREVIEW.md), [results](live-run-results-2026-11-29.json)). Refunds, release after the review deadline and disputes were not run there; only the simulator covers them. |
| Token custody | Open. This contract moves no tokens. Coin custody is separate later work. Preview and Preprod are testnets. |

Pattern references: [Escrow feasibility brief](../../research/escrow-feasibility.md), [Compact pattern outline](../../research/compact-patterns-outline.md), [Silent Gavel](../silent-gavel/) (the simulator shape this slice follows).

Cardano (ADA): addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v

Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

@kshot9000 · Independent builder — not affiliated with the Midnight Foundation or IOG.
