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

**Everything above, and below the latest run, is about November.** Since
January 1, 2027 the contract holds real test coins. The
[latest run](#latest-run) used that contract and the page's own sender. To repeat it:

```sh
docker run -d --name proof-server -p 127.0.0.1:6300:6300 midnightntwrk/proof-server:9.0.2
(cd apps/escrow && npm ci && npm run compile && npm run keys)
cd scripts/testnet && npm ci
TESTNET_SEED_FILE=/path/to/seed.json node run.mjs escrow
```

[`live/run.mjs`](live/run.mjs) doesn't fit this contract any more. It stays as
a record of November.

<!-- latest-run -->
## Latest run

On January 1, 2027 the contract as it is now ran on the Preview **testnet** with real proofs: 45 transactions, every circuit called at least once, and 13 things it should refuse, refused. A refusal comes from the contract's own rule, checked against the chain's current data before a proof is made, so nothing was sent for it. The people and values are made up, and one test wallet paid for everybody. The same steps are in [`last-run-preview.json`](live/last-run-preview.json), and [`scripts/testnet`](../../scripts/testnet/README.md) runs them again.

Contracts: `4075d3873e0628a0eafacfd7cc89337e055d1e5827813732985f6016f396d419`, `e3c31380e6c2fd9a5434a247e00ed2d90f0c4464a9023a5291014e4d713ffba4`, `ad8abe56ea59e3205e4d84dc28f3c35de4b95016a29f9ddc7408ab23151d88bc`, `052918764ff947c85a1385795f17fb8f424fa1d88c7d1850ed7954ccdc20a89f`, `b651c4269908a3854154cbe6ff26786682ff50077f240ebdc3ac8a468704a661`, `74354b7ed1a21847400bc076d045c71d48f795489e6d2e8421c23e1406e683ec`, `9ac5abbf3e88ac9e7ad54058af11cee738147e3681f9da8cf185e08ac555c1b4`

| Step | Circuit | Result |
| --- | --- | --- |
| Took 10,000 test dollars | `take` | `c1664c5323d11f4def1bf4353c726ba5d9c6cc21de3cd97a519e96e0b866e262`, block 801,029 |
| A client hired a freelancer | New contract | `6ed9e8d2951df8e87e254ff5913b0516696d923ebb79a250f60819eba57ab94f`, block 801,033 |
| Work can't be delivered before the money is in | `claimDelivery` | Refused: "Escrow is not funded" |
| The client can't lock less than agreed | `fund` | Refused: "does not match the committed amount" |
| The client locked 750 test dollars, a private coin | `fund` | `91f2667ae174d28723c2c04ca6e9d8621a76aa2b542bdf38400547ca0d1ffec7`, block 801,040 |
| The freelancer checked that the money is really there and that nobody can change the contract |  | Read from the public indexer |
| A stranger can't take the job | `join` | Refused: "This invitation is for another job" |
| The freelancer took the job with the client's invitation | `join` | `bd4c868452b1350159d57156c7501f8381f7f2fbb4915010ea861a70d1d294d5`, block 801,044 |
| The client can't call it off any more | `endEarly` | Refused: "no delivery to accept" |
| A stranger can't deliver | `claimDelivery` | Refused: "Freelancer authorization required" |
| The freelancer delivered, with a locked note | `claimDelivery` | `29cf2aaa5d728499f6b86f9938d2d85de2f1b0f90de3462aedf297e2b848e6c7`, block 801,048 |
| The client read the note, and a stranger couldn't |  | Read from the public indexer |
| The freelancer can't accept their own work | `endEarly` | Refused: "Client authorization required" |
| Nobody can take the money before the job is over | `collect` | Refused: "The money is still locked" |
| The client accepted the work | `endEarly` | `815a4d759ac57d362b873feb8f9389147d20138634b4634ed6f3b3f036d08ad2`, block 801,052 |
| The client can't take the money back after that | `collect` | Refused: "went to the other side" |
| The freelancer collected 750 test dollars | `collect` | `e546d9eeb30a5f7d1510a3e08eb72c0e8ac565e8203322048d3dd8b491425630`, block 801,059 |
| It can't be collected twice | `collect` | Refused: "already collected" |
| The first job ended paid |  | Read from the public indexer |
| A second job started | New contract | `93185bb72e407c1ff79374d47cbf1b04c45cd6f6233692dfb070e83c39454153`, block 801,063 |
| The client locked the money | `fund` | `56d6339611db9f7ba1d844a94501cb293c962bd8cda47e17f3c405a9cf484ce5`, block 801,069 |
| The freelancer took the job with the client's invitation | `join` | `936104b0a02737be2ba3be298a5d60329a12f8ea3d19d03e2bf59abcc23e16f1`, block 801,073 |
| The client offered to split it | `offerSplit` | `02beeb9a42b7f789ba2569df7c79892fd7494a80496b9dce607e069ecb33bc0e`, block 801,077 |
| The client took the offer back | `offerSplit` | `6d631124f9e85b72b3c8a8a84cbbcd756e63acc2531a21039afcec49a22410f4`, block 801,081 |
| The freelancer offered another split | `offerSplit` | `ed16c0629186c2f95ebcef4dcbaf6207da120f72a21573e4df5ee42ad86a82ca`, block 801,085 |
| The client can't accept different terms | `acceptSplit` | Refused: "do not match the open offer" |
| The client accepted it | `acceptSplit` | `cd77034ae1cbaac2205988568442be930e0c8bca6263ddc268635bc630b42a5e`, block 801,089 |
| The freelancer collected their share | `collect` | `0ed8c58941ec54bafc54e5c3cec51183d97751d261972239bdd8e1f92480926e`, block 801,095 |
| The client collected the rest | `collect` | `2bcef2c75c5ada111998f8c27feaa506f784e32ac187fef3bb0735bfd4edd06c`, block 801,100 |
| The second job ended split, and the shares stayed private |  | Read from the public indexer |
| A third job started | New contract | `61f267c0a32ca0846d87c0d31935d170751ebcafe394d10feba4f409f6f21667`, block 801,104 |
| The client locked the money | `fund` | `4da35983d1d0cdece7bbeebe0db8277857fe501f798b3f00a895d037b7d3161b`, block 801,110 |
| The freelancer took the job with the client's invitation | `join` | `2dde259310e9e3f07bb210ba7fabe970c527d4bd598515345b66942c8bc22686`, block 801,114 |
| The freelancer delivered | `claimDelivery` | `00ff61a57e589429cf52a5dd2132834a917de87ed1002d7e44e5b39b5c0d0b4a`, block 801,118 |
| The client disputed the work | `openDispute` | `e2bebdb7666ad7f0cd27290b7f512390b67ac464d837c5ee1d06cb4f70cedf41`, block 801,122 |
| A stranger can't decide it | `resolveDispute` | Refused: "Arbiter authorization required" |
| The arbiter decided for the client | `resolveDispute` | `2e644d25b988f4cea6ad837a3e650fa4aa370418c897bf8cefd369290ccbcbb4`, block 801,126 |
| The client collected the money | `collect` | `ff435ccb19509f0c6c9b978c96df4c93cc43ea73a514f2a00528f3b9a5f1ab13`, block 801,132 |
| The third job ended refunded |  | Read from the public indexer |
| A fourth job started | New contract | `cf47b81bdf550e655c2569c1dc45bbc397669f6a3be9e79e7312e9e4bce881f2`, block 801,136 |
| The client locked the money | `fund` | `99f7fbd5980d0545e2fe9d5d89d3f4689fa4887309b0d95d338d1cc5f6abd966`, block 801,142 |
| Nobody had taken the job, so the client called it off | `endEarly` | `e279ad01ba1c266f32352016a3419e75c5f27df144388ccdcfda2aa643f1474e`, block 801,146 |
| The client collected the money | `collect` | `10ba1235e101327e2c257a68ca9c2ea583bf7cf400f4022b06783e24e9ac7c23`, block 801,151 |
| The fourth job ended refunded |  | Read from the public indexer |
| A fifth job started, due in minutes | New contract | `e86d2b243d9d02ebec14af41e26980e0aeaf7f82ada67601525e012bf2d17cd0`, block 801,155 |
| The client locked the money | `fund` | `39b3b276e4714759b5ed15ee8a78762e15830f8b1d788fd2671cd083d956b20a`, block 801,160 |
| The freelancer took the job with the client's invitation | `join` | `18357413d39a0f372ec436ad2ec93a1b980f8bbeecede395e0d7649c2aaecf39`, block 801,164 |
| The client can't take the money back early | `settleOverdue` | Refused: "has not passed" |
| A sixth job started, reviewed in minutes | New contract | `aa993c6c6ae2660cba5cbdf8fd0318890fb715bd61cea515711f439ceb96c3ba`, block 801,168 |
| The client locked the money | `fund` | `f8c90a877804c2d68da30ef54a898be74a478c38376636dae613fa801c0a8e55`, block 801,174 |
| The freelancer took the job with the client's invitation | `join` | `ccb49e261d0a9067c04b164f1ace26101cc0c7ac35f65f71bfc6cc31f26bfcfc`, block 801,178 |
| The freelancer delivered | `claimDelivery` | `fdec597159041501884b4fe477b044d22f3c3ad7a6ced71bd87835d774c50d04`, block 801,182 |
| A seventh job started, decided in minutes | New contract | `3cc850413e089955feacdb13f5371973003391ed80309d0f89d40e3a469e4f0b`, block 801,186 |
| The client locked the money | `fund` | `8b55206fea368471c83d8e3fb1a539ff8322b2a2526daa194d48654e50db95c4`, block 801,191 |
| The freelancer took the job with the client's invitation | `join` | `4fc9cf3bf0bbf419eb1be1bff86f7a165cc43da546d6b1ef4406b0dce4f68722`, block 801,195 |
| The freelancer delivered | `claimDelivery` | `7ca5abe99bd7ae02292d05a2821438eba6ff6253ee389bb33035be58126dca22`, block 801,199 |
| The freelancer asked for the arbiter | `openDispute` | `37c7cabe8f9c096cb97d9005a8400345ce7ccc96fbf5ecbacc4ccfb93126244d`, block 801,203 |
| It can't be settled while the arbiter has time | `settleOverdue` | Refused: "still has time to decide" |
| Nothing was delivered, so anyone could send the money back | `settleOverdue` | `85e3685d60fb9b9687aec61c2c825d09689fb208987ef0241c3a8095a9f51156`, block 801,228 |
| The client collected the money | `collect` | `d30c6db0eb0be7fa8a7af86e89ebcceab191becee01983faaa7a9c35020146c5`, block 801,235 |
| The fifth job ended refunded |  | Read from the public indexer |
| The client never answered, so anyone could release the money | `settleOverdue` | `21f9b968fd13faf4f40a6238341f736f5cf919a766a6ff25d02c2ad290e553dc`, block 801,261 |
| The freelancer collected the money | `collect` | `7ea706d06e1970098da6985513863e0a9e40f58878282553b1bc3c53a55229c1`, block 801,267 |
| The sixth job ended paid |  | Read from the public indexer |
| The arbiter never answered, so anyone could settle it | `settleOverdue` | `02738d2cf3ca419723272a436b0c8eb3e4fd9a22b2e4fb146cfc344b159ad16b`, block 801,296 |
| The freelancer collected the money | `collect` | `b31973d06680c90881fb8ba91b7633355d6219fa5601d28eb608f6d6118a0ef4`, block 801,301 |
| The seventh job ended paid, because the work was delivered |  | Read from the public indexer |
| Every test dollar that went into the seven contracts came back out |  | Read from the public indexer |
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
