# NightPass — reusable compliance & access passport

NightPass is the product name for the NightAttest protocol
(`research/brief-2026-11-28-analysis.md` §1–2): a reusable credential
passport on Midnight. An issuer registers an opaque commitment to a
holder's credential; the holder later proves facts about that credential
to any verifier by answering the verifier's fresh challenge — revealing
nothing but the fact that a valid, unrevoked, unexpired credential
answered. The credential secret, the attribute values and the Merkle
path never leave the holder's device and never touch the ledger.

**Slices so far: the Compact contract core + local simulator tests
(CLAUDE-NP-1), and the three-role simulator UI (CLAUDE-NP-2, this
slice).** No wallet, no network, no proof generation — the same honest
labelling as the NightAttest simulator slices. The live Preview
(testnet) run for the underlying protocol is NightAttest's (PR #117,
verified 2026-11-28); a NightPass live run is a later slice.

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
- **Verifier** issues single-use challenges and checks acceptance.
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

## Contract surface (`contract/nightpass.compact`)

- `issue(commitment, expiresAtEpoch)` — issuer only; rejects zero,
  duplicate and already-expired credentials.
- `present(challenge, expiresAtEpoch)` — proves membership of the
  expiry-bound leaf in the current active tree against a fresh,
  single-use verifier challenge; rejects expired credentials.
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
epoch, leaf-binding against self-extended expiry, and revocation.

## Support

Cardano (ADA): addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v

Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

@kshot9000 · Independent builder — not affiliated with the Midnight Foundation or IOG.
