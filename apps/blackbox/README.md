# BlackBox — Threshold Whistleblower Escrow

**Two parts. [A real box](#a-real-box) runs on Midnight's Preview testnet
with a wallet and real proofs, and its reports only open if enough people
wrote one. The older design below is a contract core, a local simulator and
a [simulated page](https://midnight.kshot.tech/blackbox/). That contract completed a [live run on Preview (testnet)](RUNBOOK-LIVE-PREVIEW.md)
on 2026-11-29, and [another](RUNBOOK-LIVE-PREVIEW.md#latest-run) with the same
code on 2027-01-01. The simulated page touches no network, wallet or real
funds.** Design: [`research/blackbox-spec.md`](../../research/blackbox-spec.md)
(Phase 1, CLAUDE-WHISTLE-1). Network: Midnight **Preview testnet**
only (a testnet — labelled as such everywhere).

## A real box

[midnight.kshot.tech/blackbox/real/](https://midnight.kshot.tech/blackbox/real/) runs a box for a group of three to twenty-four people on Midnight's Preview test network. Putting an envelope in needs a Midnight wallet on Preview, and 1AM pays the test fees itself. The reader needs no wallet.

1. The **reader** is somebody the group trusts and who isn't in it, such as a union rep. They make a key in their own browser and send a link.
2. Somebody starts a box with that link, says how many reports it takes (two to five), and sends everybody in the group their own invitation.
3. Everybody takes a seat and puts in **one sealed envelope, with a report in it or empty**. All envelopes are 768 bytes and look alike.
4. If enough people wrote a report, the reader's key opens all the reports at once. If fewer did, it opens nothing, and the reader can't tell whether there is one report in the box or none.

The older contract counts reports in public and leaves it to the investigator's software to wait for enough of them (L2 below). Here the limit is in the mathematics, and there is no public count that says "somebody has spoken".

### How it works

[`contract/real-box.compact`](contract/real-box.compact) has two circuits:

| Circuit | Rows | What it does |
| --- | --- | --- |
| `join` | 310 | Uses up an invitation and puts a hash of the person's new secret in a Merkle tree. |
| `put` | 2,338 | Proves that the sender holds one of the seats without saying which, leaves a stamp so that nobody gets a second envelope in, and stores the envelope. |

[`real/src/envelope.mjs`](real/src/envelope.mjs) does the sealing in the browser, with the browser's own P-256 and AES-256-GCM:

- Reports are locked with the box's public key. The key that opens them is cut into parts with Shamir's secret sharing, one part for each invitation, and a report carries its writer's part.
- An empty envelope carries random numbers in place of a part. Both look the same until there are enough true parts.
- The whole envelope is then sealed for the reader. Each seal uses a new key that nobody keeps, so the writer can't prove afterwards what was in it.
- The reader's browser tries every set of envelopes (42,504 at most, about two seconds). A hash in the contract says when the parts give the right key.

When an envelope has landed, the writer's browser deletes the secret that could show which one it was. When somebody has taken their seat, the browser that invited them deletes their part of the key.

Whoever starts a box also writes its first record. So the page checks that nobody is in the group already without being counted, because hidden seats could put in extra envelopes and open a box that too few people reported to. It turns such a box away. It also makes the whole first record again from the box's own terms and compares every byte, so a box can't start with envelopes in it either.

### What the network sees

| Public | Only with the box's link | Nobody |
| --- | --- | --- |
| How many people are in the group, how many reports it takes and when the box closes | What the box is about and the reader's name | Who put in which envelope |
| How many seats are taken and how many envelopes are in, and when | | Whether there is any report in it, while there are too few |

### What it does not do

- **Whoever starts the box hands out the parts of the key.** Together with the reader they could open a single report. They have to be two different people who wouldn't do that. People in the group who hand their own parts to the reader also lower the number that is needed.
- **It can't tell what's true**, or whether the reports are about the same thing. It counts people who wrote something.
- **Whoever starts the box could hand out parts that don't work.** Then it never opens, and nobody would know why.
- **Your words can give you away** to the reader once the box opens.
- **Only people who take part hide each other.** If two people have a seat when an envelope goes in, it came from one of those two. The page tells people to wait for the others.
- A wallet's fee payment, an IP address or the time could link a person to an envelope.
- The reader's key and everybody's seat are only in their own browsers. Lost storage can't be brought back.
- It is a test on a test network, and it hasn't had an outside audit. **Don't rely on it for something that could hurt you.**

### What was tried

- [A recorded run on Preview](RUNBOOK-LIVE-PREVIEW.md#latest-run-of-a-real-box) on 2027-01-02, with real proofs, two reports, an empty envelope and five things the contract should refuse. Contract `02be9aa7d890cf405b6ccab969d030c4e1b327b7a59c2724e95413e6f36d5935`.
- The page with released wallets on Preview, the same day. 1AM 6.4.37 started a box for three in 19 seconds. A person with Lace 2.5.3 and one with 1AM took their seats at the same moment (29 and 24 seconds) and put an envelope in at the same moment (32 and 50 seconds). The reader tried after one report and got nothing, and after the second report both opened. Contract `d1de9690f1132d13d3182094189de01ceb63136749471db324097a351d502529`.
- `npm test` runs the rules against the ledger's own code, with twenty-four people, copied envelopes and doctored contracts. `npm run test:browser` plays a whole box in five browsers with real proofs, with three people taking a seat in the same second.

## The older design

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
npm run compile   # both contracts, with Compact 0.36.1, language 0.28.0
npm run keys      # the proving files for a real box
npm test          # the rules of both contracts
npm run build     # the page for a real box, in real/dist
npm run test:browser   # a whole box in several browsers (needs CHROMIUM_PATH)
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
