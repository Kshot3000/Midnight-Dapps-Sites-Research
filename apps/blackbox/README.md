# BlackBox — Threshold Whistleblower Escrow

**Status: contract core, local simulator and a simulated page. The
contract completed a [live run on Preview (testnet)](RUNBOOK-LIVE-PREVIEW.md)
on 2026-11-29, and [another](RUNBOOK-LIVE-PREVIEW.md#latest-run) with the same
code on 2027-01-01. The page and simulator touch no network, wallet or real
funds.** Design: [`research/blackbox-spec.md`](../../research/blackbox-spec.md)
(Phase 1, CLAUDE-WHISTLE-1). Network: Midnight **Preview testnet**
only (a testnet — labelled as such everywhere).

BlackBox lets verified insiders of an organization report misconduct
without exposing themselves. A report's evidence bundle is encrypted
off-chain (Phase 4); on-chain, the contract records only a deterministic
incident tag, a per-incident nullifier, a content pointer, and a counter.
Only when `T` **independent** insiders corroborate the same incident —
the same `incidentTag`, each with a distinct nullifier — does the
incident flip to `unlocked`, and only then does the Investigator Portal
(Phase 4) release the decryption path.

## What Phase 2 ships

- `contract/threshold-escrow.compact` — the contract from spec §6:
  `registerOrg` (registry-admin gated by knowledge of the admin secret
  against the constructor commitment; `ownPublicKey()` is never used for
  authentication) and `submitReport` (Merkle membership proof against
  the org's registered insider root, per-incident nullifier, threshold
  **copied from the org record at incident creation — `submitReport` has
  no threshold parameter, so a first reporter choosing T = 1 is
  impossible by construction**).
- `src/credentials.mjs` — the Identity Credential Adapter, MVP mode:
  each insider makes their own secret and sends the org administrator only
  its leaf, `persistentHash(secret, orgId)`. The administrator builds the
  depth-10 Merkle tree over the leaves with the runtime's own
  `StateBoundedMerkleTree` and registers only the root. Two encoding notes, both verified by the tests below: the
  ledger stores the root as its `persistentHash` (Bytes<32>, per spec
  §6) because a computed path root is a `MerkleTreeDigest`, which
  Compact 0.28 cannot compare against Bytes<32> directly; and pointers /
  capsule hashes are stored as tag-bound hashes in flat ledger sets so
  each entry is tied to exactly one incident.
- `src/simulator.mjs` — an in-memory driver over the compiled contract
  (simulated ledger only: no proof server, no wallet, no network).
- `tests/blackbox.test.mjs` — the spec §6 acceptance list, one test per
  item: valid first report (count 1, locked); second distinct insider
  corroborates; duplicate nullifier rejected; same insider, different
  incident allowed; non-member rejected; unlock flips exactly at `T`;
  no capsule-release path exists below threshold (there is no release
  circuit at all in this phase); reporter-supplied threshold impossible
  by construction.

## Enrolling insiders without being able to unmask them

A report publishes a nullifier made from the reporter's secret and the
incident tag, and the tag can be guessed. Anyone holding a list of
insiders' secrets can therefore work out who reported. Earlier versions
had the administrator create the secrets, which gave exactly that list to
the organization being reported. Now no one but the insider has one:

```js
// Each insider, on their own device. Keep `secret`; send only `leaf`.
const { secret, leaf } = createInsiderCredential(orgId);

// The administrator collects one leaf per person, registers the root and
// gives every insider the whole list.
const { root } = buildOrgTree(leaves);

// Each insider, on their own device. Checks the list against the chain.
const path = pathFromRoster(leaves, leaf, organization.insiderRoot);
```

Get the whole list when you enrol, not when you report: asking for it later
tells the administrator who is about to report. The contract did not
change, so this works with the version that ran on Preview (testnet). That
run was a demo in which one program held every secret.

## `emit` spike (spec §2, correction 1 — reported pass or fail)

**FAIL at the compile leg.** A minimal probe contract using the
documented `emit ThresholdReached { … }` syntax fails to parse under
the pinned toolchain (compactc 0.36.1, language 0.28.0): `parse error:
found "ThresholdReached" looking for "("`. Events therefore stay
unverified on this stack, and the Phase 4 portal/monitor design —
polling contract state through the Indexer, the path proven live by the
NightAttest Preview run — stands unchanged.

## Honest limitations (from the spec, §8 — these ship, not just the spec)

- **L1** — incident existence and counts are public, and structured
  tags (org / category / target) are guessable by design.
- **L2** — with a single investigator key, threshold enforcement is
  portal **policy, not cryptography**: a key-holder who obtains a
  capsule early can open it. The Shamir committee variant is the
  production path (open decision, Kyle's).
- **L3** — corroboration means **distinct secrets, not proven distinct
  people**. An org that accepts five leaves from one person defeats it;
  taking one leaf per person is the org's job.
- **L4** — metadata scrubbing (Phase 4) is best-effort; a reporter who
  uploads a self-identifying document defeats it.
- **L5** — events, ECDSA credentials, and Cascade storage are
  unverified until their spikes pass (the `emit` spike above failed).
- **L6** — a reporter is hidden only among the enrolled insiders. The
  administrator knows whose leaf is whose, so a small group, or a list
  padded with the administrator's own leaves, narrows it down. An
  organization registered separately for one person identifies that person.
  Compare the list and the org id with colleagues before relying on them.
  Timing, writing style and network traces are not covered either.

## Run it

```sh
npm install
npm run compile   # compact compile +0.36.1, language 0.28.0
npm test          # simulator acceptance tests
```

Stack pins (verified matrix): Compact toolchain 0.36.1 / language
0.28.0 / runtime 0.21.0 · Midnight.js 5.0.1 · Wallet SDK 2.0.1 · DApp
Connector 4.1.0 · proof server 9.0.2 · indexer 4.4.101 · Ledger 9.

---

Tip the dev — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000) · thanks to the Midnight team — [@midnightntwrk](https://github.com/midnightntwrk) — for the stack this work stands on.

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
