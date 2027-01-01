# NightPass — reusable compliance & access passport

NightPass is the product name for the NightAttest protocol
(`research/brief-2026-11-28-analysis.md` §1–2): a reusable credential
passport on Midnight. An issuer registers an opaque commitment to a
holder's credential; the holder later answers a site's fresh challenge
and shows only that a valid, unrevoked, unexpired credential answered
that site. The credential secret and the Merkle path are private inputs
and never touch the ledger. The credential carries no attributes such as
an age or a name; [Eligibility](../eligibility/) covers those.

**Slices so far: the Compact contract core + local simulator tests
(CLAUDE-NP-1), and the three-role simulator UI (CLAUDE-NP-2, this
slice).** No wallet, no network, no proof generation — the same honest
labelling as the NightAttest simulator slices. The live Preview
(testnet) run for the underlying protocol is NightAttest's (PR #117,
verified 2026-11-28). NightPass completed its own
[run on Preview (testnet)](RUNBOOK-LIVE-PREVIEW.md) on 2026-11-29 with an
earlier contract, and [another](RUNBOOK-LIVE-PREVIEW.md#latest-run) on
2027-01-01 with the contract as it is now, which ties each answer to one
site: `e55c33450ea69def5b6eb0f05ddba266722b74a618040fca046d4d49d48c04b8`.

## Three-role simulator UI (CLAUDE-NP-2)

`index.html` + `src/` run the compiled contract in the browser through
the Compact simulator — the same pattern as NightAttest's role UI, with
the expiry surface added:

- **Issuer** registers a commitment with an **expiry epoch** (bound
  into the Merkle leaf at registration), revokes it, and advances the
  epoch counter.
- **Holder** creates the credential locally (the secret never leaves
  the tab) and presents against the verifier's fresh challenge; the
  presentation carries the expiry the issuer granted.
- **Verifier** plays the site `members.example`: it issues single-use
  challenges and checks for an answer made for that site.
- **The copycat.** In Holder, set "Site you are on" to the fake site and
  present. The copycat's answer is recorded, and the real site still sees
  none.
- The simulated-ledger panel shows commitments issued, active
  credentials, challenges accepted and the **current epoch**; advancing
  the epoch past a credential's expiry makes its next presentation fail
  with "Credential has expired" — exercised end to end in
  `tests/roles.browser.mjs`.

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
npm run compile   # compact compile +0.36.1 contract/nightpass.compact managed/nightpass
npm test          # node --test tests/*.test.mjs
npm run dev       # the three-role simulator UI (vite)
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
