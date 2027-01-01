# ROSCA — rotating savings circle contract simulator

**The practice page (CLAUDE-ROSCA-2)**, `index.html`, plays a whole circle on the same compiled contract: Ada, Bo and Cy are three clay jars around a table, each with 30. They pay in, draw whose turn it is and hand over the pot, three times. Anyone can be told not to pay, which shows late payments, a member who can't be drawn and a circle that closes early. **Try to spoil it** runs six tricks, each on a fresh circle: paying twice, always picking the largest number, changing a number after seeing the others, taking someone else's pot, skipping a payment, and never collecting. Simulated ledger only: no proof bytes, no wallet, no network. Run it with `npm run compile && npm run build && npm run preview` from this directory after `npm ci`; the browser tests are `npm run test:browser`.

A ROSCA is a savings circle: N members each pay a fixed amount every round, one member takes the whole pot each round, and after N rounds everyone has received once. This slice models that circle in compiled Compact circuits against a simulated ledger. It generates no proofs, connects to no wallet or network, and moves no assets — contributions and pots are unit records, exactly as Silent Gavel's deposit is a unit record. Design source: [`research/rosca-feasibility.md`](../../research/rosca-feasibility.md) (GROK-27).

## Run locally

Use Node.js 24 and the [Compact toolchain installer](https://docs.midnight.network/getting-started/installation). From the repository root:

```sh
cd apps/rosca
compact update 0.36.1
npm ci
npm run compile
npm test
```

The compiler uses Compact toolchain **0.36.1** (language **0.28.0**) and the simulator pins Compact runtime **0.21.0**.

## Circle rules in this slice

- **Join, before the start.** Up to eight members join; each join records only a commitment — a hash of the member's private secret — in the slot the ledger assigns. The same secret cannot join twice.
- **Start.** Only the organizer (whose digest is sealed at deployment) can start the circle, and only with at least two members. Starting opens round 1 and closes joining.
- **Contribute, once per member per round.** The amount must equal the circle's fixed contribution. The circuit proves the member's commitment is in the circle's Merkle tree without saying which one it is, and spends a per-round nullifier, so nobody can pay twice in a round or pay without having joined. The transaction shows that a member paid, not which slot. This private contribution ledger is **invented** (HERMES-2 gap 7): no official example demonstrates it.
- **Pay a missed round late.** While the circle is running, a member can pay for an earlier round they missed. That round's pot was short, so the units go to its receiver, not into the current pot. If that pot is still set aside, they are added to it. The transaction shows which round is being paid, not which member is paying. Once nothing is owed, an unpaid member can enter draws again.
- **Draw, by commit–reveal.** Each round, every member who has not been paid commits a secret number, then reveals it (a reveal is a public act; the number goes on the ledger). The revealed numbers are added together, the total is hashed into one ticket per slot, and the highest ticket wins, so a bigger number gives no advantage. Only members who have paid for every round so far can enter; they prove it against a tree of all contributions, without pointing at which ones were theirs. This multi-party draw is **invented** (HERMES-2 gap 6).
- **Fair order.** The first reveal closes commits, and it has to wait until every unpaid member has committed or the commit window is over, so nobody chooses a number after seeing another. The draw has to wait until every committed member has revealed or the reveal window is over, so the caller cannot cut anyone off. A member who committed but never revealed is marked forfeited for that round. Each window lasts the time sealed at deployment (one hour to thirty days). A contract cannot read the clock, only compare it, so whoever opens a window supplies the time; it cannot be in the future and must be less than ten minutes old.
- **Claim.** Only the drawn receiver can claim. The pot is exactly what was paid in that round (contributions × the fixed amount); a short round pays a smaller pot. Claiming advances the round; when every member has been paid once, the circle completes.
- **Set an unclaimed pot aside.** The draw gives the receiver one full window to claim. After that they can still claim, but anyone can also set the pot aside, which opens the next round (or completes the circle after the last one). The receiver loses nothing: they alone can collect that pot later, with no deadline, even after the circle has completed or closed early. They count as paid, so they are not drawn again.
- **Close a stuck circle.** If a round stops moving before anyone reveals a number, any member can give notice, proving membership without showing their slot. If the draw has already been entered, notice has to wait until the commit window is over. Members then have one full window (the length sealed at deployment) to pay what they owe and enter the draw. A new entry or the first reveal cancels the notice. If neither happens, anyone can close the circle, and each member who paid for that round can take that payment back once. The refund shows which payment was returned, not which slot made it.

## Honest limits

- **The draw is only as fair as the commit-reveal inputs.** There is no trustless on-chain randomness. One entered member who picks a random number and keeps it secret until the reveal is enough to stop anyone choosing the winner in advance; without one, the entrants could agree on the result. A member who reveals last can see the outcome first and withhold their reveal; that forfeits their draw for the round but still lets them choose between two outcomes.
- **A ROSCA is a trust circle, not a bank.** The contract cannot make a member contribute next round — a member who has already been paid can stop paying, and then later pots are smaller. A member who misses a round while unpaid cannot enter a draw until they have paid for it. If every unpaid member owes for a round and none of them pays, the circle can only be closed early. That returns the current round's payments and nothing else: earlier pots stay with their receivers, so a member who was never drawn loses what they put into them. Paying late carries no penalty. No yield and no interest: a ROSCA pays back what members put in, nothing more.
- **Hiding who paid has limits.** Joining, entering a draw, revealing and claiming still show the member's slot, and only members who paid every round can enter a draw, so entering shows that slot is paid up. A late payment shows which round it is for, so if the same member then enters a draw, the payer is easy to guess. When everyone has paid, everyone knows. Contribution amounts are fixed and public. The order and timing of transactions, or the wallet and network a member uses, can also give a payer away; none of that was tested. With at most eight members the crowd to hide in is small.
- **A missing payment is hidden too.** The circle sees that a contribution is missing, but not whose it is when a member already paid out stops paying. The contract has no way to name them.
- **A pot that is never collected stays set aside for good.** Only its receiver can take it, so if they have lost their secret, those units are not shared among the others. Contributions have no deadline unless a member gives notice to close.
- **Unit records only.** No token transfers and no shielded payout. An earlier contract, where the highest number itself won and each contribution showed the slot that paid, ran live on Preview (testnet) on 2026-11-30 (CLAUDE-LIVE-7 — see `RUNBOOK-LIVE-PREVIEW.md`). The contract as it is now completed a [run on Preview (testnet)](RUNBOOK-LIVE-PREVIEW.md#latest-run) on 2027-01-01, in four made-up circles. The browser surface in this folder remains the local simulator. Where a network is named elsewhere in this project, Preview and Preprod are **testnets**.

## Evidence

| Case | Evidence level and result |
| --- | --- |
| Full circle | Compiled local simulator. Three members over three rounds: each drawn once, each pot equals the round's contributions, the circle completes. |
| Paid member skipped | Compiled local simulator. A paid member still contributes but is refused entry to later draws. |
| Rigging attempt | Compiled local simulator. A member who always commits the largest possible number wins about a third of 60 three-member draws (the test accepts 8 to 32); under the earlier rule they won every one. |
| Commit after a reveal, early draw, wrong time | Compiled local simulator. Each is rejected. |
| Withheld reveal | Compiled local simulator. Once the reveal window is over, a committed-but-unrevealed slot is marked forfeited and the draw finishes among the members who revealed. |
| Missed round | Compiled local simulator. A member who missed a contribution cannot enter the draw, so the pot goes to someone who can claim it. |
| Everyone unpaid missed a round | Compiled local simulator and browser simulator. Nobody can enter the draw until one of them pays for the missed round. The late units go to that round's receiver, and the circle then runs to completion with every contribution paid out. |
| Late payment rules | Compiled local simulator. Paying for the current or a future round, twice for one round, the wrong amount, or from outside the circle is rejected. |
| Closing a stuck circle | Compiled local simulator and browser simulator. Closing without notice, before the window is over, while members can still commit, or after a reveal is rejected. A new draw entry cancels the notice. After closing, each payment for that round is returned once, only to a member who made it, and units paid out plus units returned equal units paid in. |
| Receiver never claims | Compiled local simulator and browser simulator. Setting the pot aside before the draw or before the claim window is over is rejected. Afterwards the circle plays on to completion without the absent receiver being drawn again. Only that receiver can collect the pot, once, including after completion or an early close, and a late payment for that round is added to it. |
| Who gave notice or took a refund | Compiled local simulator. From the same state, notices from two members have identical public data; refunds differ only in the payment's one-time code. |
| Who paid stays hidden | Compiled local simulator. From the same state, contributions by three different members have identical public data except for the one-time code and its tree hash, and a member's entry into a later draw contains neither. This checks the transaction's public data, not timing, wallets or the network. |
| Largest circle | Compiled local simulator. Eight members over eight rounds complete, which fills both trees. |
| Secrets stay off the ledger | Compiled local simulator. The ledger holds commitments and per-round nullifiers; member secrets never appear in public state. |
| Browser full circle | Browser simulator (headless Chromium). The page plays all three rounds: each member is drawn once and ends with what they started with. A second contribution in a round and a number changed after the others were revealed are rejected. |
| Live run | Verified on Preview (testnet), 2027-01-01. Four circles covered every circuit: one paid everybody, and the others dealt with a late payment, a member who stopped paying and a circle that closed early. Paying twice, entering a draw unpaid and taking somebody else's pot were refused. Contracts `863e8660cdb359619d2d6cf9350103f8c26740411102ddca52b0cf65b08c5071`, `f384a0818acb9bda83109e1928df4d0b15f15dcb1b551c2e476c657012c39317`, `38a273cc8930704b7bc93770fe11953274960ed216233ab4ccbc368f5de69895`, `ff9ac650dc8ddda8ef0211767dbb702ab1c183f572f18a6e4dada6358b1fd32b`. [Every step](RUNBOOK-LIVE-PREVIEW.md#latest-run). |
| Size | On 2027-01-01 Preview refused this contract with 13 circuits: the deployment was too large for one block. It has 10 now. `contribute` also pays for a missed round, `claim` also collects a pot that was set aside, and `moveOn` either sets a pot aside or closes the circle. |
| Live full circle (earlier contract) | Live Preview (testnet), 2026-11-30 (CLAUDE-LIVE-7). Contract `025080cd705b5a77d3bd8d0982103b6582cbfc120bde99e07d510a2b1d854eca`: three joins, three full rounds, a duplicate contribution rejected, every member paid exactly once (totalPaidOut 90 unit records), indexer read-back verified. See `RUNBOOK-LIVE-PREVIEW.md` + `live-run-results-2026-11-30.json`. |
| Token custody and funded payout | Open. The live run moved no tokens — contributions and pots are unit records; key generation and circuit evaluation establish the rules only. |

Pattern references: [ROSCA feasibility brief](../../research/rosca-feasibility.md), [Compact pattern cards](../../research/compact-patterns/README.md) (A4 round-scoped derivation, B6 nullifiers, D3 membership, E1 commit–reveal, E8 settlement deposits).

Cardano (ADA): addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v

Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

@kshot9000 · Independent builder — not affiliated with the Midnight Foundation or IOG.
