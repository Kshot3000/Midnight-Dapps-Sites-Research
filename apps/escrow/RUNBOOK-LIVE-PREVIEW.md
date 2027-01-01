# Confidential Freelance Escrow — live Preview (testnet) runbook (CLAUDE-LIVE-4)

Preview is a **testnet**. tNIGHT there is valueless faucet money. Nothing
in this runbook touches mainnet, and no seed or signing material is in
this repository — secrets below are placeholders.

The run replicates the SOL-2 / NightAttest pattern (PR #117) and the
earlier going-live ladder runs (CLAUDE-LIVE-1/2/3, CLAUDE-BB-2): deploy
the Escrow contract from the shared team Preview wallet, confirm a
delivery claim before funding is rejected, fund the escrow with a
sealed amount opening, have the freelancer claim delivery, have the
client accept and release, and read the released phase back through
the Midnight-hosted Preview indexer.

The escrow amount and its opening nonce are **witnesses**: they never
appear in a circuit argument, a transaction, or the results file —
only their commitment lands on the ledger. The contract moves **NO
tokens**: fund / release are contract state transitions only, not
payments. One shared wallet submits every transaction; the client and
freelancer identities are circuit-level witnesses.

**Contract changed since November.** On 2026-12-26 the contract gained
an arbiter deadline, limits on when a dispute can be opened, ways for
either side to end one early, and splits both sides agree. On 2027-01-01
Preview refused that version: its 14 circuits made the deployment too
large for one block. Seven of them became three, and the 10 that are
left fit. The [latest run](#latest-run) used that contract;
the November results further down are for the first one. To repeat it, use
[`scripts/testnet`](../../scripts/testnet/README.md), not
[`live/run.mjs`](live/run.mjs), which stays as a record of November.

<!-- latest-run -->
## Latest run

On January 1, 2027 the contract as it is now ran on the Preview **testnet** with real proofs: 30 transactions, every circuit called at least once, and 9 things it should refuse, refused. A refusal comes from the contract's own rule, checked against the chain's current data before a proof is made, so nothing was sent for it. The people and values are made up, and one test wallet paid for everybody. The same steps are in [`last-run-preview.json`](live/last-run-preview.json), and [`scripts/testnet`](../../scripts/testnet/README.md) runs them again.

Contracts: `c1dc8805f089cdfaded5b537d55681943b972bb54ba0b99c8366e0bf0a3765a1`, `3478ec18ac9d0e90fa6ae190ae61ea0998b74f5ebb2deec1b51a28e6958c3cc7`, `c323ec61b27b5b32bca638db40d3176f19fa7f39bff323d44ea58eaef48f7512`, `113ce35072d25f08ee6cd6a046c613984da17ba2abfa972f6074007d9b4e1c27`, `bd14cc9344abf550dbffc1289a5e86b9242853debe29513133e80559b62fe85c`, `834ea58ac4e873ba668cec219ccd6c9dba036777fc3c2e08d38c530baea48b07`, `396f77da7ad9012719425e6bb853237c2275cd6f10e5edc67927fcb634a5240a`

| Step | Circuit | Result |
| --- | --- | --- |
| A client hired a freelancer | New contract | `00efe776b2733cf84d31744c53db543458455c9de151c38b942f402e4abf9ea0e3`, block 797,381 |
| Work can't be delivered before the client commits | `claimDelivery` | Refused: "Escrow is not funded" |
| The client can't commit a different amount | `fund` | Refused: "does not match the committed amount" |
| The client committed the amount, kept sealed | `fund` | `0017529d410c2586ca87d2fa9f9d669ba00a07f3bd52915323078d8b357bff2b69`, block 797,388 |
| A stranger can't deliver | `claimDelivery` | Refused: "Freelancer authorization required" |
| The freelancer delivered | `claimDelivery` | `0042494eb336087d622ecf6f127bb825c038cddf24c35c694535e89e08a3b37cec`, block 797,392 |
| The freelancer can't accept their own work | `acceptRelease` | Refused: "Client authorization required" |
| The client accepted | `acceptRelease` | `00876ebf774f454b495c5a2adb5f9cf0b813f03ef13c7608b73080fb8776e45711`, block 797,397 |
| It can't be refunded after that | `freelancerRefund` | Refused: "nothing to refund" |
| The first job ended released |  | Read from the public indexer |
| A second job started | New contract | `00b4c016b54a16e99f11e52a049449c48f36a35e7b6cef6598b0bbf85b03db963e`, block 797,401 |
| The client committed the amount | `fund` | `007c0c70a3cef7e01b35f892829e188ab24825d1746cd1110f9aa7357b03e18856`, block 797,405 |
| The client offered to split it | `offerSplit` | `0020996e56c11d49d39350aa9e8046497a721c965680e1d3845ad45be944ddd366`, block 797,410 |
| The client took the offer back | `withdrawSplit` | `00ff8073f7c0b5df9a7163f08425eca436adf6ac4a4c3fe7c43e39a5c5b508a03f`, block 797,415 |
| The freelancer offered another split | `offerSplit` | `00e339e4fc2bd29ed6dde791de86c99593c4c36ce167c2d65df294e29dc895b358`, block 797,421 |
| The client can't accept different terms | `acceptSplit` | Refused: "do not match the open offer" |
| The client accepted it | `acceptSplit` | `00a25cca789e10ed01793ee6ef6e6512b3c69ebe6639a760144444110f300cfc84`, block 797,426 |
| The second job ended split, and the shares stayed sealed |  | Read from the public indexer |
| A third job started | New contract | `00e23cc327e1c31b92017d4dea28e0be51af1895854c2bffd5c479bdb0d23603c0`, block 797,430 |
| The client committed the amount | `fund` | `0091a738d0ba8ece9c5b30c63ddf8dc545b421d766be80b5cd9c30a8d57a0b27a9`, block 797,434 |
| The freelancer delivered | `claimDelivery` | `007c2062c7c9a086d65214ec9c8284a7296e2d93f4b1d6fbf2b32e9449ba6bd7a8`, block 797,438 |
| The client disputed the work | `openDispute` | `00f029bb1f5f68ec7bde30036b6d8718061b696e1f395334844ddb6989f3d4a9a7`, block 797,442 |
| A stranger can't decide it | `resolveDispute` | Refused: "Arbiter authorization required" |
| The arbiter decided for the client | `resolveDispute` | `000f7b427228bbf2c0ecba08a9299706491750ad8148ccf3abf3a4798a58e817e0`, block 797,446 |
| The third job ended refunded |  | Read from the public indexer |
| A fourth job started | New contract | `001c8aeb3ac80ad170806391b53723e58239f14afc612bdcdbd3db098ce5e6c2ec`, block 797,450 |
| The client committed the amount | `fund` | `007c0d1a1ba5da1cce85aab16b3fa04cf4fdd30270236ae06c1ca465647fe7a8d2`, block 797,454 |
| The freelancer gave it back | `freelancerRefund` | `00f5038c9ada6695f1ef093f180f1c2d739b82ceec5f8e0278019c958503621a04`, block 797,458 |
| The fourth job ended refunded |  | Read from the public indexer |
| A fifth job started, due in minutes | New contract | `000dd577d5c1d6d2260ceaf0487859de0f497bd5981d6899d0828c111838472516`, block 797,462 |
| The client committed the amount | `fund` | `00f365e620f09ed5f6f3860cf4c0b4882fc21ce657b195c394e64a4cc38310095d`, block 797,466 |
| The client can't take it back early | `settleOverdue` | Refused: "has not passed" |
| A sixth job started, reviewed in minutes | New contract | `00970195c8d62592bc30dcbc06ddeace6d223b83c118ffee90c15e218b23940013`, block 797,470 |
| The client committed the amount | `fund` | `007ba687d4ee68ae00d5d738252907b05384bfe8186cbe809c2e0295d274c4e163`, block 797,474 |
| The freelancer delivered | `claimDelivery` | `000aa16361aeb84f4f192085f39fa4631bc8806f392962bfe59bb5c5383ebf0d1f`, block 797,480 |
| A seventh job started, decided in minutes | New contract | `009719888eefb565063da77a749d562686713c4d6302dc2fa36c8012dae4508be8`, block 797,484 |
| The client committed the amount | `fund` | `0067ef67229aaab995316b57437a8a0af0691661e711cbdd769956f82e44e49c8e`, block 797,488 |
| The freelancer delivered | `claimDelivery` | `0097c8524e749ae49451a5d79cae65571156d786b0f96226b62ceeb33a969519ab`, block 797,492 |
| The freelancer asked for the arbiter | `openDispute` | `003da4475bcc0920a91fc06542c57a309e1ec50afc1c53b232283f467a88b3ded6`, block 797,497 |
| It can't be settled while the arbiter has time | `settleOverdue` | Refused: "still has time to decide" |
| Nothing was delivered, so anyone could refund it | `settleOverdue` | `00365e1073addb6d14eccaeded19f7daddd0b1433bca40e47ac62936925799bb37`, block 797,517 |
| The fifth job ended refunded |  | Read from the public indexer |
| The client never answered, so anyone could release it | `settleOverdue` | `008dc63318e84c1f7177b930e605e37b60ceadd1644dcb9a623fa8f9147b7cfeee`, block 797,547 |
| The sixth job ended released |  | Read from the public indexer |
| The arbiter never answered, so anyone could settle it | `settleOverdue` | `00842e242b64551d30ea54f5305ca51595a5f983361ce15e3d84a54e6b886b76b3`, block 797,577 |
| The seventh job ended released, because the work was delivered |  | Read from the public indexer |
<!-- /latest-run -->

## Stack (project matrix)

Compact 0.36.1 / language 0.28.0 · Midnight.js 5.0.1 · Wallet SDK 2.0.1 ·
DApp Connector 4.1.0 · proof server 9.0.2 (local) · indexer 4.4.101
(Midnight-hosted, Preview) · Ledger 9.

Endpoints: indexer `https://indexer.preview.midnight.network/api/v4/graphql`,
node `https://rpc.preview.midnight.network`, proof server
`http://127.0.0.1:6300`.

## Wallet

The shared team Preview testnet wallet (created 2026-11-28; funded with
5,000 tNIGHT from the Preview faucet; its NIGHT is registered for DUST
generation). Its unshielded address (public, testnet only):
`mn_addr_preview1man7yj2s2na7592v4nxlxkdaark7dv5tyuuktv290tatvnd8kwxseqhh6d`.

The seed is a testnet-only credential. It lives outside this repository
and is passed to the runner only as a file path. The seed, the per-run
client/freelancer secrets, and all private witnesses stay in memory and
in the local private-state store — never in git, logs, or this runbook.

## Exact commands

Secrets are placeholders. `<SEED_FILE>` is a JSON file **outside the
repo** containing `{"seed": "<64 hex chars>"}`.

```sh
# 1. Compile the contract (toolchain 0.36.1 / language 0.28.0)
cd apps/escrow
compact update 0.36.1
npm ci
npm run compile        # writes managed/escrow/

# 2. Start a local proof server 9.0.2 (separate shell)
#    it must answer at http://127.0.0.1:6300

# 3. Make the compiled contract and the runner share ONE
#    @midnight-ntwrk/compact-runtime copy. Two copies fail deploy with
#    "expected instance of ContractMaintenanceAuthority" — the
#    runtime's instanceof checks reject a foreign copy. Point the
#    app's copy at the runner's:
rm -rf node_modules/@midnight-ntwrk/compact-runtime
ln -s "$PWD/live/node_modules/@midnight-ntwrk/compact-runtime" \
      node_modules/@midnight-ntwrk/compact-runtime

# 4. Run the live flow
cd live
npm install
ESCROW_SEED_FILE=<SEED_FILE> \
ESCROW_RESULTS=./live-run-results.json \
node run.mjs
```

Optional environment: `MIDNIGHT_PROOF_SERVER` (default
`http://127.0.0.1:6300`), `ESCROW_DUST_WAIT_MS` (default 100 min —
the wallet sync + DUST wait is the long pole; see timings).

**Sandbox note (this run's environment):** where egress goes through
an HTTP proxy (`HTTPS_PROXY` set), the `ws` package ignores the proxy
and direct `wss://` connections die on TLS. The runner therefore
routes its WebSocket through the proxy via `https-proxy-agent` when
`HTTPS_PROXY` is set; with no proxy configured it uses the stock
behaviour.

What the runner does, in order:

1. Rebuilds the shared team wallet from the seed file and waits for
   sync + spendable DUST.
2. Generates fresh per-run client and freelancer secrets (never
   persisted outside the private-state store, never printed) and the
   sealed amount opening: the demo amount is 500, held only as a
   witness with its nonce; only the amount commitment is public.
3. Deploys the contract with the work commitment and the delivery /
   review deadlines.
4. Attempts a delivery claim before funding — the contract's phase
   assert must reject it (`Escrow is not funded`). The rejection
   happens when the circuit executes, so no transaction is submitted;
   the runner records the rejection and its error text.
5. Funds the escrow as the client, opening the sealed amount against
   the commitment (proof generated against the local proof server).
6. Claims delivery as the freelancer, bound to the work commitment.
7. Accepts and releases as the client, moving the contract to the
   released phase.
8. Verifies through the hosted indexer: polls the finalized contract
   state until the phase reads 4 (released), then writes the results
   JSON (public data only).

## Results — 2026-11-29 run (Preview testnet)

**VERIFIED end to end on Preview (testnet), 2026-11-29**
(run window 2026-11-30T02:43:56Z → 03:05:50Z UTC).

| Step | Result | Time |
| --- | --- | --- |
| Wallet sync + spendable DUST wait | shared team wallet restored; 5,000 tNIGHT visible | 910,723 ms |
| Deploy | contract `4a1ae59a426c26e348ed9080471352ff95906d2a3ff35c9d17a11cede3b19c22`, tx `00aa2ce375eabf0e3404357256f33ea39bce83018c784da98b58a329eea8ac8417`, block 331526 | 158,152 ms |
| Pre-fund delivery claim | **REJECTED as required** — `failed assert: Escrow is not funded` (rejected at circuit execution, no tx submitted) | 535 ms |
| Fund (sealed amount 500, witness-only opening) | amount commitment `6d6410de1c18e6bf0827840d3e97193b271c03b73d6a64a33ce2230d8dd2f364`, tx `00f29b6c612ac47efa2590984e430d13055265c141134bf807599eeac21354b429`, block 331548 | 74,618 ms |
| Delivery claim (freelancer, work commitment) | work commitment `c5cb0df4afed4a4badb0b75b574d49952a634ddd1a729e51e2ab7d6cbcc8a498`, tx `00fe2c4124debf452df22c6880d088a61698925df108eac8fc56da0952f23be0a5`, block 331569 | 122,569 ms |
| Accept / release (client) | tx `0015396e4f2efa50debf181bcfce6bd66416f1a3ffda04fea22394bd0aa81182d2`, block 331574 | 30,671 ms |
| Indexer read-back | phase = 4 (released) on the finalized contract state — **verified** | 241 ms |

Timings are sandbox timings (shared CPU cloud workspace; local proof
server 9.0.2, CPU proving) — not hardware benchmarks. The results are
recorded here and in `apps/escrow/live-run-results-2026-11-29.json`
(public data only, written by the runner). The results JSON's
`verifiedAtBlockHeight` is empty — a known runner gap carried from the
earlier ladder runs; the read-back itself polled the finalized state
until the released phase was observed. Honesty notes, unchanged from
the contract slice: the contract moves no tokens (fund/release are
state only); following the escrow rules is not proof the delivered
work is satisfactory — a delivery claim is a claim, not verification;
role identities are circuit-level witnesses under one submitting
wallet, not separate on-chain accounts.

Support — all work in this repo carries both addresses:
ADA: addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q
@kshot9000 — Independent builder — not affiliated with the Midnight Foundation or IOG.
