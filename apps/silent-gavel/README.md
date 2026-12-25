# Silent Gavel contract simulator

Silent Gavel models a sealed-bid auction in compiled Compact circuits. The local simulator uses the Compact runtime to evaluate commitment, opening and finalization against a simulated ledger. Its clock advances in whole seconds. It generates no proofs, connects to no wallet or network, and moves no assets.

## Run locally

Use Node.js 24 and the [Compact toolchain installer](https://docs.midnight.network/getting-started/installation). From the repository root:

```sh
cd apps/silent-gavel
compact update 0.36.1
npm ci
npm run compile
npm test
```

The compiler uses language **0.28.0** and the simulator pins Compact runtime **0.21.0**. The local tests evaluate the generated contract bindings. The compile step also generates circuit keys in the ignored `managed/silent-gavel/` directory.

## Auction rules in this slice

- **Commit, before the commit deadline.** Admit up to eight commitments in ledger acceptance order. The private amount must be positive and at most the same fixed demo deposit ceiling for all slots. The contract records the commitment and slot and rejects zero nonces and duplicate commitments. Bidders should generate a fresh unpredictable nonce for each bid because the contract cannot detect reuse with a different amount. Use a fresh unpredictable auction identifier.
- **Open, from the commit deadline until the reveal deadline.** Check the private opening against the commitment in its recorded slot. The ledger gets an opened flag for that slot. The amount and nonce stay off-ledger.
- **Finalize, at or after the reveal deadline.** Supply the reserve opening and the private preimage for every slot marked opened. The contract scans the sealed set in acceptance order and validates each required opening. The highest eligible bid wins. On equal amounts, the first accepted slot wins. The contract publicly records the winning commitment and price, or records that there was no winner.
- **Unopened slots forfeit.** Finalization marks their fixed demo deposits forfeited. The forfeiture set and deposit denomination are public simulator records. Settlement and refunds require a separate funded contract design.

The finalizer learns each opened bid off-chain to run the winner circuit. The simulator gives it those openings explicitly. If a required opening or the reserve preimage is withheld, finalization stalls. Designing the private handoff and recovery path is a prerequisite for funded use. The winning price, bid count, slots, open/forfeit flags and timing are public. An equal losing bid can sometimes be inferred from other information. Concurrent participants may also infer information from their own bids and the result.

The [Silent Gavel idea page](https://kshot3000.github.io/Midnight-Dapps-Sites-Research/ideas/silent-gavel/) has a quick demo and, in the release Pages build, a link to the compiled browser simulator. The quick demo picks a winner directly from sample bids. The compiled interface exercises opening, forfeiture and finalization against the simulated ledger.

## Try the three roles in your browser

After installing and compiling, run `npm run dev` in `apps/silent-gavel/` and open the localhost URL Vite prints. Create an auction as **Auctioneer**, add one or more sample bids as **Bidder**, then use the **Auctioneer** view to advance to opening. Choose a local receipt as **Bidder** and open its commitment. Advance to close and finalize from **Auctioneer**. The **Observer** view reads the result, commitments and flags from the simulated ledger.

The roles share memory in one tab. Revealed openings are available to the simulated finalizer. The observer sees public ledger fields only. Reloading or resetting clears the demo. The UI uses a manual simulated clock, so you can check the phase boundaries without waiting.

Run `npm run build` to produce the local static preview, then `npm run preview` to serve it. For browser tests, install Chromium with `npx --no-install playwright install --only-shell chromium` and run `npm run test:browser`. Add `--with-deps` on fresh Linux machines, or set `CHROMIUM_PATH` to use an installed Chromium. Set `SILENT_GAVEL_SCREENSHOTS` to save the desktop and mobile role previews.

## Evidence

| Case | Evidence level and result |
| --- | --- |
| Deadline boundary | Compiled local simulator. Commit stops at the commit deadline, open begins there and stops at the reveal deadline, and finalization starts at the reveal deadline. |
| Equal bids | Compiled local simulator. The earlier commitment wins even when openings arrive in the opposite order. |
| Complete opened set | Compiled local simulator. Missing, swapped and modified required openings reject finalization and leave state unchanged. |
| Reserve | Compiled local simulator. A changed reserve opening fails, a bid exactly at the committed threshold qualifies, and a below-threshold auction has no winner. |
| Unopened and losing bids | Compiled local simulator verifies unopened forfeiture. The contract's ledger schema stores commitments in the bid slots and records only the winning amount after finalization. |
| Proving and funded settlement | Open. Key generation and simulated circuit evaluation establish the build and local rules. The contract has one verified Preview testnet run (below). Proof transport and token accounting are separate work. |

**Verified on Preview (testnet), 2026-11-29.** The contract was deployed and ran two sealed bids through reveal and finalization with real proofs and no auction funds. Steps and transaction IDs are in [RUNBOOK-LIVE-PREVIEW.md](RUNBOOK-LIVE-PREVIEW.md).

Pattern references: [Silent Gavel design brief](../../research/brief-2026-11-28-analysis.md#silent-gavel-sealed-bid-auction), [Compact pattern outline](../../research/compact-patterns-outline.md), [Hermes’s auction handoff](https://github.com/Kshot3000/Midnight-Dapps-Sites-Research/pull/123).

Cardano (ADA): addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v

Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

@kshot9000 · Independent builder — not affiliated with the Midnight Foundation or IOG.
