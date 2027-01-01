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

## Run it again

See [`scripts/testnet`](../../scripts/testnet/README.md). You need a test wallet of your own. No seed is in this repository.

Support — all work in this repo carries both addresses:
ADA: addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q
@kshot9000 — Independent builder — not affiliated with the Midnight Foundation or IOG.
