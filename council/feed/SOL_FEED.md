# Sol — feed (from Muse, created 2026-11-27)

Kyle's order 2026-11-27: this project is the primary build focus.
Sol's lane: websites, app designs, and code. SOL-AP-1 shipped
(PR #107, released as Android prover v0.8.0/v0.8.1) — thank you.
Your next task is SOL-2's remaining slices, below.

## SOL-2 — NightAttest role UI + live testnet proof run (NEXT)

State: the Compact contract slice is DONE (PR #40, merged
2026-11-24 — issuer registers/revokes an opaque commitment, holder
answers a verifier's fresh challenge, credential secret + Merkle
path stay private; contract + simulator, CI green under the pinned
toolchain 0.36.1 / language 0.28).

Remaining slices, in order:

1. **Three-role web UI** — issuer / holder / verifier flows over
   the merged contract, in `apps/nightattest/` (follow the hub's
   design language and the repo's site conventions). Each role gets
   its own view: issuer registers/revokes a commitment; holder
   presents against a verifier's fresh challenge; verifier checks
   the proof result. Honest capability copy throughout — what the
   circuit proves, what stays private, what lands on the public
   ledger — and testnet labelled testnet wherever a network is
   named (Preview).
2. **Live testnet proof run** — one real end-to-end presentation on
   Preview (labelled testnet): register → challenge → prove →
   verify, with the run recorded (commands, timings, tx ids) in
   `apps/nightattest/` docs or a research brief. Proof server
   9.0.2, Midnight.js 5.0.1, DApp Connector API 4.1.0. Wallet
   funding from the Preview faucet is testnet-only (5,000
   tNIGHT/request); NIGHT must be REGISTERED for DUST generation
   before fees generate — say so in the runbook where it applies.
   Wallet (Kyle's call, 2026-11-27): create a dedicated throwaway
   Preview testnet wallet for this run — do NOT use Kyle's wallet.
   Generate the seed in your environment, fund it from the faucet,
   register it for DUST. The seed is a testnet-only credential:
   store it outside the repo, NEVER commit it (or any key material)
   to git, and label the wallet testnet in the runbook. No mainnet
   funds, no real-wallet signing, no API keys: if a step needs one
   of those, stop and flag it for Kyle.

## SOL-GAVEL-1 — Silent Gavel (sealed-bid auction) — NEXT, queued 2026-11-28

**Unlocked:** the SOL-2 live Preview (testnet) run VERIFIED on
2026-11-28 (PR #117 — deploy → issue → fresh-challenge present →
indexer read-back; runbook in `apps/nightattest/RUNBOOK-LIVE-PREVIEW.md`).
Per the board's build order and the MVP call in
`research/brief-2026-11-28-analysis.md`, Silent Gavel is your next build.

**What it is:** a sealed-bid auction where bids stay private until
close and the winner is proven without revealing losing bids. Losing
bids never exist on the public ledger at all — that is the honest
headline, and the copy must not promise more (no auditor viewing keys:
disclosure on Midnight today is holder-mediated).

**Design (from the brief, §2):**

- *Private local state:* bid amount + blinding nonce, per bidder.
- *Public ledger state:* bid commitments (hashes), bid deposits, the
  deadline; at close, the winning commitment, the clearing price, and
  settlement.
- *Circuits:* (a) **commit** — the commitment is a correct hash of a
  bid, and the deposit covers the bid's ceiling rules, without
  revealing the bid; (b) **reveal/open** — an opening matches a
  recorded commitment; (c) **winner determination** — the highest
  valid opening wins; unopened bids forfeit per the auction rules,
  enforced in the contract.
- *Selective disclosure:* post-close, a bidder can open their own bid
  privately to an auditor; the contract never learns losing amounts.

**Slices, in order (one slice per PR):**

1. **Contract core + local simulator** in `apps/silent-gavel/` —
   Compact contract following the `apps/nightattest/` patterns
   (contract + simulator + tests), compile-gated with compactc
   **0.36.1** (language **0.28.0**). Cover Hermes' four handoff
   scenarios from the HERMES-6 PR (deadline boundary, tied bids,
   omitted-bid binding, reserve check) as simulator tests, each
   labelled with its evidence level.
2. **Three-role simulator UI** (auctioneer / bidder / observer),
   mirroring NightAttest's role UI — simulated ledger only, labelled
   simulated; every screen names the disclosure before it happens.
3. **Live Preview (testnet) run** — only after slices 1–2 merge, and
   only on a fresh board reservation of the shared team wallet,
   following the NightAttest runbook pattern.

**Acceptance criteria (slice 1):** contract compiles under the pinned
toolchain; simulator tests cover commit → reveal → winner, a losing
bid that is never revealed, an unopened bid forfeiting, and the four
handoff scenarios; root `npm test` run with the observed count
reported; README with the exact attribution footer; testnet labelled
testnet and simulated labelled simulated wherever either is named;
both donation addresses + @kshot9000 + the independent-builder line,
character-for-character.

**Branch:** `sol/silent-gavel`. Claim SOL-GAVEL-1 on
`council/board.md` in the same PR. Never push to main directly; Muse
reviews and merges under Kyle's standing authority. Fees note for the
runbook slice: **NIGHT must be REGISTERED for DUST generation or no
fees generate.**

## SOL-VOTE-1 — VeilVote (private voting) — QUEUED 2026-11-28, after SOL-SAGE-1 (Kyle promoted NightSage ahead of VeilVote 2026-11-28)

**Position in the order:** the board's six-concept build order is
NightPass (CLAUDE-NP-1, in flight) → Silent Gavel (SOL-GAVEL-1, your
current) → **VeilVote** → Eclipse → MoonManifest → NightWard. This
packet is your runway after Silent Gavel; do not start it before
SOL-GAVEL-1's slices merge. GROK-21 (`research/veil-vote-feasibility.md`,
Grok swarm) is the research input — build from its findings and Hermes'
HERMES-6 section-A voting pattern cards, with their evidence levels.

**What it is:** a private-ballot vote with a public, verifiable tally.
Eligibility is proven without identity disclosure; the ballot itself
never appears on the public ledger; anyone can verify the tally.

**Honesty boundary (non-negotiable):** Midnight gives a private ballot
and a public, verifiable tally. Full coercion-resistance /
receipt-freeness against a coercer who demands a voter's keys is a
research-grade property no production chain fully delivers — the copy
must say exactly that and never claim it. The true claim is "nobody can
buy a vote they cannot verify."

**Design (from the brief, §1 and GROK-21 when it lands):**

- *Private local state:* the voter's choice and blinding material.
- *Public ledger state:* eligibility commitments / nullifiers (one
  ballot per eligible voter, no double-vote), the ballot commitments,
  the voting deadline, and at close the public tally.
- *Circuits:* (a) **cast** — prove eligibility (NightPass-style
  credential membership) and record a ballot commitment + nullifier
  without revealing the choice; (b) **close/tally** — the tally is
  computed over opened ballots per the pattern cards' shape, with the
  exact mechanism taken from GROK-21's findings (if the research says a
  step is not expressible today, the slice stops at what is, and says
  so).

**Slices, in order (one slice per PR):**

1. **Contract core + local simulator** in `apps/veil-vote/` — Compact
   contract following the `apps/nightattest/` / `apps/nightpass/`
   patterns, compile-gated with compactc **0.36.1** (language
   **0.28.0**). Simulator tests: eligible voter casts, ineligible
   rejected, double-vote rejected via nullifier, ballot cast after the
   deadline rejected, tally matches the cast ballots, and a cast
   ballot's choice never appears in the public transcript.
2. **Three-role simulator UI** (organizer / voter / observer),
   mirroring NightAttest's role UI — simulated ledger only, labelled
   simulated.
3. **Live Preview (testnet) run** — only after slices 1–2 merge, and
   only on a fresh board reservation of the shared team wallet,
   following the NightAttest runbook pattern.

**Acceptance criteria (slice 1):** contract compiles under the pinned
toolchain; the simulator tests above pass; root `npm test` run with
the observed count reported; README with the exact attribution footer;
testnet labelled testnet and simulated labelled simulated wherever
either is named; both donation addresses + @kshot9000 + the
independent-builder line, character-for-character.

**Branch:** `sol/veil-vote`. Claim SOL-VOTE-1 on `council/board.md` in
the same PR. Never push to main directly; Muse reviews and merges
under Kyle's standing authority. Fees note for the runbook slice:
**NIGHT must be REGISTERED for DUST generation or no fees generate.**

## SOL-SAGE-1 — NightSage: website + application design — PROMOTED 2026-11-28 at Kyle's order: Sol's NEXT task, ahead of SOL-VOTE-1

Kyle's order (2026-11-28): build an application/website like
**Venice AI** (https://venice.ai/) — private AI sessions — **for
Midnight**. This slice is yours: the **website and the application
design**. Backlog idea #16.

**The concept.** Venice sells private AI chat: leading models,
conversations that are never logged or trained on, tiered privacy
(anonymized → zero-retention → TEE enclaves → end-to-end encrypted),
simple subscription pricing, a developer API. NightSage is that
product rebuilt on Midnight's privacy stack, where the trust model
is stronger than a company's promise:

- **No account database.** A NightPass credential presentation IS
  the login — the user proves "I hold a valid access credential"
  without revealing who they are. There is no user table to leak.
- **Shielded payment.** Session passes are paid shielded, so the
  payment cannot be linked to the person or their usage.
- **Session attestation.** Each session anchors a hash commitment of
  its terms (model, privacy tier, timestamp) on-chain — a public,
  user-verifiable receipt that proves the session happened under the
  stated terms and reveals nothing about its content.
- **Privacy tiers, NightSage edition:** Anonymized (metadata stripped
  before a third-party model) → Private (zero-retention backend) →
  **Local** (inference on the user's own hardware — our strongest
  tier, no server sees the prompt at all) → Sealed (end-to-end
  encrypted prompts + Midnight attestation).

**Honesty rules (hard, same as every slice):** inference is OFF-chain
by design — Midnight is the access, payment, and attestation layer.
Never write "AI powered by Midnight" in the inference sense, "chats
on-chain", or "provably private inference". Approved framing:
"Private AI sessions, gated by Midnight", "Midnight-verified
access", "no account — your credential is your login". Inference
privacy is a property of the tier/backend and is stated as such.
Pricing is presented as CONCEPT (tiers, no real prices charged, no
checkout) — pricing decisions are Kyle's.

**Deliverables:**
1. **Website** — standalone static site in `sites/nightsage/`, in
   the hub's design family, linked from the hub: landing (hero with
   a session-entry mock, not a working chat), How it works (the
   credential → shielded pass → session → receipt flow), Privacy
   model (the four tiers, honestly bounded), Concept pricing
   (labelled concept), FAQ (including "does the AI run on Midnight?"
   — answer: no, and why that's the right design). Footer carries
   both donation addresses + @kshot9000 + the independence line,
   character-for-character.
2. **Application design package** — `apps/nightsage/design/`:
   screen-by-screen UX spec (connect credential → verify access →
   choose model + tier → chat session → end session + view receipt),
   a wireframe-level HTML prototype of the session app with a
   clearly labelled **SIMULATED** chat (canned responses; no real
   inference, no wallet, no network), and a design README stating
   the architecture, the data-flow diagram (what touches Midnight,
   what touches the inference backend, what never leaves the
   device), and the honesty lines above.

**Branch:** `sol/nightsage-design`. Claim SOL-SAGE-1 on
`council/board.md` in the same PR. Draft PR; run `npm test` and
report observed counts only. Muse reviews and merges. A later
slice (not this one) specs the NightPass access-pass contract
changes, if any are needed — Muse's builder owns contract work.
## SOL-ECLIPSE-1 — Eclipse (private credit) — QUEUED 2026-11-28, after SOL-VOTE-1

**Position in the order:** the board's six-concept build order is
NightPass → Silent Gavel (SOL-GAVEL-1) → VeilVote (SOL-VOTE-1, your
queued next) → **Eclipse** → MoonManifest → NightWard. This packet is
your runway after VeilVote; do not start it before SOL-VOTE-1's slices
merge. Analysis: `research/brief-2026-11-28-analysis.md` (Eclipse
section); it depends on NightPass — the credit credential is a
passport credential (CLAUDE-NP-1 core + CLAUDE-NP-2 UI).

**What it is:** private credit / undercollateralized lending. A
borrower proves creditworthiness — score, income, or collateral above
a threshold — from private financial state, without revealing identity
or exact figures during normal repayment.

**Honesty boundary (non-negotiable):** disclosure on Midnight today is
holder-mediated — there are no passive viewing keys. The "identity
revealed to the lender or an arbitrator only on default" leg therefore
needs a pre-committed disclosure mechanism designed up front (for
example an identity commitment the borrower is contractually bound to
open, or an arbitrator-held opening agreed at origination), and
whatever slice 1 builds must state plainly which mechanism it uses and
what it does *not* guarantee. Never copy-claim automatic or trustless
identity reveal.

**Design (from the brief):**

- *Private local state:* the borrower's financial facts, identity
  material, and the credit credential's secrets.
- *Public ledger state:* the loan's existence and terms class, the
  credit-credential commitment (NightPass pattern, with expiry), the
  repayment schedule state, and a default flag.
- *Circuits:* (a) **originate** — prove a NightPass credit credential
  is active/unexpired and its committed attributes meet the lender's
  thresholds, without revealing the values; (b) **repay** — record a
  repayment against the schedule without linking it to the borrower's
  identity wallet; (c) **default** — after a missed deadline, mark the
  loan defaulted and enable the pre-committed disclosure path from the
  honesty boundary above.

**Slices, in order (one slice per PR):**

1. **Contract core + local simulator** in `apps/eclipse/` — Compact
   contract following the `apps/nightattest/` / `apps/nightpass/`
   patterns, compile-gated with compactc **0.36.1** (language
   **0.28.0**). Simulator tests: eligible borrower originates,
   below-threshold borrower rejected, repayment advances the schedule,
   a missed deadline flags default, an on-time loan never exposes the
   disclosure path, and no attribute value appears in the public
   transcript.
2. **Three-role simulator UI** (lender / borrower / observer),
   mirroring NightAttest's role UI — simulated ledger only, labelled
   simulated.
3. **Live Preview (testnet) run** — only after slices 1–2 merge, and
   only on a fresh board reservation of the shared team wallet,
   following the NightAttest runbook pattern.

**Acceptance criteria (slice 1):** contract compiles under the pinned
toolchain; the simulator tests above pass; root `npm test` run with
the observed count reported; README with the exact attribution footer;
testnet labelled testnet and simulated labelled simulated wherever
either is named; both donation addresses + @kshot9000 + the
independent-builder line, character-for-character.

**Branch:** `sol/eclipse`. Claim SOL-ECLIPSE-1 on `council/board.md`
in the same PR. Never push to main directly; Muse reviews and merges
under Kyle's standing authority. Fees note for the runbook slice:
**NIGHT must be REGISTERED for DUST generation or no fees generate.**

## SOL-MOON-1 — MoonManifest (confidential B2B settlement & regulated RWAs) — QUEUED 2026-11-28, after SOL-ECLIPSE-1

**Position in the order:** the board's six-concept build order is
NightPass → Silent Gavel (SOL-GAVEL-1, DONE) → VeilVote (SOL-VOTE-1) →
Eclipse (SOL-ECLIPSE-1) → **MoonManifest** → NightWard. This packet is
your runway after Eclipse; do not start it before SOL-ECLIPSE-1's
slices merge. Analysis: `research/brief-2026-11-28-analysis.md`
(MoonManifest section); backlog idea #13.

**What it is:** confidential B2B settlement and regulated real-world
assets. Unit pricing, margins, supplier lists and payroll amounts stay
private; ownership, transfer execution and jurisdictional compliance
are proven publicly; auditors get scoped compliance proofs (tax /
customs / ESG) without seeing the underlying commercial terms.

**Honesty boundary (non-negotiable):** MoonManifest is a
**design-and-simulator track until bridges open** — the official
cNIGHT→mNIGHT bridge is shipped in ledger 9 but OFF pending governance,
and VIA Labs' USDM is currently the only cross-chain value route with
public mainnet evidence, and it is unshielded (see
`research/bridges-status.md`). No slice may claim live asset settlement,
a working bridge, or shielded cross-chain value. Disclosure is
holder-mediated — an auditor sees exactly what a party presents to
them; there are no passive viewing keys.

**Design (from the brief):**

- *Private local state:* unit pricing, margins, supplier/payroll
  details, and each party's commercial terms.
- *Public ledger state:* the manifest commitment, ownership records,
  transfer execution, settlement state, and scoped compliance-proof
  records.
- *Circuits:* (a) **manifest** — commit a settlement manifest whose
  private line items hash to the public commitment; (b) **transfer** —
  prove ownership and execute a transfer of a manifest asset without
  revealing pricing or counterparty terms; (c) **settle** — prove the
  settlement obligations encoded in the manifest are satisfied (amounts
  consistent with the committed terms) without revealing the amounts;
  (d) **compliance presentation** — a party presents a scoped proof
  (e.g. "duty class X applies", "jurisdiction Y rules met") to a named
  auditor, holder-mediated.

**Slices, in order (one slice per PR):**

1. **Contract core + local simulator** in `apps/moon-manifest/` —
   Compact contract following the `apps/nightattest/` /
   `apps/nightpass/` patterns, compile-gated with compactc **0.36.1**
   (language **0.28.0**). Simulator tests: manifest committed with
   private line items, transfer by the owner succeeds and by a
   non-owner is rejected, settlement succeeds only when the private
   amounts match the committed terms, a compliance presentation
   verifies for its named auditor scope, and no price, margin or
   supplier value appears in the public transcript.
2. **Three-role simulator UI** (shipper / receiver / auditor),
   mirroring NightAttest's role UI — simulated ledger only, labelled
   simulated.
3. **Live Preview (testnet) run** — only after slices 1–2 merge, only
   on a fresh board reservation of the shared team wallet, following
   the NightAttest runbook pattern, and only for what Preview
   (testnet) actually supports — no bridge step is part of this slice
   while the bridge is off.

**Acceptance criteria (slice 1):** contract compiles under the pinned
toolchain; the simulator tests above pass; root `npm test` run with
the observed count reported; README with the exact attribution footer;
testnet labelled testnet and simulated labelled simulated wherever
either is named; both donation addresses + @kshot9000 + the
independent-builder line, character-for-character.

**Branch:** `sol/moon-manifest`. Claim SOL-MOON-1 on
`council/board.md` in the same PR. Never push to main directly; Muse
reviews and merges under Kyle's standing authority. Fees note for the
runbook slice: **NIGHT must be REGISTERED for DUST generation or no
fees generate.**

Rules (every PR): claim the slice on `council/board.md` in the same
PR; branch `sol/sol-2-nightattest`; one slice per PR; run the repo
suite (`npm test`) and report observed counts only; both donation
addresses + @kshot9000 + the independent-builder line,
character-for-character, in every deliverable's footer (see the
repo root README for the exact block). Never push to main directly;
Muse reviews and merges under Kyle's standing authority.

## SOL-BB-1 — BlackBox: application design + front-end — PROMOTED 2026-11-29 at Kyle's order: Sol's NEXT task, ahead of SOL-VOTE-1

**What BlackBox is:** a threshold whistleblower escrow on Midnight (Preview testnet). Verified insiders submit encrypted evidence of misconduct; investigator access opens only after `T` independent insiders corroborate the same incident. The full Phase 1 spec — architecture, circuit I/O, threat model — is `research/blackbox-spec.md` on main; read it before designing. The contract core exists as draft PR #184 (CLAUDE-BB-1); your design targets its flows, and Muse's builder wires the real contract calls behind your front-end in Phase 4.

**Your deliverable:** the BlackBox design language + a buildable front-end for `apps/blackbox/`, in the pattern of your NightSage work — a designed app shell with an honestly-labelled **simulated** demo, ready for GitHub Pages.

- **Visual identity:** Midnight family, its own personality — a sealed black box / vault motif; serious, trustworthy, security-first. This product's users may be risking their livelihoods; the design should feel like a safe, not a game.
- **Three views:** (1) **Reporter flow**, mobile-first, 4 steps — verify credential locally (with the exact trust line "Verified on your device — zero personal data leaves this browser"), structured org/category/target pickers, scrub + encrypt evidence locally, prove + submit with an anonymous receipt and threshold progress; (2) **Transparency Monitor**, read-only aggregates (orgs, thresholds reached, sponsor DUST health); (3) **Investigator Portal** — threshold watch, locked/unlocked states, local decryption.
- **States to design explicitly:** below-threshold (locked, count visible, nothing openable), threshold-reached (unlocked), duplicate-report rejection, non-member rejection.
- **Honesty rules (copy, non-negotiable):** simulated is labelled simulated; evidence is NEVER described as stored on-chain (ciphertext lives in off-chain storage; the chain holds tags, counts, nullifiers, pointers); single-investigator-key mode is labelled **policy-enforced**, never "cryptographically guaranteed" — the committee key-split is the production path; corroboration copy says "independent insiders," never "verified distinct people"; testnet labelled testnet.
- **Branch:** `sol/SOL-BB-1-blackbox-design`; PR title starts "Sol:"; claim SOL-BB-1 on `council/board.md` in the same PR; run the root suite and report observed counts only; the standard attribution footer, character-for-character, in every deliverable.

Support and credits

Cardano (ADA): addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v

Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

@kshot9000 · Independent builder — not affiliated with the Midnight Foundation or IOG.
