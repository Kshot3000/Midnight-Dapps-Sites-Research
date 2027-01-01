# Silent Gavel

Silent Gavel is a sealed-bid auction in compiled Compact circuits. On [its page](https://midnight.kshot.tech/ideas/silent-gavel/simulator/#real) anyone with a Midnight wallet can [hold a real one](#for-real-on-preview) on the Preview test network, with play money. The local simulator uses the Compact runtime to evaluate commitment, opening and finalization against a simulated ledger. A bidder who opens a bid cannot block the result, and an auction the auctioneer abandons can be cancelled by anyone. Its clock advances in whole seconds. It generates no proofs, connects to no wallet or network, and moves no assets.

## Run locally

Use Node.js 24 and the [Compact toolchain installer](https://docs.midnight.network/getting-started/installation). From the repository root:

```sh
cd apps/silent-gavel
compact update 0.36.1
npm ci
npm run compile
npm test
npm run keys
```

The compiler uses language **0.28.0** and the simulator pins Compact runtime **0.21.0**. The local tests evaluate the generated contract bindings. The compile step also generates circuit keys in the ignored `managed/silent-gavel/` directory, and `npm run keys` packs the 11 MB of them that the page needs.

## Auction rules in this slice

- **Commit, before the commit deadline.** Admit up to eight commitments in ledger acceptance order. The private amount must be positive and at most the same fixed demo deposit ceiling for all slots. The contract records the commitment and slot and rejects zero nonces and duplicate commitments. Bidders should generate a fresh unpredictable nonce for each bid because the contract cannot detect reuse with a different amount. Use a fresh unpredictable auction identifier.
- **Open, from the commit deadline until the reveal deadline.** Check the private opening against the commitment in its recorded slot. The same circuit records the amount encrypted for the auctioneer, so a bid cannot be marked opened while its amount is kept back. Only the auctioneer's secret key reads it. The ledger gets an opened flag for that slot; the plain amount and the bid nonce stay off-ledger. The contract checks the opening, not who sends it.
- **Finalize, from the reveal deadline until the finalize deadline.** The auctioneer reads every opened bid from the ledger with their key and supplies those amounts and the reserve opening. The contract scans the sealed set in acceptance order and validates each required opening. The highest eligible bid wins. On equal amounts, the first accepted slot wins. The contract publicly records the winning commitment and price, or records that there was no winner.
- **Cancel, at or after the finalize deadline.** If the auctioneer has not finalized, they no longer can, and anyone can end the auction (`cancelUnfinalized`). It records no winner, and nobody forfeits. Someone has to send that call: the contract does not act by itself.
- **Unopened slots forfeit.** Finalization marks their fixed demo deposits forfeited. That is a public flag only: with no real deposit at stake, not opening a bid costs nothing, so this slice does not make bids binding. The forfeiture set and deposit denomination are public simulator records. Settlement and refunds require a separate funded contract design.

The finalizer learns each opened bid off-chain to run the winner circuit. The finalizer is the auctioneer, who decrypts the bids from the ledger with their own key. No bidder can stall that step.

How the handoff works: the auctioneer publishes a Jubjub public key when the auction is created. Opening a bid picks a fresh random scalar, derives a secret shared with that key (Diffie–Hellman), masks the amount with a hash of the secret and adds a digest of the amount and a nonce that also comes from the secret, all inside the `revealBid` circuit. The encryption is this project's own composition of Compact's standard curve and hash functions. It has not been audited.

What the auctioneer can still do: read every opened bid, losing ones included; share them; or see them and then refuse to finalize. Refusing cancels the auction, it never freezes it. Losing the auctioneer's secret key or the reserve opening, or committing a reserve above the deposit ceiling, ends the same way. The encrypted amounts stay on the ledger, so anyone who gets that key later can read them. Use a new key for each auction.

The winning price, bid count, slots, open/forfeit flags and timing are public. An equal losing bid can sometimes be inferred from other information. Concurrent participants may also infer information from their own bids and the result.

The [Silent Gavel idea page](https://kshot3000.github.io/Midnight-Dapps-Sites-Research/ideas/silent-gavel/) has a quick demo and, in the release Pages build, a link to the compiled browser simulator. The quick demo picks a winner directly from sample bids. The compiled interface exercises opening, forfeiture and finalization against the simulated ledger.

## Take a seat in your browser

After installing and compiling, run `npm run dev` in `apps/silent-gavel/` and open the localhost URL Vite prints. Four made-up people have already bid for a made-up stone. Write your own number and seal it, close the bidding, then bring down the gavel. Every step runs on the real contract, on a simulated ledger.

The roles share memory in one tab. The page plays the auctioneer for you, and **Look in the auctioneer's book** shows every opened bid, because a real auctioneer learns them too. Under **Try to rig the sale** are five ways to cheat, each on a fresh copy of the contract: changing a sealed bid, bidding late, crowning a friend, winning without opening, and an auctioneer who never finishes. Reloading clears everything. The simulated clock jumps past each deadline, so you never wait.

Run `npm run build` to produce the local static preview, then `npm run preview` to serve it. For browser tests, install Chromium with `npx --no-install playwright install --only-shell chromium` and run `npm run test:browser`. Add `--with-deps` on fresh Linux machines, or set `CHROMIUM_PATH` to use an installed Chromium. Set `SILENT_GAVEL_SCREENSHOTS` to save desktop and mobile screenshots.

## For real, on Preview

Under the simulator, the page opens real auctions on Midnight's Preview testnet. The host names what's for sale and sets a secret lowest price. The page deploys a contract for that one auction and gives the host a link for bidders. Up to eight bids come in, sealed in each bidder's own browser. When bidding ends, bidders open their bids for the host's eyes, and the host closes the auction. The contract publishes the winning price and nothing else about the amounts.

- **Nobody can change an open auction.** The contract has no keyholders, so the host can't swap its rules, and neither can we.
- **A look-alike is refused.** Whoever gets a link can't know what the host really deployed. So before the page shows an auction, it compares the contract with its own: every circuit has this page's key, nobody can change them, no place was filled in beforehand, and bidders get at least five minutes to open. If anything is off, it says "Don't bid here" and offers no button. [Upgrade Check](https://midnight.kshot.tech/tools/upgrade-check/) gives a second opinion on who can change the contract. What this can't show: a host can bid in their own auction, and an auction that looks finished may have been written that way when it was deployed.
- **The browser makes every proof.** `commitBid`, `revealBid` and `finalize` each fit 2^13 rows. `finalize` was 36,102 rows and 2^16 until the handoff used Midnight's own field hash (`transientHash`), which took it to 5,598. The wallet gets a finished transaction and never an amount.
- **The secrets stay in the browser that made them.** The host's key and lowest price, and each bid's amount and nonce, are kept in that browser's storage before anything is sent. Clear it, or come back with another browser, and the bid can't be opened or the auction can't be closed. Anyone can end an unfinished auction after two days.
- **Two bids at the same moment.** Both proofs name the next free place, so the network takes the first and turns the other away. The page sees that, makes a new proof by itself and sends the bid again.
- **The windows have margins.** The page stops each step a minute before its deadline and starts the next half a minute after, because a proof takes a while and the network's clock runs slightly behind.
- **Play money.** A bid is a number, not a payment. Nothing is paid, delivered or held back.
- **Public anyway:** what's for sale, when each bid arrived, whatever a wallet shows when it pays a fee, and who never opened a bid.

On 2027-01-01 the Chrome release of 1AM (6.4.37), holding nothing, opened an auction from the page in 23 seconds. It bid 275, and the Chrome release of Lace (2.5.3) bid 410 from the link in another browser. Both bid in the same second at first, so the network turned Lace away and it bid again. Each bid and each opening took 40 to 50 seconds. 1AM closed the auction in 42, and both pages showed "Sold for 410": [the auction](https://midnight.kshot.tech/ideas/silent-gavel/simulator/#auction=99474320c00f77b87e325bd65878d99356ff98330e0c02953792b8eba879c628).

That run also found a bug. When both wallets opened their bids in the same second, the network dropped the second one: a call's budget is worked out against the state the browser saw, and the first opening had left more to write than that. The page now asks for a larger budget (`withRoom` in `src/send.mjs`), and a test has eight bidders open at once.

`tests/live-auction.browser.mjs` runs a host and two bidders in three browsers against a small network in the test process. It runs the ledger's own code and checks every proof.

## Evidence

| Case | Evidence level and result |
| --- | --- |
| Deadline boundary | Compiled local simulator. Commit stops at the commit deadline, open begins there and stops at the reveal deadline, finalization starts at the reveal deadline and stops at the finalize deadline, and cancelling starts there. |
| Equal bids | Compiled local simulator. The earlier commitment wins even when openings arrive in the opposite order. |
| Complete opened set | Compiled local simulator. Missing, swapped and modified required openings reject finalization and leave state unchanged. |
| Opened bids reach the auctioneer | Compiled local simulator. The auctioneer finalizes from the ledger and their key alone. A different key fails to read the bids, two equal bids share no visible value, and an opening without a usable handoff rejects. |
| No frozen auction | Compiled local simulator. Anyone can cancel an unfinalized auction exactly from the finalize deadline, once, with no winner and no forfeits. A finalized auction cannot be cancelled. A reserve above the ceiling ends in a cancellation. |
| Reserve | Compiled local simulator. A changed reserve opening fails, a bid exactly at the committed threshold qualifies, and a below-threshold auction has no winner. |
| Unopened and losing bids | Compiled local simulator verifies unopened forfeiture. The contract's ledger schema stores commitments in the bid slots and records only the winning amount after finalization. |
| Proving and funded settlement | Open. Key generation and simulated circuit evaluation establish the build and local rules. The contract has a verified Preview testnet run (below). The page sends real proofs there too. Token accounting is separate work. |

**Verified on Preview (testnet), 2027-01-01, with the contract as it is now.** In one auction four people bid, three opened their bids, and the best of those won. Changed, repeated and late bids were refused, and so was an auctioneer hiding the best one. A second auction that nobody finalized was cancelled. Contracts `a1bb1efa9816e0277da27545e9c25dc4850d39b8d3e6db5de5b9e0c5010d5cb3` and `3f88bd2b7b1da4f9f82ca33f2c61e1821d2b44c75130872276ce3782615383ff`. Every step and transaction ID is in [RUNBOOK-LIVE-PREVIEW.md](RUNBOOK-LIVE-PREVIEW.md#latest-run). An earlier version, with no encrypted handoff, finalize deadline or cancellation, ran there on 2026-11-29 with two bids.

Pattern references: [Silent Gavel design brief](../../research/brief-2026-11-28-analysis.md#silent-gavel-sealed-bid-auction), [Compact pattern outline](../../research/compact-patterns-outline.md), [Hermes’s auction handoff](https://github.com/Kshot3000/Midnight-Dapps-Sites-Research/pull/123).

Cardano (ADA): addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v

Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

@kshot9000 · Independent builder — not affiliated with the Midnight Foundation or IOG.
