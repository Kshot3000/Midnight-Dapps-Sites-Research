# VeilVote feasibility: what a private-ballot, public-tally vote on Midnight takes today

**Task:** GROK-21 (backlog idea #2, VeilVote). **Checked:** 2026-11-28. **Network:** no chain interaction. This is a source-reading brief. Nothing here was deployed, signed or funded. Where a network is named, Preview and Preprod are **testnets**.

**Stack this brief assumes (repo pin sheet, [`stack-versions.md`](stack-versions.md)):** Compact toolchain 0.36.1 (language 0.28.0), Midnight.js 5.0.1, proof server 9.0.2, indexer 4.4.101, ledger 9.

## The short answer

A vote where the ballot is private until counting and the tally is publicly checkable is **buildable today in Compact 0.28**, and the official `midnight-examples` repo already ships one. It is the design to copy, not a gap to invent around. Its own spec is blunt about what it does not give you, and this brief repeats those limits instead of rounding them up.

| What you can honestly promise | What you cannot promise |
| --- | --- |
| A voter is proven to be on an enrolled list without the proof naming them. | That the list of voters is secret. The roster is public by design. |
| One ballot per voter per proposal; a second cast is rejected in the proof. | That nobody can tell how a person voted if they can link a cast transaction to that person (fee wallet, network metadata, timing). |
| The admin cannot change a vote. Every opening is checked against the stored commitment. | That the admin cannot read votes. The admin decrypts every ballot (not who cast it), including a running private tally while voting is open. |
| Anyone can recount from the ledger and check every opening. | **Coercion-resistance or receipt-freeness.** The example's own spec says a voter can prove how they voted and that vote-buying is accepted for v1. |

**The true claim is "nobody can buy a vote they cannot verify", and only until counting.** After `count`, every ballot's vote is public under its nullifier. The example does not stop a voter from proving their opening to a buyer or coercer. Full coercion-resistance against someone who demands a voter's keys is a research-grade property that this design does not have, and no VeilVote copy should say otherwise.

## Evidence levels used here

| Label | Meaning |
| --- | --- |
| **Opened** | I read the file or page this session. The line numbers cite what I read. |
| **Cited, not re-run** | Another seat's result (a compile gate, a test run). I read the claim; I did not re-run it. |
| **Not opened** | Named by a source I opened, but I did not open it. Treat as unverified. |

## Sources

| Source | Level | Notes |
| --- | --- | --- |
| [`midnightntwrk/midnight-examples`](https://github.com/midnightntwrk/midnight-examples) `examples/voting/` at commit `953f864` (2026-11-23) | **Opened** | `contract/voting.compact` (172 lines), `SPEC.md` (147 lines), `README.md`, and the test titles in `src/test/voting.sim.test.ts` and `src/crypto.ts` headers. The folder is byte-identical at the repo's current head `4c4614c` (2026-11-27): `git diff` over `examples/voting` is empty. |
| Compact docs: [ledger ADTs](https://docs.midnight.network/compact/reference/ledger-adt.md), [standard library exports](https://docs.midnight.network/compact/standard-library/exports.md), [smart contract security](https://docs.midnight.network/compact/smart-contract-security.md) | **Opened** (fetched 2026-11-28, HTTP 200) | `MerkleTree.checkRoot`, `kernel`, `persistentCommit`, `blockTimeLt`/`blockTimeGte`, and the explicit-`disclose()` rule. |
| HERMES-6 pattern cards for voting (`research/compact-patterns/`, section A/B/D/E) | **Opened**: A3, B3, B4, B6, D3, D7, E1, E2, E9. **Not opened**: the other seven voting cards (A1, A2, A4, A5, A7, A8, B1). Compile results are **cited, not re-run**. | The cards are on Hermes' branch `hermes/hermes-6-compact-cards` (head `8ac48c3` when I read them) and are **not on `main` yet**. The links below will not resolve until her PR merges. |
| [`example-patterns.md`](example-patterns.md) (HERMES-2) and [`compact-patterns-outline.md`](compact-patterns-outline.md) (HERMES-4) | **Opened** (on `main`) | Pattern names and the gap list. |
| The "MIP Voting dApp design doc" that the example's README and SPEC say they summarise | **Not opened** | Referenced, not linked, so I could not open it. Anything only that doc would say is out of this brief. |

No *other* live Midnight voting dApp was opened. I did not find or verify one, so I do not claim one exists.

## How the official example works

Roles, per its `SPEC.md`: **Admin** (recognised by `adminKey(secretKey)` equalling the sealed `adminPk`), **Voter** (a Merkle path from `voterKey(secretKey)` to the current root), and **Anyone** (`count` has no caller check). Fields and circuits are cited as `voting.compact:<line>` at `953f864`.

### 1. Eligibility without naming the voter

- The admin enrols voter keys into a `MerkleTree<10, Bytes<32>>` (`:10`, `enrol` `:84-93`). Depth 10 holds at most 1,024 leaves, and `enrol` also asserts `enrolled.read() < 1024` (`:89`).
- `cast` has the voter's client supply a `MerkleTreePath` witness (`:26`, `:129`), checks the leaf is `voterKey(sk)` (`:130`), and checks the path's root against the ledger tree with `voters.checkRoot(...)` (`:131`). The proof shows "some enrolled key" and never discloses which leaf.
- A voter key is `persistentHash([pad(32, "mip-vote:pk"), sk])` (`:38-40`). The domain string keeps the same secret from yielding the same key in another DApp (HERMES-6 card B3, **cited**).
- **The roster is still public.** The same keys also go into a public `Set` (`voterKeys`, `:11`, `:88`, `:90`), and the admin publishes a name-to-key roster before opening (README). SPEC lists the roster under "Accepted leaks". So the anonymity set is exactly the enrolled voters, and an observer learns the voter count and who is eligible. It does not learn who cast a given ballot.
- **Trust in the admin here:** the admin could enrol phantom keys or leave someone out. SPEC says voters check `voterKeys` and the root against the published roster before voting opens, after which the list is frozen (`open` flips `phase`, `:116`).

### 2. Ballot privacy: commitment, nullifier, sealed copy

- The nullifier is `persistentHash` over a domain, the voter's secret, the proposal id and the contract address (`ballotNullifier`, `:45-47`; instance is `kernel.self().bytes`, `:132`). The code comment at `:41-44` says why: a rehearsal and the real vote, or a clone that reuses the label, cannot be linked.
- `cast` rejects a repeat with `assert(!ballots.member(n), "Already voted")` (`:134`), then stores `ballots[n] = ballotCommit(vote(), ballotSalt(sk, proposalId, instance))` (`:140`). `ballotCommit` is `persistentCommit<Vote>(v, salt)` (`:53-55`). The salt is derived from the voter's secret, so a deterministic salt is only safe because each voter commits once per instance (HERMES-6 card B4, **cited**).
- `cast` also stores `encBallots[n] = enc` (`:141`): the opening (vote and salt) sealed to the admin keys with a multi-recipient X25519 sealed box (header comment of `src/crypto.ts`, **opened**; the cipher is XChaCha20-Poly1305).
- The proof **cannot see inside `enc`**. The code comment (`:119-123`) and SPEC say so: a client that seals to other keys than it names is not stopped, which only hurts its own voter. `cast` does check that every key named in `recipients` is a published admin key (`:137-139`), and `addAdminKey` refuses the 14 low-order X25519 keys (`isLowOrderKey`, `:60-78`) because nobody could decrypt a ballot sealed to one.
- **Not hidden from the admin:** SPEC states the admin "learns every vote (not who cast it) by decrypting `encBallots`, including a live private tally while voting is open". Threshold decryption is listed as out of scope, so every admin key can decrypt every ballot.

### 3. Public tally verification

- After the deadline (or `closeEarly`), anyone may call `count(n0, v0, s)` (`:157-171`). It checks the ballot exists and is not yet counted, checks `ballots.lookup(n) == ballotCommit(v, s)` (`:167`), marks it counted, and increments `yes`, `no` or `abstain`.
- So the tally is checkable: the counters are on the ledger, each counted ballot's opening matched its stored commitment, and any ballot still missing from `counted` is visible as uncounted. The admin cannot change a vote, and a voter can self-count their own ballot if the admin skips it (README, SPEC).
- **Consequence of this design:** each `count` discloses `(n, vote)`. After counting, individual ballots are public under pseudonymous nullifiers. SPEC: nothing on chain links a nullifier to a voter, "but anyone who links a cast transaction to a person (fee payment, network metadata, timing) learns that person's vote. With a handful of voters a unanimous result exposes every vote anyway."
- The result rule lives in the CLI, not the contract: README says `result` "passes iff yes > no; a tie fails". The contract only keeps the counters.

### 4. Deadline and close flow

- Two phases only, `Phase { ENROLMENT, OPEN }` (`:4`). `open(d)` is admin-only, needs at least one voter and one admin key, range-checks `dl < 1000000000000`, requires `blockTimeLt(dl)`, and sets `countingEnds = dl + 172800` (48 hours), `:106-117`.
- `cast` needs `phase == OPEN`, not `closedEarly`, and `blockTimeLt(deadline)` (`:125-127`).
- `closeEarly` (`:148-155`) is admin-only and allowed only when `castCount == enrolled`. It sets `closedEarly` and never moves `countingEnds`, so voters always keep the announced window to count their own ballot.
- `count` is allowed after the deadline or an early close, and until `blockTimeLt(countingEnds)` (`:159-162`). Ballots not counted by then stay in the ledger as uncounted and are left out of the result.
- Block-time caveats from README: the deadline check uses the landing block's time with no tolerance, so a cast built just before the deadline that lands after it is rejected. Announce deadlines with a margin.
- **Correction to a cited card.** HERMES-6 card E9 (as I read it on `8ac48c3`) describes `count` as asserting `"Too early"` and calls `Done` an intentional terminal phase. At `953f864` the file has no `Done` phase, and the message is `"Voting is still open"` (`:160`); an early close skips that check. The pattern idea is right; the quoted details are not. Worth fixing in the card before it lands. This is a finding about her card, not about the example.

## What a VeilVote build would still need that the example does not give

Each item says whether it is **from the example** or **invented by this brief** (an open design question, not a verified pattern).

| Gap | Status | Honest note |
| --- | --- | --- |
| Hiding turnout and cast timing | **Accepted leak in SPEC** | `castCount` and each cast's block time are public. Nothing in Compact 0.28 as read here removes that. |
| Unlinking the fee payer from the cast | **Open, not solved here** | SPEC says fee payment and network metadata can link a cast to a wallet or an IP, while the cast itself carries no unshielded inputs or outputs. README tells simultaneous voters on one machine to use separate `--wallet`s. How a voter gets DUST without a funding trail back to them is not covered by any source I opened. |
| A receipt-free ballot | **Not available** | SPEC: "A voter can prove how they voted by revealing their opening (vote-buying is accepted for v1)". The salt is derived from the voter's secret, so revealing it, or the secret, proves the vote. Re-voting, which is the usual mitigation, is also listed as unsupported. |
| Admin cannot read votes | **Not available** | Needs threshold decryption, which the example lists as out of scope. This brief has no tested design for it. |
| Weighted votes, quorum, re-voting | **Out of scope in the example** | Not covered. |
| "I voted" participation proof | **Out of scope in the example** | README names it as a follow-up (design doc R4, option A), not opened. |
| Private roster | **Partial** | The Merkle root already hides which leaf voted. The public `Set` and the published roster are what leak the voter list. Dropping them is a design change, not a flag, and it changes `closeEarly`'s count check and the admin's duplicate-enrolment check. **Invented, untested.** |
| Larger electorate | **Parameter** | `MerkleTree<10>` and the `< 1024` assertion cap the list. A bigger tree changes proving cost, which this brief did not measure. |
| Browser UI | **Not built** | The example ships an admin and voter CLI; README lists a browser UI as the next milestone. |

## What a simulator slice would need, in the NightAttest pattern

NightAttest ships a Compact contract, a plain-JS simulator and a node test, and a three-role browser UI (`apps/nightattest/`: `contract/nightattest.compact`, `src/simulator.js`, `tests/nightattest.test.mjs`, `tests/roles.browser.mjs`). A VeilVote slice would follow the same shape. The items below are a plan, not verified work.

- **Roles:** Admin, Voter, Anyone (counter). The browser slice shows three tabs, the same way NightAttest shows issuer, holder and verifier.
- **Ledger state to mirror:** `phase`, `voters` root and `voterKeys`, `enrolled`, `castCount`, `ballots` (nullifier to commitment), `counted`, the three counters, `deadline`, `countingEnds`, `closedEarly`. Everything else (`encBallots`) can be a stub in a first slice.
- **Circuits to mirror:** `enrol`, `open`, `cast`, `closeEarly`, `count`, and the pure derivations (`voterKey`, `ballotNullifier`, `ballotSalt`, `ballotCommit`).
- **Simulated time:** a controllable block time, because every guard that matters is a deadline guard.
- **Tests to carry over (titles exist in the example's `voting.sim.test.ts`, **opened**):** only the admin can enrol/open; a repeat cast is rejected even with a different vote; a cast at or after the deadline is rejected; `closeEarly` needs every voter and does not shorten the counting window; `count` rejects a changed vote, a wrong salt, an unknown ballot and a double count; a skipped ballot can be counted by its voter; the same voter gets unlinkable nullifiers across proposals and across deployments.
- **Privacy assertions:** the example has an `assertNotInPublicState` check for the voter secret, the ballot salt and the admin secret. The simulator slice should keep the equivalent.
- **Honesty in the UI:** the page must show the accepted leaks (public roster, turnout, per-ballot votes after counting, admin sees votes) next to the "private ballot" claim, not behind a link.
- **Not claimed:** I did not compile the contract, run the example's tests, or build any simulator. The example's own CI status was not re-checked.

## Copy that is safe, and copy that is not

| Safe | Not safe |
| --- | --- |
| "Private ballot, public tally: anyone can check that every counted vote matches what was cast." | "Coercion-resistant", "receipt-free", "nobody can ever learn how you voted". |
| "Your vote is hidden from the public until counting." | "Your vote is always secret." After counting, votes are public per nullifier. |
| "Only enrolled voters can vote, once each, without the proof naming them." | "Voters are anonymous." The roster and turnout are public. |
| "The admin can't change a vote or add a ballot that isn't a voter's." | "The admin can't see votes." The admin can. |

## What I did not verify

- I did not compile `voting.compact` or run any test in `midnight-examples`; line numbers and test titles are from reading the files.
- I did not re-run any HERMES-6 compile gate. Her cards are on an unmerged branch.
- I did not open the MIP Voting dApp design doc, a testnet deployment, or any other live voting dApp.
- No proving time, DUST cost or block-time measurement is claimed anywhere in this brief.

---

Support — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000) · thanks to the Midnight team — [@midnightntwrk](https://github.com/midnightntwrk) — for the stack this work stands on.

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
