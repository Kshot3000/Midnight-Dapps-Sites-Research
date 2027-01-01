# VeilVote private voting simulator

VeilVote is a yes / no / abstain vote for a fixed list of voters, written as a Compact contract for Midnight. A voter proves they are on the list without saying which name is theirs, and the ballot goes on the ledger sealed. After voting closes, each voter opens their own ballot, or has a helper open it, and the contract adds it to a public count.

This is slice 1 and 2 of [backlog idea 2](../../ideas/backlog.md): the contract, its tests and a browser page. It is a simulation. The page and tests run the compiled contract against a simulated ledger. They generate no proofs, connect to no wallet or network, and move no funds. On the page you ask four made-up friends a question, everyone drops a sealed pebble in an urn, and you can open one friend's ballot with their opening code. Six tricks show what the contract refuses. The contract itself completed a [run on Preview (testnet)](RUNBOOK-LIVE-PREVIEW.md#latest-run) on 2027-01-01, with real proofs and a made-up vote.

## Why it exists

Midnight's documentation lists [private voting](https://docs.midnight.network/learn/introduction/use-cases/decentralized-voting) as a use case. The official [voting example](https://github.com/midnightntwrk/midnight-examples/tree/main/examples/voting) runs from a command line, and it seals a copy of every ballot to the vote's admins, who can read votes while voting is open.

VeilVote takes its list check, one-ballot marker and sealed ballot from that example and changes who opens the ballots:

| | Official example | VeilVote |
| --- | --- | --- |
| Who can read a ballot before voting closes | The voter and the admins | The voter |
| Who opens ballots for counting | An admin, or the voter as a fallback | The voter, or anyone the voter gives the opening to |
| What the voter has to do | Vote once | Vote, then come back to open the ballot or give a helper its opening code |
| If nobody opens the ballot | An admin can still count it | It stays visible as uncounted |

Choose the official design when turnout at the counting stage matters more than keeping votes from the organizer.

## Run locally

Use Node.js 24 and the [Compact toolchain installer](https://docs.midnight.network/getting-started/installation). From the repository root:

```sh
cd apps/veil-vote
compact update 0.36.1
npm ci
npm run compile
npm test
npm run dev
```

Open the localhost URL Vite prints. As **Organizer**, create the vote and open it. As **Voter**, cast ballots, try to vote twice, and try as someone who is not on the list. Go back to **Organizer** to close voting, then open ballots as **Voter**, or paste a voter's opening code as **Helper**. The page keeps everything in the tab, and a reload clears it.

For the browser tests, run `npm run build`, install Chromium with `npx --no-install playwright install --only-shell chromium`, then run `npm run test:browser`. Set `CHROMIUM_PATH` to use an installed Chromium and `VEIL_VOTE_SCREENSHOTS` to save screenshots.

The contract uses language **0.28.0** and runtime **0.21.0**, the repository's pins. The official example has since moved to language 0.29.

## Contract

| Circuit | Who | What it does |
| --- | --- | --- |
| `enrol` | Organizer | Adds a voter key, once each, up to 1,024. |
| `openVoting` | Organizer | Freezes the voter list and starts voting. |
| `cast` | Voter | Before the voting deadline, proves the voter is on the list and stores a sealed ballot under a one-time marker. A second ballot is refused. |
| `count` | Anyone with the opening | From the voting deadline until the counting deadline, checks the opening against the sealed ballot and adds the vote to the tally. |

Both deadlines are fixed at deployment. The proposal id is the SHA-256 of the question, so anyone can check which question a vote is for. The marker and seal are bound to the proposal and the deployment, so they can't be matched across votes.

### Opening codes

A voter who can't come back can give someone they trust an opening code: the ballot's marker, vote and salt as text. After voting closes, the helper submits it to `count`. The contract checks it against the seal, so a helper can't change the vote or open the ballot early. The code doesn't contain the voter's secret and works for that one ballot only.

A voter who comes back needs only their secret. Their device tries the three possible votes and finds the one that matches the seal.

The contract keeps counts only. "Passed" means more yes than no, and that rule is in the page.

## Limits

- **Public:** the voter list, the number of ballots, when each arrived, and every opened ballot's vote under its marker. A unanimous result reveals everyone's vote.
- **Linkable outside the contract:** on a real network, a fee payment, IP address or timing could connect a person to a ballot.
- **Not receipt-free or coercion-resistant:** a voter can prove how they voted, so vote buying and pressure are not prevented.
- **Selective opening:** counts are visible while ballots are being opened. A voter who dislikes the running count can leave theirs sealed.
- **The organizer controls the list.** They could leave someone out or add keys they hold. Voters should check the public list before voting opens.
- **An opening code shows the vote.** Whoever holds it can read the vote at once and can prove it to others, and the helper usually knows whose it is. A helper can also fail to use it. The voter can still open the ballot themselves.
- **Losing the voter secret loses the ballot**, unless someone holds its opening code.

## Evidence

| Claim | Evidence |
| --- | --- |
| Only listed voters, one ballot each | Simulator tests: an outsider with a borrowed or altered list path, and repeat votes, are refused. |
| A cast doesn't show the vote | Simulator test: the public transcripts for yes, no and abstain are identical apart from the seal, and contain no secret, salt or voter key. |
| Votes can't be changed at counting | Simulator tests: a changed vote, wrong salt, unknown marker and repeat count are refused without changing the tally. |
| A helper can open a ballot but not change it | Simulator tests: a code opens its ballot after the deadline and is refused before it. A changed vote, an altered or cut code and a code from another vote are refused. |
| Exact deadlines | Simulator tests on each side of both deadlines. |
| Proving and a live run | Verified on Preview (testnet), 2027-01-01. Five people voted, four votes were opened, one of them by a helper, and the count came out as 2 yes, 1 no and 1 abstain. Contract `87ea43c81473b93a65aec7f81931caa2777d9f987be0daf684769ef564e60b49`, [every step](RUNBOOK-LIVE-PREVIEW.md#latest-run). The page doesn't connect to it. |

Background: [VeilVote feasibility brief](../../research/veil-vote-feasibility.md).

---

Cardano (ADA): `addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v`

Midnight (shielded): `mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q`

Independent builder — not affiliated with the Midnight Foundation or IOG. — @kshot9000
