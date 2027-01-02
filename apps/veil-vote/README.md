# VeilVote

A secret vote for a small group. This folder holds two contracts and one page:

- **[A real vote](#a-real-vote)** on Midnight's Preview **testnet**: three to sixteen people vote from their own browsers, no ballot is ever opened, and only the total comes out.
- **[The practice vote](#the-practice-contract)**, a simulator in your browser, where you ask four made-up friends a question, open the ballots after voting closes and try to rig it.

Live: [midnight.kshot.tech/ideas/veilvote/simulator/](https://midnight.kshot.tech/ideas/veilvote/simulator/#real)

Nobody outside this project has audited either contract. For a vote counted in ADA, see [VeilVote for Cardano](../veil-vote-cardano/).

## A real vote

1. Somebody types a question, two to four answers, how many people may vote and when voting ends. That deploys a contract that nobody can change, and takes the first seat.
2. The others open the vote's link, type their name and take a seat. When the last seat is taken, voting starts.
3. Everybody picks an answer and sends it, in any order, also at the same moment.
4. When the last vote is in, everyone with the link sees the total. They need no wallet for that.

The proof is made in the browser, in a few seconds. The wallet adds the fee and sends the transaction. What you voted isn't saved anywhere, not even in your browser.

### How it works

[`contract/group-vote.compact`](contract/group-vote.compact) has three circuits:

| Circuit | Rows | What it does |
| --- | --- | --- |
| `join` | 721 | Takes the next free seat with a new public key. |
| `vote` | 1,485 | Puts in one of the answers under a lock that only this seat can make, once per seat, before the deadline. |
| `release` | 2,966 | Only when somebody missed the deadline: takes the missing people's keys out of this seat's lock. |

Each lock is made from your secret and everybody else's public keys, added for the seats below yours and taken away for the seats above it. One locked vote says nothing. Add up all of them and the locks cancel out, which leaves the totals. This is the "open vote network" of Hao, Ryan and Zieliński (2010). [Underpaid](../underpaid/) uses the same idea for pay. Nobody holds a key that opens one ballot, so nobody has to be trusted with one.

If somebody doesn't vote in time, the locks can't cancel out. Then everyone who did vote presses one more button, and the total of their votes comes out. With fewer than three votes the contract refuses, because a total that small would give them away.

The question, the answers and the names are in the contract under a lock that the vote's link opens (AES-GCM). Before the page lets you join or vote, it checks that the contract has this page's rules, that nobody can change them, that the seats' keys add up, and that a new vote has no votes in it already. Somebody who only comes to see the result can't tell that from a finished vote, so the page also makes the vote's first record again and compares every byte. A vote that started with ballots in it is turned away.

### What the network sees

| Public | Only with the vote's link | Nobody |
| --- | --- | --- |
| How many seats and answers there are, and when voting ends | The question, the answers and the names | What anybody voted |
| Which seats have voted, and when | Whose seats those are | How it's going, before everyone has voted |
| The totals, as plain numbers, once everyone has voted | Which answer each total is for | |

### What it does not do

- **A total can give you away.** If everyone says the same, it's no secret. If everybody else compares notes, what's left is your vote.
- **Whoever votes last can know first.** With a program of their own they could work out the others' total before they choose.
- **It doesn't check who somebody is.** One person can take two seats. The page shows all the names, and says so when two are the same, so look before you vote.
- **You can prove how you voted**, with a program of your own and your seat's secret. So it doesn't stop vote buying or pressure.
- **Somebody can spoil it.** If one of the people who voted never comes back to count without a missing person, there is no result, and you have to ask again.
- **Your seat is only in your browser.** If you clear its storage before you vote, you can't vote from that seat.
- A wallet's fee payment, an IP address or the time could link a person to a seat. They can't link anybody to an answer.

### What was tried

- [A recorded run on Preview](RUNBOOK-LIVE-PREVIEW.md#latest-run-of-a-real-vote) on 2027-01-01: two votes with four people each, one where everybody voted and one where somebody didn't. Contracts `ee7a3b7a35accd2f3c89a1c793e4cb8847b0ec15c2890dbdad4575a1dfdca25c` and `e96490f7375d7bfa6a98aeea0fdd132cf5fdbb3530e0becdf5f242168863b4f1`.
- The page with released wallets on Preview, the same day: 1AM 6.4.37 opened a vote for three. Then Lace 2.5.3 and a second person with 1AM took a seat at the same moment, so Lace's page had to make its proof again, and its owner approved twice. All three voted at the same moment. The votes took 26 and 37 seconds. The third took 92, because 1AM was still finishing the one before. Contract `be15a476e7193244a17e895bdb506331342e50465681be0d38d8ad52492d02a1`.
- `npm test` runs the rules against the ledger's own code, with sixteen people, missed deadlines and doctored contracts. `npm run test:browser` plays whole votes in several browsers with real proofs. In one of them two people take a seat in the same second, and two vote in the same second.

## The practice contract

The first part of the page is a yes / no / abstain vote for a fixed list of voters. A voter proves they are on the list without saying which name is theirs, and the ballot goes on the ledger sealed. After voting closes, each voter opens their own ballot, or has a helper open it, and the contract adds it to a public count.

It is a simulation: the page runs the compiled contract against a simulated ledger, with no proofs, wallet or network. You ask four made-up friends a question, everyone drops a sealed pebble in an urn, and you can open one friend's ballot with their opening code. Six tricks show what the contract refuses. The contract itself completed a [run on Preview (testnet)](RUNBOOK-LIVE-PREVIEW.md#latest-run) on 2027-01-01, with real proofs and a made-up vote.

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
npm run keys
npm test
npm run dev
```

Open the localhost URL Vite prints. `npm run keys` makes the proving files for a real vote. It uses Midnight's public parameters, which the Compact compiler downloads the first time it makes keys.

For the browser tests, run `npm run build`, install Chromium with `npx --no-install playwright install --only-shell chromium`, then run `npm run test:browser`. Set `CHROMIUM_PATH` to use an installed Chromium and `VEIL_VOTE_SCREENSHOTS` to save screenshots.

The contract uses language **0.28.0** and runtime **0.21.0**, the repository's pins. The official example has since moved to language 0.29.

## Circuits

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
| Proving and a live run | Verified on Preview (testnet), 2027-01-01. Five people voted, four votes were opened, one of them by a helper, and the count came out as 2 yes, 1 no and 1 abstain. Contract `87ea43c81473b93a65aec7f81931caa2777d9f987be0daf684769ef564e60b49`, [every step](RUNBOOK-LIVE-PREVIEW.md#latest-run). The practice part of the page doesn't connect to it. |

Background: [VeilVote feasibility brief](../../research/veil-vote-feasibility.md).

---

Cardano (ADA): `addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v`

Midnight (shielded): `mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q`

Independent builder — not affiliated with the Midnight Foundation or IOG. — @kshot9000
