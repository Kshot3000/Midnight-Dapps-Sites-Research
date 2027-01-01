# VeilVote on the Preview testnet

Preview is a **testnet**. Its tokens have no value, and the vote below is made up.

<!-- latest-run -->
## Latest run

On January 1, 2027 the contract as it is now ran on the Preview **testnet** with real proofs: 16 transactions, every circuit called at least once, and 9 things it should refuse, refused. A refusal comes from the contract's own rule, checked against the chain's current data before a proof is made, so nothing was sent for it. The people and values are made up, and one test wallet paid for everybody. The same steps are in [`last-run-preview.json`](live/last-run-preview.json), and [`scripts/testnet`](../../scripts/testnet/README.md) runs them again.

Contract: `87ea43c81473b93a65aec7f81931caa2777d9f987be0daf684769ef564e60b49`

| Step | Circuit | Result |
| --- | --- | --- |
| The organizer set up a vote | New contract | `00aae0628debbb9b46fd0f549231411719b278727bed49d2983c3399b8ba255bb4`, block 797,180 |
| Somebody else can't add voters | `enrol` | Refused: "Only the organizer can do this" |
| The organizer added voter 1 | `enrol` | `00da799ae8d8fc9627a8a16a8ae91850b4794c4e1e8982121c717a416bcbc7a24b`, block 797,185 |
| The organizer added voter 2 | `enrol` | `0074fbc4650301e428dd1d56c8d508c18e1cfefdc29f510963ffb02d7b4d2181a8`, block 797,190 |
| The organizer added voter 3 | `enrol` | `002ef357a0c977142ff9eeb32716dad0aa94286c9a2474c4f0d9c779fce799f3d2`, block 797,195 |
| The organizer added voter 4 | `enrol` | `00886f0b3acf58d9bd7885dba23257bf55e6b507dbb1b28f38b98141d00c62d241`, block 797,200 |
| The organizer added voter 5 | `enrol` | `00c6ff1bd7cd61b81ecddf176058ddb27276f37a2a808ee83708aa1704d7aae909`, block 797,204 |
| Nobody can vote before it opens | `cast` | Refused: "Voting is not open" |
| The organizer opened the vote | `openVoting` | `009f052d48406cb43d0c16d22847ea2314b9a12ae3091aa9706bd14c99c6ad1a48`, block 797,209 |
| Voter 1 sent a sealed vote | `cast` | `0032d2bdbdd0a40de8a40340f8959c640ef068559ede10655b93dbc9dda5d68fb0`, block 797,214 |
| Voter 2 sent a sealed vote | `cast` | `00087bbbb2e8803a6dafb57e1a35da3d5ca4054f49bd0f02ca3434e755810d7236`, block 797,219 |
| Voter 3 sent a sealed vote | `cast` | `005ea307c50a3f13a9a594f28a9f1c942a0865dc54df7d7796f6faaf16d840cd57`, block 797,224 |
| Voter 4 sent a sealed vote | `cast` | `003728ad6790d514572e67f96534ba9ab569a72ee7d5d4f6ccdb212691aef83f13`, block 797,231 |
| Voter 5 sent a sealed vote | `cast` | `005a0270df73160c4a5ee2319a283c4f0d6392bfade4af926100b45a4f756752bb`, block 797,237 |
| Nobody can vote twice | `cast` | Refused: "already voted" |
| Somebody who isn't on the list can't vote | `cast` | Refused: "Not an enrolled voter" |
| Votes can't be opened early | `count` | Refused: "Voting is still open" |
| Nobody can vote late | `cast` | Refused: "Voting has closed" |
| An opened vote can't be changed | `count` | Refused: "does not match the ballot" |
| Voter 1's vote was opened | `count` | `0003b1f5a7c1df3b3c573c7d00f02a7b361db3065f59758302ab5720457633c2ee`, block 797,286 |
| Voter 2's vote was opened | `count` | `00272816f609be689a88f4f4ded2b0d3b3cf1d65df0d1e731a71c5be8e48d2846b`, block 797,290 |
| Voter 3's vote was opened | `count` | `00a161862b6b7ee70e3f58d8057241d6785cff2455442d31099c36052f25e7be09`, block 797,294 |
| A helper with voter 4's code opened theirs | `count` | `0081dae1250595f41e63415c7d7620f68fa8e915449ad4d0f30f87c2cd9bf0c7a5`, block 797,299 |
| A vote can't be counted twice | `count` | Refused: "already counted" |
| Voter 5 was too late to open theirs | `count` | Refused: "Counting has ended" |
| The count is 2 yes, 1 no and 1 abstain, with 1 vote never opened |  | Read from the public indexer |
<!-- /latest-run -->

## A real vote for a group

`contract/group-vote.compact` is a contract of its own. Nobody opens a ballot in it: the page adds up the locked votes, and the locks cancel out. Its run uses the page's own sender and proving files (`npm run keys`).

<!-- group-vote-run -->
## Latest run of a real vote

