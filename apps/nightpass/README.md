# NightPass — reusable compliance & access passport

NightPass is the product name for the NightAttest protocol
(`research/brief-2026-11-28-analysis.md` §1–2): a reusable credential
passport on Midnight. An issuer registers an opaque commitment to a
holder's credential; the holder later answers a site's fresh challenge
and shows only that a valid, unrevoked, unexpired credential answered
that site. The credential secret and the Merkle path are private inputs
and never touch the ledger. The credential carries no attributes such as
an age or a name; [Eligibility](../eligibility/) covers those.

The page does two things. You can [run a real guest list](#a-real-guest-list)
on Midnight's Preview test network, with a wallet and real proofs. You can
also practise with [two doors](#the-practice-page-claude-np-2), one of them
fake, which needs no wallet and makes no proofs.

**The passport itself, in slices: the Compact contract core + local simulator
tests (CLAUDE-NP-1), and the practice page (CLAUDE-NP-2).** The live Preview
(testnet) run for the underlying protocol is NightAttest's (PR #117,
verified 2026-11-28). NightPass completed its own
[run on Preview (testnet)](RUNBOOK-LIVE-PREVIEW.md) on 2026-11-29 with an
earlier contract, and [another](RUNBOOK-LIVE-PREVIEW.md#latest-run) on
2027-01-01 with the contract as it is now, which ties each answer to one
site: `e55c33450ea69def5b6eb0f05ddba266722b74a618040fca046d4d49d48c04b8`.

## A real guest list

[midnight.kshot.tech/ideas/nightpass/simulator/#real](https://midnight.kshot.tech/ideas/nightpass/simulator/#real) runs a guest list for two to twenty-four people on Midnight's Preview test network. It needs a Midnight wallet on Preview. 1AM pays the test fees itself.

1. The host names the party and its guests, and sends each guest their own invitation link.
2. A guest swaps the invitation for a pass. The pass is a secret that only the guest's browser knows.
3. At the party the host opens the door on a screen. It shows a new six-character code for every guest.
4. The guest types the code. Their browser proves "I hold one of these passes, and it hasn't been in yet", and the door opens.

The host knows whom they invited and sees who picked up a pass. Who of them is coming in right now stays secret, from the host as well.

### How it works

[`contract/guest-list.compact`](contract/guest-list.compact) is a contract of its own, one for each list. It has two circuits:

| Circuit | Rows | What it does |
| --- | --- | --- |
| `take` | 310 | Uses up an invitation and puts a hash of the guest's new secret in a Merkle tree. |
| `enter` | 609 | Proves that a pass is in the tree without saying which, and leaves a stamp, so it can't come in twice. It answers one code from the door. |

The browser makes the proofs. The two proving files are 0.4 and 0.9 MB. Before the page lets anybody use a list, it checks that the contract has this page's rules and that nobody can change them. No host can start a list with a pass already on it that nobody sees: a page that finds one turns the list away. Whoever deploys a contract can write anything into its first record. So the page makes that record again from the list's own terms, and turns away a list that started with guests already in it.

If two guests pick up a pass in the same second, the page makes a new proof for the one that came second.

### What the network sees

| Public | Only with the list's link | Nobody |
| --- | --- | --- |
| How many guests there are, and when the list closes | What the list is for | Which pass came in |
| How many have a pass, and how many came in | | The guests' names, which stay in the host's browser |
| When each of those things happened | | |

### What it does not do

- **It can't hide you in an empty room.** If only one pass has been picked up, or only one is still outside, the door knows whose it is. The page tells the guest when there's nobody to hide among.
- **The host has all the invitations.** They could use one themselves, and the guest would notice, because their invitation wouldn't work any more. They could also invite people who don't exist, so the crowd you hide in looks bigger than it is.
- **It can't hide your face.** Somebody at the door who knows you still knows you. What it leaves out is the name, the ticket number and a record of who came.
- **A pass doesn't know your face.** You can hand it to a friend, and it lets in whoever brings it, once.
- **Your pass is only in your browser.** If you clear its storage, nobody can bring the pass back.
- A wallet's fee payment, an IP address or the time could link a person to a pass. Use a different wallet at the door than the one you picked the pass up with if that matters.
- It hasn't had an outside audit.

### What was tried

- [A recorded run on Preview](RUNBOOK-LIVE-PREVIEW.md#latest-run-of-a-real-guest-list) on 2027-01-02, with real proofs and every refusal the contract has, including one after closing time. Contract `81f34d28c144655a05fe98b47a4d8b8e205f19fce87842bab3a468f61e329666`.
- The page with released wallets on Preview, the evening before. 1AM 6.4.37 made a list for three in 22 seconds. Then a guest with Lace 2.5.3 and a guest with 1AM picked up their passes at the same moment (24 and 29 seconds), and came in through the door one after the other (27 and 28 seconds). Contract `55543877072c66c1000186b7f825f340111467f86803a52deda332f48a529278`.
- `npm test` runs the rules against the ledger's own code. `npm run test:browser` plays a whole party in several browsers with real proofs, with two guests picking up a pass in the same second.

## The practice page (CLAUDE-NP-2)

`index.html` + `src/` run the compiled contract in the browser through
the Compact simulator. The page is two club doors at night:

- **Your pass.** "Get a pass" creates the credential in the tab and
  registers its commitment with an **expiry epoch**, bound into the Merkle
  leaf. "Next night" advances the epoch counter and "Cancel the pass"
  revokes it. The page plays the issuer for you.
- **The real door**, `members.example`, asks a new single-use question
  each time and opens once the contract holds an answer made for that site.
- **The copycat.** `members-login.example` passes the real door's question
  on to you. Your answer is recorded, and the real door still sees none.
- **Try to sneak in** has five cheats, each on a fresh copy of the
  contract: issuing your own pass, using an answer twice, changing the
  date, keeping the path of a cancelled pass, and coming after the last
  night ("Credential has expired"). `tests/roles.browser.mjs` runs them all.

Simulated only: the simulator evaluates the circuits without generating
proof bytes, and nothing leaves the tab.

## What this slice adds over NightAttest

**Credential expiry.** NightAttest credentials never expire. NightPass
credentials are issued with an `expiresAtEpoch`:

- the expiry is bound into the Merkle leaf
  (`credentialLeaf = hash(domain, commitment, hash(expiresAtEpoch))`), so
  a holder cannot present with a later date than the issuer granted —
  the leaf would not match the active tree;
- `present` rejects once the contract's epoch counter passes the
  credential's expiry ("Credential has expired");
- the epoch is a contract `Counter` advanced only by the issuer
  (`advanceEpoch`). That is an honest, simulator-verifiable stand-in for
  a block-height clock: a production deployment maps one epoch advance
  to an agreed wall-clock period off-chain. Nothing here claims the
  chain's real block height is consulted.

## Each answer counts for one site

A fake site can ask the real one for a login challenge, show it to a
visitor as its own, and use the visitor's answer to log in as them. In the
earlier contract an answer recorded only the challenge, so this worked.
Now `present` also takes the site's id and records a hash of the site and
the challenge together. The real site looks for its own hash and does not
find one made for the copycat, and its challenge is not used up.

[`src/verifier-request.mjs`](src/verifier-request.mjs) is the site's half:

```js
const request = await createRequest("https://members.example"); // keep this; send only the challenge
// ...the holder's app answers with
//    present(challenge, expiresAtEpoch, await verifierIdFor(addressTheHolderIsOn))
isAnswered(ledger(contractState), request);
```

What this does and does not cover:

- The holder's app must take the site from the address it is really
  connected to, never from the page's own words. No wallet or browser does
  this for NightPass yet; the contract cannot check it.
- The ledger no longer shows the challenge or which site asked. Someone
  who knows both can still recognise the hash.
- A holder can still choose to answer for someone else, or share the
  secret.

## Contract surface (`contract/nightpass.compact`)

- `issue(commitment, expiresAtEpoch)` — issuer only; rejects zero,
  duplicate and already-expired credentials.
- `present(challenge, expiresAtEpoch, verifierId)` — proves membership of
  the expiry-bound leaf in the current active tree against a fresh,
  single-use challenge from one site; rejects expired credentials and
  records `requestKey(verifierId, challenge)`.
- `revoke(commitment)` — issuer only; removes the leaf from the active
  tree so saved paths stop verifying.
- `advanceEpoch()` — issuer only; moves the expiry clock forward.

Pinned stack: Compact compiler **0.36.1**, language **0.28.0**,
`@midnight-ntwrk/compact-runtime` 0.21.0 (the repo's stack pins:
Midnight.js 5.0.1 / Wallet SDK 2.0.1 / DApp Connector 4.1.0 / proof
server 9.0.2 / indexer 4.4.101 / Ledger 9 — those apply to the live and
UI slices, not to this local simulator slice).

## Run it

```sh
npm install
npm run compile   # both contracts, with Compact 0.36.1
npm run keys      # the proving files for the real guest list
npm test          # node --test tests/*.test.mjs
npm run dev       # the practice page (vite)
npm run build     # production build of the UI
npm run test:browser   # playwright role-flow tests (needs CHROMIUM_PATH)
```

The tests cover issuer authorization (issue / revoke / epoch advance),
zero/duplicate/past-expiry issuance rejection, fresh-challenge
single-use presentation, expiry enforcement at and past the expiry
epoch, leaf-binding against self-extended expiry, revocation, the copycat
site, and that neither the site nor the challenge is published.

## Support

Cardano (ADA): addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v

Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

@kshot9000 · Independent builder — not affiliated with the Midnight Foundation or IOG.
