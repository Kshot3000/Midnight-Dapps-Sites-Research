# ROSCA — rotating savings circle contract simulator

**Slice 2 (CLAUDE-ROSCA-2)** adds a three-panel browser simulator UI (`index.html`): Organizer (start the circle), Members (join + contribute), and Draw & payout (commit / reveal / draw / claim), over the same compiled contract, with a live simulated-ledger panel. Simulated ledger only — no proof bytes, no wallet, no network. Run it with `npm run compile && npm run build && npm run preview` from this directory after `npm ci`; the browser tests are `npm run test:browser`.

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
- **Contribute, once per member per round.** The amount must equal the circle's fixed contribution. The circuit proves membership with the private secret and spends a per-round nullifier, so the public ledger records *that* a member contributed and the round's contribution count — never *which* member. This private contribution ledger is **invented** (HERMES-2 gap 7): no official example demonstrates it.
- **Draw, by commit–reveal.** Each round, members commit a fresh draw seed, then reveal it (a reveal is a public act; the seed goes on the ledger). The draw scans every slot in join order: already-paid members are skipped, a member who committed but never revealed is marked forfeited for that round, and the highest revealed seed wins. This multi-party draw is **invented** (HERMES-2 gap 6).
- **Claim.** Only the drawn receiver can claim, and only if their nullifiers show they contributed every round up to and including this one — a member who missed a round cannot claim. The pot is exactly what was paid in that round (contributions × the fixed amount); a short round pays a smaller pot. Claiming advances the round; when every member has been paid once, the circle completes.

## Honest limits

- **The draw is only as fair as the commit-reveal inputs.** There is no trustless on-chain randomness. A member who reveals last can see the outcome first and withhold their reveal; that forfeits their draw for the round but still lets them choose between two outcomes.
- **A ROSCA is a trust circle, not a bank.** The contract cannot make a member contribute next round — a member who has already been paid can stop paying, and then later pots are smaller or the circle stalls (a drawn receiver who missed a round cannot claim, and this slice has no recovery path for that round). No yield and no interest: a ROSCA pays back what members put in, nothing more.
- **Every action is a public transaction.** Contribution amounts are fixed and so public by design; what is hidden is which member paid, and within a circle of at most eight the anonymity set is only the circle.
- **No deadlines in this slice.** Rounds advance when a pot is claimed; wall-clock deadline windows (pattern E9) are a later slice. No token transfers and no shielded payout. The full circle ran live on Preview (testnet) on 2026-11-30 (CLAUDE-LIVE-7, verified end to end — see `RUNBOOK-LIVE-PREVIEW.md`); the browser surface in this folder remains the local simulator. Where a network is named elsewhere in this project, Preview and Preprod are **testnets**.

## Evidence

| Case | Evidence level and result |
| --- | --- |
| Full circle | Compiled local simulator. Three members over three rounds: each drawn once, each pot equals the round's contributions, the circle completes. |
| Paid member skipped | Compiled local simulator. A paid member with the highest revealed seed in a later round is skipped; the next-highest unpaid member is drawn. |
| Withheld reveal | Compiled local simulator. A committed-but-unrevealed slot is marked forfeited for the round and the draw still finishes among the revealed seeds. |
| Missed round | Compiled local simulator. A drawn receiver who missed that round's contribution cannot claim, and nothing is paid out. |
| Contribution privacy | Compiled local simulator. The ledger holds commitments and per-round nullifiers; member secrets never appear in public state. |
| Browser full circle | Browser simulator (headless Chromium). The three-panel UI plays all three rounds: each member drawn once, total paid out 90 units, circle completes; a second contribution in a round is rejected in the UI. |
| Live full circle | Live Preview (testnet), 2026-11-30 (CLAUDE-LIVE-7). Contract `025080cd705b5a77d3bd8d0982103b6582cbfc120bde99e07d510a2b1d854eca`: three joins, three full rounds, a duplicate contribution rejected, every member paid exactly once (totalPaidOut 90 unit records), indexer read-back verified. See `RUNBOOK-LIVE-PREVIEW.md` + `live-run-results-2026-11-30.json`. |
| Token custody and funded payout | Open. The live run moved no tokens — contributions and pots are unit records; key generation and circuit evaluation establish the rules only. |

Pattern references: [ROSCA feasibility brief](../../research/rosca-feasibility.md), [Compact pattern cards](../../research/compact-patterns/README.md) (A4 round-scoped derivation, B6 nullifiers, D3 membership, E1 commit–reveal, E8 settlement deposits).

Cardano (ADA): addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v

Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

@kshot9000 · Independent builder — not affiliated with the Midnight Foundation or IOG.