On January 1, 2027 the contract as it is now ran on the Preview **testnet** with real proofs: 18 transactions, every circuit called at least once, and 9 things it should refuse, refused. A refusal comes from the contract's own rule, checked against the chain's current data before a proof is made, so nothing was sent for it. The people and values are made up, and one test wallet paid for everybody. The same steps are in [`group-vote-run-preview.json`](live/group-vote-run-preview.json), and [`scripts/testnet`](../../scripts/testnet/README.md) runs them again.

Contracts: `ee7a3b7a35accd2f3c89a1c793e4cb8847b0ec15c2890dbdad4575a1dfdca25c`, `e96490f7375d7bfa6a98aeea0fdd132cf5fdbb3530e0becdf5f242168863b4f1`

| Step | Circuit | Result |
| --- | --- | --- |
| Ada asked three friends where to eat, with three answers, and took the first seat | New contract | `bf76b1437935cba52bf453a777ffbd431ef9efef7f7fafa1d72fe99f245214f1`, block 802,334 |
| It is this page's contract, and nobody can change it |  | Read from the public indexer |
| Ben took a seat | `join` | `b22777890080213cc1ded6f664b7edcbc6632b121bcb2a7f694bb67c397d8068`, block 802,338 |
| Cleo took a seat | `join` | `6382208fcce645c1e910608119c8f62715c071b71c96a960a32419a0c9a920ec`, block 802,342 |
| Nobody can vote before everyone is here | `vote` | Refused: "Not everybody has a seat yet" |
| Dev took the last seat | `join` | `16fe4187f096be48199829787f78b17090e36278a0b3f348d7b5bf5e3bd54273`, block 802,346 |
| A fifth person doesn't fit | `join` | Refused: "Every seat is taken" |
| Dev voted | `vote` | `23030fc608c09b06f0b8dd7387532a45fc62727e755aeab5b82b7be8f323f80b`, block 802,350 |
| Nobody votes twice | `vote` | Refused: "This seat has already voted" |
| Nobody can vote from somebody else's seat | `vote` | Refused: "This isn't your seat" |
| A vote can only be for one of the three answers | `vote` | Refused: "There is no such answer" |
| Ada voted | `vote` | `72c1d36e36e6ed473da2a133b2431173247444160b91f1d641542ab267c63e95`, block 802,354 |
| Ben voted | `vote` | `46ae4d424eb1802e3976af0d2759db375414c573ba5dee44e428df9a53c4a70c`, block 802,358 |
| With three of four votes in, there is no total to read |  | Read from the public indexer |
| Cleo cast the last vote | `vote` | `f6369006af5bce2b12cf681a69c36790612c12e0ad9d4ac67c453dab8b66a198`, block 802,362 |
| The total came out by itself: pizza 0, tacos 3, sushi 1. No ballot was opened |  | Read from the public indexer |
| A second vote, where one person won't turn up | New contract | `cf08e6528264a101859b99e555508e90c6d93907ff5331ee3ea4a1f3ac824f13`, block 802,366 |
| Ben took a seat | `join` | `979c9f7ea721b5882d836ed8c909b196688ce59bafac93988f5c6bdabc6b47b8`, block 802,370 |
| Cleo took a seat | `join` | `875480fb403404109f60feb364f04161940657f845bd243374d6ab2950f7c821`, block 802,374 |
| Dev took a seat | `join` | `58dc2507011474be9216d8e3fd08547a4326dc2ee690a3ca8d021edc5b8ebec8`, block 802,378 |
| Ada voted | `vote` | `3aa76df0e5d9ead1e69b1a66d3091868e2fa1ce33bb699c32df438f4794052b7`, block 802,382 |
| Ben voted | `vote` | `3b240b322ded6e04154f470074522fb3f37bfdf14ad8518c7970b1f3369b78f0`, block 802,386 |
| Cleo voted | `vote` | `e14e04fc58d72165f21fd1a38dc869855937413c31513e5acaf361424056c35a`, block 802,390 |
| Nobody can be left out while they can still vote | `release` | Refused: "People can still vote" |
| It is too late to vote | `vote` | Refused: "Voting has ended" |
| Dev didn't vote, so Dev has no say in counting without Dev | `release` | Refused: "This seat didn't vote" |
| Ada agreed to count without Dev | `release` | `4f77af1b79c1ee3ba9746ee99520928690492121c6ba3d12badc0712c2cff89f`, block 802,461 |
| Ben agreed to count without Dev | `release` | `4d659b28c8878079b29ac62003d9c642a82755948ad00b8c772641a292dabbe9`, block 802,465 |
| Once is enough | `release` | Refused: "This seat has already done this" |
| With two of the three agreed, there is still no total |  | Read from the public indexer |
| Cleo agreed too | `release` | `bf3ac2f4a2da5b1b7972cf61e942c56d03cbbbd441f13fbcd3a849ec7457117e`, block 802,469 |
| The total of the three came out: yes 2, no 1 |  | Read from the public indexer |
<!-- /group-vote-run -->

## Run it again

See [`scripts/testnet`](../../scripts/testnet/README.md). You need a test wallet of your own. No seed is in this repository.

Support — all work in this repo carries both addresses:
ADA: addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q
@kshot9000 — Independent builder — not affiliated with the Midnight Foundation or IOG.
