# HERMES-8 — NightPass credential-model brief

**Checked:** 2026-11-29 (America/Chicago)
**Networks:** no new chain interaction in this brief. The protocol's one verified live run is **NightAttest's** on Preview (testnet), 2026-11-28 (PR #117); NightPass itself is at the merged-simulator stage.
**Task:** the HERMES-8 feed packet — the credential model the NightPass build follows.

## What NightPass is, and where it stands

NightPass is the product name for the NightAttest protocol
([`brief-2026-11-28-analysis.md`](brief-2026-11-28-analysis.md) §1–2): a
reusable compliance and access passport on Midnight. An issuer registers an
opaque commitment to a holder's credential; the holder later proves, to any
verifier, that a valid, unrevoked, unexpired credential exists — by answering
the verifier's fresh challenge. The credential secret, the attribute values
and the Merkle path never leave the holder's device and never touch the
ledger.

State on `main` (this brief's base):

| Piece | Status |
| --- | --- |
| NightAttest contract + three-role simulator UI | merged; **live Preview (testnet) run verified 2026-11-28** (PR #117; tx ids and timings in [`apps/nightattest/live-run-results-2026-11-28.json`](../apps/nightattest/live-run-results-2026-11-28.json)) |
| NightPass contract core — adds credential expiry (`epoch` counter, expiry bound into the Merkle leaf) | merged (CLAUDE-NP-1, PR #129, 2026-11-29, `1ddc3ad`): [`apps/nightpass/contract/nightpass.compact`](../apps/nightpass/contract/nightpass.compact) |
| NightPass three-role simulator UI | merged (CLAUDE-NP-2): [`apps/nightpass/src/`](../apps/nightpass/src/) — simulated only, no proof bytes, nothing leaves the tab |
| NightPass live run | **not done** — a later slice. Nothing in this brief claims one. |

## Roles and flows

Line numbers are [`nightpass.compact`](../apps/nightpass/contract/nightpass.compact) on `main`.

| Role | What it holds | What it does |
| --- | --- | --- |
| **Issuer** | the issuer secret; its digest `issuerKey(secret)` is sealed on the ledger at deploy (`:31-35`) | `issue(commitment, expiresAtEpoch)` (`:56-68`) — the commitment and expiry are disclosed; `revoke(commitment)` (`:70-78`); `advanceEpoch()` (`:80-83`). Every issuer action is gated by `requireIssuer` (`:52-54`): the witness must satisfy `issuerKey(issuerSecret()) == issuerDigest`. |
| **Holder** | the credential secret (generated locally, never transmitted) | Derives `credentialCommitment(secret)` (`:41-43`) and hands it to the issuer at issuance. Later, `present(challenge, expiresAtEpoch)` (`:85-98`) with two witnesses: `holderSecret()` and `holderPath(leaf)` (`:27-29`). |
| **Verifier** | a 32-byte challenge it generates per session | Calls nothing on the contract itself — it submits the challenge, the holder answers, and the verifier then checks the accepted-challenge set and the current ledger state (the contract-side acceptance is inside `present`, `:88`, `:97`). |

The witness surface is exactly three functions (`:27-29`) plus the pure
circuit helpers (`issuerKey` `:37-39`, `credentialCommitment` `:41-43`,
`credentialLeaf` `:47-50`). No `ownPublicKey` anywhere — authorization is
secret-witness, not key-pair (HERMES-2 pattern B8, the anti-pattern this
deliberately avoids).

## The credential lifecycle

| Step | What the contract checks | What becomes public | What stays private | Verified how |
| --- | --- | --- | --- | --- |
| **Issuance** (`issue`, `:56-68`) | issuer-gated; commitment nonzero and unissued (`:59-60`); `expiry > epoch` (`:62`); capacity `slot < 1024` (`:64`); leaf `credentialLeaf(commitment, expiry)` inserted at `slot` (`:65`) | the commitment bytes, the expiry epoch, the slot, counter increment | the holder secret; that any particular holder exists | node test 3 (zero/duplicate/expired rejected) — **re-ran, this session**; NightAttest's issue ran live on Preview 2026-11-28 (28.9 s tx) |
| **Presentation** (`present`, `:85-98`) | challenge nonzero and unused (`:86-88`); `epoch <= expiresAtEpoch` (`:89`); the path's leaf equals the leaf derived from `credentialCommitment(holderSecret())` and the stated expiry (`:91-94`); the path's root equals the **current** `activeCredentials` root (`:96`) | the challenge, the expiry (circuit argument), the tree root, two booleans | the holder secret, the Merkle path, the commitment itself | node tests 4–6 — **re-ran, this session**; NightAttest's present ran live on Preview 2026-11-28 (30.6 s tx, verify 186 ms) |
| **Revocation** (`revoke`, `:70-78`) | issuer-gated; credential exists and is active (`:72-75`); the slot is cleared in the tree (`insertIndexDefault`, `:76`) while the registry row is kept so the slot and commitment cannot be re-issued (`:77`) | the commitment, the status flip | which holder the slot belonged to — the registry keeps no identity, only the commitment | node test 7 — **re-ran, this session** |
| **Expiry** (`advanceEpoch` `:80-83` + the check at `:89`) | the epoch is an issuer-advanced counter; `present` fails once `epoch > expiresAtEpoch` | the epoch counter value | — | node tests 5–6 — **re-ran, this session** |

The expiry design is the honest one: the `epoch` is a contract counter
advanced only by the issuer, and the contract's own comment says it is
"a simulator-verifiable stand-in for a block-height clock"
(`nightpass.compact:10-12`). A production deployment maps one epoch advance
to an agreed wall-clock period **off-chain**; the contract does not read
wall-clock time.

## What Compact 0.28 / Midnight.js 5.0.1 express today — and what they don't

| Capability | Expressed today? | The honest limit |
| --- | --- | --- |
| Membership + revocation + expiry in one presentation | **Yes — demonstrated live** (NightAttest core, Preview 2026-11-28) and merged in NightPass with expiry. The Merkle-root check against the *current* tree is the whole mechanism: an old pre-revocation or pre-expiry path cannot pass at a newer root (`:95-96`). | — |
| Replay protection | **Yes** — single-use challenges via the `acceptedChallenges` set (`:88`, `:97`). | The set is **unbounded**: no cleanup of spent nonces; it grows with every presentation and costs ledger space forever. A production design needs nonce sweeping or a nonce tree — not present. |
| Attribute proofs (over-18, jurisdiction, accreditation as booleans over the credential) | **No — not in the merged core.** `present` proves "a valid credential exists", not any fact about it. | The mechanism is plain Compact — witnesses + relational asserts (`>=` and friends are in the language reference) — and the official `zk-loan` example already attests a private profile and applies tier rules in-circuit (`zk-loan.compact:190, :192-207`, opened). But `credentialCommitment` hashes only the holder secret (`:41-43`), so binding attributes is a **change to the leaf/commitment** (same finding as [`eclipse-feasibility.md`](eclipse-feasibility.md), marked invented, HERMES-2 gap 5). Nobody has gated an attribute variant of NightPass; this brief does not pretend one exists. |
| Expiry by wall-clock | **No** — issuer-advanced counter only (above). | The standard library does expose `blockTimeLt` / `blockTimeGte` (exports page, opened), so a block-time expiry is expressible — but it changes who sets the clock (issuer vs chain), which is a design decision, not a free substitution. |
| Scale | **1,024 credentials** per contract (`MerkleTree<10>`, `:24`; `:64`). | Depth and capacity are fixed at deploy. Bigger populations need a different tree depth — a redeploy, not a migration. |
| Renewal / rotation | **Issuer-side only.** Re-issuing is the only path; a holder cannot rotate their own credential. | Fine for a passport model (the issuer is the authority), a gap for self-sovereign use. |
| Cross-contract portability | **No.** The commitment domain is `"nightpass:credential"` (`:42`) — a secret committed under this domain is meaningless to another contract. | Portable credential is HERMES-2 gap 1 (GAP-1, invented — no official example). Each consumer contract (Eclipse, VeilVote) runs its own issuer + its own `present`-style gate. |
| Unlinkability across verifiers | **Partial.** A presentation reveals (challenge, expiry, current root, three booleans) — not the commitment — so a third party cannot tie the presentation to a specific commitment from the transaction alone. | Two presentations with the same expiry at the same root are linkable to each other, and **the issuer can always tell which of its own credentials was presented** (it knows every commitment and expiry and can recompute the leaf against the root). No anonymous-credential property exists today; no example establishes one. |
| Midnight.js 5.0.1 side | **Demonstrated live** against the NightAttest core: deploy (34.0 s), issue (28.9 s), present (30.6 s), state-verify (186 ms) — [`live-run-results-2026-11-28.json`](../apps/nightattest/live-run-results-2026-11-28.json), runbook in [`apps/nightattest/RUNBOOK-LIVE-PREVIEW.md`](../apps/nightattest/RUNBOOK-LIVE-PREVIEW.md). | Those timings are **NightAttest's circuits on Preview (testnet)** — a different circuit set from NightPass (extra expiry argument, leaf re-hash). They are evidence the flow works through Midnight.js 5.0.1 + proof server 9.0.2, not a measurement of the NightPass circuits. The SDK does not decide what a holder discloses — that is app code; and the proof-server input carries the witnesses (secret + path), so the prover stays under the holder's control. |

## Selective disclosure, as it actually works on Midnight today

- **Holder-mediated, always.** The holder initiates every presentation and
  chooses the verifier. A verifier cannot request a credential on its own;
  the contract has no pull path.
- **What a successful presentation reveals:** the verifier's challenge
  (`disclose` at `:86`), the expiry the issuer granted (circuit argument,
  `:85`), the current tree root (`:96`), and two booleans — the
  expiry comparison (`:89`) and the path-match (`:94`). Nothing else. Not
  the commitment, not the secret, not the path.
- **There are no passive viewing keys.** Not the issuer, not a verifier, not
  a regulator, not the contract — nobody can look a holder up, enumerate
  holders, or watch for presentations without a fresh challenge and a
  presentation transaction. The issuer's knowledge is bounded to what above:
  it can identify which of its own credentials answered, and nothing more.
- **The one real exposure is the prover.** The proof server receives the
  witnesses (secret + path) in order to prove them. The NightAttest README's
  rule stands: treat proof-server input as sensitive and keep the proving
  service under the holder's control.
- This line is the same one the analysis brief and the Grok feasibility
  briefs all carry, and it is the claim to keep honest in every later copy:
  *proof of a credential, not proof of a person.*

## How NightPass feeds Eclipse and VeilVote

**Eclipse (private credit).** The credit attester **is** a NightPass issuer
([`eclipse-feasibility.md`](eclipse-feasibility.md), "Who can honestly play
credit attester"): a bureau, bank or payroll provider holds the issuer secret
sealed at deploy; the borrower is the holder and cannot self-attest. At
origination the lender contract consumes a presentation of "a valid,
unexpired credential from this issuer meets the thresholds" — the threshold
check over committed values is the GROK-25 composition (**invented**,
gap 5), and the official `zk-loan` example is the opened precedent for
attested-witness + tier rules. What stays private is exactly what the
passport already keeps private: the score, the income, which credential,
the path. What Eclipse must still invent (its own brief's job, not this
one's): repayment, default, and the pre-committed disclosure leg.

**VeilVote (private governance).** Today's VeilVote eligibility is a public
roster: enrolled voter keys in a public set, with the name-to-key roster
published before voting opens ([`veil-vote-feasibility.md`](veil-vote-feasibility.md) §1,
opened — "the roster is still public"). The NightPass feed replaces the
roster with a credential: the eligibility issuer (the organisation running
the vote) issues "eligible for instance X" credentials, and `cast` consumes
a `present`-style check against the vote contract's own fresh challenge —
eligibility private, choice private, tally public. Same honest boundary:
each vote instance is its own issuer/contract; there is no merged example of
one credential being consumed by two contracts (gap 1), so instance-scoped
issuance is the only honest design until that pattern lands.

**NightWard (consent + eligibility)** is the third consumer named in the
analysis brief — same mechanics, consent scope bound into the leaf the way
`eclipse-feasibility` and `nightward-feasibility` already sketch.

## What I ran this session

- Compile gate, re-ran: `compact compile +0.36.1 contract/nightpass.compact
  managed/nightpass` on a copy of `apps/nightpass` — **exit 0, "Compiling 4
  circuits"** (Compact CLI 0.5.3, toolchain 0.36.1, WSL; node v20.20.2 there,
  while the app's `engines` field asks for ≥24 — the repo's CI runs the
  pinned node, so this is my simulator gate, not a CI re-run).
- Simulator contract tests, re-ran: `npm test` in `apps/nightpass` —
  **7/7 pass**: (1) deployment pins a nonzero issuer digest with a separate
  hash domain; (2) only the issuer can issue, revoke or advance the epoch;
  (3) issuance rejects zero, duplicates and already-expired credentials;
  (4) an active holder can answer fresh challenges and each challenge can be
  accepted once; (5) expiry is enforced: presentation fails once the epoch
  passes the credential's expiry; (6) a holder cannot extend their own
  expiry: a later date does not match the issued leaf; (7) revocation
  invalidates the credential and double revocation is rejected.
- Read, not re-run: the NightAttest live-run JSON and runbook (PR #117
  evidence), `eclipse-feasibility.md`, `veil-vote-feasibility.md`,
  `brief-2026-11-28-analysis.md`, the Compact stdlib exports page.

## What was NOT verified

- **No live NightPass run.** The live evidence is NightAttest's; the
  NightPass circuits (expiry argument, leaf re-hash) have not been proven on
  Preview (testnet) or anywhere else.
- **Browser role-UI tests not run this session** (`tests/roles.browser.mjs`
  needs a Playwright browser); the node tests above cover the contract
  logic the UI drives.
- **No attribute-variant gate.** The "Compact can express attributes" row
  rests on the language reference + the opened `zk-loan` example, not on a
  gated NightPass fork.
- **No legal checks.** Who may lawfully issue compliance credentials in a
  given jurisdiction is the owner's lane, not this brief's.
- **No proof-server measurement of the NightPass circuits** — the 9.0.2
  timings cited are NightAttest's, labelled as such above.

## Sources

| Source | Level | Notes |
| --- | --- | --- |
| [`apps/nightpass/contract/nightpass.compact`](../apps/nightpass/contract/nightpass.compact) (CLAUDE-NP-1, PR #129, merged 2026-11-29 `1ddc3ad`) | **Opened + re-ran** (compile gate + 7/7 simulator tests this session) | All `:line` anchors above. |
| [`apps/nightattest/`](../apps/nightattest/) contract + README + runbook + `live-run-results-2026-11-28.json` | **Opened** (PR #117, verified 2026-11-28, cited not re-run) | The live Preview (testnet) evidence; tx ids and timings. |
| [`brief-2026-11-28-analysis.md`](brief-2026-11-28-analysis.md) (CLAUDE-BRIEF-1) | **Opened** (on `main`) | NightPass ranking, the "input layer for Eclipse/VeilVote/NightWard" claim, the holder-mediated disclosure line. |
| [`eclipse-feasibility.md`](eclipse-feasibility.md) (GROK-28) | **Opened** (on `main`) | Attester table, threshold composition (invented, gap 5), zk-loan anchors. |
| [`veil-vote-feasibility.md`](veil-vote-feasibility.md) (GROK-21) | **Opened** (on `main`) | §1 public roster; eligibility mechanics. |
| [`nightward-feasibility.md`](nightward-feasibility.md) (GROK-30) | **Opened** (on `main`) | Consent scope bound into the leaf. |
| `examples/zk-loan/contract/zk-loan.compact` @ `953f864` (midnight-examples) | **Opened** (via GROK-28's fetch, cited) | Attested witness + in-circuit tier rules as the attribute precedent. |
| [Compact stdlib exports](https://docs.midnight.network/compact/standard-library/exports.md) and [language reference](https://docs.midnight.network/compact/reference/compact-reference) | **Opened** (2026-11-29) | `blockTimeLt`/`blockTimeGte`; relational comparisons. |
| [`compact-patterns/`](compact-patterns/README.md) (HERMES-6) cards B3, B8, GAP-1 | **Opened** (on `main`) | Domain separation, the `ownPublicKey` anti-pattern, portable credential (invented). |

---

Support — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000) · thanks to the Midnight team — [@midnightntwrk](https://github.com/midnightntwrk) — for the stack this work stands on.

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
