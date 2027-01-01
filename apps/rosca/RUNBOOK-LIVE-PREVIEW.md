# ROSCA / Rotating Savings Circle — live Preview (testnet) runbook (CLAUDE-LIVE-7)

Preview is a **testnet**. tNIGHT there is valueless faucet money. Nothing
in this runbook touches mainnet, and no seed or signing material is in
this repository — secrets below are placeholders.

> **Contract changed 2026-12-25.** The recorded run below used the earlier
> contract, where the highest revealed seed won, and its runner chose the
> seeds, so the receivers (slots 1, 0, 2) were known in advance. It shows that
> rule executing on Preview, not a fair draw. The contract and `live/run.mjs`
> now use the seed-total ticket draw described in `README.md`, and a
> contribution no longer shows which slot paid (it did in this run).
> The [latest run](#latest-run) below used the contract as it is
> now. To repeat it, use [`scripts/testnet`](../../scripts/testnet/README.md), not
> [`live/run.mjs`](live/run.mjs), which stays as a record of November.

The run replicates the SOL-2 / NightAttest pattern (PR #117) and the
earlier going-live ladder runs (CLAUDE-LIVE-1 through CLAUDE-LIVE-6):
deploy the ROSCA contract from the shared team Preview wallet, join
three members, start the circle (capacity 3, contribution 10 units per
member per round), then run all three rounds to completion — every
member contributes, a duplicate contribution in round 1 is rejected by
the contract's nullifier assert, the members commit and reveal draw
seeds, the draw picks a receiver among members not yet paid, and the drawn receiver claims the pot (30 units) — and read the
final state back through the Midnight-hosted Preview indexer.

Member secrets and draw salts are **witnesses**: they never appear in a
transaction or the results file. Draw seeds are committed privately, then
put on the ledger by `revealDraw`, by design. The
acting member's **slot is disclosed by design** (GROK-50 F1) — the
contribution nullifier is per-round, so the ledger records which slot
contributed, committed, revealed and claimed, never who the member is.
The contract moves **NO tokens**: contributions and pots are unit
records in contract state, not transfers. The draw is only as fair as
the commit–reveal inputs — there is no trustless on-chain randomness
and the last revealer can withhold (forfeiting that round's draw). A
ROSCA is a trust circle, not a bank: no guaranteed payout, no yield.
One shared wallet submits every transaction; the organizer / member
identities are circuit-level witnesses.

<!-- latest-run -->
## Latest run

On January 1, 2027 the contract as it is now ran on the Preview **testnet** with real proofs: 67 transactions, every circuit called at least once, and 11 things it should refuse, refused. A refusal comes from the contract's own rule, checked against the chain's current data before a proof is made, so nothing was sent for it. The people and values are made up, and one test wallet paid for everybody. The same steps are in [`last-run-preview.json`](live/last-run-preview.json), and [`scripts/testnet`](../../scripts/testnet/README.md) runs them again.

Contracts: `863e8660cdb359619d2d6cf9350103f8c26740411102ddca52b0cf65b08c5071`, `f384a0818acb9bda83109e1928df4d0b15f15dcb1b551c2e476c657012c39317`, `38a273cc8930704b7bc93770fe11953274960ed216233ab4ccbc368f5de69895`, `ff9ac650dc8ddda8ef0211767dbb702ab1c183f572f18a6e4dada6358b1fd32b`

| Step | Circuit | Result |
| --- | --- | --- |
| The first circle was set up for 3 members | New contract | `00fb3029e855f742937808bbaadc60b5e3fa69927b0b43a8ea7fc6c591e02a969e`, block 797,327 |
| Member 1 joined | `join` | `0073271e9e46584010f11106db7b29c585ba0c6b0e5f29f211e625072df4e8221a`, block 797,331 |
| Member 2 joined | `join` | `00f2a168809b7233526b1ec33654379821e15bd8da9cc7f24dea530470c530b80b`, block 797,335 |
| Member 3 joined | `join` | `0000f04e5208b9d936faa45183299aa6dc6540ffc282b00a8e4673d067b334bc5c`, block 797,339 |
| The organizer started it | `startCircle` | `003df04a9493ed27d9a9bde96f5b38aaaefb8af9a651d10085218ef036844da6a0`, block 797,343 |
| Member 1 paid in | `contribute` | `00348132e9f8b2c6d2692a5bb464227b66d0f1ba8ac7942ca0b4fc7bf185dc53b9`, block 797,348 |
| Member 2 paid in | `contribute` | `002f1e2f48bc19b34afc78eddc6ae4ff01038d016fbdbe0fc9e7d4ddfe85a460e6`, block 797,353 |
| Member 3 paid in | `contribute` | `008f9ad3f0d15f3bc7ec8e1e6148dfdaf067bee25fa6089aba295210e578a62993`, block 797,358 |
| Nobody can pay twice in a round | `contribute` | Refused: "already contributed this round" |
| Member 1 entered the draw with a sealed number | `commitDraw` | `000c8fcae27c9b3b5e48fb732b3ecf709bc67af9cc7088b324bea7847de720dc53`, block 797,369 |
| Member 2 entered the draw with a sealed number | `commitDraw` | `00c6083b28cfa1d5073ac069a678eaf142b3a974a6f8633aae389a54dfda6ca640`, block 797,379 |
| Member 3 entered the draw with a sealed number | `commitDraw` | `002e2563da084fddaa2b324692e3c085504271bf2845a9811ff25081cf997e8e9c`, block 797,391 |
| Member 1 showed their number | `revealDraw` | `0011f40bc7f2f3adf64de834770cb5a82cdf84e677080e493afddcd02a6dfbe6d9`, block 797,397 |
| Member 2 showed their number | `revealDraw` | `00a5eb3a6ce305324f8b2646faa8e3294f3de22ff5986c1100655c11ac6f71b2ac`, block 797,402 |
| Member 3 showed their number | `revealDraw` | `005a3885019f1a48e5acdc34ec84deba964277ab0cf7998c4d5c6e4fce98b09de5`, block 797,407 |
| The numbers picked who gets the pot | `draw` | `00b155415e4a3fe7fe986d3275fc261e56cdfb95a3df7a43e77758dedd6c5001a4`, block 797,423 |
| Somebody else can't take the pot | `claim` | Refused: "Only that round's drawn receiver" |
| Member 3 took the pot of 30 | `claim` | `008f1d1d171bf65de65ed90865fdf766cee0acc238599dd50c7c25ee2c7594c261`, block 797,427 |
| Member 1 paid in | `contribute` | `000e14dd5b4ece2720d85288eb64206a90756a9931346a79b6b35e1421751ffe60`, block 797,432 |
| Member 2 paid in | `contribute` | `000156ff52d3f9f9570992bb41df4969a3ad01f4127dc22532b4b635ad3c34da84`, block 797,437 |
| Member 3 paid in | `contribute` | `00ae17a88374a75f6537cc04bd20f7c3607c7e499bd73dc6caa39ade15d2081a00`, block 797,442 |
| Member 1 entered the draw with a sealed number | `commitDraw` | `0059a4b01422e0e0ca796d34c34aa7270145418a46f14f3bc1c2d29476748ffa08`, block 797,450 |
| Member 2 entered the draw with a sealed number | `commitDraw` | `00b7ec0621cc777ecf2f6851df8d50e5fb82301ab6fb370b6f911b18f13042203a`, block 797,458 |
| Somebody who was paid can't enter again | `commitDraw` | Refused: "already been paid" |
| Member 1 showed their number | `revealDraw` | `00f79baf3258dc4a5277d4d3b1dac69f61569bd95971cf72a360e5f28287a88469`, block 797,463 |
| Member 2 showed their number | `revealDraw` | `00e6e5e92bc09ef55273040919ffed693b74e4af746fd60f2d72a7f179e194e402`, block 797,468 |
| The numbers picked who gets the pot | `draw` | `00aa04896817dbafdc1070a5f9c545ff3f78e6ad42bb834a67c68bb3c60b5725a3`, block 797,483 |
| Member 2 took the pot of 30 | `claim` | `00b36919a9cd27925862c6e151aacbb8503365b9fa72c53bbdc22fd926f2a46312`, block 797,487 |
| Member 1 paid in | `contribute` | `00712c60d929760a4cdf9a0d73342012ed538c05b0a079858502bc1a3000952598`, block 797,492 |
| Member 2 paid in | `contribute` | `00d8b2ccadca233dd0f886aa19a6292d23cb67b84d7a62ef225eb5615ca8876f68`, block 797,497 |
| Member 3 paid in | `contribute` | `00c555cbaea947ca00bfbe9f13eaeca7d577928e1b3cdb635bee1cc414465c6e60`, block 797,502 |
| Member 1 entered the draw with a sealed number | `commitDraw` | `009230b63614618577d3e43531133b7b3abad6ccee998089f4878fb148d32090c6`, block 797,512 |
| Member 1 showed their number | `revealDraw` | `00654da44c8ea5dedcdcb925100d5056761c081b9e3ab8619c39d6fa5634bf93c4`, block 797,523 |
| The numbers picked who gets the pot | `draw` | `0029639ab15a142f6400a25b923c05ac53c9633ba78f3918864c541fcff085430a`, block 797,540 |
| Member 1 took the pot of 30 | `claim` | `00909a97c8e7ceedb483c339c140ef8f65616f8d283812e0dcf8298ceb6cb9bde8`, block 797,544 |
| Each member got the pot once, 90 in all, and the circle finished |  | Read from the public indexer |
| The second circle was set up for 3 members | New contract | `004291f0d5c1f9dbd5092a82b7b82e32d9f817d715c4ea5bd2c81133855e5c2416`, block 797,548 |
| Member 1 joined | `join` | `00fcdb6364496e481f70af29cd40b1010953c79bea5f9c60218aa9ed17bcfeb199`, block 797,552 |
| Member 2 joined | `join` | `009fb0962b66adaaa591f2467ee59c22de5a7b5ac7cb6b7dd10dab4f3a9bebe363`, block 797,556 |
| Member 3 joined | `join` | `00ad1e9a56c111a01b6b2cd1328160a7d6ddf210d7f96fe6e386ca0674f1042a42`, block 797,560 |
| The organizer started it | `startCircle` | `003af050da3a6cab24d524682ff3b341fea772eb315e16555b480aa43656b420dd`, block 797,564 |
| Member 1 paid in | `contribute` | `00dea260526872502552b1f39985ad237a3c96a852cf34663878330f1e1cfc9200`, block 797,568 |
| Member 2 paid in | `contribute` | `0086c6c1da3ae61303cefedc9c0bd583b9caa65f4b678bfb01a1128bcbdfadac4c`, block 797,572 |
| Member 1 entered the draw with a sealed number | `commitDraw` | `0031f10ec729063b515726f3d4f885dfafbd8e7fdea67d3a249e2b00b045182ac2`, block 797,581 |
| Member 2 entered the draw with a sealed number | `commitDraw` | `000210a283839b96a3b895eb499b7ae860abcd87c35c9f3957177cb11b36521089`, block 797,589 |
| Member 3 hasn't paid, so they can't enter | `commitDraw` | Refused: "must pay for it before entering the draw" |
| The others can't rush past member 3 | `revealDraw` | Refused: "Other members can still commit" |
| The third circle was set up for 2 members | New contract | `0094eba53cf9878be49db18ec68cda60fa2b97202a7e43744da23d937425bc584d`, block 797,593 |
| Member 1 joined | `join` | `00048efe56e40cc11e89bc5e924f4fe337c877114fbedf307d6f368b548d8e564c`, block 797,597 |
| Member 2 joined | `join` | `00e0f32b69ab09f3b0f80b0e575015e3fec1b8740b629e1146e416b087eb625f19`, block 797,601 |
| The organizer started it | `startCircle` | `00672f191bed5126d3fb607692846eb1d45754fa399750e487cc9b95dadf5ff34c`, block 797,605 |
| Member 1 paid in | `contribute` | `00bcdd8581d32072569cb461ad351282a199a4a8719e8f3c8cf48be1ce4bc3665a`, block 797,610 |
| Member 2 paid in | `contribute` | `0033a77bd347a5147a339baffd1e82a21eb94abf877a66a6b00db200ea4bcd483c`, block 797,615 |
| Member 1 entered the draw with a sealed number | `commitDraw` | `0044918975210aaddf6d6b48d368f51b946b30495cca8536405c39defe1d6e46b2`, block 797,623 |
| Member 2 entered the draw with a sealed number | `commitDraw` | `00ad0d322324f659a2307ae7382ff833212cec98c33aad7815dcaed67b6de5c539`, block 797,631 |
| Member 1 showed their number | `revealDraw` | `00ea90015de207115206466b6e1d04fc6432d4512043193fa8aecbe226ea8b66ed`, block 797,636 |
| Member 2 showed their number | `revealDraw` | `00ff0ef83ab2bb19fe776af5bcca5e3ded35220f8dc34c7c63b7e69f90254a4c42`, block 797,641 |
| The numbers picked who gets the pot | `draw` | `00205a6a4320cd43a5daee46778c167692599c641de8428c940ae85e91a9445285`, block 797,655 |
| The pot can't be set aside while there's time to take it | `moveOn` | Refused: "still has time to claim" |
| The fourth circle was set up for 2 members | New contract | `00e7a7b56c8385fa6982701571b3c6ed1372dd87669b5914c95e4a9ec40e2722a0`, block 797,659 |
| Member 1 joined | `join` | `00ca816482107a38199c2aba79b499d7a8969fb54b61ff35d99960ff4fe4a2e59d`, block 797,663 |
| Member 2 joined | `join` | `00af2a024e4c59a10c303c0ac56245b9a1d7c18a20e7bfe053fd47ed6dd756a69c`, block 797,667 |
| The organizer started it | `startCircle` | `0051e7a0b09fd27984a7731346feae491f2f24012dd45422abcfbce1d4e036cd6f`, block 797,671 |
| Member 1 paid in | `contribute` | `0086af73e3e418cf95599931b09f971e69bc4392975e5be8d39cca61dd7c778386`, block 797,676 |
| Member 2 never paid, so member 1 gave notice | `giveCloseNotice` | `006d2380513d0a4e5ff659b4a1c9bf60c5e5b24ad90cb3cb5771cfdd3d5d340c3f`, block 797,680 |
| It can't be closed during the notice | `moveOn` | Refused: "still have time to continue" |
| Member 1 showed their number | `revealDraw` | `0045db336b2c5e8925a7812d78a1552a3b3d0cac86da6ece58c76c629b17bda085`, block 798,289 |
| Member 2 showed their number | `revealDraw` | `00907f47e43086b7f28932018fa1f48a3cbd53f2492c668d3f8fcf6054eae5455e`, block 798,294 |
| The numbers picked who gets the pot | `draw` | `00ddf18a114a40c7e38e52327eee1ec058e9ad41ab09b88a3ddd56d930086442c1`, block 798,309 |
| Member 2 took the pot of 20 | `claim` | `0061ef7191298aa97f563bcf51e399213a7faa7607351af1b3e66e2c7766363e3e`, block 798,313 |
| Member 3 paid for the round they missed | `contribute` | `00f154b4bff8d475d886beef7afc27365e23b7b9c7080ea9efbe0b962b18519090`, block 798,318 |
| They can't pay for it twice | `contribute` | Refused: "already paid for that round" |
| The second circle went on, and the late payment was added to the pot |  | Read from the public indexer |
| The pot was set aside, so the circle could go on | `moveOn` | `006bdacd2c68169445b5ed8a99452c3cbc32f9e5f9c8090e56c4e1910670a257cd`, block 798,322 |
| Somebody else can't take it | `claim` | Refused: "Only that round's drawn receiver" |
| Member 2 came back for it | `claim` | `00e0efd7828f60c4747da95a856610a144d3c4aedcb7dff7751b5fa98d1d490eb9`, block 798,326 |
| The third circle is in its second round |  | Read from the public indexer |
| The notice ended, so the circle closed | `moveOn` | `005e8b45f452895ceb930e3cb7efcf4db893d6386b589c5a5d2ea3f404c0659f14`, block 798,330 |
| Member 2 paid nothing, so gets nothing back | `takeRefund` | Refused: "made no payment in the closed round" |
| Member 1 took their payment back | `takeRefund` | `00700b38b0f549018609e850d327ca4d49ce25335a1da75a346d7dcd25fbc71b9c`, block 798,335 |
| They can't take it twice | `takeRefund` | Refused: "already taken this payment back" |
| The fourth circle closed early and returned 10 |  | Read from the public indexer |
<!-- /latest-run -->

## The contract with real test money

`contract/real-circle.compact` is a contract of its own. Its members pay each other in shielded test dollars, so its run uses the page's own sender and proving files (`npm run keys`).

<!-- real-circle-run -->
## Latest run of a real circle

On January 1, 2027 the contract as it is now ran on the Preview **testnet** with real proofs: 14 transactions, every circuit called at least once, and 15 things it should refuse, refused. A refusal comes from the contract's own rule, checked against the chain's current data before a proof is made, so nothing was sent for it. The people and values are made up, and one test wallet paid for everybody. The same steps are in [`real-circle-run-preview.json`](live/real-circle-run-preview.json), and [`scripts/testnet`](../../scripts/testnet/README.md) runs them again.

Contract: `049d8cf40732ecc880fbb855814a4bd3700bf684dc4265f79d6469c0ca26ea3f`

| Step | Circuit | Result |
| --- | --- | --- |
| Took 10,000 test dollars | `take` | `5f8eef0404cbd93afcb44599d9099bdb7b45b4539f4b1940459dfc93da66b6c8`, block 801,962 |
| Ada opened a circle for three and took the first seat | New contract | `2ac2c676bd728e7dc2b46d4b39868da5f594c35e5e0b5a17e6c0773ae1a0a5c7`, block 801,966 |
| It is this page's contract, nobody can change it, and its first record hides nothing |  | Read from the public indexer |
| Somebody with the wrong link can't join | `join` | Refused: "This invitation is for another circle" |
| Bo took a seat | `join` | `733a34c1cbfb269b2389c29d95e8397562f8d9052cd0e2649927329a51f66e02`, block 801,970 |
| The draw can't start before everyone is here | `show` | Refused: "Not everybody has joined yet" |
| Cy took the last seat | `join` | `d5d9984aefd98af0d42f10d9d65f62c7db6daeae826617fdb300db94602ef142`, block 801,974 |
| A fourth person doesn't fit | `join` | Refused: "This circle is full" |
| Ada opened her sealed number | `show` | `f931f6086a23ed464374735e6d9beeb552f266f8e044442765ed000b59af6903`, block 801,978 |
| Bo opened his | `show` | `c953f4da763b15fd494c7856f7f354134edd84e5fe95d3118dc9e30fd14acae7`, block 801,982 |
| Cy has seen the others, and can't switch to another number | `show` | Refused: "isn't the number this seat sealed" |
| Cy opened his, and the three numbers together made the draw | `show` | `e8c02e6488609fc013efc4ce50fa4a0f6fa37a567adc1921fd439a62b7aeeb6f`, block 801,986 |
| Ada Moon has the first turn, then Bo Night, then Cy Star |  | Read from the public indexer |
| Nobody can pay somebody whose turn it isn't | `pay` | Refused: "It isn't their turn" |
| Nobody can pay less than agreed | `pay` | Refused: "That isn't what this circle agreed on" |
| A late payment can't be backdated | `pay` | Refused: "more than fifteen minutes ago" |
| Whoever has the turn doesn't pay | `pay` | Refused: "It's your turn" |
| Somebody without a seat can't pay in somebody's name | `pay` | Refused: "You don't have a seat in this circle" |
| Round 1: Bo Night paid Ada Moon 50, wallet to wallet | `pay` | `d01cf65a6de5cea423d06a065c008520d3af48bff724f8a0c9b44b91304c6b25`, block 801,993 |
| Nobody pays twice for a round | `pay` | Refused: "You have already paid for this round" |
| Round 1: Cy Star paid Ada Moon | `pay` | `f9950c6d33981b8b34c2dfc8789904890b2a01b83c5e3ef6043d07025b055eff`, block 801,998 |
| Round 2: Ada Moon paid Bo Night | `pay` | `24372367d305e2ea367d6dc068d3c975321bfe11001c8f0dc64ed3ca32fada5f`, block 802,003 |
| Round 2: Cy Star paid Bo Night | `pay` | `789c724c156071023ae1788eb8998735ab009ff93795bf7d22d78f30b4f4167f`, block 802,008 |
| Round 3: Ada Moon paid Cy Star | `pay` | `a267412d41fea631dd040f3f417c177623230d8a47a1bef4f820dad752ab29a7`, block 802,013 |
| Round 3: Bo Night paid Cy Star | `pay` | `b66b5bd3e9d1d7de9420152f03a1b9024391c11a72e9abaaca30b1ff158f034e`, block 802,018 |
| Everyone has had the pot once, and every payment was on time |  | Read from the public indexer |
| One payment isn't enough for 100 | `prove` | Refused: "don't add up to that much" |
| The same payment can't count twice | `prove` | Refused: "A receipt counts only once" |
| Somebody else's payment doesn't count | `prove` | Refused: "That receipt isn't yours" |
| A friend can't answer as Ada Moon | `prove` | Refused: "That receipt isn't yours" |
| Ada Moon proved to a lender that at least 100 was paid in on time in the last 30 days | `prove` | `0d3c7206b11c90ed18f3b27f9d7b3b07238c714f5c2f1167180af85af541c123`, block 802,023 |
| The answer can't be used again | `prove` | Refused: "already been answered" |
| The lender finds a yes to exactly that question, and to no other amount or name |  | Read from the public indexer |
| Every test dollar that was paid arrived |  | Read from the public indexer |
<!-- /real-circle-run -->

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
member secrets, the draw salts, and all private witnesses stay in
memory and in the local private-state store — never in git, logs, or
this runbook.

## Exact commands

Secrets are placeholders. `<SEED_FILE>` is a JSON file **outside the
repo** containing `{"seed": "<64 hex chars>"}`.

```sh
# 1. Compile the contract (toolchain 0.36.1 / language 0.28.0)
cd apps/rosca
compact update 0.36.1
npm ci
npm run compile        # writes managed/rosca/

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
ROSCA_SEED_FILE=<SEED_FILE> \
ROSCA_RESULTS=./live-run-results.json \
node run.mjs
```

Optional environment: `MIDNIGHT_PROOF_SERVER` (default
`http://127.0.0.1:6300`), `ROSCA_DUST_WAIT_MS` (default 100 min —
the wallet sync + DUST wait is the long pole; see timings).

**Sandbox note (this run's environment):** where egress goes through
an HTTP proxy (`HTTPS_PROXY` set), the `ws` package ignores the proxy
and direct `wss://` connections die on TLS. The runner therefore
routes its WebSocket through the proxy via `https-proxy-agent` when
`HTTPS_PROXY` is set; with no proxy configured it uses the stock
behaviour. The run was supervised across sandbox cycling: the verified
attempt below is the final one (one transient RPC `wss` disconnect at
07:28Z, sync continued).

What the runner does, in order:

1. Rebuilds the shared team wallet from the seed file and waits for
   sync + spendable DUST.
2. Generates fresh per-run organizer / member secrets (never persisted
   outside the private-state store, never printed). The demo circle
   has capacity 3 and a fixed contribution of 10 units.
3. Deploys the contract.
4. Joins three members (slots 0, 1, 2); only the member commitments
   land on the ledger.
5. Starts the circle.
6. Round 1: all three members contribute; a duplicate contribution
   from member 0 is attempted and must be rejected by the contract's
   nullifier assert (`Member has already contributed this round`).
   The rejection happens when the circuit executes, so no transaction
   is submitted for it.
7. Each round: every member not yet paid commits a random draw seed,
   then reveals it; the draw turns the total of the revealed seeds into
   one ticket per slot and the highest wins; the runner reads the
   receiver from the indexer; the drawn receiver claims the pot (30 units — the three
   contributions actually recorded that round).
8. Rounds 2 and 3 repeat step 7 until every member has been paid
   exactly once and the circle completes.
9. Verifies through the hosted indexer: polls the finalized contract
   state until it reads memberCount 3, paidCount 3, totalPaidOut 90
   and completed true, then writes the results JSON (public data
   only).

## Results — 2026-11-30 run (Preview testnet)

**VERIFIED end to end on Preview (testnet), 2026-11-30**
(run window 2026-11-30T07:16:06Z → 08:02:02Z UTC).
Circle `48c112eb9b96889db811dfeeda83e90ddd7b7e2fa296511027856b22a23f1c22`,
capacity 3, contribution 10 units.

| Step | Result | Time |
| --- | --- | --- |
| Wallet sync + spendable DUST wait | shared team wallet restored; 5,000 tNIGHT visible | 1,116,898 ms |
| Deploy | contract `025080cd705b5a77d3bd8d0982103b6582cbfc120bde99e07d510a2b1d854eca`, tx `00fbe35767dfef15aa5c99308b50e40756b15026451190c36a34a12858c0b59ee6`, block 334279 | 97,409 ms |
| Join member 0 → slot 0 | tx `002bc7becf896b7f601b79127525ceaa015d8cd216c62cbea8ccc30e64e3d494f2`, block 334284 | 28,967 ms |
| Join member 1 → slot 1 | tx `008f03bc85a17e883b85b4c3aa78f64adb39e93c3e040f6bf1ac637146aecb74cb`, block 334289 | 28,356 ms |
| Join member 2 → slot 2 | tx `00c5ab0984d9ba226635799c536a138ad905de023aab33e6ad9c359b71176d2692`, block 334294 | 29,593 ms |
| Start circle | tx `009c3403d97c03fa7aaa40b59a58a5410c6734f88e5682bd9787b8f983655bf6b8`, block 334299 | 29,830 ms |
| Round 1 — contribute ×3 | blocks 334305 / 334310 / 334316 | 31,149 / 29,756 / 35,789 ms |
| Round 1 — duplicate contribution (member 0) | **REJECTED as required** — `failed assert: Member has already contributed this round` (rejected at circuit execution, no tx submitted) | 534 ms |
| Round 1 — commit draw ×3 | blocks 334323 / 334330 / 334336 | 42,179 / 41,683 / 35,979 ms |
| Round 1 — reveal draw ×3 | blocks 334343 / 334350 / 334356 | 42,427 / 41,860 / 35,820 ms |
| Round 1 — draw | winner slot 1, tx `009c642fb988661acd4888bb497b1354656fba5e8e6b6ccb8cce284210a2fcd5d0`, block 334369 | 78,773 ms |
| Round 1 — claim (slot 1) | pot 30, tx `00d0a8131a52aba99b96fb0c14d8ea499a1d7a6cc164bffe39b750a297cb69eec1`, block 334380 | 64,956 ms |
| Round 2 — contribute ×3 | blocks 334386 / 334391 / 334397 | 33,573 / 30,892 / 35,893 ms |
| Round 2 — commit draw ×3 | blocks 334404 / 334411 / 334417 | 41,241 / 41,693 / 35,942 ms |
| Round 2 — reveal draw ×3 | blocks 334424 / 334431 / 334437 | 42,882 / 40,938 / 35,968 ms |
| Round 2 — draw | winner slot 0, tx `001167a0c827064b0da2ad38bbd942c5ae2df6aa62a51787742077544dfbbcb589`, block 334446 | 55,105 ms |
| Round 2 — claim (slot 0) | pot 30, tx `007880e60dbdddca3083a6dfc2d0838412503883cfd3546cdc1dbe342d36ed8957`, block 334455 | 53,271 ms |
| Round 3 — contribute ×3 | blocks 334461 / 334466 / 334471 | 31,874 / 30,708 / 29,487 ms |
| Round 3 — commit draw ×3 | blocks 334477 / 334483 / 334490 | 35,887 / 36,850 / 40,415 ms |
| Round 3 — reveal draw ×3 | blocks 334497 / 334504 / 334511 | 42,670 / 41,474 / 43,384 ms |
| Round 3 — draw | winner slot 2, tx `004bde5193ab1de6924ba7c5c3c514ab1f6bb5d12e414d2f0d7e1634ccc00e58de`, block 334522 | 64,840 ms |
| Round 3 — claim (slot 2) | pot 30, tx `0065e46e2d5d8a4b788dbb62c431942d339af761985dc42b6cc3e2a5b454f5d26f`, block 334531 | 54,551 ms |
| Indexer read-back | memberCount = 3, paidCount = 3, totalPaidOut = 90, completed = true on the finalized contract state — **verified** | 289 ms |

Every member was paid exactly once (slots 1, 0, 2 across the three
rounds) and the circle completed. Timings are sandbox timings (shared
CPU cloud workspace; local proof server 9.0.2, CPU proving) — not
hardware benchmarks. The results are recorded here and in
`apps/rosca/live-run-results-2026-11-30.json` (public data only,
written by the runner). The results JSON's `verifiedAtBlockHeight` is
empty — a known runner gap carried from the earlier ladder runs; the
read-back itself polled the finalized state until the counts and the
completed flag were observed. Honesty notes, unchanged from the
contract slice: the contract moves NO tokens — contributions and pots
are unit records; the acting member's slot is disclosed by design
while member secrets and draw salts never land on the ledger (draw
seeds do, when revealed);
the draw is only as fair as the commit–reveal inputs (last-revealer
bias stands); a ROSCA is a trust circle, not a bank; role identities
are circuit-level witnesses under one submitting wallet, not separate
on-chain accounts.

Support — all work in this repo carries both addresses:
ADA: addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q
@kshot9000 — Independent builder — not affiliated with the Midnight Foundation or IOG.
