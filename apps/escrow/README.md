# Confidential Freelance Escrow

A client locks a freelancer's pay in a contract on Midnight. It leaves one way, once: to the freelancer, back to the client, or split the way both agreed. Nobody else can see the amount, and nobody can change the contract, the client and its author included.

The page in this folder does this for real on Midnight's Preview **testnet**, with [test dollars](#test-dollars) that have no value, and has a practice part that runs the same contract in the browser with a simulated ledger: a marble run where you play the client, the freelancer and the arbiter, and six tricks the contract refuses. The simulator creates no proofs, connects to no network and **moves no tokens**. Real money has never been in it, and nobody outside this project has audited it.

Live: [midnight.kshot.tech/ideas/freelance-escrow/simulator/](https://midnight.kshot.tech/ideas/freelance-escrow/simulator/#real)

## How a job goes

1. The client writes down the work, the pay and how long it may take, and confirms twice in their wallet: once to open the contract, once to put the money in.
2. The page makes a link for the freelancer. The part after the `#` holds the title, the amount and an invitation. Browsers don't send that part to any server.
3. The freelancer opens the link. Before the button to take the job works, their page checks the contract on the network: is it this contract, can nobody change it, is the agreed money really in it, did it start empty and is it still untouched, and are its deadlines ones this page gives? A client could otherwise write a review time of a hundred years, and their silence would never pay. Then it sets a key for the freelancer that the client doesn't know.
4. The freelancer says the work is done and adds a link or a short note, which only the client can read.
5. The client pays, or says nothing until the review time is over. The freelancer then collects the money to any wallet.

If it doesn't go like that: either side can offer a split, either can give in, and an arbiter can decide if the client named one. Every deadline can be settled by anyone once it has passed, so the money never stays locked because somebody went quiet.

## What the network sees

| Public | Only the two sides |
| --- | --- |
| That a job exists, its stage and its three deadlines | The amount, and every share of a split |
| Hashes that stand for the two sides, the arbiter and the amount | Who they are, and which wallet collected |
| A locked note of 128 bytes, and that a coin went in and came out | What the note says, and the title |
| When each step happened | The link itself |

Timing can still give something away: whoever knows when you locked some money can look for a job from that minute. Whoever gets hold of the freelancer's link before they take the job can take it in their place. An arbiter sees what somebody shows them, and never the amount.

Your keys are only in your browser's storage. If you clear it, nobody can act or collect for you.

## The contract

[`contract/escrow.compact`](contract/escrow.compact), ten circuits:

| Circuit | Who and when | What it does |
| --- | --- | --- |
| `fund` | Client, before the delivery deadline | Takes in a shielded coin of exactly the agreed amount and token |
| `join` | Whoever has the invitation, once, before the delivery deadline | Sets the freelancer's key |
| `claimDelivery` | Freelancer, before the delivery deadline | Records the locked note. A dispute opened earlier doesn't stop it, so a client can't dispute at once to lock the freelancer out. |
| `endEarly` | Either side, in the other's favour | The client pays, or the freelancer gives the money back, also during a dispute. While nobody has taken the job, the client can call it off. |
| `settleOverdue` | Anyone, after the deadline that matters | Nothing delivered: back to the client. Delivered and no answer: to the freelancer. A dispute nobody decided: as if there had been none. |
| `openDispute` | Either side, before that same deadline, if there is an arbiter and a freelancer | Lets the arbiter decide |
| `resolveDispute` | Arbiter, before the last deadline | Pays the freelancer or the client |
| `offerSplit` | Either side, while the job runs | Offers a share, which only the other side can read. Zero takes the open offer back. |
| `acceptSplit` | The side that didn't offer | Accepts exactly the share they saw |
| `collect` | Each side, once, after the end | Pays out what is theirs to any wallet. After a split, the first one to collect leaves the other's part behind as a new coin. |

What it does **not** do:

- A delivery is a claim, and it does **not** prove the work is satisfactory. Without an arbiter, a client who gets bad work can only agree a split. Otherwise the freelancer is paid when the review time is over.
- An arbiter can only pay one side or the other. They can't order a split.
- With an arbiter who never answers, a delivered job pays the freelancer. A dispute can delay that, never prevent it.

The coin in the contract gets its number from the job's secret number, so both sides can always find it again, and nobody else can recognise it. The contract uses `transientHash` for its hashes, which Midnight may change between versions of its proof system. That's fine for something that lives for days, and not for records that should last years.

Each job is a deployment of its own, and Preview has to fit it into one block. On 2027-01-01 it refused an earlier version with 14 circuits. This one has ten.

## Test dollars

[`contract/test-dollars.compact`](contract/test-dollars.compact) gives everybody who asks 10,000 shielded coins that have no value. It's on Preview at `f771f6e18bd5e72158dcf7b8fde3297f6e15c954b509773fdf56ad5d47db1373`, keeps no records, and nobody can change it. Any app on Preview can use them. Their token type is `0a5b410765eab6095a29d8ae7fd2938464094b944d40be15043d44d239d79a98`. A wallet shows them as a token without a name.

## Run it

Use Node.js 24 and compactc 0.36.1 (the [Compact toolchain](https://docs.midnight.network/getting-started/installation)). From the repository root:

```sh
cd apps/escrow
npm ci
npm run compile       # both contracts, with their keys
npm run keys          # the files the page needs to make proofs, 47 MB in public/keys
npm test              # the contract's rules, and a whole job with real proofs (a few minutes)
npm run build
npm run test:browser  # the page, with three people and a stand-in for the network
```

The page makes the proofs itself, in the browser, and gives the wallet a finished transaction without the fee. So the wallet never sees the secrets. The files for Midnight's own coin circuits come from Midnight's server when `npm run keys` runs, and it checks their hashes.

## How it was tested

| What | How |
| --- | --- |
| Every rule, every deadline to the second, and every wrong person | The compiled contract in a simulator ([`escrow.test.mjs`](tests/escrow.test.mjs)) |
| The contract takes every step the page offers, wherever a job stands | The same simulator, step by step ([`rules.test.mjs`](tests/rules.test.mjs)) |
| The money is real: it leaves one wallet and arrives in the others | Real proofs against a small network that runs Midnight's own ledger code ([`network.test.mjs`](tests/network.test.mjs)) |
| The page, for client, freelancer, arbiter and a stranger | In a browser, with a wallet stand-in, real proofs included ([`real-job.browser.mjs`](tests/real-job.browser.mjs)) |
| Seven jobs on Preview, one for each way a job can end | The page's own sender with a test wallet ([every step](RUNBOOK-LIVE-PREVIEW.md#latest-run), [record](live/last-run-preview.json)) |
| The released 1AM 6.4.37 and Lace 2.5.3, on Preview | On 2027-01-01 a client with 1AM took test dollars and locked 750 in about two and a half minutes, most of it waiting for 1AM to be ready for a second transaction. A freelancer with Lace took the job, delivered, and collected the 750, all from this page. Contract `fd4dadebb4caa5a8666be8a380cf43368868b87d39fd546a442f756ea921538a`. |

Preview and Preprod are testnets. Not done: an outside audit, real money, and an arbiter who can order a split.

Background: [Confidential Freelance Escrow feasibility](../../research/escrow-feasibility.md) (GROK-22) and [Compact pattern outline](../../research/compact-patterns-outline.md). The first version of this contract kept records only. Its run from November 2026 is in the [runbook](RUNBOOK-LIVE-PREVIEW.md).

Cardano (ADA): addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v

Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

@kshot9000 · Independent builder — not affiliated with the Midnight Foundation or IOG.
