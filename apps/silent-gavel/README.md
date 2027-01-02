# Silent Gavel

Silent Gavel is a sealed-bid auction in compiled Compact circuits. On [its page](https://midnight.kshot.tech/ideas/silent-gavel/simulator/#real) anyone with a Midnight wallet can [hold a real one](#for-real-on-preview) on the Preview test network, where every bid locks its full amount in test dollars. That part has a contract of its own, `contract/funded-auction.compact`. The practice auction above it keeps the older one, `contract/silent-gavel.compact`, where a bid is only a number. The local simulator uses the Compact runtime to evaluate commitment, opening and finalization against a simulated ledger. A bidder who opens a bid cannot block the result, and an auction the auctioneer abandons can be cancelled by anyone. Its clock advances in whole seconds. It generates no proofs, connects to no wallet or network, and moves no assets.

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

The compiler uses language **0.28.0** and the simulator pins Compact runtime **0.21.0**. The local tests evaluate the generated contract bindings. `npm run keys` makes the proving files the page needs, 45 MB in all, and fetches Midnight's own two circuits for shielded coins.

## Auction rules in this slice

- **Commit, before the commit deadline.** Admit up to eight commitments in ledger acceptance order. The private amount must be positive and at most the same fixed demo deposit ceiling for all slots. The contract records the commitment and slot and rejects zero nonces and duplicate commitments. Bidders should generate a fresh unpredictable nonce for each bid because the contract cannot detect reuse with a different amount. Use a fresh unpredictable auction identifier.
- **Open, from the commit deadline until the reveal deadline.** Check the private opening against the commitment in its recorded slot. The same circuit records the amount encrypted for the auctioneer, so a bid cannot be marked opened while its amount is kept back. Only the auctioneer's secret key reads it. The ledger gets an opened flag for that slot; the plain amount and the bid nonce stay off-ledger. The contract checks the opening, not who sends it.
- **Finalize, from the reveal deadline until the finalize deadline.** The auctioneer reads every opened bid from the ledger with their key and supplies those amounts and the reserve opening. The contract scans the sealed set in acceptance order and validates each required opening. The highest eligible bid wins. On equal amounts, the first accepted slot wins. The contract publicly records the winning commitment and price, or records that there was no winner.
- **Cancel, at or after the finalize deadline.** If the auctioneer has not finalized, they no longer can, and anyone can end the auction (`cancelUnfinalized`). It records no winner, and nobody forfeits. Someone has to send that call: the contract does not act by itself.
- **Unopened slots forfeit.** (The practice contract. In a real auction the money goes back.) Finalization marks their fixed demo deposits forfeited. That is a public flag only: with no real deposit at stake, not opening a bid costs nothing, so this slice does not make bids binding. The forfeiture set and deposit denomination are public simulator records. Settlement and refunds require a separate funded contract design. That is [the second contract](#for-real-on-preview).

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

Under the simulator, the page opens real auctions on Midnight's Preview testnet. The host names what's for sale and sets a secret lowest price. The page deploys a contract for that one auction and gives the host a link for bidders. Up to eight bids come in, sealed in each bidder's own browser, and **every bid locks its full amount in the contract**. When bidding ends, bidders open their bids for the host's eyes, and the host closes the auction. The winning money can then only go to the host, and every other bid can only go back to whoever made it.

An open auction house asks for a deposit, and a deposit tells people roughly what you'll pay. Here the whole amount is locked as a shielded coin, so a bid can't be a bluff and still says nothing. The contract publishes the winning price and no other amount.

| Call | Who | What happens |
| --- | --- | --- |
| `placeBid` | A bidder, until bidding ends | Records the sealed bid. The network only takes it together with a shielded coin of exactly the sealed amount. |
| `openBid` | The same bidder, in the opening time | Hands the amount to the host, encrypted, in the same proof. |
| `close` | The host, up to two days later | Counts every opened bid against the secret lowest price. The earlier bid wins a tie. |
| `abandon` | Anyone, if the host never closes it | Ends the auction. Every bid goes back. |
| `collect` | The host for the winning bid, each bidder for the others | Takes one whole coin out of the contract, to any wallet. |

- **The host can't take a losing bid.** An opened bid shows the host its amount and its seal, which is enough to check it and to collect it if it won. Taking money back needs the secret behind the seal, and that never leaves the bidder's browser.
- **Nobody can change an open auction.** The contract has no keyholders, so the host can't swap its rules, and neither can we.
- **No bid was there before the auction.** Whoever deploys a contract can write anything into its first record. The page makes that record again from the auction's own terms and compares every byte, so a host can't start with a bid nobody made.
- **A look-alike is refused.** Whoever gets a link can't know what the host really deployed. So before the page shows an auction, it compares the contract with its own: every circuit has this page's key, nobody can change them, it takes these test dollars, there is one locked coin for every bid, bidders get at least five minutes to open, and no money can be stuck for longer than the page's own times. If anything is off, it says "Don't bid here" and offers no button. [Upgrade Check](https://midnight.kshot.tech/tools/upgrade-check/) gives a second opinion on who can change the contract. What this can't show: a host can bid in their own auction.
- **The browser makes every proof.** `placeBid` has 6,069 rows, `openBid` 1,681, `close` 1,549 and `collect` 12,460. The wallet gets a finished transaction. It sees how much test money a bid takes, because that money is in the wallet, but not the lowest price, the key or the secrets.
- **The secrets stay in the browser that made them.** The host's key and lowest price, and each bid's amount and secret, are kept in that browser's storage before anything is sent. Clear it, or come back with another browser, and the bid can't be opened or its money taken back.
- **Two bids at the same moment.** Both proofs name the next free place, so the network takes the first and turns the other away. The page sees that, makes new proofs by itself and sends the bid again.
- **The windows have margins.** The page stops each step a minute before its deadline and starts the next half a minute after, because a proof takes a while and the network's clock runs slightly behind.

What it doesn't do:

- **A bidder can still walk away** by not opening their bid. They get their money back, and the best opened bid wins. Once a bid is open, there is no way back.
- **The host learns every opened amount,** losing ones included, and could tell others afterwards.
- **It doesn't deliver anything.** The contract moves the money when the gavel falls, whether or not the watch arrives. [Escrow](https://midnight.kshot.tech/ideas/freelance-escrow/simulator/) is the app for that.
- **Test money only.** Test dollars are free and worth nothing. Nobody outside this project has audited the contract.
- **Public anyway:** what's for sale, when each bid arrived, which ones were opened and collected, and the winning price.

**Run on Preview, 2027-01-02.** Two auctions, four bids, 15 transactions and nine refusals, with every test dollar counted at the end: [the record](RUNBOOK-LIVE-PREVIEW.md#latest-run-of-an-auction-with-real-bids). Among the refusals: closing with a bid left out, the host taking a losing bid's money, and the winner taking theirs back.

**With the released wallets, the same day.** The Chrome release of 1AM (6.4.37) opened an auction in 19 seconds and took its free test dollars in 64. The Chrome release of Lace (2.5.3) bid 410 from the link in 70 seconds, and 1AM's own bid of 275 took 77, because Lace's landed first and 1AM's page had to make its proofs again. Both opened their bids in the same second, and both landed. 1AM closed the sale in 24 seconds and collected the 410 in 88, without needing any money for fees: [the auction](https://midnight.kshot.tech/ideas/silent-gavel/simulator/#auction=6b0517093284f215b0b070e576fb3ca13cb22be6fdfbd22855cb03765a5c03aa).

`tests/live-auction.browser.mjs` runs a host and two bidders in three browsers against a small network in the test process. It runs the ledger's own code, checks every proof, and counts every test dollar at the end. `tests/live-auction.test.mjs` tries to cheat each rule, and looks for a losing amount in everything a call makes public.

Before 2027-01-02 a real auction here ran on the older contract and bids were only numbers. The page says so when somebody opens a link to one of those.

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
| Proving and funded settlement | The practice contract has a verified Preview testnet run (below) and moves no money. The second contract locks and pays out shielded test dollars with real proofs, [on Preview](#for-real-on-preview). |

**The practice contract on Preview (testnet), 2027-01-01, as it is now.** In one auction four people bid, three opened their bids, and the best of those won. Changed, repeated and late bids were refused, and so was an auctioneer hiding the best one. A second auction that nobody finalized was cancelled. Contracts `a1bb1efa9816e0277da27545e9c25dc4850d39b8d3e6db5de5b9e0c5010d5cb3` and `3f88bd2b7b1da4f9f82ca33f2c61e1821d2b44c75130872276ce3782615383ff`. Every step and transaction ID is in [RUNBOOK-LIVE-PREVIEW.md](RUNBOOK-LIVE-PREVIEW.md#latest-run). An earlier version, with no encrypted handoff, finalize deadline or cancellation, ran there on 2026-11-29 with two bids.

Pattern references: [Silent Gavel design brief](../../research/brief-2026-11-28-analysis.md#silent-gavel-sealed-bid-auction), [Compact pattern outline](../../research/compact-patterns-outline.md), [Hermes’s auction handoff](https://github.com/Kshot3000/Midnight-Dapps-Sites-Research/pull/123).

Cardano (ADA): addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v

Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

@kshot9000 · Independent builder — not affiliated with the Midnight Foundation or IOG.
