# Silent Gavel — live proof run on Preview (testnet): runbook + results

I ran Silent Gavel end to end on Midnight **Preview (testnet)** on
2026-11-29: I deployed the sealed-bid auction contract, committed two
sealed bids (76 and 92, against a committed reserve of 70 and a deposit
ceiling of 100), waited for the on-chain commit window to close,
revealed both bids, waited for the reveal window to end, finalized the
auction, and verified the outcome by reading it back through the
Midnight-hosted Preview indexer — finalized, with a winner at clearing
price **92**. **The run verified.** Everything below is Preview
testnet — no mainnet funds, no personal wallet.

**The November run used an earlier version of the contract.** Since then,
opening a bid also records its amount encrypted for the auctioneer, the
auction has a finalize deadline, and anyone can cancel an auction left
unfinalized. The [latest run](#latest-run) used the contract as
it is now. To repeat it, use [`scripts/testnet`](../../scripts/testnet/README.md).

Runner: [`live/run.mjs`](live/run.mjs). Machine-readable results:
[`live-run-results-2026-11-29.json`](live-run-results-2026-11-29.json).

<!-- latest-run -->
## Latest run

On January 1, 2027 the contract as it is now ran on the Preview **testnet** with real proofs: 11 transactions, every circuit called at least once, and 8 things it should refuse, refused. A refusal comes from the contract's own rule, checked against the chain's current data before a proof is made, so nothing was sent for it. The people and values are made up, and one test wallet paid for everybody. The same steps are in [`last-run-preview.json`](live/last-run-preview.json), and [`scripts/testnet`](../../scripts/testnet/README.md) runs them again.

Contracts: `3fae3d7ef13bd04cb5f1a515f4b448826dbc972e3dd8d5325fc06f3cd5bfb085`, `dd133105e5bc1fee517f713de238ec696551d6f590bacda86e5d6901f86bbfe3`

| Step | Circuit | Result |
| --- | --- | --- |
| An auction opened with a sealed reserve price | New contract | `00b88bbad862988a9b3bff6bb573eb9ba78cd2d62b3f5790e6136fcd5c8af2fd54`, block 797,085 |
| Bidder 1 sent a sealed bid | `commitBid` | `00a83e7c9f8d1c8f18cb17808261ea5450c44695ec8abfb34f84a9c6438937c74f`, block 797,089 |
| Bidder 2 sent a sealed bid | `commitBid` | `00194c22189345e014989ec670c4c65cd1cca6b7ace0ef1df8245566dbfaadb04c`, block 797,094 |
| Bidder 3 sent a sealed bid | `commitBid` | `00430cb815c6f90f6238ea6e942a721b179c266a6b39ac12b5b2e8cf78bcfd068d`, block 797,098 |
| Bidder 4 sent a sealed bid | `commitBid` | `001607466feba4719afc459859c04f5c11b23f5eeaafb04869b6741f723d83fca2`, block 797,102 |
| The same sealed bid can't be sent twice | `commitBid` | Refused: "already accepted" |
| Nobody can bid above the limit | `commitBid` | Refused: "must fit the fixed deposit ceiling" |
| Bids can't be opened early | `revealBid` | Refused: "Reveal window is closed" |
| It is too late to bid | `commitBid` | Refused: "Commit window is closed" |
| A bid can't be changed when it is opened | `revealBid` | Refused: "does not match accepted bid" |
| Bidder 1 opened their bid to the auctioneer only | `revealBid` | `00dbbd5e4e9975704ca95758e39472096a23cc4984f4061d9f8e8d1cd2d3e66fb8`, block 797,153 |
| Bidder 2 opened their bid to the auctioneer only | `revealBid` | `00d46a516e863390c8989ee53c9da95e33114ac4e7bfc89b3bc940715728b738aa`, block 797,158 |
| Bidder 3 opened their bid to the auctioneer only | `revealBid` | `0071b229e569a8dd8b74a0ac8ebaef181411f17b88bba1405479486f4697cf1783`, block 797,163 |
| It is too late for bidder 4 | `revealBid` | Refused: "Reveal window is closed" |
| The auctioneer read the three opened bids: 320, 450 and 90 |  | Read from the public indexer |
| The auctioneer can't hide the best bid | `finalize` | Refused: "must supply every accepted opening" |
| The auctioneer closed the auction | `finalize` | `00b2735ada472bff082692c8e3c8b57a495612925fe3fcb2627fa1162c7dfff76d`, block 797,203 |
| Bidder 2 won at 450, and bidder 4, who never opened a bid of 700, lost it |  | Read from the public indexer |
| A second auction opened | New contract | `00422a4af6a121e883bc2166c50b399c5bcd1d64f78f546ea3ec3ce5ece58bae0c`, block 797,207 |
| It can't be cancelled while the auctioneer has time | `cancelUnfinalized` | Refused: "still has time to finalize" |
| The auctioneer never came back, so anyone could cancel it | `cancelUnfinalized` | `002969164f06dccf41f6b18204b8251a6a13a7821fe5403dbf8c15d0c2f2d54c24`, block 797,232 |
| The second auction is cancelled |  | Read from the public indexer |
<!-- /latest-run -->

## Stack (pinned, as run)

- Compact toolchain **0.36.1**, language **0.28.0** (contract compiled
  ahead of the run; bindings in `managed/`, gitignored)
- Midnight.js **5.0.1**, Wallet SDK **2.0.1**, DApp Connector API
  **4.1.0** (not used by this headless runner)
- Proof server **9.0.2** at `http://127.0.0.1:6300` (local)
- Indexer **4.4.101** — Midnight-hosted Preview indexer
  (`https://indexer.preview.midnight.network/api/v4/graphql`)
- Node RPC `https://rpc.preview.midnight.network`, Ledger **9**

## Wallet

The shared team Preview **testnet** wallet, funded with 5,000 tNIGHT
from the Preview faucet. Its unshielded address (public, testnet
only):
`mn_addr_preview1man7yj2s2na7592v4nxlxkdaark7dv5tyuuktv290tatvnd8kwxseqhh6d`.

**NIGHT must be REGISTERED for DUST generation before it can generate
DUST to pay fees** — the wallet's NIGHT was registered ahead of this
run, and the runner waits until the wallet is synced, funded, and
holding at least one spendable DUST coin before it starts.

The seed is a testnet-only credential. It lives outside this repository
and is passed to the runner only as a file path (see below). The seed,
the per-run bidder secrets and bid amounts, and all private witnesses
stay in memory and in the local private-state store — never in git,
logs, or this runbook. One shared wallet submitted every transaction:
bidder identities are circuit-level witnesses, not separate wallets.
The contract holds no token transfers — the deposit figure is an
admission ceiling checked in-circuit, not a payment.

## Exact commands

Secrets are placeholders. `<SEED_FILE>` is a JSON file **outside the
repo** containing `{"seed": "<64 hex chars>"}`.

```sh
# 1. Compile the contract (toolchain 0.36.1 / language 0.28.0)
cd apps/silent-gavel
compact update 0.36.1
npm ci
npm run compile        # writes managed/

# 2. Start a local proof server 9.0.2 (separate shell)
#    it must answer GET http://127.0.0.1:6300/version with 9.0.2 —
#    the runner probes this first and aborts in seconds if the
#    server is down or the wrong version

# 3. Run the live flow
cd live
npm ci
GAVEL_SEED_FILE=<SEED_FILE> GAVEL_RESULTS=<RESULTS_JSON> node run.mjs
# windows default to 900 s each (GAVEL_COMMIT_WINDOW_S /
# GAVEL_REVEAL_WINDOW_S); the runner sleeps to each on-chain deadline
```

## Results — 2026-11-29 run (Preview testnet)

**VERIFIED end to end on Preview (testnet), 2026-11-29.**
Run window: started 21:35:46Z, finished 22:25:37Z (the successful
attempt — see "Attempts" below). Auction id
`7207aef0820f96b91b733f2aca895f8838e443b47da834d088c823b5b8d57945`.

| Step | Result | Time |
| --- | --- | --- |
| Wallet sync + spendable DUST wait | shared team wallet restored; 5,000 tNIGHT visible | 1,065,202 ms |
| Deploy | contract `3e74fab16273bd90f11515ea752467fce6463ab8678146bf80ecf471897ea4b2`, tx `00e0b0b7607bdadb8073053a63b016f25109c7de80487468a9f3973f69509bbf8c`, block 328471 | 83,353 ms |
| Commit bid 1 (sealed, 76) | tx `00a721c0b9fcdbfd561bfaa48380c097e94c03aea0b3f08efc000b161ffb353947`, block 328476 | 27,898 ms |
| Commit bid 2 (sealed, 92) | tx `003373dca8e34465b985d1c944c3dbd81168e25f1f930b6d47d5c3efe4396179ce`, block 328481 | 29,703 ms |
| Commit window | closed on the on-chain blockTime deadline (900 s window) | — |
| Reveal bid 1 | tx `00406f399f2869849765923337de384b12e1c1b22cb53fd8024c055c5f4af2032a`, block 328615 | 29,490 ms |
| Reveal bid 2 | tx `000c7aa0ae02dec33c346c28a691773bd2bca14f6ff5f2d60afc217682a802f847`, block 328620 | 29,892 ms |
| Reveal window | ended on the on-chain blockTime deadline (900 s window) | — |
| Finalize | tx `00ac8dacc6bf9489e0ee1ba81ed7a0e1689a708f604fed7246bf0f8645cc775991`, block 328773 | 79,476 ms |
| Indexer read-back | `finalized` = true, `hasWinner` = true, clearing price = 92, winning commitment matches bid 2's expected commitment `64a4b7fe517a16934916c6c3e239d2259c55f18ad5b23bd80b04768931b45bc6` — **verified** | 238 ms |

Timings are sandbox timings (shared CPU cloud workspace; local proof
server 9.0.2, CPU proving) — not hardware benchmarks. The results JSON
records an empty `verifiedAtBlockHeight`: the read-back confirmed the
state values above via the hosted indexer but the runner did not
capture the chain height at that moment. That gap is stated here
rather than filled in.

## Attempts before the verified run

1. **Sandbox cycling:** the first supervisor series died mid-run —
   the run log froze at 21:16:08Z during the DUST sync (dust index
   10,054/217,649) with no results file, the same sandbox-cycling
   failure mode the BlackBox live run hit. The supervisor was
   relaunched detached (`setsid`/`nohup`) at 21:35:31Z; that attempt
   is the verified run above (proof-server preflight passed, wallet
   restored, full flow completed).

## What this proves — and what it does not

- It proves the Silent Gavel contract, compiled with the pinned stack,
  deploys and behaves as specified on Preview testnet with real ZK
  proofs: sealed commits land as commitments only (bid amounts never
  touch the ledger before reveal), the blockTime windows gate commit
  and reveal, finalize settles on the highest revealed bid, and the
  reserve (70) was met by both bids.
- It does not prove anything about mainnet (nothing here touches
  mainnet), token settlement (the contract moves no tokens — the
  deposit is an in-circuit admission ceiling), or the browser UI —
  the UI slice remains a simulator, labelled as such.

## Support

Cardano (ADA): addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v

Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

@kshot9000 · Independent builder — not affiliated with the Midnight Foundation or IOG.
