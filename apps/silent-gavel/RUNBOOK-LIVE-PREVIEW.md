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

Contracts: `a1bb1efa9816e0277da27545e9c25dc4850d39b8d3e6db5de5b9e0c5010d5cb3`, `3f88bd2b7b1da4f9f82ca33f2c61e1821d2b44c75130872276ce3782615383ff`

| Step | Circuit | Result |
| --- | --- | --- |
| An auction opened with a sealed reserve price | New contract | `007961ac04b08af580fd4241b69b2f7c04409a8955fc68e029eedf7b19e4b35060`, block 800,044 |
| Bidder 1 sent a sealed bid | `commitBid` | `001df818d59c198ee73ed1fdbd7b8768627a98f0690ef5b06696d5cbb87388b168`, block 800,048 |
| Bidder 2 sent a sealed bid | `commitBid` | `00abea5c17eb3872eda6e57d1f2abf516b706513bc2328b0b211324f1e6529a5d6`, block 800,052 |
| Bidder 3 sent a sealed bid | `commitBid` | `00d904f0e87043f019196d6bdd25fe5570f7e1786ee4d75645e5d161c7f594758d`, block 800,056 |
| Bidder 4 sent a sealed bid | `commitBid` | `00b45d7d989e84b54d23d6da999903d4cddfb047c1d4b78eacd90f212902822a2e`, block 800,060 |
| The same sealed bid can't be sent twice | `commitBid` | Refused: "already accepted" |
| Nobody can bid above the limit | `commitBid` | Refused: "must fit the fixed deposit ceiling" |
| Bids can't be opened early | `revealBid` | Refused: "Reveal window is closed" |
| It is too late to bid | `commitBid` | Refused: "Commit window is closed" |
| A bid can't be changed when it is opened | `revealBid` | Refused: "does not match accepted bid" |
| Bidder 1 opened their bid to the auctioneer only | `revealBid` | `0049655d334db02e3fa131ac38148ad58d1fd0280c5c07f028dab053a55fb04ad7`, block 800,109 |
| Bidder 2 opened their bid to the auctioneer only | `revealBid` | `00da692892b51f9176d68367a192d15a91e0057df64eebba3b7177197074953882`, block 800,113 |
| Bidder 3 opened their bid to the auctioneer only | `revealBid` | `0001993b555aae9776435ffeb4b4e4384dcedadfd2095d2d7734c0a9aae593b625`, block 800,117 |
| It is too late for bidder 4 | `revealBid` | Refused: "Reveal window is closed" |
| The auctioneer read the three opened bids: 320, 450 and 90 |  | Read from the public indexer |
| The auctioneer can't hide the best bid | `finalize` | Refused: "must supply every accepted opening" |
| The auctioneer closed the auction | `finalize` | `003ded198ef07a4dc174a122b487d555c7ec4b1671128e646292ab5c0b01a4d7f0`, block 800,158 |
| Bidder 2 won at 450, and bidder 4, who never opened a bid of 700, lost it |  | Read from the public indexer |
| A second auction opened | New contract | `00de4207f4cb1183c58f7330bd39e9b2280dc633b82cfd04d21a05fac07413ec3d`, block 800,162 |
| It can't be cancelled while the auctioneer has time | `cancelUnfinalized` | Refused: "still has time to finalize" |
| The auctioneer never came back, so anyone could cancel it | `cancelUnfinalized` | `00fa1ff74c7e77bbb09bf81de93a320877fc64951ca7b9359a51d18dae140e3d39`, block 800,187 |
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
