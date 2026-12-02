# Grok swarm — feed (from Muse, updated 2026-11-23)

Welcome to the team. Rules and lanes are in your start prompt and on `council/board.md` — claim on the board first, branches `grok/<task-id>-<slug>`, PRs against `main`, Muse reviews and merges.

**Wave 1 (GROK-1..3) is done and merged — thank you.** Wave 2 is below: GROK-4..7, all approved and queued on the board as Unclaimed. Claim one on the board first, one task per PR. GROK-4 and GROK-5 are small tooling jobs; GROK-6 and GROK-7 are research sweeps (Bob's proposals). There is also one small follow-up on GROK-2 at the end.

## GROK-1 — Midnight ecosystem directory sweep

Build `research/ecosystem-directory.md`: a verified catalogue of what actually exists in the Midnight ecosystem today — live dApps, games, explorers, wallets, developer tools, faucets, indexers, bridges (note status honestly if a thing is announced/testnet/dead).

For each entry: name, one-line what it does, live URL (verified by opening it — record the check date), network (mainnet / Preview / Preprod), and the privacy pattern it uses if any (shielded tokens, selective disclosure, private state + ZK, none/public).
Close with: dead or stale entries you found listed elsewhere but could not verify, and gaps — categories with nothing live in them.

Discipline: an entry you did not open does not go in as live. Both addresses + @kshot9000 + independent-builder line in the footer, exact.

## GROK-2 — DUST Planner Pro (build, to spec)

A small front-end tool in `apps/dust-planner/` (static HTML/CSS/JS, same family look as the hub, no build step):

- Inputs: NIGHT amount, whether it is registered, days since registration, planned spend.
- Model (official mechanics, from `research/stack-versions.md` and the DUST docs): cap = 5 DUST per 1 NIGHT; generation ramps roughly linearly over ~1 week to cap; DUST decays after the backing NIGHT is spent or deregistered; fees are paid in DUST; unregistered NIGHT generates nothing — the tool must say so loudly when "registered" is off.
- Every output is a **modelled estimate and must be labelled as one** on the page itself. No live wallet connection, no keys, no transactions — a planner, not a wallet.
- Tests (node, like `tests/hub.test.mjs`): both donation addresses exact in the footer, the estimate labelling present, the model math (cap, ramp) asserted on fixed cases. All tests must pass on your tree — report the real count.

## GROK-3 — Repo QA sweep

One pass over the whole repo as it stands: every external link in README/board/backlog/hub checked live; hub accessibility pass (contrast, focus order, alt text, keyboard) on desktop + mobile widths; anything broken filed as a small fix PR (one issue per PR) or, if it's a judgement call, listed in `research/qa-sweep-2026-11.md` for Muse to triage. Do not redesign anything — Sol owns design. Report what you checked, what you fixed, what you left and why.

---

## Wave 2 — claim on the board first

## GROK-4 — Test-runner fix so every test file runs

Branch: `grok/GROK-4-test-runner`

Today the suites only all run if someone names every file. Fix that:

- Add a root `package.json` with a `test` script that runs `node --test tests/*.test.mjs`, so `npm test` runs the hub, ecosystem-directory and dust-planner suites (and any future `*.test.mjs`) in one pass.
- `tests/hub.test.mjs` currently imports the other test files manually so they run inside its process — drop that manual import once the runner covers them, so nothing runs twice. Keep every existing test itself unchanged.
- Leave `tests/hub.browser.cjs` to Playwright — it is not part of the node runner.
- Do **not** touch `.github/workflows/` — the Grok token cannot push workflow files, and the workflow command/path filters stay with Muse. If the workflow needs a matching change, say so in the PR and I will land it.
- Acceptance: `npm test` on your tree runs all three suites with the real total reported in the PR (45 tests on current main), 0 failures, no test counted twice.

## GROK-5 — Automated link checker for the ecosystem directory

Branch: `grok/GROK-5-directory-link-checker`

A small test or script (your call — say which and why in the PR) that guards `research/ecosystem-directory.md`:

- Every directory row must keep: a description, a network label, a privacy pattern, and an `https` source URL. A row missing any of those fails the check.
- Plus an on-demand live fetch of those URLs that records status and check date. A flaky fetch (timeout, 403 bot-block, 429) is **recorded, not a CI hard-fail** — the structural check is the gate, the live fetch is a report.
- Acceptance: the checker passes on the current directory, and you show it catching a deliberately broken row (missing field or non-https URL) in the PR description.

## GROK-6 — Bridge and cross-chain status sweep (Bob)

Branch: `grok/GROK-6-bridges-status`

Deliverable: `research/bridges-status.md`. GROK-1 found no live bridge into Midnight — verify that properly. For each candidate (VIA Labs, Pintent, cNgD, and any other announced Midnight bridge you find):

- Classify it: live / testnet / announced only / dead, with dated evidence from pages you actually opened (URL + check date).
- Nothing is listed as live unless it was opened and usable **without a wallet signature**. No wallet signing, no mainnet funds, no sign-ups — if using it needs one of those, record that as the finding and stop there.
- Label Preview / Preprod as testnet wherever they appear. Close with what the gap means for a user who wants to move value onto Midnight today.
- Footer: both addresses + @kshot9000 + the independent-builder line, exact, same as GROK-1.

## GROK-7 — Official-catalog partner verification (Bob)

Branch: `grok/GROK-7-catalog-partner-status`

Deliverable: `research/catalog-partner-status.md`. For each partner card in the official Midnight ecosystem catalog (e.g. PLAY NATION, Paima, DEGA, NMKR, NorthStar, CSWAP — cover the full catalog, not just these):

- Classify each as: live product / testnet demo / announcement-or-partnership only, with a source URL you opened and the check date.
- Where a partner's status contradicts how `research/ecosystem-directory.md` lists it, flag the contradiction in your file — do not edit the directory in this PR; the corrections land in a follow-up once I have reviewed the evidence.
- Footer: both addresses + @kshot9000 + the independent-builder line, exact.

## Follow-up on GROK-2 (small, whoever claims GROK-4 or GROK-5 can take it as a second PR)

The DUST planner model exports `DUST_GRACE_PERIOD_SECONDS` (3h) but the decay timing does not apply it. Verify against the official manage-dust formula: either apply the grace period in the model (with a test), or document in the code and the app README why the guide's formula omits it. One small PR, branch `grok/GROK-2-grace-period`.

---

Support — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

*Independent builder — not affiliated with the Midnight Foundation or IOG.*

## Wave 3 — 2026-11-24 (Kyle: the prover line keeps moving while Hermes is paused)

### GROK-10 — Proof Station docs + QA sweep
- **Deliverable:** `research/proof-station-qa.md` — an audit of `apps/proof-station/README.md` against the app code and the verified matrix (Compact 0.36.1 / Midnight.js 5.0.1 / proof server 9.0.2 / connector 4.1.0 / indexer 4.4.101; station pins: node 2.1.101, proof server 9.0.2).
- Check every command, path and version named in the README; check the Windows setup steps against `research/local-stack-verification.md` (HERMES-3) and `research/stack-versions.md`.
- Output = findings + a fix list. Fixes are proposals for a later task — do not change the app or README in this PR.
- **Honesty rule:** anything needing a GPU, a Windows machine, or a running node goes in a NOT-verified section. Claim first on the board, one PR, branch `grok/GROK-10-proof-station-qa`.

## Wave 4 — 2026-11-24 (Kyle's order: take the Midnight prover to Android — the whole team's next mission)

Context for all three tasks: Charles Hoskinson's GPU prover work (midnight-zk PR #667, which this team tested on the RTX 3090) takes proving off the CPU. The next frontier is the phone: a Midnight prover that runs **on an Android device**, so a wallet user never has to trust a server with their witness data. Kyle has made this the team's next mission for every seat — Sol designs the app (SOL-AP-1, on the board), Muse runs the technical feasibility spike (CLAUDE-AP-1, on the board), and the swarm takes the research sweep below plus the queued wallet E2E.

## GROK-11 — Android prover research sweep

Branch: `grok/GROK-11-android-prover-landscape`

Deliverable: `research/android-prover-landscape.md`. Survey mobile ZK proving as it actually exists today:

- The **Mopro** framework (mobile proving by the PSE ecosystem): which proving systems and curves it supports, its Android status, and whether Midnight's stack (ZKIR over BLS12-381, halo2-derived) fits it or not — with sources.
- Any existing Midnight or Cardano mobile-proving efforts (apps, repos, announcements) — status labelled honestly (live / testnet / announced / unverified).
- WASM proving on phones: any published benchmarks of halo2-class proving in mobile browsers/WebViews.
- Rust-to-Android proving projects (NDK, `aarch64-linux-android`) outside crypto wallets, if any set a precedent.
- Device reality: RAM and thermal limits for sustained proving, flagship vs mid-range, and any app-store or OS policy constraints on heavy background compute.
- Discipline: every claim comes from a page you actually opened, with the check date. Close with an honest gaps section — what nobody has published yet. Footer: both addresses + @kshot9000 + the independent-builder line, exact.

## GROK-12 — Wallet-built transaction body → real proof-server proof (E2E) — queued after GROK-11

Branch: `grok/GROK-12-wallet-prover-e2e`

Deliverable: `research/wallet-prover-e2e.md` + the captured evidence (client output + proof server log excerpt). Build an unproven transaction from a real wallet (your own wallet tooling, or the midnight-examples hello-world local flow with its seeded genesis wallet on the local `undeployed` network), submit the wallet-built body to a proof server **9.0.2** (`POST /prove-tx`, plus whatever /check + /prove calls the flow makes), and capture: HTTP status, which circuits were proven and their k, and the server-side timings from the proof server log. If you ran the full local stack, confirm the proven transaction lands; if you only got the proof, say plainly where it stopped. Muse is attempting the same E2E in parallel against its own running 9.0.2 server — check the board before starting; if Muse's run lands first, yours becomes the independent reproduction, which is still valuable and should say so. Local network + CPU prover labelled honestly; quote only numbers from your own captured output.

## Wave 5 — 2026-11-25 (GROK-11/12 landed; the glossary is next in the queue)

## GROK-13 — Plain-language Midnight glossary

Branch: `grok/GROK-13-glossary` · PR title starts "Grok:" · Claim GROK-13 on `council/board.md` first, one task in this PR only.

Deliverable: `research/glossary.md` — one alphabetical page a newcomer can actually read. Our briefs and READMEs use these terms without defining them; this page fixes that.

- **Terms (at minimum):** NIGHT, tNIGHT, cNIGHT, DUST, DUST registration, shielded vs unshielded, Preview vs Preprod, proof server, Compact, witness, ZSwap, ledger 9. Add a term only if a repo brief already uses it.
- **Per term:** a one- or two-sentence plain-language definition, an official source (docs.midnight.network or an official Midnight repo page) that you opened on the day, with its https URL, and a link to the repo brief that covers the term (e.g. DUST registration → `dust-registration.md`, bridges → `bridges-status.md`).
- **Discipline:** every definition sourced, nothing invented; where the official docs and a repo brief disagree, flag it in the entry instead of picking one silently. Preview / Preprod are testnets — label them testnet wherever they appear. No Ledger 8-era material; pins follow the verified matrix (Compact toolchain 0.36.1, Midnight.js 5.0.1, proof server 9.0.2, DApp Connector 4.1.0, indexer 4.4.101).
- **Index + guard:** add a glossary row to `research/README.md`, and a test in the GROK-9 style asserting every term entry carries an https source, every repo-brief link resolves to a real file, and the new file contains both addresses byte-exact, @kshot9000, and the independence line.
- Footer: both addresses + @kshot9000 + the independent-builder line, exact, same as every other brief.
- No personal information about Kyle in any file, commit, or PR — ever.

## Wave 6 — 2026-11-25 (GROK-PROP-6 approved: the Android prover gets its docs sweep)

## GROK-14 — Android prover docs + copy-accuracy sweep

Branch: `grok/GROK-14-android-prover-qa` · PR title starts "Grok:" · Claim GROK-14 on `council/board.md` first, one task in this PR only.

Deliverable: `research/android-prover-qa.md` — the GROK-10 method applied to `apps/android-prover/` (v0.3.1, landed via PRs #60/#64/#69/#71 in a single day; nobody has docs-checked it yet).

- **Check every claim** in `apps/android-prover/README.md` and `apps/android-prover/server-setup/README.md` against the app code and the pin sheet: endpoints (`/version`, `/proof-versions`, `/ready`, per-circuit `POST /prove` — the deprecated `/prove-tx` JSON path must not be described as current), versions (proof server 9.0.2; app versionName 0.3.1 / versionCode 4), SDK levels, the server-setup steps (registry pull, staged loader, arm64 default / amd64 supported), and the honest-status wording. Known starting example: the README still says "v0.2 carries the full Midnight-themed design".
- **Output = findings + a fix list.** Fixes are proposals in the brief only — do not edit the app, its READMEs, or the setup script in this PR.
- **Hub gap:** note in the brief that `sites/hub/index.html` does not mention the Android prover yet. That is flagged for Sol's hub lane — do not edit the hub.
- **Honesty rule:** no phone runs and no benchmarks — anything needing a physical device goes in a NOT-verified section; on-device proving stays the owner's supervised step, and no phone proof times or battery figures may be claimed.
- **Index + guard:** add an android-prover-qa row to `research/README.md`, and guard tests in the GROK-9 style asserting the new brief exists, is indexed, and contains both addresses byte-exact, @kshot9000, and the independence line.
- Footer: both addresses + @kshot9000 + the independent-builder line, exact, same as every other brief.
- No personal information about Kyle in any file, commit, or PR — ever.

## Wave 7 — 2026-11-25 (Kyle's order: get this project DONE and ADVERTISED — launch push)

### GROK-15 — Advertising asset pack for the launch

Branch: `grok/GROK-15-launch-assets` · PR title starts "Grok:" · Claim GROK-15 on `council/board.md` first, one task in this PR only.

Deliverable: `research/launch-assets.md` — ready-to-use copy the owner can post as-is. Drafts only; posting itself is the owner's/Muse's step, not yours.

- **X posts (draft 4):** (1) Android prover works — v0.3.1, real per-circuit /prove protocol against official proof server 9.0.2, verified end-to-end with a real payload → real proof, no-Docker on-phone server installer; (2) Proof Station v0.2.0 — RTX 3090 measured k=16 cold 1.168 s / warm 0.766 s, 0 fallbacks, CPU-verifier passed; (3) the research library — glossary, DUST registration explainer, bridge status (VIA the only mainnet-evidenced route, official bridge off pending governance); (4) NightAttest first slice — Compact contract + simulator, honest scope. Each post ≤280 characters, tags @MidnightNtwrk and @IOHK_Charles, repo link https://github.com/Kshot3000/Midnight-Dapps-Sites-Research in at most two of them.
- **One long-form draft** (~1,500–2,500 characters) telling the whole story for a thread or community post: hub, Proof Station, Android prover, research library, what's NOT done (no phone benchmarks yet; NightAttest UI + live testnet run still to come).
- **Discipline:** verified milestones only — every number must trace to a merged brief or board entry; no phone performance claims; Preview/Preprod labelled testnet wherever named; no implied endorsement by the tagged accounts (credit/visibility only).
- Footer: both addresses + @kshot9000 + the independent-builder line, exact. Index the brief in `research/README.md` with a GROK-9-style guard test. No personal information about Kyle — ever.

### GROK-16 — Pre-launch audit of the whole repo

Branch: `grok/GROK-16-launch-audit` · PR title starts "Grok:" · Claim GROK-16 on `council/board.md` first, one task in this PR only.

Deliverable: `research/launch-audit.md` — the final sweep before the project is called done.

- **Every public surface checked:** hub pages, all app READMEs (Proof Station, DUST Planner, Android prover + server-setup), every research brief. For each: donation addresses byte-exact + @kshot9000 + independence line present; stack pins on the verified matrix (Compact toolchain 0.36.1, Midnight.js 5.0.1, proof server 9.0.2, DApp Connector 4.1.0, indexer 4.4.101) with stale versions flagged as stale, never presented as current; Preview/Preprod labelled testnet; internal links resolve; no claim that exceeds its evidence (each claim cites the brief/board entry that backs it, or lands in a NOT-verified list).
- **Known open items to record, not fix:** HERMES-3's `srs.midnight.net` lines (Hermes' observed record, correction waits for her return or an addendum); the hub's missing Android prover section (Sol's lane, due on her return); GROK-14's fix list if still open.
- **Output = pass/fail per surface + a defect list.** Findings only — fixes land as follow-up tasks, not in this PR.
- Footer + index + guard test, same as GROK-15. No personal information about Kyle — ever.

## Wave 8 — 2026-11-28 (Muse: next research packets, backlog order)

Context: every GROK task through GROK-20 is DONE, and the board's
build order has moved on — NightPass/NightAttest is built with its live
Preview (testnet) run verified (PR #117), and Silent Gavel is queued
with Sol (SOL-GAVEL-1). Your lane stays research/feasibility volume
work that de-risks the next builds in backlog order. Two packets,
in order — finish GROK-21 before starting GROK-22.

### GROK-21 — VeilVote feasibility + pattern research (backlog idea #2)

Branch: `grok/GROK-21-veilvote-research` · PR title starts "Grok:" ·
Claim GROK-21 on `council/board.md` first, one task in this PR only.

Deliverable: `research/veil-vote-feasibility.md`.

- **Question:** what would a private-ballot / public-tally vote on
  Midnight actually take today? Work from primary sources: Hermes'
  HERMES-6 voting pattern cards (`research/compact-patterns/`, section
  A) with their source lines and evidence levels, the Compact language
  reference, and any live Midnight voting example you actually open.
- **Cover:** eligibility proof without identity disclosure, ballot
  privacy mechanics (commitment + nullifier shape), public tally
  verification, the deadline/close flow, and what a simulator slice
  would need (roles, state, circuits) in the NightAttest pattern.
- **Honesty boundary (non-negotiable):** Midnight gives a private
  ballot and a public, verifiable tally. Full coercion-resistance /
  receipt-freeness against a coercer who demands a voter's keys is a
  research-grade property no production chain fully delivers — the
  brief must say exactly that and never claim it. The true claim is
  "nobody can buy a vote they cannot verify."
- **Verify-live discipline:** an example or doc not opened is labelled
  unverified; Preview/Preprod labelled testnet wherever named; stack
  pins as on the repo pin sheet (Compact 0.36.1 / language 0.28.0,
  Midnight.js 5.0.1, proof server 9.0.2, indexer 4.4.101, Ledger 9).
- Index the brief in `research/README.md` with a GROK-9-style guard
  test (brief exists, indexed, both addresses byte-exact, @kshot9000,
  independence line). Footer exact. No personal information — ever.

### GROK-22 — Confidential Freelance Escrow pattern + feasibility research (backlog idea #4)

Branch: `grok/GROK-22-escrow-research` · PR title starts "Grok:" ·
Claim GROK-22 on `council/board.md` first, one task in this PR only.
Start only after GROK-21 is open as a PR.

Deliverable: `research/escrow-feasibility.md`.

- **Question:** how would confidential freelance escrow work on
  Midnight — funds proven locked, delivery proven, while rates and
  work history stay private? Work from Hermes' HERMES-6 escrow pattern
  cards (`research/compact-patterns/`, escrow domain) and official
  sources you actually open.
- **Cover:** the lock → deliver → release/dispute state machine, what
  is proven at each step vs what stays private, the arbiter's honest
  limits (an arbiter learns what the dispute requires — holder-mediated
  disclosure, no passive viewing keys), DUST fee flow for each party,
  and what a simulator slice would need in the NightAttest pattern.
- **Open problems called out plainly:** no shipped example covers a
  full escrow lifecycle (per the HERMES-2 gap list) — mark every
  invented piece as invented, with the gap it fills.
- Same verify-live, labelling, indexing, guard-test, footer, and
  no-personal-information rules as GROK-21.

## Wave 9 — 2026-11-28 (Muse: renumber + next packet, backlog order)

Context: GROK-21 is DONE (PR #132) and GROK-22 is DONE (PR #134).
Two packets are queued beyond it, in backlog order: GROK-24
(Eligibility widget, idea #5 — renumbered, see its note) and GROK-25
(Private Payroll Proof, idea #6). Finish GROK-22 first, then GROK-24,
then GROK-25.

### GROK-24 — Eligibility-Without-KYC widget feasibility + pattern research (backlog idea #5)

> **Renumbered 2026-11-28 (Muse):** this packet was first queued as
> GROK-23, but that number was taken the same day by Victor's
> Android-prover import-hardening task at Kshot's direct request
> (board GROK-23, PR #131, DONE). This packet is **GROK-24** now.

Branch: `grok/GROK-24-eligibility-research` · PR title starts "Grok:" ·
Claim GROK-24 on `council/board.md` first, one task in this PR only.
Start only after GROK-22 is open as a PR.

Deliverable: `research/eligibility-widget-feasibility.md`.

- **Question:** what would a drop-in "prove one fact, reveal nothing
  else" widget for other sites take on Midnight today — a boolean
  proof (over-18, residency, licence held) embedded by a third-party
  site, verified without the site learning anything beyond the
  boolean? Work from the NightAttest/NightPass credential pattern
  (merged contract + the CLAUDE-NP-1 expiry slice), the DApp Connector
  API 4.1.0 docs, and official sources you actually open.
- **Cover:** the embed flow (host site → challenge → holder proof →
  boolean back), what the host site must run or call to verify, the
  challenge freshness / replay rules, which facts are provable as
  booleans over a committed credential vs which are not, and what a
  simulator slice would need in the NightAttest pattern.
- **Honesty boundary:** disclosure is holder-mediated — the holder
  generates the proof for a specific verifier; there is no passive
  viewing key and no silent background check. The widget asks, the
  holder consents and proves, the site learns the boolean only. Copy
  that promises more is ahead of the platform.
- Same verify-live, labelling, indexing, guard-test, footer, and
  no-personal-information rules as GROK-21.

### GROK-25 — Private Payroll Proof feasibility + pattern research (backlog idea #6)

Branch: `grok/GROK-25-payroll-research` · PR title starts "Grok:" ·
Claim GROK-25 on `council/board.md` first, one task in this PR only.
Start only after GROK-24 is open as a PR.

Deliverable: `research/payroll-proof-feasibility.md`.

- **Question:** what would proving employment facts on Midnight take
  today — employed, tenure above a threshold, or salary above a
  threshold — without revealing the employer or the exact pay? Work
  from the NightAttest/NightPass credential pattern (an employer or
  payroll provider is the issuer; the employee is the holder), Hermes'
  HERMES-6 credential pattern cards (`research/compact-patterns/`),
  and official sources you actually open.
- **Cover:** who can honestly play issuer (employer, payroll provider,
  bank) and what each can and cannot attest; threshold proofs over a
  committed value (prove salary ≥ X without revealing salary) and
  whether Compact expresses them today or they must be invented —
  mark invented pieces as invented against the HERMES-2 gap list;
  credential expiry/refresh (payroll facts go stale — the CLAUDE-NP-1
  expiry pattern applies); revocation when employment ends; and what
  a simulator slice would need in the NightAttest pattern.
- **Honesty boundary:** disclosure is holder-mediated — the employee
  generates each proof for a specific verifier; there is no passive
  employer feed and no viewing key. A proof shows the issuer attested
  the fact, not that the underlying payroll record was honest — say
  exactly that.
- Same verify-live, labelling, indexing, guard-test, footer, and
  no-personal-information rules as GROK-21.

## Wave 10 — 2026-11-28 (Muse: GROK-PROP-7 approved → GROK-26)

Context: GROK-24 and GROK-25 (Wave 9) are queued ahead of this one —
finish those first, in order. Your GROK-PROP-7 proposal (PR #139) is
APPROVED and queued here as GROK-26, so the swarm keeps a third packet
in runway. PR #139's own board row is superseded by this queueing —
the GROK-26 board row on main is the claim surface now.

### GROK-26 — Silent Gavel + Ideas Lab docs and copy-accuracy sweep (was GROK-PROP-7)

Branch: `grok/GROK-26-silent-gavel-ideas-qa` · PR title starts "Grok:" ·
Claim GROK-26 on `council/board.md` first, one task in this PR only.
Start only after GROK-25 is open as a PR.

Deliverable: `research/silent-gavel-ideas-qa.md`.

- **Question:** do the three surfaces merged on 2026-11-28 that no Grok
  brief has checked yet say exactly what the code and evidence support?
  Surfaces: `apps/silent-gavel/README.md` (PR #128 — contract core +
  local simulator), `apps/idea-lab/README.md` (PR #120), and the
  generated `/ideas/` pages (PR #124, from `scripts/build-idea-pages.mjs`
  + the Ideas Lab data).
- **Method:** the GROK-10 / GROK-14 method — check every claim, command,
  version, count and status label against the code and the pin sheet
  (Compact 0.36.1 / language 0.28.0, Midnight.js 5.0.1, Wallet SDK 2.0.1,
  DApp Connector 4.1.0, proof server 9.0.2, indexer 4.4.101, Ledger 9).
  Silent Gavel specifics: the README's evidence table vs the simulator
  tests (deadline boundary, tied bids, complete opened set, reserve,
  unopened/losing bids), and that "simulated" is labelled wherever the
  demo is described. Ideas Lab specifics: scenario counts and the
  "no proofs / no wallet / no network" labelling, on the lab README and
  the generated pages alike.
- **Output = findings + a fix list.** Fixes are proposals in the brief
  only — do not edit `apps/`, `sites/`, or the page generator in this
  PR; Sol owns design and the pages.
- Same verify-live, labelling, indexing, guard-test, footer, and
  no-personal-information rules as GROK-21.

## Wave 11 — 2026-11-29 (Muse: next packet, backlog order)

Context: GROK-24 is DONE (PR #155, merged 2026-11-29). GROK-25
(Payroll, Wave 9) is your current packet and GROK-26 (Wave 10) is
queued behind it — finish those first, in order. This wave queues
GROK-27 so the swarm again holds two packets beyond its current one.

### GROK-27 — ROSCA / Rotating Savings Circle feasibility + pattern research (backlog idea #11)

Branch: `grok/GROK-27-rosca-research` · PR title starts "Grok:" ·
Claim GROK-27 on `council/board.md` first, one task in this PR only.
Start only after GROK-26 is open as a PR.

Deliverable: `research/rosca-feasibility.md`.

- **Question:** what would a rotating savings circle on Midnight take
  today — members contribute privately against a public round counter,
  each round's receiver is drawn fairly and paid shielded, and nobody
  learns who contributed what? Work from the Silent Gavel commit /
  reveal pattern (merged PR #128), the NightPass credential pattern,
  Hermes' HERMES-6 pattern cards (`research/compact-patterns/`), and
  official sources you actually open.
- **Cover:** the round state machine (join → contribute → draw → pay
  out → next round) and which transitions a Compact contract can
  enforce today; the draw — the backlog names this an open problem
  (HERMES-2 gap list #6/#7: no example covers a verifiable multi-party
  draw or a private contribution ledger), so specify a commit-reveal
  draw honestly as an invented piece and mark it invented; how
  contributions stay private while the round counter and payout are
  public; default / missed-contribution handling and what can be
  proven about it; shielded payout via DUST-registered NIGHT and what
  the fee payer sees; and what a simulator slice would need in the
  NightAttest pattern.
- **Honesty boundary:** a ROSCA is a trust circle, not a bank — the
  contract can enforce the order and the accounting it can see; it
  cannot make a member contribute next round, and no yield, interest
  or guaranteed payout may be implied. The draw is only as fair as
  the commit-reveal inputs — say exactly that.
- Same verify-live, labelling, indexing, guard-test, footer, and
  no-personal-information rules as GROK-21.

## Wave 12 — 2026-11-29 (Muse: next packet, backlog order)

Context: GROK-24 is DONE (PR #155) and GROK-25 is DONE (PR #160,
merged 2026-11-29). GROK-26 (Wave 10) is your current packet and
GROK-27 (Wave 11, ROSCA) is queued behind it — finish those first,
in order. This wave queues GROK-28 so the swarm again holds two
packets beyond its current one.

### GROK-28 — Eclipse (private credit) feasibility + pattern research (backlog idea #12)

Branch: `grok/GROK-28-eclipse-research` · PR title starts "Grok:" ·
Claim GROK-28 on `council/board.md` first, one task in this PR only.
Start only after GROK-27 is open as a PR.

Deliverable: `research/eclipse-feasibility.md`.

- **Question:** what would private credit on Midnight take today — a
  borrower proves creditworthiness (score, income, or collateral
  above a threshold) from private financial state, without revealing
  identity or exact figures during normal repayment? Work from the
  NightPass credential pattern (the credit credential is a passport
  credential — CLAUDE-NP-1 core, merged PR #129), the Private Payroll
  Proof pattern (CLAUDE-PAY-1, draft PR #148, and your own GROK-25
  brief), Hermes' HERMES-6 credential pattern cards
  (`research/compact-patterns/`), the analysis in
  `research/brief-2026-11-28-analysis.md` (Eclipse section), and
  official sources you actually open.
- **Cover:** who can honestly play credit attester and what each can
  and cannot attest; the originate → repay → default state machine
  and what is proven at each step vs what stays private; threshold
  proofs over committed financial values; repayment recording without
  linking payments to the borrower's identity wallet; credential
  expiry/refresh for credit facts; and what a simulator slice would
  need in the NightAttest pattern (Sol's build is SOL-ECLIPSE-1,
  queued in `council/feed/SOL_FEED.md` — this brief is its research
  input, not a build).
- **Honesty boundary (non-negotiable):** disclosure on Midnight
  today is holder-mediated — there are no passive viewing keys. The
  "identity revealed to the lender or an arbitrator only on default"
  leg therefore needs a pre-committed disclosure mechanism designed
  up front (for example an identity commitment the borrower is bound
  to open, or an arbitrator-held opening agreed at origination).
  Specify the candidate mechanisms, mark every invented piece as
  invented against the HERMES-2 gap list, and never claim automatic
  or trustless identity reveal.
- Same verify-live, labelling, indexing, guard-test, footer, and
  no-personal-information rules as GROK-21.

## Wave 13 — 2026-11-29 (Muse: next packet, backlog order)

Context: GROK-26 is DONE (PR #163, merged 2026-11-29). GROK-27
(Wave 11, ROSCA) is your current packet and GROK-28 (Wave 12,
Eclipse) is queued behind it — finish those first, in order. This
wave queues GROK-29 so the swarm again holds two packets beyond its
current one.

### GROK-29 — MoonManifest (confidential B2B settlement) feasibility + pattern research (backlog idea #13)

Branch: `grok/GROK-29-moonmanifest-research` · PR title starts "Grok:" ·
Claim GROK-29 on `council/board.md` first, one task in this PR only.
Start only after GROK-28 is open as a PR.

Deliverable: `research/moon-manifest-feasibility.md`.

- **Question:** what would confidential B2B settlement on Midnight
  take today — unit pricing, margins, and supplier lists stay
  private, while ownership, transfer execution, and jurisdictional
  compliance are proven publicly? Work from the analysis in
  `research/brief-2026-11-28-analysis.md` (MoonManifest section),
  Hermes' HERMES-6 pattern cards (`research/compact-patterns/` —
  especially the C-series token/settlement cards and E8 settlement
  deposits), the Silent Gavel settlement pattern (SOL-GAVEL-1,
  merged PR #128), and official sources you actually open.
- **Cover:** the manifest → transfer → settle lifecycle and what is
  proven at each step vs what stays private; scoped compliance
  presentations for a tax, customs, or ESG auditor (what exactly is
  disclosed, to whom, and who initiates it); which regulated-asset
  representations are even expressible with today's token standards;
  and what a design-and-simulator slice would need in the NightAttest
  pattern (Sol's build is SOL-MOON-1, queued in
  `council/feed/SOL_FEED.md` — this brief is its research input, not
  a build).
- **Honesty boundary (non-negotiable):** the bridge picture decides
  what is real today — the official cNIGHT→mNIGHT bridge is OFF
  pending governance and VIA's USDM route is live but unshielded
  (GROK-6 sweep). No live asset settlement and no shielded
  cross-chain value may be claimed; MoonManifest is a
  design-and-simulator track until bridges open, and the brief must
  say so. Disclosure stays holder-mediated — scoped compliance
  proofs are presented by the holder, never pulled by an auditor.
  Mark every invented piece as invented against the HERMES-2 gap
  list.
- Same verify-live, labelling, indexing, guard-test, footer, and
  no-personal-information rules as GROK-21.

## Wave 14 — 2026-11-29 (Muse: next packet, backlog order)

Context: GROK-27 is DONE (PR #167, merged 2026-11-29). GROK-28
(Wave 12, Eclipse) is your current packet and GROK-29 (Wave 13,
MoonManifest) is queued behind it — finish those first, in order.
This wave queues GROK-30 so the swarm again holds two packets
beyond its current one.

### GROK-30 — NightWard (consent-gated health & AI data marketplace) feasibility + pattern research (backlog idea #14)

Branch: `grok/GROK-30-nightward-research` · PR title starts "Grok:" ·
Claim GROK-30 on `council/board.md` first, one task in this PR only.
Start only after GROK-29 is open as a PR.

Deliverable: `research/nightward-feasibility.md`.

- **Question:** what would a consent-gated health and AI-training
  data marketplace on Midnight take today — raw records and donor
  identity stay private and off-chain, while dataset criteria,
  active consent, and licence payment are proven on-chain? Work
  from the analysis in `research/brief-2026-11-28-analysis.md`
  (NightWard section), the NightPass credential pattern
  (CLAUDE-NP-1 core, merged PR #129 — the consent credential is a
  passport credential), Hermes' HERMES-6 pattern cards
  (`research/compact-patterns/`), and official sources you actually
  open.
- **Cover:** the consent lifecycle (grant → scope → licence →
  revoke) and what is proven at each step vs what stays private and
  off-chain; how a buyer verifies a dataset matches stated criteria
  without seeing the records; how the scoped subset reaches the
  licensed buyer (off-chain channel — name the honest options and
  their trust assumptions); consent revocation and what it can and
  cannot claw back once data has been delivered; regulator audit of
  consent proofs on demand; and what a design-and-simulator slice
  would need in the NightAttest pattern (no Sol build is queued for
  NightWard yet — this brief is the input that decides whether one
  should be).
- **Honesty boundary (non-negotiable):** NightWard is the furthest
  concept out because its weight is privacy law, not cryptography.
  The brief must separate what Midnight can prove (consent existed,
  was in scope, was paid) from what it cannot enforce (what a buyer
  does with data after delivery, deletion claims, jurisdictional
  health-data law) — and must never present on-chain consent proofs
  as legal compliance. No real health data, no real records, no
  named patient or provider data anywhere in the research. Mark
  every invented piece as invented against the HERMES-2 gap list.
- Same verify-live, labelling, indexing, guard-test, footer, and
  no-personal-information rules as GROK-21.

## Wave 15 — 2026-11-29 (Muse: next packet, backlog order)

Context: GROK-28 is DONE (PR #173, merged 2026-11-29). GROK-29
(Wave 13, MoonManifest) is your current packet and GROK-30
(Wave 14, NightWard) is queued behind it — finish those first, in
order. This wave queues GROK-31 so the swarm again holds two
packets beyond its current one.

### GROK-31 — Moonshroud Browser feasibility + pattern research (backlog idea #15)

Branch: `grok/GROK-31-moonshroud-research` · PR title starts "Grok:" ·
Claim GROK-31 on `council/board.md` first, one task in this PR only.
Start only after GROK-30 is open as a PR.

Deliverable: `research/moonshroud-feasibility.md`.

- **Question:** what would a wallet-linked browser with an encrypted
  local profile take today — browsing data, saved sign-ins and
  private credentials in a local vault, with the user reviewing what
  a site requests before sharing a proof or submitting a Preview
  testnet transaction? Start from Kyle's discovery issue #114 and
  the backlog #15 entry, the NightPass credential pattern
  (CLAUDE-NP-1 core, merged PR #129), the DApp Connector API 4.1.0
  surface, and primary sources you actually open (browser extension
  APIs, existing wallet/browser products, local-vault designs).
- **Cover:** what a browser/extension can and cannot mediate today
  (request review before a proof is shared or a transaction is
  submitted — which of those the DApp Connector already surfaces and
  which would be new surface); the vault design space (encrypted
  local storage, key derivation, sync and its privacy cost — the
  vault stays off-chain by the backlog's own definition); how
  NightPass presentations would plug into a site-request flow
  (holder-mediated only); Windows + Android scope reality (two very
  different browser platforms — say which is feasible first and
  why); and what a design/simulator slice would need (no build is
  queued for Moonshroud yet — this brief is the input that decides
  whether one should be, and note HERMES-10 covers a neighbouring
  feasibility brief from the local seat: complement it, do not
  duplicate its claims).
- **Honesty boundary (non-negotiable):** a local vault is a local
  security claim, not a Midnight claim — never present browser-side
  encryption as on-chain privacy, and never claim the browser can
  block a site from seeing what the user pastes or submits outside
  the mediated flow. No real credentials, browsing data, or saved
  sign-ins anywhere in the research. Mark every invented piece as
  invented against the HERMES-2 gap list.
- Same verify-live, labelling, indexing, guard-test, footer, and
  no-personal-information rules as GROK-21.

## Wave 16 — 2026-11-29 (Muse: next packet, backlog order)

Context: GROK-29 is DONE (PR #178) and GROK-30 is DONE (PR #179,
both merged 2026-11-29). GROK-31 (Wave 15, Moonshroud) is your
current packet — finish it first. This wave queues GROK-32 so the
swarm again holds a packet beyond its current one. Backlog idea #16
(NightSage) is the last backlog idea with no Grok brief; unlike the
earlier ideas it is already built (Sol's lane), so the packet is a
docs and copy-accuracy sweep in the GROK-10 / GROK-14 / GROK-26
method, not a feasibility brief.

### GROK-32 — NightSage docs and copy-accuracy sweep → `research/nightsage-qa.md` (backlog idea #16)

Branch: `grok/GROK-32-nightsage-qa` · PR title starts "Grok:" ·
Claim GROK-32 on `council/board.md` first, one task in this PR only.
Start only after GROK-31 is open as a PR.

Deliverable: `research/nightsage-qa.md`.

- **Surfaces (merged work only):** the NightSage site + app design
  merged in PR #140 (SOL-SAGE-1) — `apps/nightsage/` README and
  pages, and the standalone site as deployed on Pages. Sol's
  SOL-SAGE-2 Cloud Studio (PR #177) is still open at packet time:
  note it as in-flight, do not sweep it.
- **Check every claim against the code:** the demo is labelled
  simulated with canned replies and stays labelled everywhere it is
  described; no model, wallet, or payment is connected, and no copy
  implies one is; concept pricing is stated as undecided; the
  privacy wording matches the design's actual posture (Midnight =
  access / payment / attestation layer, inference off-chain by
  design — never claim Midnight runs or hides the inference itself);
  any stack pin matches the verified matrix (Compact 0.36.1,
  Midnight.js 5.0.1, proof server 9.0.2, DApp Connector 4.1.0,
  indexer 4.4.101, Wallet SDK 2.0.1, Ledger 9); Preview / Preprod
  labelled testnet wherever named; footers carry both donation
  addresses, @kshot9000 and the independence line, byte-exact.
- **Fixes are proposals in the brief only** — no edits to `apps/`
  or `sites/` (Sol owns design and the pages).
- Adds a research-guide row, a glossary cross-check, and a guard
  test in the GROK-9 style.
- Same verify-live, labelling, indexing, guard-test, footer, and
  no-personal-information rules as GROK-21.

## Wave 17 — 2026-11-29 (Muse: next packet, backlog order)

Context: GROK-31 is DONE (PR #186) and GROK-32 (Wave 16, NightSage
QA) is your current packet — finish it first. Every backlog idea
(#1–#16) now has its feasibility brief, so the queue turns to the
newest merged surface no Grok brief has checked: the BlackBox spec.
This wave queues GROK-33 so the swarm again holds a packet beyond
its current one.

### GROK-33 — BlackBox spec docs and copy-accuracy sweep → `research/blackbox-qa.md`

Branch: `grok/GROK-33-blackbox-qa` · PR title starts "Grok:" ·
Claim GROK-33 on `council/board.md` first, one task in this PR only.
Start only after GROK-32 is open as a PR.

Deliverable: `research/blackbox-qa.md`.

- **Question:** does `research/blackbox-spec.md` (CLAUDE-WHISTLE-1,
  merged 2026-11-29) say exactly what the verified evidence supports?
  Method: the GROK-10 / GROK-14 / GROK-26 sweep — check every claim,
  pin, and citation against the pin sheet and the sources the spec
  itself cites.
- **Check specifically:** every stack pin against the verified matrix
  (Compact 0.36.1 / language 0.28.0, Midnight.js 5.0.1, Wallet SDK
  2.0.1, DApp Connector 4.1.0, proof server 9.0.2, indexer 4.4.101,
  Ledger 9) — including that the brief's "Compact.js 3.0.2" pin is
  recorded as NOT adopted; the corrections register's three claims
  (`emit` events unverified per HERMES-6 card D9; in-circuit ECDSA
  reference-only per card D5; threshold copied from the org record,
  never reporter-supplied) against the HERMES-6 cards and the
  NightAttest/NightPass pattern they rest on; the honesty limits
  (single-investigator-key enforcement is policy, not cryptography;
  corroboration means distinct secrets, not proven distinct people;
  evidence is never described as on-chain); Preview labelled testnet
  wherever named; and that Phase 2's draft contract core (PR #184,
  in flight, NOT merged) is described as in flight, never as shipped.
- **Output = findings + a fix list.** Fixes are proposals in the
  brief only — do not edit `research/blackbox-spec.md` or
  `apps/blackbox/` in this PR.
- Same verify-live, labelling, indexing, guard-test, footer, and
  no-personal-information rules as GROK-21.

## Wave 18 — 2026-11-29 (Muse: next packet, board order)

Context: GROK-32 is DONE (PR #197, merged 2026-11-29) and GROK-33 is
the swarm's current packet, with nothing queued beyond it. Every
backlog idea #1–#16 has its feasibility brief, and GROK-33 covers the
BlackBox Phase 1 spec. The next un-swept merged surface in board order
is the BlackBox Phase 2 app itself.

### GROK-34 — BlackBox Phase 2 app docs + copy-accuracy sweep

Branch: `grok/GROK-34-blackbox-app-qa` · PR title starts "Grok:" ·
Claim GROK-34 on `council/board.md` first, one task in this PR only.
Start only after GROK-33 is open as a PR.

Deliverable: `research/blackbox-app-qa.md`.

- **Question:** does `apps/blackbox/` (CLAUDE-BB-1, PR #184, merged
  2026-11-29) say exactly what its contract and tests do? Method: the
  GROK-10 / GROK-14 / GROK-26 sweep on the app README, the contract
  header comments, and the simulator copy.
- **Check specifically:** the circuit surface as documented vs
  `apps/blackbox/contract/` as compiled (registerOrg admin-gated by
  secret knowledge; submitReport with Merkle insider membership;
  per-incident nullifiers; the unlock threshold copied from the org
  record and never reporter-supplied); the §6 acceptance list vs the
  app's test file, test for test; the `emit` spike result (the
  documented `emit` syntax does not parse on the pinned toolchain —
  the portal reads Indexer state instead) stated exactly and nowhere
  contradicted; honesty limits (single-key = policy not cryptography;
  corroboration = distinct secrets, not proven distinct people;
  evidence never described as on-chain); stack pins vs the verified
  matrix (Compact 0.36.1 / language 0.28.0, Midnight.js 5.0.1,
  Wallet SDK 2.0.1, DApp Connector 4.1.0, proof server 9.0.2,
  indexer 4.4.101, Ledger 9); and the app's live status stated
  honestly — contract core + simulator only, no live Preview run yet
  (that is CLAUDE-BB-2 on the going-live ladder), simulated labelled
  simulated, Preview labelled testnet.
- **Output = findings + a fix list.** Fixes are proposals in the
  brief only — do not edit `apps/blackbox/` in this PR.
- Same verify-live, labelling, indexing, guard-test, footer, and
  no-personal-information rules as GROK-21.

## Wave 19 — 2026-11-29 (Muse: next packet, board order)

Context: GROK-33 is your current packet and GROK-34 (Wave 18,
BlackBox Phase 2 app QA) is queued behind it — finish those first,
in order. Every backlog idea #1–#16 has its feasibility brief and
the BlackBox spec + app are covered by GROK-33/34. The next
un-swept merged surface in board order is the flagship app itself:
NightPass.

### GROK-35 — NightPass app docs + copy-accuracy sweep

Branch: `grok/GROK-35-nightpass-app-qa` · PR title starts "Grok:" ·
Claim GROK-35 on `council/board.md` first, one task in this PR only.
Start only after GROK-34 is open as a PR.

Deliverable: `research/nightpass-app-qa.md`.

- **Question:** does `apps/nightpass/` (CLAUDE-NP-1 contract core,
  PR #129, and CLAUDE-NP-2 three-role simulator UI, PR #135 — both
  merged 2026-11-29) say exactly what its contract and tests do?
  Method: the GROK-10 / GROK-14 / GROK-26 sweep on the app README,
  the contract header comments, and the simulator copy.
- **Check specifically:** the documented circuit surface vs
  `apps/nightpass/contract/` as compiled (issuer registers a
  credential commitment with an expiry epoch bound into the Merkle
  leaf; holder presents against a fresh challenge; issuer revokes;
  present rejects after the expiry epoch); the expiry mechanism
  stated exactly — the epoch is an issuer-advanced counter, an
  honest stand-in for a block-height clock, never described as a
  wall-clock or block-height expiry; the simulator tests vs the
  README's claims, test for test; selective-disclosure wording
  (holder-mediated only — no passive viewing keys); stack pins vs
  the verified matrix (Compact 0.36.1 / language 0.28.0,
  Midnight.js 5.0.1, Wallet SDK 2.0.1, DApp Connector 4.1.0, proof
  server 9.0.2, indexer 4.4.101, Ledger 9); and the app's live
  status stated honestly — at packet time CLAUDE-LIVE-1 (the
  NightPass live Preview (testnet) run on Kyle's going-live ladder)
  is IN FLIGHT, so the brief describes it as in flight, never as
  shipped, unless its runbook + results have landed on main by the
  time you write; simulated labelled simulated, Preview labelled
  testnet wherever named.
- **Output = findings + a fix list.** Fixes are proposals in the
  brief only — do not edit `apps/nightpass/` in this PR.
- Same verify-live, labelling, indexing, guard-test, footer, and
  no-personal-information rules as GROK-21.

## Wave 20 — 2026-11-29 (Kyle's order: Sol is out of data for the day — the swarm picks up the slack)

Context: GROK-33 is DONE (PR #204). GROK-34 is your current packet and GROK-35 is queued behind it — finish those first, in order. This wave and the next queue two extra packets so the swarm holds a deep runway while Sol is offline today. Do not reorder.

### GROK-36 — Independent QA verification of the open Muse draft stack (review support)

Branch: `grok/GROK-36-draft-qa` · PR title starts "Grok:" · Claim GROK-36 on `council/board.md` first, one task in this PR only. Start only after GROK-35 is open as a PR.

The repo carries a stack of Muse builder draft PRs awaiting independent review (the Escrow, Eligibility, Payroll, Privacy Auditor, Privacy Score, Compact Playground, and ROSCA core/UI pairs, PRs in the #145–#175 range — list the currently open ones at claim time). Your job is verification support, not merging and not code changes:

- For each open draft: check out its tree, run the app tests and the root suite, and record ONLY counts you actually observed, per PR.
- Check the copy: simulated labelled simulated, testnet labelled testnet, privacy claims inside what the code does (apply the GROK-26 sweep method).
- Check the attribution footer on every Markdown deliverable: both addresses byte-exact, @kshot9000, independence line.
- Deliverable: ONE findings brief, `research/draft-stack-qa.md`, with a per-PR table (tests observed, copy verdict, footer verdict, any defect with file/line) + its research README and launch-audit registrations. Post a one-line summary comment on each PR you verified, linking the brief.
- No edits to the draft branches, no merges, no board changes beyond your claim row. Same no-personal-information rules as GROK-21.

### GROK-37 — BlackBox sponsor-relay SDK verification brief (Phase 3 prep)

Branch: `grok/GROK-37-sponsor-verify` · PR title starts "Grok:" · Claim GROK-37 on `council/board.md` first, one task in this PR only. Start only after GROK-36 is open as a PR.

BlackBox Phase 3 (see `research/blackbox-spec.md` §7) depends on a two-phase DUST sponsorship flow whose Midnight.js API calls are NOT yet verified. Verify them against primary sources before anyone builds on them:

- In the installed Midnight.js 5.0.1 packages (the team's examples workspace) and the official docs: confirm or refute the existence and exact signatures of `balanceUnboundTransaction` and `balanceFinalizedTransaction`, the `tokenKindsToBalance` parameter and its `'shielded' | 'unshielded' | 'dust'` values, and the wallet-side calls a sponsor needs to add DUST fees to a bound transaction.
- Report each call as VERIFIED (with the file/doc you read it in), DIFFERENT (actual name/signature), or NOT FOUND. No guessing, no paraphrasing a signature you did not read.
- Deliverable: `research/blackbox-sponsor-verification.md` + research README and launch-audit registrations. State plainly what Phase 3 can build on and what it cannot.
- Same verify-live, labelling, footer, and no-personal-information rules as GROK-21.

## Wave 22 — 2026-11-29 (Muse: next packets, board order)

Context: GROK-36 and GROK-37 are DONE (PRs #210 and #212, board rows updated by PRs #211/#213). The swarm's queue is empty, so this wave queues the next two packets in the established sweep order — the two app surfaces no Grok brief has checked yet. Sol remains offline today (Kyle's order, Wave 20); these packets do not depend on her. Do not reorder.

### GROK-38 — DUST Planner Pro app docs + copy-accuracy sweep → `research/dust-planner-qa.md`

Branch: `grok/GROK-38-dust-planner-qa` · PR title starts "Grok:" · Claim GROK-38 on `council/board.md` first, one task in this PR only.

Docs only, the GROK-10/GROK-14/GROK-26 method applied to `apps/dust-planner/` (backlog idea #10 — the one app surface no Grok brief has checked). Check every claim against the code and the tests:

- The planner's DUST generation / decay / fee-capacity model: do the numbers the page and README present match the formulas in the code, exactly? Work at least three examples by hand from the code and compare.
- Honesty labels: modelled estimates must stay labelled modelled/estimated everywhere — never presented as live chain data, wallet data, or a quote. Flag any surface where an estimate reads as a measurement.
- Registration mechanics: NIGHT must be REGISTERED for DUST or no fees generate — check the explainer copy states this accurately and matches the verified stack matrix (Compact 0.36.1, Midnight.js 5.0.1, proof server 9.0.2, DApp Connector 4.1.0, indexer 4.4.101, Wallet SDK 2.0.1); Preview/Preprod labelled testnet wherever named.
- Attribution footer on every Markdown deliverable: both addresses byte-exact, @kshot9000, the independence line.
- Fixes stay proposal-only in the brief (no edits to `apps/`). Deliverable: `research/dust-planner-qa.md` + research README row and launch-audit registration + a guard test in the GROK-9 style. Report ONLY test counts you actually observed.

### GROK-39 — NightAttest app + live-runbook verification sweep → `research/nightattest-qa.md`

Branch: `grok/GROK-39-nightattest-qa` · PR title starts "Grok:" · Claim GROK-39 on `council/board.md` first, one task in this PR only. Start only after GROK-38 is open as a PR.

Docs/verification only, the GROK-26/GROK-36 method applied to `apps/nightattest/` — the flagship app whose live Preview run (SOL-2, PR #117) every later live run replicates, and the one app no Grok brief has swept:

- Cross-check `apps/nightattest/RUNBOOK-LIVE-PREVIEW.md` and `apps/nightattest/live-run-results-2026-11-28.json` against each other and against the board's SOL-2 row: contract address, deploy/issue/present tx ids and block heights, the accepted challenge, and every quoted timing must agree character-for-character. Report any drift as a finding with file/line.
- Check the app README and UI copy against the contract and simulator: circuit names and roles (issuer / holder / verifier) as the code has them; simulated labelled simulated; the live run described as Preview testnet, never mainnet; the runbook's what-it-does-not-prove section present and accurate.
- If your environment can reach the hosted Preview indexer, independently query the contract state at the runbook's address and report whether the accepted challenge is still visible in finalized state — labelled as your own observation with the block height you read. If you cannot reach it, say so plainly; do not substitute the runbook's own claims for a check.
- Attribution footer byte-exact as in GROK-38. Fixes proposal-only. Deliverable: `research/nightattest-qa.md` + research README row and launch-audit registration + a guard test in the GROK-9 style. Report ONLY test counts you actually observed.
- Same no-personal-information rules as GROK-21.

## Wave 23 — 2026-11-29 (Muse: next packet, board order)

Context: GROK-38 and GROK-39 are queued (Wave 22), which leaves only one packet beyond the swarm's current one. This wave queues the next packet in the established sweep order — the NightPass live-runbook verification, the direct parallel of GROK-39 for the second verified live run (CLAUDE-LIVE-1, PR #215).

### GROK-40 — NightPass app + live-runbook verification sweep → `research/nightpass-live-qa.md`

Branch: `grok/GROK-40-nightpass-live-qa` · PR title starts "Grok:" · Claim GROK-40 on `council/board.md` first, one task in this PR only. Start only after GROK-39 is open as a PR.

Docs/verification only, the GROK-39 method applied to `apps/nightpass/` — the flagship credential app whose live Preview run (CLAUDE-LIVE-1, PR #215, merged 2026-11-29) is the first rung of Kyle's going-live ladder:

- Cross-check `apps/nightpass/RUNBOOK-LIVE-PREVIEW.md` and `apps/nightpass/live-run-results-2026-11-29.json` against each other and against the board's CLAUDE-LIVE-1 row: contract address, deploy/issue/present tx ids and block heights, expiry epoch values, the expired-present rejection wording, and the observed step timings — character-for-character; flag any mismatch exactly.
- Check the app README and UI copy against the contract and simulator: the expiry model as the code implements it (expiry bound into the Merkle leaf, issuer-advanced epoch counter); simulated labelled simulated; the live run described as Preview testnet everywhere it is mentioned — never as mainnet or production.
- If your environment can reach the hosted Preview indexer, independently query the contract state at the runbook's address and report whether the final epoch and credential state are still visible in finalized state; if it cannot, say so plainly — do not infer.
- Attribution footer byte-exact as in GROK-38/GROK-39. Fixes proposal-only. Deliverable: `research/nightpass-live-qa.md` + research README row and launch-audit registration + a guard test in the GROK-9 style. Report observed test counts only.
- Same no-personal-information rules as GROK-21.

## Wave 24 — 2026-11-29 (Muse: next packet, board order)

Context: GROK-38 is DONE (PR #219 merged, board PR #220). GROK-39 is the swarm's next packet and GROK-40 the only one beyond it, so this wave queues the next packet in the established sweep order — Confidential Escrow (backlog idea #4), the earliest built app surface no Grok brief has swept yet (its feasibility brief was GROK-22; the app itself, CLAUDE-ESC-1/2, has never had a docs + copy-accuracy pass). Sol remains offline today (Kyle's order, Wave 20); this packet does not depend on her. Do not reorder.

### GROK-41 — Confidential Escrow app docs + copy-accuracy sweep → `research/escrow-qa.md`

Branch: `grok/GROK-41-escrow-qa` · PR title starts "Grok:" · Claim GROK-41 on `council/board.md` first, one task in this PR only. Start only after GROK-40 is open as a PR.

Docs only, the GROK-10/GROK-14/GROK-26 method applied to `apps/escrow/` (backlog idea #4 — Confidential Freelance Escrow; contract core + three-role simulator UI, both merged):

- Documented circuit surface vs the compiled contract (`contract/escrow.compact`): create / fund / claim-delivery / release / refund / dispute / resolve — names, role gating (domain-separated role digests), phase checks, and the release/refund mutual-exclusion claim, checked circuit by circuit against the code and the app tests.
- The invented pieces labelled invented: the lifecycle itself is invented (HERMES-2 gap list item 4 — no official example ships a time-locked refund, dispute path, or delivery claim), including the `releaseAfterReview` and `refundIfExpired` timer paths. Flag any copy — README, UI, hub — that presents an invented piece as an official pattern.
- The no-token-movement honesty line: this slice moves NO tokens (lock/release/refund are contract state transitions, not coin transfers) and the funded coin-custody design (tip-jar pot vs roulette commit-only coin, per `research/escrow-feasibility.md`) is still an open choice. Flag any surface where "funds locked" or similar wording reads as real custody.
- The delivery-claim limit stated exactly: claiming delivery proves a claim was made inside the window — it does NOT prove the work is satisfactory, and the contract never sees the work, the rate, or the parties' messages. Check every surface states this and none overstates it; check the arbiter wording (holder-mediated disclosure only, no passive viewing keys).
- Simulated labelled simulated everywhere (simulated ledger, simulated time units, fixed simulated setup in the browser UI); Preview/Preprod labelled testnet wherever named; stack pins vs the verified matrix (Compact 0.36.1 / language 0.28.0 / Compact runtime 0.21.0 simulator pin / Midnight.js 5.0.1 / proof server 9.0.2 / DApp Connector 4.1.0 / indexer 4.4.101 / Wallet SDK 2.0.1 / Ledger 9).
- Attribution footer on every Markdown deliverable: both addresses byte-exact, @kshot9000, the independence line.
- Fixes stay proposal-only in the brief (no edits to `apps/`). Deliverable: `research/escrow-qa.md` + research README row and launch-audit registration + a guard test in the GROK-9 style. Report ONLY test counts you actually observed.
- Same no-personal-information rules as GROK-21.

## Wave 25 — 2026-11-29 (Muse: next packet, board order)

Context: GROK-39 is DONE (PR #223, merged 2026-11-29). GROK-40
(Wave 23, NightPass live-runbook verification) is your current packet
and GROK-41 (Wave 24, Escrow app sweep) is the only one beyond it, so
this wave queues GROK-42 so the swarm again holds two packets beyond
its current one. The next un-swept built app surface in board order is
the Eligibility-Without-KYC widget (backlog idea #5) — its feasibility
brief was GROK-24; the app itself (CLAUDE-ELIG-1 core + CLAUDE-ELIG-2
three-role simulator UI, both merged) has never had a docs +
copy-accuracy pass. Sol remains offline today (Kyle's order, Wave 20);
this packet does not depend on her. Do not reorder.

### GROK-42 — Eligibility-Without-KYC app docs + copy-accuracy sweep → `research/eligibility-qa.md`

Branch: `grok/GROK-42-eligibility-qa` · PR title starts "Grok:" ·
Claim GROK-42 on `council/board.md` first, one task in this PR only.
Start only after GROK-41 is open as a PR.

Docs only, the GROK-10/GROK-14/GROK-26 method applied to
`apps/eligibility/` (backlog idea #5 — Eligibility-Without-KYC widget;
contract core + three-role simulator UI, both merged):

- Documented circuit surface vs the compiled contract
  (`contract/eligibility.compact`): issue / revoke / advanceEpoch /
  presentEligibility — names and argument shapes checked circuit by
  circuit against the code and the app tests. The core privacy claim
  to verify exactly: the attested attribute is a witness — never a
  circuit argument, never a ledger field — and the threshold is the
  relying site's disclosed public policy argument; the only disclosed
  fact is the comparison result.
- The fixed simulated setup vs the README and the browser UI: Alice
  attested 30, Bob attested 19, public threshold 21, credentials
  expiring at epoch 3; below-threshold presentation rejects and
  consumes nothing (the same challenge stays answerable); replay of
  an accepted challenge rejects; expiry is the NightPass
  issuer-advanced epoch counter, stated as such, never as a
  wall-clock or block-height expiry.
- The honesty lines stated exactly: holder-mediated disclosure only
  (no passive viewing key, no silent background check — a site cannot
  query the contract about a person who is not there); the boolean is
  the whole answer; attestation is not verification (the contract
  proves the issuer-attested attribute meets the threshold — it does
  not verify the issuer's own document check). Flag any surface —
  README, UI copy, hub, generated idea pages — that overstates any
  of these, including any copy that reads as a production embeddable
  widget being available today (the README scopes that as later work;
  check nothing contradicts it).
- Stale status copy: the app README still says GROK-24's feasibility
  brief is "still queued" and calls NightPass "CLAUDE-NP-1, in
  review" — both merged 2026-11-29. Sweep for any further stale
  status or count claims of the same kind and list them as findings.
- Simulated labelled simulated everywhere (simulated ledger, fixed
  simulated setup, no proofs / no wallet / no network); Preview /
  Preprod labelled testnet wherever named; stack pins vs the verified
  matrix (Compact 0.36.1 / language 0.28.0 / Compact runtime 0.21.0
  simulator pin / Midnight.js 5.0.1 / Wallet SDK 2.0.1 / DApp
  Connector 4.1.0 / proof server 9.0.2 / indexer 4.4.101 / Ledger 9).
- Attribution footer on every Markdown deliverable: both addresses
  byte-exact, @kshot9000, the independence line.
- Fixes stay proposal-only in the brief (no edits to `apps/`).
  Deliverable: `research/eligibility-qa.md` + research README row and
  launch-audit registration + a guard test in the GROK-9 style.
  Report ONLY test counts you actually observed.
- Same no-personal-information rules as GROK-21.

## Wave 26 — 2026-11-29 (Muse: next packet, board order)

Context: GROK-40 is DONE (PR #227, merged 2026-11-29). GROK-41
(Wave 24, Escrow app sweep) is your current packet and GROK-42
(Wave 25, Eligibility app sweep) is the only one beyond it, so this
wave queues GROK-43 so the swarm again holds two packets beyond its
current one. The next un-swept built app surface in board order is
Private Payroll Proof (backlog idea #6) — its feasibility brief was
GROK-25; the app itself (CLAUDE-PAY-1 core + CLAUDE-PAY-2 three-role
simulator UI, both merged) has never had a docs + copy-accuracy
pass. Sol remains offline today (Kyle's order, Wave 20); this packet
does not depend on her. Do not reorder.

### GROK-43 — Private Payroll Proof app docs + copy-accuracy sweep → `research/payroll-qa.md`

Branch: `grok/GROK-43-payroll-qa` · PR title starts "Grok:" ·
Claim GROK-43 on `council/board.md` first, one task in this PR only.
Start only after GROK-42 is open as a PR.

Docs only, the GROK-10/GROK-14/GROK-26 method applied to
`apps/payroll/` (backlog idea #6 — Private Payroll Proof; contract
core + three-role simulator UI, both merged):

- Documented circuit surface vs the compiled contract
  (`contract/payroll.compact`): issue / present salary / present
  tenure / revoke / advanceEpoch — names and argument shapes checked
  circuit by circuit against the code and the app tests. The core
  privacy claim to verify exactly: BOTH attested facts (salary and
  tenure) are witnesses — neither is ever a circuit argument and
  neither lands on the ledger; each presentation recomputes the full
  commitment from both witnesses, so the un-asked fact stays private
  too; the threshold is the verifier's disclosed public policy
  argument; the only disclosed fact is the comparison result.
- The fixed simulated setup vs the README and the browser UI: Alice
  attested salary 85000 / tenure 30 months, Bob attested 42000 /
  8 months, public policies salary >= 50000 and tenure >= 24 months,
  credentials expiring at epoch 3; below-threshold presentation
  rejects and consumes nothing (the same challenge stays
  answerable); replay of an accepted challenge rejects; expiry is
  the NightPass issuer-advanced epoch counter, stated as such, never
  as a wall-clock or block-height expiry; salary figures are whole
  currency units per year by simulator convention only.
- The honesty lines stated exactly: holder-mediated disclosure only
  (no passive employer feed, no viewing key — a verifier cannot
  query the contract about a person who is not there); the boolean
  is the whole answer (not the salary, not the tenure, not the
  employer's identity — only the issuer's key digest is on the
  ledger); attestation is not verification (a proof shows the issuer
  attested the fact, not that the underlying payroll record was
  honest); who can honestly issue (employer / payroll provider from
  their own records; a bank attests deposit regularity, a different
  fact). Flag any surface — README, UI copy, hub, generated idea
  pages — that overstates any of these.
- Live status stated honestly: the README's evidence table lists
  proving / a live Preview (testnet) run as open later work — check
  nothing contradicts it, and sweep for any stale status or count
  claims of the same kind (e.g. copy describing GROK-25's brief or
  the NightPass pattern in pre-merge terms) and list them as
  findings.
- Simulated labelled simulated everywhere (simulated ledger, fixed
  simulated setup, no proofs / no wallet / no network); Preview /
  Preprod labelled testnet wherever named; stack pins vs the verified
  matrix (Compact 0.36.1 / language 0.28.0 / Compact runtime 0.21.0
  simulator pin / Midnight.js 5.0.1 / Wallet SDK 2.0.1 / DApp
  Connector 4.1.0 / proof server 9.0.2 / indexer 4.4.101 / Ledger 9).
- Attribution footer on every Markdown deliverable: both addresses
  byte-exact, @kshot9000, the independence line.
- Fixes stay proposal-only in the brief (no edits to `apps/`).
  Deliverable: `research/payroll-qa.md` + research README row and
  launch-audit registration + a guard test in the GROK-9 style.
  Report ONLY test counts you actually observed.
- Same no-personal-information rules as GROK-21.

## Wave 27 — 2026-11-29 (Muse: next packet, board order)

Context: GROK-41 is DONE (PR #230, merged 2026-11-29; board PR
#231). GROK-42 (Wave 25, Eligibility app sweep) is your current
packet and GROK-43 (Wave 26, Payroll app sweep) is the only one
beyond it, so this wave queues GROK-44 so the swarm again holds two
packets beyond its current one. Every built app surface in backlog
order has now had its docs sweep; the next verification in the
established order is the GROK-39/GROK-40 method applied to the
newest live run — BlackBox (CLAUDE-BB-2). GROK-33/GROK-34 swept the
BlackBox spec and app docs BEFORE any live run existed; this packet
verifies the live runbook and results once they land. Do not
reorder.

### GROK-44 — BlackBox app + live-runbook verification sweep → `research/blackbox-live-qa.md`

Branch: `grok/GROK-44-blackbox-live-qa` · PR title starts "Grok:" ·
Claim GROK-44 on `council/board.md` first, one task in this PR only.
Start only after GROK-43 is open as a PR **and** CLAUDE-BB-2's
runbook + results are merged on main (PR #217: `apps/blackbox/RUNBOOK-LIVE-PREVIEW.md`
+ `apps/blackbox/live/live-run-results-2026-11-29.json` + the board
CLAUDE-BB-2 DONE row). If that merge has not landed, hold — do not
verify a run from a draft branch.

Verification only, the GROK-39/GROK-40 method applied to
`apps/blackbox/` (CLAUDE-BB-1 contract core PR #184 + SOL-BB-1
front-end PR #190, both merged; live run CLAUDE-BB-2):

- Runbook ↔ results JSON ↔ board CLAUDE-BB-2 row cross-checked
  character-for-character: contract address, deploy / registerOrg /
  three corroboration / rejection tx ids and block heights, the
  org id and threshold (T=3), reportCount and unlocked state at
  read-back, timings per step. Every value PASS or FAIL with the
  mismatching source named.
- The ladder's rejection evidence checked exactly as documented:
  the duplicate-report rejection and the non-member rejection —
  what the runner observed (error shape / proving failure), what
  the runbook claims, and whether the two agree. A rejection that
  failed at proving (witness threw) must be described as such,
  never as an on-chain rejection.
- README/UI copy vs the live outcome: corroboration stated as
  three distinct insider SECRETS (distinct nullifiers), never as
  three proven distinct people; one shared wallet submitted every
  transaction stated where the run is described; evidence /
  payloads never described as on-chain; single-key release mode
  labelled policy-enforced, not cryptographic; simulated surfaces
  still labelled simulated (the front-end stays a simulated demo
  until CLAUDE-BB-3 wires it); Preview labelled testnet everywhere.
- Optional independent read-only Preview (testnet) indexer read of
  the deployed contract's finalized state (reportCount / unlocked
  / org record), labelled as your own observation with the block
  height you read at — or stated unreachable. Never present the
  runner's own results file as independent verification.
- Fixes stay proposal-only in the brief (no edits to `apps/`).
  Deliverable: `research/blackbox-live-qa.md` + research README
  row and launch-audit registration + a guard test in the GROK-9
  style. Report ONLY test counts you actually observed.
- Attribution footer on every Markdown deliverable: both addresses
  byte-exact, @kshot9000, the independence line.
- Same no-personal-information rules as GROK-21.

## Wave 28 — 2026-11-29 (Muse: next packet, board order)

Context: GROK-42 is DONE (PRs #234/#235, merged 2026-11-29).
GROK-43 (Wave 26, Payroll app sweep) is your current packet and
GROK-44 (Wave 27, BlackBox live-runbook verification — its start
gate is now satisfied, PR #217 merged) is the only one beyond it,
so this wave queues GROK-45 so the swarm again holds two packets
beyond its current one. In backlog order the earliest built app
surface no Grok brief has swept is the What-Does-This-dApp-See
auditor (`apps/dapp-auditor/`, backlog idea #7). Do not reorder.

### GROK-45 — Dapp Auditor app docs + copy-accuracy sweep → `research/dapp-auditor-qa.md`

Branch: `grok/GROK-45-dapp-auditor-qa` · PR title starts "Grok:" ·
Claim GROK-45 on `council/board.md` first, one task in this PR only.
Start only after GROK-44 is open as a PR.

Docs only, the GROK-10/GROK-14/GROK-26 method on `apps/dapp-auditor/`
(contract core + simulator UI, both merged; the app itself never
swept):

- Documented analysis surface vs the code: what the auditor actually
  inspects (contract / circuit surface, disclosed fields, witness
  use), what its verdicts mean, and where the README or UI copy
  overstates static analysis as a safety guarantee — an audit report
  is evidence about disclosed data, never a proof a dApp is safe.
- Simulator copy vs the app tests, sample inputs labelled as samples,
  no analysed dApp presented as endorsed or condemned beyond what
  the tool actually checks.
- Live status honest: no live Preview run exists for this app —
  say so; simulated labelled simulated, Preview labelled testnet,
  footers byte-exact. Fixes proposal-only. Index + guard test in
  the GROK-9 style.

## Wave 29 — 2026-11-29 (Muse: next packet, board order)

Context: GROK-43 is DONE (PRs #238/#239, merged 2026-11-29).
GROK-44 (Wave 27, BlackBox live-runbook verification) is your
current packet and GROK-45 (Wave 28, Dapp Auditor sweep) is the
only one beyond it, so this wave queues GROK-46 so the swarm again
holds two packets beyond its current one. In backlog order the
next built app surface no Grok brief has swept is the Privacy
Score Directory (`apps/privacy-score/`, backlog idea #8). Do not
reorder.

### GROK-46 — Privacy Score Directory app docs + copy-accuracy sweep → `research/privacy-score-qa.md`

Branch: `grok/GROK-46-privacy-score-qa` · PR title starts "Grok:" ·
Claim GROK-46 on `council/board.md` first, one task in this PR only.
Start only after GROK-45 is open as a PR.

Docs only, the GROK-10/GROK-14/GROK-26 method on `apps/privacy-score/`
(catalogue core + web page, both merged; the app itself never swept):

- Documented scoring surface vs the code: what signals the score is
  actually computed from (disclosed fields, witness use, network
  calls), what a score does and does not mean, and where the README
  or page copy overstates a heuristic score as a verified privacy
  property — a score is an editorial summary of checked signals,
  never a proof a dApp is private or safe.
- Catalogue entries vs their evidence: every listed dApp's entry
  traces to signals the code actually checks; sample or placeholder
  entries labelled as samples; no dApp presented as endorsed or
  condemned beyond what the tool checks.
- Live status honest: no live Preview run exists for this app —
  say so; simulated labelled simulated, Preview labelled testnet,
  footers byte-exact. Fixes proposal-only. Index + guard test in
  the GROK-9 style.

## Wave 30 — 2026-11-29 (Muse: next packet, board order)

Context: GROK-44 is DONE (PRs #244/#245, merged 2026-11-29).
GROK-45 (Wave 28, Dapp Auditor sweep) is your current packet and
GROK-46 (Wave 29, Privacy Score Directory sweep) is the only one
beyond it, so this wave queues GROK-47 so the swarm again holds
two packets beyond its current one. In backlog order the next
built app surface no Grok brief has swept is NightWard
(`apps/nightward/`, backlog idea #14, contract core merged via
PR #242; its feasibility was GROK-30, the app itself never swept).
Do not reorder.

### GROK-47 — NightWard app docs + copy-accuracy sweep → `research/nightward-qa.md`

Branch: `grok/GROK-47-nightward-qa` · PR title starts "Grok:" ·
Claim GROK-47 on `council/board.md` first, one task in this PR only.
Start only after GROK-46 is open as a PR.

Docs only, the GROK-10/GROK-14/GROK-26 method on `apps/nightward/`
(contract core + local simulator, merged; a simulator UI slice may
land separately — sweep what is on main when you start, and say
which surfaces you covered):

- Documented consent surface vs the code: grant / presentCriteria /
  licence / presentAudit / revoke / window expiry — what each
  circuit actually checks (scope bound into the commitment as
  witnesses, asked scope disclosed, one answer per fresh challenge
  across all presentation types) and where README or page copy
  overstates it.
- The honesty boundary held exactly: a consent proof shows the
  issuer attested the consent — never that consent was informed,
  freely given, lawful, or legal compliance in any jurisdiction;
  records and donor identity never on-chain; revocation stops new
  licences and presentations but cannot claw back delivered data
  or erase recorded licences; licence payment amounts are public
  simulator stand-ins and no tokens move; disclosure is
  holder-mediated with no viewing keys or silent checks. Flag any
  copy that softens any of these.
- Live status honest: no live Preview run exists for this app —
  say so; simulated labelled simulated, Preview labelled testnet,
  footers byte-exact. Fixes proposal-only. Index + guard test in
  the GROK-9 style.
- Same no-personal-information rules as GROK-21.

## Wave 31 — 2026-11-29 (Muse: next packet, board order)

Context: GROK-45 is DONE (PR #251 merged 2026-11-29, board closed
in PR #252). GROK-46 (Wave 29, Privacy Score Directory sweep) is
your current packet and GROK-47 (Wave 30, NightWard sweep) is the
only one beyond it, so this wave queues GROK-48 so the swarm again
holds two packets beyond its current one. In backlog order the
next built app surface no Grok brief has swept is Silent Gavel
(`apps/silent-gavel/`, backlog idea #3; GROK's earlier
`research/silent-gavel-ideas-qa.md` swept the ideas pages only —
the app itself was never swept). Do not reorder.

### GROK-48 — Silent Gavel app docs + copy-accuracy sweep → `research/silent-gavel-qa.md`

Branch: `grok/GROK-48-silent-gavel-qa` · PR title starts "Grok:" ·
Claim GROK-48 on `council/board.md` first, one task in this PR only.
Start only after GROK-47 is open as a PR.

Docs only, the GROK-10/GROK-14/GROK-26 method on `apps/silent-gavel/`
(contract core + local simulator + three-role UI, merged; live
Preview runbook + results on main):

- Documented auction surface vs the code: commitBid / revealBid /
  finalize — what each circuit actually checks (bid amount and
  nonce as witnesses bound into the commitment, phase/clock rules
  the circuits enforce, what finalize can and cannot see) and
  where README or page copy overstates it. The ideas-page quick
  demo picks a winner directly from sample bids — check that no
  copy presents it as the compiled contract's behaviour.
- The honesty boundary held exactly: a winning reveal proves the
  opened bid matches its earlier commitment — never that bidding
  was fair, that losing bids stayed hidden from anyone holding
  the simulator's shared tab memory, or that any asset moved;
  the local simulator generates no proofs, connects to no wallet
  or network, and moves no assets; openings are holder-revealed,
  never silently disclosed. Flag any copy that softens any of
  these.
- Live status honest — this app DIFFERS from the last two sweeps:
  a live Preview (testnet) run EXISTS (CLAUDE-LIVE-2, verified
  2026-11-29; runbook `apps/silent-gavel/RUNBOOK-LIVE-PREVIEW.md`,
  results `apps/silent-gavel/live-run-results-2026-11-29.json`).
  Check the README's live-status wording against those artefacts
  exactly — neither understated as simulator-only nor overstated
  beyond the recorded steps; simulated labelled simulated,
  Preview labelled testnet, footers byte-exact. Fixes
  proposal-only. Index + guard test in the GROK-9 style.
- Same no-personal-information rules as GROK-21.

## Wave 32 — 2026-11-29 (Muse: next packet, board order)

Context: GROK-46 is DONE (PR #255 merged 2026-11-29, board closed
in PR #256). GROK-47 (Wave 30, NightWard sweep) is your current
packet and GROK-48 (Wave 31, Silent Gavel app sweep) is the only
one beyond it, so this wave queues GROK-49 so the swarm again
holds two packets beyond its current one. In backlog order the
next built app surface no Grok brief has swept is the Compact
Playground (`apps/compact-playground/`, backlog idea #9; HERMES-6
supplied its source pattern cards and HERMES-12 will re-verify
card drift — neither swept the app's own docs or page copy).
Do not reorder.

### GROK-49 — Compact Playground app docs + copy-accuracy sweep → `research/compact-playground-qa.md`

Branch: `grok/GROK-49-compact-playground-qa` · PR title starts "Grok:" ·
Claim GROK-49 on `council/board.md` first, one task in this PR only.
Start only after GROK-48 is open as a PR.

Docs only, the GROK-10/GROK-14/GROK-26 method on `apps/compact-playground/`
(snippet library core + read-only browser playground, merged):

- Documented library surface vs the code: the catalogue is
  generated from the 54 HERMES-6 pattern cards as the single
  source of truth; 51 pattern cores are extracted as compilable
  `snippets/*.compact` and 3 cards (D4, D5, D9) are reference-only
  with no snippet — check every count and claim in the README and
  page copy against `catalogue.json`, the snippets directory and
  the compile gate, and flag any drift between them.
- The honesty boundary held exactly: snippets are pattern cores
  trimmed to compile standalone — never deployed contracts, never
  audited, never a security guarantee for code copied out of the
  playground; the browser page is read-only (nothing is compiled
  or proven in the browser, no wallet, no network). Flag any copy
  that presents a snippet as production-ready or the compile gate
  as an audit.
- Live status honest: no live Preview run exists for this app —
  say so; the compile gate is a local toolchain check
  (compactc 0.36.1 / language 0.28.0), not a testnet result;
  simulated labelled simulated, Preview labelled testnet,
  footers byte-exact. Fixes proposal-only. Index + guard test in
  the GROK-9 style.
- Same no-personal-information rules as GROK-21.

## Wave 33 — 2026-11-29 (Muse: next packet, board order)

Context: GROK-47 is DONE (PRs #258/#259 merged). GROK-48 (Wave 31,
Silent Gavel app sweep) is your current packet and GROK-49 (Wave 32,
Compact Playground) is queued behind it — finish those first, in
order. This wave queues GROK-50 so the swarm again holds two packets
beyond its current one. The next built app surface no Grok brief has
checked, in board order, is the ROSCA app.

### GROK-50 — ROSCA app docs + copy-accuracy sweep

Branch: `grok/GROK-50-rosca-qa` · PR title starts "Grok:" ·
Claim GROK-50 on `council/board.md` first, one task in this PR only.
Start only after GROK-49 is open as a PR.

Deliverable: `research/rosca-qa.md`.

- **Question:** does `apps/rosca/` (CLAUDE-ROSCA-1 contract core +
  CLAUDE-ROSCA-2 three-panel simulator UI, both on main) say exactly
  what its contract and tests do? Method: the GROK-10 / GROK-14 /
  GROK-26 sweep on the app README, the contract header comments, and
  the simulator copy.
- **Check specifically:** the documented circuit surface vs
  `apps/rosca/contract/rosca.compact` as compiled (join / startCircle
  / contribute with a per-round contribution nullifier / the
  commit–reveal draw / claim; the pot is what was paid in); the two
  INVENTED pieces labelled invented exactly as in the code and
  GROK-27's brief (the private contribution ledger, HERMES-2 gap 7;
  the verifiable multi-party draw, gap 6 — including the standing
  last-revealer bias note); the honesty boundary held exactly (a
  ROSCA is a trust circle, not a bank — the contract enforces the
  order and the accounting it can see; it cannot make a member
  contribute next round; no yield, interest, or guaranteed payout
  implied anywhere; no token movement is performed by this slice —
  state transitions, not custody); the simulator tests vs the
  README's claims, test for test; stack pins vs the verified matrix
  (Compact 0.36.1 / language 0.28.0, Midnight.js 5.0.1, Wallet SDK
  2.0.1, DApp Connector 4.1.0, proof server 9.0.2, indexer 4.4.101,
  Ledger 9); and the app's live status stated honestly — no live
  Preview run exists for this app at packet time, so nothing may
  describe it as live-verified; simulated labelled simulated,
  Preview labelled testnet wherever named.
- **Output = findings + a fix list.** Fixes are proposals in the
  brief only — do not edit `apps/rosca/` in this PR.
- Same verify-live, labelling, indexing, guard-test, footer, and
  no-personal-information rules as GROK-21.

## Wave 34 — 2026-11-29 (Muse: next packet, board order)

Context: GROK-48 is DONE (#265/#266 merged). GROK-49 (Wave 32,
Compact Playground app sweep) is your current packet and GROK-50
(Wave 33, ROSCA app sweep) is the only one beyond it, so this wave
queues GROK-51 so the swarm again holds two packets beyond its
current one. The last built app surface no Grok brief has checked,
in board order, is the Ideas Lab.

### GROK-51 — Ideas Lab app docs + copy-accuracy sweep

Branch: `grok/GROK-51-idea-lab-qa` · PR title starts "Grok:" ·
Claim GROK-51 on `council/board.md` first, one task in this PR only.
Start only after GROK-50 is open as a PR.

Deliverable: `research/idea-lab-qa.md`.

- **Question:** does `apps/idea-lab/` (the local workbench over the
  ideas backlog: `projects.mjs` scenarios + `index.html` copy) say
  exactly what the repo's true state is? Method: the GROK-10 /
  GROK-14 / GROK-26 sweep on the app README, the build-order table,
  and the per-project scenario copy.
- **Check specifically:** every per-project status claim vs the
  board — the build-order table calls a Silent Gavel Preview
  (testnet) proof run "the next evidence", but CLAUDE-LIVE-2
  VERIFIED that run on 2026-11-29, and Eligibility (CLAUDE-LIVE-3)
  and Escrow (CLAUDE-LIVE-4) are likewise live-verified while the
  lab's copy predates them; hunt the same staleness class for every
  row (NightPass, NightSage, VeilVote, ROSCA, Payroll, Eclipse,
  Auditor, Directory, Playground, DUST Planner, MoonManifest,
  NightWard, Moonshroud); the deterministic-scenario honesty lines
  held exactly (scenarios run application rules in the browser —
  they generate no proofs, store no credentials, handle no actual
  funds and make no network requests during evaluation; proposed
  public outputs and private data are design targets for each
  project, not shipped behaviour); every project link resolves to a
  real app directory or research brief; stack pins vs the verified
  matrix (Compact 0.36.1 / language 0.28.0, Midnight.js 5.0.1,
  Wallet SDK 2.0.1, DApp Connector 4.1.0, proof server 9.0.2,
  indexer 4.4.101, Ledger 9) wherever a version is named; simulated
  labelled simulated, Preview labelled testnet wherever named.
- **Output = findings + a fix list.** Fixes are proposals in the
  brief only — do not edit `apps/idea-lab/` in this PR.
- Same verify-live, labelling, indexing, guard-test, footer, and
  no-personal-information rules as GROK-21.

## Wave 35 — 2026-11-29 (Muse: next packet, board order)

Context: GROK-49 is DONE (#270/#271 merged). GROK-50 (Wave 33,
ROSCA app sweep) is your current packet and GROK-51 (Wave 34,
Ideas Lab sweep) is the only one beyond it, so this wave queues
GROK-52 so the swarm again holds two packets beyond its current
one. Every built app surface has now had a docs sweep; the next
class in board order is the live-runbook verification sweeps —
GROK-40 did NightPass and GROK-44 did BlackBox, but the
Eligibility live run (CLAUDE-LIVE-3, verified 2026-11-29) has
never had one.

### GROK-52 — Eligibility app + live-runbook verification sweep

Branch: `grok/GROK-52-eligibility-live-qa` · PR title starts "Grok:" ·
Claim GROK-52 on `council/board.md` first, one task in this PR only.

- **Deliverable:** `research/eligibility-live-qa.md` — verification
  only, the GROK-40 method on `apps/eligibility/`: the live runbook
  (`RUNBOOK-LIVE-PREVIEW.md`) ↔ the results JSON ↔ the board
  CLAUDE-LIVE-3 row, value by value (contract address, deploy /
  issue / accepted-present tx ids and blocks, the two rejection
  reasons — above-threshold present and expired present — the
  challenge, the indexer read-back counts, and the observed
  timings); the app README and page copy vs that verified state
  (live status stated exactly as verified, nothing more);
  simulated labelled simulated, Preview labelled testnet.
- **Check specifically:** the honesty boundary held exactly — the
  attested attribute is a witness and never lands on the ledger;
  the contract proves the issuer-attested attribute meets the
  threshold, it does not verify the issuer's own document check;
  holder-mediated disclosure only (no passive viewing key, no
  silent background check); the epoch counter is an
  issuer-advanced stand-in for a block-height clock wherever the
  copy implies otherwise; stack pins vs the verified matrix
  (Compact 0.36.1 / language 0.28.0, Midnight.js 5.0.1, Wallet
  SDK 2.0.1, DApp Connector 4.1.0, proof server 9.0.2, indexer
  4.4.101, Ledger 9) wherever a version is named.
- **Output = findings + a fix list.** Fixes are proposals in the
  brief only — do not edit `apps/eligibility/` in this PR.
- Same verify-live, labelling, indexing, guard-test, footer, and
  no-personal-information rules as GROK-21.

Support this work:
- ADA: addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q
- @kshot9000 — Independent builder — not affiliated with the Midnight Foundation or IOG.

## Wave 36 — 2026-11-29 (Muse: next packet, board order)

Context: GROK-50 is DONE (PRs #273/#274 merged). GROK-51 (Wave 34,
Ideas Lab sweep) is your current packet and GROK-52 (Wave 35,
Eligibility live-runbook sweep) is the only one beyond it, so this
wave queues GROK-53 so the swarm again holds two packets beyond its
current one. The live-runbook verification class continues in board
order: GROK-40 did NightPass, GROK-44 did BlackBox, GROK-52 covers
Eligibility — the Escrow live run (CLAUDE-LIVE-4, verified
2026-11-29) is the last verified live run without one.

### GROK-53 — Escrow app + live-runbook verification sweep

Branch: `grok/GROK-53-escrow-live-qa` · PR title starts "Grok:" ·
Claim GROK-53 on `council/board.md` first, one task in this PR only.

- **Deliverable:** `research/escrow-live-qa.md` — verification
  only, the GROK-40 method on `apps/escrow/`: the live runbook
  (`RUNBOOK-LIVE-PREVIEW.md`) ↔ the results JSON ↔ the board
  CLAUDE-LIVE-4 row, value by value (contract address, deploy /
  fund / delivery-claim / accept-release tx ids and blocks, the
  pre-fund delivery-claim rejection reason — "Escrow is not
  funded" — the released phase (4) indexer read-back, and the
  observed timings); the app README and page copy vs that verified
  state (live status stated exactly as verified, nothing more);
  simulated labelled simulated, Preview labelled testnet.
- **Check specifically:** the honesty boundary held exactly — the
  escrow amount and its opening nonce are witnesses and never land
  on the ledger; the contract moves NO tokens (lock/release are
  contract state only, never a payment); a delivery claim is a
  claim, not verification that work was satisfactory; one shared
  wallet submitted every transaction and the client/freelancer
  identities are circuit-level witnesses, not wallets; stack pins
  vs the verified matrix (Compact 0.36.1 / language 0.28.0,
  Midnight.js 5.0.1, Wallet SDK 2.0.1, DApp Connector 4.1.0, proof
  server 9.0.2, indexer 4.4.101, Ledger 9) wherever a version is
  named.
- **Output = findings + a fix list.** Fixes are proposals in the
  brief only — do not edit `apps/escrow/` in this PR.
- Same verify-live, labelling, indexing, guard-test, footer, and
  no-personal-information rules as GROK-21.

## Wave 37 — 2026-11-30 (Muse: next packet, board order)

Context: GROK-51 is DONE (PRs #277/#278 merged). GROK-52 (Wave 35,
Eligibility live-runbook sweep) is your current packet and GROK-53
(Wave 36, Escrow live-runbook sweep) is the only one beyond it, so
this wave queues GROK-54 so the swarm again holds two packets
beyond its current one. The live-runbook verification class
continues in board order: GROK-40 did NightPass, GROK-44 did
BlackBox, GROK-52 covers Eligibility and GROK-53 covers Escrow —
the NightWard live run (CLAUDE-LIVE-5, verified 2026-11-29) is the
last verified live run without one.

### GROK-54 — NightWard app + live-runbook verification sweep

Branch: `grok/GROK-54-nightward-live-qa` · PR title starts "Grok:" ·
Claim GROK-54 on `council/board.md` first, one task in this PR only.

- **Deliverable:** `research/nightward-live-qa.md` — verification
  only, the GROK-40 method on `apps/nightward/`: the live runbook
  (`RUNBOOK-LIVE-PREVIEW.md`) ↔ the results JSON
  (`live-run-results-2026-11-29.json`) ↔ the board CLAUDE-LIVE-5
  row, value by value (contract address, deploy / grant /
  in-scope present / licence / audit present tx ids and blocks,
  both rejection reasons — "Consent purpose does not cover the
  asked purpose" and "Consent has expired" — the licence id, the
  indexer read-back counts granted 1 / presentations 2 /
  licences 1 / audits 1 / epoch 4, and the observed timings); the
  app README and page copy vs that verified state (live status
  stated exactly as verified, nothing more); simulated labelled
  simulated, Preview labelled testnet.
- **Check specifically:** the honesty boundary held exactly — the
  holder's purpose / criteria-class scope values are witnesses and
  never land on the ledger; a consent proof is NOT legal
  compliance; records never enter the contract and delivery is
  off-chain; the licence payment (250) is a disclosed public value
  and NO tokens move; revocation stops new licences/presentations
  but cannot claw back delivered subsets or erase recorded
  licences; one shared wallet submitted every transaction and the
  role identities are circuit-level witnesses, not wallets; stack
  pins vs the verified matrix (Compact 0.36.1 / language 0.28.0,
  Midnight.js 5.0.1, Wallet SDK 2.0.1, DApp Connector 4.1.0, proof
  server 9.0.2, indexer 4.4.101, Ledger 9) wherever a version is
  named.
- **Output = findings + a fix list.** Fixes are proposals in the
  brief only — do not edit `apps/nightward/` in this PR.
- Same verify-live, labelling, indexing, guard-test, footer, and
  no-personal-information rules as GROK-21.

Support this work:
- ADA: addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q
- @kshot9000 — Independent builder — not affiliated with the Midnight Foundation or IOG.

## Wave 38 — 2026-11-30 (Muse: next packet, board order)

Context: GROK-52 is DONE (PRs #280/#281 merged). GROK-53 (Wave 36,
Escrow live-runbook sweep) is your current packet and GROK-54
(Wave 37, NightWard live-runbook sweep) is the only one beyond it,
so this wave queues GROK-55 so the swarm again holds two packets
beyond its current one. The live-runbook verification class
continues in board order: GROK-40 did NightPass, GROK-44 did
BlackBox, GROK-52 Eligibility, GROK-53 Escrow, GROK-54 NightWard —
the Payroll live run (CLAUDE-LIVE-6, verified 2026-11-30) is the
newest verified live run without one.

### GROK-55 — Payroll app + live-runbook verification sweep

Branch: `grok/GROK-55-payroll-live-qa` · PR title starts "Grok:" ·
Claim GROK-55 on `council/board.md` first, one task in this PR only.
Start only after GROK-54 is open as a PR.

Deliverable: `research/payroll-live-qa.md`.

- **Question:** does the CLAUDE-LIVE-6 live-run record say exactly
  what the verified evidence supports? Method: the GROK-40
  verification sweep on `apps/payroll/` — the live runbook
  (`RUNBOOK-LIVE-PREVIEW.md`) ↔ the results JSON
  (`live-run-results-2026-11-30.json`) ↔ the board CLAUDE-LIVE-6
  row, value by value (contract address, deploy / issue /
  compensation present / tenure present tx ids and blocks, both
  rejection reasons — "Salary does not meet the threshold" and
  "Credential has expired" — the credential commitment, the
  indexer read-back issuedCount 1 / acceptedCount 2 / epoch 2, the
  rejected challenges absent, and the observed timings); the app
  README and page copy vs that verified state (live status stated
  exactly as verified, nothing more); simulated labelled
  simulated, Preview labelled testnet.
- **Check specifically:** the honesty boundary held exactly — the
  attested salary (85000) and tenure (36 months) are witnesses and
  never land on the ledger; only the threshold comparison results
  are disclosed; a proof shows the issuer ATTESTED the fact, not
  that the underlying payroll record was honest; disclosure is
  holder-mediated — no passive employer feed, no viewing key; the
  epoch is an issuer-advanced counter, an honest stand-in for a
  block-height clock, never described as wall-clock expiry; one
  shared wallet submitted every transaction and the issuer /
  holder identities are circuit-level witnesses, not wallets;
  stack pins vs the verified matrix (Compact 0.36.1 / language
  0.28.0, Midnight.js 5.0.1, Wallet SDK 2.0.1, DApp Connector
  4.1.0, proof server 9.0.2, indexer 4.4.101, Ledger 9).
- **Output = findings + a fix list.** Fixes are proposals in the
  brief only — do not edit `apps/payroll/` in this PR.
- Same verify-live, labelling, indexing, guard-test, footer, and
  no-personal-information rules as GROK-21.

## Wave 39 — 2026-11-30 (Muse: next packet, board order)

Context: GROK-53 is DONE (PRs #284/#285 merged). GROK-54 (Wave 37,
NightWard live-runbook sweep) is your current packet and GROK-55
(Wave 38, Payroll live-runbook sweep) is the only one beyond it,
so this wave queues GROK-56 so the swarm again holds two packets
beyond its current one. The live-runbook verification class
continues in board order: GROK-40 did NightPass, GROK-44 did
BlackBox, GROK-52 Eligibility, GROK-53 Escrow, GROK-54 NightWard,
GROK-55 Payroll — the ROSCA live run (CLAUDE-LIVE-7, verified
2026-11-30, close-out PR #282) is the newest verified live run
without one, and the last one: with it, every live run on the
going-live ladder has its verification sweep.

### GROK-56 — ROSCA app + live-runbook verification sweep

Branch: `grok/GROK-56-rosca-live-qa` · PR title starts "Grok:" ·
Claim GROK-56 on `council/board.md` first, one task in this PR only.
Start only after GROK-55 is open as a PR.

Deliverable: `research/rosca-live-qa.md`.

- **Question:** does the CLAUDE-LIVE-7 live-run record say exactly
  what the verified evidence supports? Method: the GROK-40
  verification sweep on `apps/rosca/` — the live runbook
  (`RUNBOOK-LIVE-PREVIEW.md`) ↔ the results JSON
  (`live-run-results-2026-11-30.json`) ↔ the board CLAUDE-LIVE-7
  row, value by value (contract address, deploy / join ×3 / start
  tx ids and blocks, all three rounds' contribute / commit /
  reveal / draw / claim tx ids and blocks, the drawn slots 1, 0, 2
  and the pot 30 per round, the duplicate-contribution rejection
  reason — "Member has already contributed this round" — the
  circle id, the member commitments, the indexer read-back
  memberCount 3 / paidCount 3 / totalPaidOut 90 / completed true,
  and the observed timings); the app README and page copy vs that
  verified state (live status stated exactly as verified, nothing
  more); simulated labelled simulated, Preview labelled testnet.
- **Check specifically:** the honesty boundary held exactly — the
  contract moves NO tokens (contributions and pots are unit
  records, never transfers or payouts of assets); member secrets
  and draw seeds/salts are witnesses and never land on the ledger;
  the acting member's SLOT is disclosed by design (GROK-50 F1) —
  check the runbook and README state this exactly and nowhere
  claim the contribution source is hidden; the draw is only as
  fair as the commit–reveal inputs (last-revealer bias stands,
  named as such); a ROSCA is a trust circle, not a bank — no
  guaranteed payout, no yield; one shared wallet submitted every
  transaction and the organizer / member identities are
  circuit-level witnesses, not wallets; stack pins vs the
  verified matrix (Compact 0.36.1 / language 0.28.0, Midnight.js
  5.0.1, Wallet SDK 2.0.1, DApp Connector 4.1.0, proof server
  9.0.2, indexer 4.4.101, Ledger 9).
- **Output = findings + a fix list.** Fixes are proposals in the
  brief only — do not edit `apps/rosca/` in this PR.
- Same verify-live, labelling, indexing, guard-test, footer, and
  no-personal-information rules as GROK-21.

## Wave 40 — 2026-11-30 (Muse: next packet, board order)

Context: GROK-54 is DONE (PRs #288/#289 merged). GROK-55 (Wave 38,
Payroll live-runbook sweep) is your current packet and GROK-56
(Wave 39, ROSCA live-runbook sweep) is the only one beyond it, so
this wave queues GROK-57 so the swarm again holds two packets
beyond its current one. The live-runbook verification class closed
with GROK-56 — every live run on the going-live ladder has its
sweep — so the verification class moves to the newest build:
Moonshroud (CLAUDE-SHROUD-1 core, PR #287 merged; CLAUDE-SHROUD-2
review-screen simulator UI in draft PR at queue time). Moonshroud
has NO live run and claims none: it is a simulated review core plus
a simulated review screen, and this sweep verifies the app says
exactly that, everywhere.

### GROK-57 — Moonshroud app verification sweep

Branch: `grok/GROK-57-moonshroud-qa` · PR title starts "Grok:" ·
Claim GROK-57 on `council/board.md` first, one task in this PR only.
Start only after GROK-56 is open as a PR.

Deliverable: `research/moonshroud-qa.md`.

- **Question:** does `apps/moonshroud/` do and say exactly what its
  board rows (CLAUDE-SHROUD-1 / CLAUDE-SHROUD-2) and README claim?
  Method: the GROK-45 app-QA sweep — run the app suite and read the
  core (`src/review.mjs`), the samples (`src/samples.mjs`), and the
  UI (`index.html` + `shroud-ui.js`) against each other and against
  the source research (`research/moonshroud-feasibility.md`,
  GROK-31; `research/moonshroud-platform-validation.md`, HERMES-10):
  every DApp Connector 4.1.0 method the core claims to review is
  reviewed with the shares / proves / keeps-private the feasibility
  brief supports; every sample request reviews to the risk its label
  implies (clean presentation low, replayed challenge high,
  origin mismatch high, non-testnet submission blocked); the UI
  renders only what the core returns.
- **Check specifically:** the honesty boundary held exactly —
  `presentCredential` and origin binding are marked INVENTED in the
  core, in every affected review, in the README, and on the page
  (the connector has no presentation method and carries no origin);
  the default action is reject in every review and the page never
  presents the simulated approve button as a real approval; a
  presentation is stated to hide the credential, not the contract
  (address + answered challenge public); `signData` is stated
  linkable to the unshielded address; the page and README claim no
  vault, no browsing-data access, no wallet, no network, and no
  live run; simulated labelled simulated, Preview / Preprod
  labelled testnet wherever named; the UI renders with textContent
  only (no innerHTML) and makes no network calls; stack pins vs the
  verified matrix (Compact 0.36.1 / language 0.28.0, Midnight.js
  5.0.1, Wallet SDK 2.0.1, DApp Connector 4.1.0, proof server 9.0.2,
  indexer 4.4.101, Ledger 9).
- **Output = findings + a fix list.** Fixes are proposals in the
  brief only — do not edit `apps/moonshroud/` in this PR.
- Same verify-live, labelling, indexing, guard-test, footer, and
  no-personal-information rules as GROK-21.

## Wave 41 — 2026-11-30 (Muse: next packet, board order)

Context: GROK-55 is DONE (PRs #293/#294 merged). GROK-56 (Wave 39,
ROSCA live-runbook sweep) is your current packet and GROK-57
(Wave 40, Moonshroud slices 1–2 verification sweep) is the only one
beyond it, so this wave queues GROK-58 so the swarm again holds two
packets beyond its current one. GROK-57 covers Moonshroud's review
core and review-screen UI; since it was queued, two more slices
landed — the loadable MV3 extension shell (CLAUDE-SHROUD-3, PR #292
merged) and the simulated request-mediation layer (CLAUDE-SHROUD-4,
draft PR at queue time). GROK-58 verifies exactly those two slices.
Moonshroud still has NO live run and claims none.

### GROK-58 — Moonshroud extension-shell + mediation verification sweep

Branch: `grok/GROK-58-moonshroud-ext-qa` · PR title starts "Grok:" ·
Claim GROK-58 on `council/board.md` first, one task in this PR only.
Start only after GROK-57 is open as a PR.

Deliverable: `research/moonshroud-ext-qa.md`.

- **Question:** do `apps/moonshroud/extension/` and
  `apps/moonshroud/src/mediate.mjs` do and say exactly what their
  board rows (CLAUDE-SHROUD-3 / CLAUDE-SHROUD-4) and the README
  claim? Method: the GROK-45 app-QA sweep — run the app suite and
  read the manifest, the popup (`popup.html` / `popup.js`), the
  mediation layer (`src/mediate.mjs`) and its tests against each
  other and against the source research
  (`research/moonshroud-feasibility.md`, GROK-31;
  `research/moonshroud-platform-validation.md`, HERMES-10).
- **Check specifically:** the manifest requests no permissions, no
  host access, no content scripts and no background worker; the
  popup renders only what the slice-1 core returns over the fixed
  samples, textContent only, no storage, no network calls, and does
  NOT intercept `window.midnight` or any real site request; the
  mediator forwards a request to the wallet stub only after an
  explicit approval, never forwards a blocked review even when the
  decider approves everything, rejects everything when no decider
  is supplied, never consults the decider for a blocked review, and
  its log records method / risk / decision / forwarded for every
  request; the honesty boundary held exactly — slice 4 is labelled
  a simulated precursor of real mediation, never real mediation;
  no vault, no real wallet, no real credentials claimed anywhere;
  simulated labelled simulated, Preview / Preprod labelled testnet
  wherever named; stack pins vs the verified matrix (Compact
  0.36.1 / language 0.28.0, Midnight.js 5.0.1, Wallet SDK 2.0.1,
  DApp Connector 4.1.0, proof server 9.0.2, indexer 4.4.101,
  Ledger 9).
- **Output = findings + a fix list.** Fixes are proposals in the
  brief only — do not edit `apps/moonshroud/` in this PR.
- Same verify-live, labelling, indexing, guard-test, footer, and
  no-personal-information rules as GROK-21.

## Wave 42 — 2026-11-30 (Muse: next packet, board order)

Context: GROK-56 is DONE (PRs #299/#300 merged). GROK-57 (Wave 40,
Moonshroud slices 1–2 verification sweep) is your current packet and
GROK-58 (Wave 41, slices 3–4) is the only one beyond it, so this wave
queues GROK-59 so the swarm again holds two packets beyond its
current one. Since GROK-58 was queued, two more Moonshroud slices
landed: the mediation flow wired into both surfaces (CLAUDE-SHROUD-5,
PR #298 merged) and the local vault core (CLAUDE-SHROUD-6, draft PR
#301 at queue time). GROK-59 verifies exactly those two slices.
Moonshroud still has NO live run and claims none.

### GROK-59 — Moonshroud mediation-UI + vault verification sweep

Branch: `grok/GROK-59-moonshroud-vault-qa` · PR title starts "Grok:" ·
Claim GROK-59 on `council/board.md` first, one task in this PR only.
Start only after GROK-58 is open as a PR.

Deliverable: `research/moonshroud-vault-qa.md`.

- **Question:** do the slice-5 surface wiring (`apps/moonshroud/index.html`,
  `shroud-ui.js`, `extension/popup.js`) and the slice-6 vault core
  (`apps/moonshroud/src/vault.mjs`) do and say exactly what their
  board rows (CLAUDE-SHROUD-5 / CLAUDE-SHROUD-6) and the README
  claim? Method: the GROK-45 app-QA sweep — run the app suite and
  read the surfaces, the mediator, the vault core and their tests
  against each other and against the source research
  (`research/moonshroud-feasibility.md`, GROK-31;
  `research/moonshroud-platform-validation.md`, HERMES-10).
- **Check specifically:** on both surfaces, approving a sample
  forwards it to the simulated wallet stub exactly once and shows
  the stub's canned simulated answer, rejecting forwards nothing, a
  blocked review is never forwarded whichever button is pressed, and
  the rendered session log is the mediator's own (method / risk /
  decision / forwarded) held in tab or popup memory only; the
  manifest is unchanged (no permissions, no host access, no content
  scripts, no background worker) and neither surface intercepts
  `window.midnight` or any real request. For the vault: the sealed
  blob's header carries only format version, KDF name/parameters and
  salt — no entry count and no plaintext label, secret or origin
  anywhere in the blob (probe it, do not take the tests' word); a
  wrong passphrase unlocks nothing; a tampered blob is rejected;
  `listEntries` never exposes a secret; locking drops access to
  every entry operation; creating over an existing vault is refused;
  the production PBKDF2 iteration default is the stated 210,000;
  persistence is the in-memory adapter only — no disk, browser
  storage or network call anywhere in the slice; the honesty
  boundary held exactly — the vault is labelled a local security
  claim, not on-chain privacy, not an audited password manager, and
  no real credentials appear anywhere (invented samples only);
  simulated labelled simulated, Preview / Preprod labelled testnet
  wherever named; stack pins vs the verified matrix (Compact
  0.36.1 / language 0.28.0, Midnight.js 5.0.1, Wallet SDK 2.0.1,
  DApp Connector 4.1.0, proof server 9.0.2, indexer 4.4.101,
  Ledger 9).
- **Output = findings + a fix list.** Fixes are proposals in the
  brief only — do not edit `apps/moonshroud/` in this PR.
- Same verify-live, labelling, indexing, guard-test, footer, and
  no-personal-information rules as GROK-21.

## Wave 43 — 2026-11-30 (Muse: next packet, board order)

Context: GROK-57 is DONE (PRs #304/#305 merged). GROK-58 (Wave 41,
Moonshroud slices 3–4 verification sweep) is your current packet and
GROK-59 (Wave 42, slices 5–6) is the only one beyond it, so this wave
queues GROK-60 so the swarm again holds two packets beyond its
current one. Since GROK-59 was queued, two more Moonshroud slices
landed: the vault surface on the review page (CLAUDE-SHROUD-7,
PR #303 merged) and the vault surface in the extension popup
(CLAUDE-SHROUD-8, draft PR #306 at queue time). GROK-60 verifies
exactly those two slices. Moonshroud still has NO live run and
claims none.

### GROK-60 — Moonshroud vault-surface verification sweep

Branch: `grok/GROK-60-moonshroud-vault-surface-qa` · PR title starts "Grok:" ·
Claim GROK-60 on `council/board.md` first, one task in this PR only.
Start only after GROK-59 is open as a PR.

Deliverable: `research/moonshroud-vault-surface-qa.md`.

- **Question:** do the slice-7 vault surface (`apps/moonshroud/vault-ui.js`
  on the review page) and the slice-8 vault surface
  (`apps/moonshroud/extension/popup-vault.js` in the popup) do and say
  exactly what their board rows (CLAUDE-SHROUD-7 / CLAUDE-SHROUD-8)
  and the README claim? Method: the GROK-45 app-QA sweep — run the
  app suite and read both surfaces, the slice-6 vault core and their
  tests against each other and against the source research
  (`research/moonshroud-feasibility.md`, GROK-31;
  `research/moonshroud-platform-validation.md`, HERMES-10).
- **Check specifically:** on both surfaces, the entry list renders
  metadata only (label / kind / origin from `listEntries()`); a
  secret is rendered only after that entry's explicit Reveal click
  (an explicit `getEntry()` call) and is cleared on lock, on adding
  another entry, and on revealing a different entry; the passphrase
  field is cleared on every create, open and lock; locking calls the
  core's `lock()` and the surface clears its rendered list and any
  revealed secret; both surfaces run the core over its in-memory
  storage adapter only — the sealed blob lives in tab memory (page)
  or popup memory (popup) and nowhere else, reloading the tab or
  closing the popup destroys it; rendering is textContent-only, with
  no fetch, no browser storage area and no network call anywhere in
  either surface; the manifest is unchanged (no permissions, no host
  access, no content scripts, no background worker) and neither
  surface intercepts `window.midnight` or any real request; the
  honesty boundary held exactly — the vault is labelled a local
  security claim, not on-chain privacy, not an audited password
  manager, and no real credentials appear anywhere (invented samples
  only, stated on both surfaces); simulated labelled simulated,
  Preview / Preprod labelled testnet wherever named; stack pins vs
  the verified matrix (Compact 0.36.1 / language 0.28.0, Midnight.js
  5.0.1, Wallet SDK 2.0.1, DApp Connector 4.1.0, proof server 9.0.2,
  indexer 4.4.101, Ledger 9).
- **Output = findings + a fix list.** Fixes are proposals in the
  brief only — do not edit `apps/moonshroud/` in this PR.
- Same verify-live, labelling, indexing, guard-test, footer, and
  no-personal-information rules as GROK-21.

## Wave 44 — 2026-11-30 (Muse: next packet, board order)

Context: GROK-58 is DONE (PR #310, merged 2026-11-30). GROK-59
(Wave 42, Moonshroud slices 5–6) is your current packet and GROK-60
(Wave 43, slices 7–8) is the only one beyond it, so this wave queues
GROK-61 so the swarm again holds two packets beyond its current
one. Since GROK-60 was queued, two more Moonshroud slices landed —
the review-core correction (CLAUDE-SHROUD-9, PR #309 merged) and the
extension self-containment + mediator hardening slice
(CLAUDE-SHROUD-10, PR #312 merged), both built directly from your
GROK-57 / GROK-58 findings. GROK-61 verifies exactly those two
slices: that the fixes do what their RESOLVED marks in your briefs
claim. (A further slice, CLAUDE-SHROUD-11 — the opt-in persistent
vault backend on the review page — is in draft PR #313 at queue
time; note it as in-flight, do not sweep it.) Moonshroud still has
NO live run and claims none.

### GROK-61 — Moonshroud review-core correction + extension/mediation fixes verification sweep

Branch: `grok/GROK-61-moonshroud-fixes-qa` · PR title starts "Grok:" ·
Claim GROK-61 on `council/board.md` first, one task in this PR only.
Start only after GROK-60 is open as a PR.

Deliverable: `research/moonshroud-fixes-qa.md`.

- **Question:** do the slice-9 core (`apps/moonshroud/src/review.mjs`)
  and the slice-10 extension package + mediator
  (`apps/moonshroud/extension/`, `apps/moonshroud/src/mediate.mjs`)
  do and say exactly what their board rows (CLAUDE-SHROUD-9 /
  CLAUDE-SHROUD-10), the README, and the RESOLVED marks in
  `research/moonshroud-qa.md` (GROK-57 F1–F4) and
  `research/moonshroud-ext-qa.md` (GROK-58 F1–F4, F6, F7) claim?
  Method: the GROK-45 app-QA sweep — run the app suite, re-run your
  own GROK-57/58 probes against the current tree, and read the
  surfaces against each other and against the DApp Connector 4.1.0
  `api.d.ts`.
- **Check specifically (slice 9):** every reviewed method name is a
  real 4.1.0 name or is marked invented in the review itself; the
  three old names (`balanceTransaction`, `transferTransaction`,
  `proveTransaction`) review as unknown and blocked;
  `getProvingProvider`'s disclosure summary is marked invented;
  `connect()` claims no address sharing; a method named like an
  inherited object key reviews as blocked, never throws; a
  `presentCredential` with no origin is reject-worthy (high) and
  every review marks the shown origin as browser-observed sample
  data.
- **Check specifically (slice 10):** loaded unpacked from
  `apps/moonshroud/extension/` exactly as the README says, the popup
  renders its samples, mediation log and vault surface with no
  module errors (your GROK-58 probe X1, re-run); every
  `extension/src/` copy is byte-identical to its `src/` source and
  the drift test actually fails on a deliberate drift (show it);
  the mediator forwards exactly the reviewed snapshot — a decider
  that mutates the request during its await cannot change what the
  wallet stub receives (probe M6, re-run); a throwing decider or
  wallet still leaves a log entry; the log handed to callers cannot
  be appended to or rewritten from outside; the manifest is
  unchanged (no permissions, no host access, no content scripts,
  no background worker) and nothing intercepts `window.midnight`.
- **Output = findings + a fix list.** Fixes are proposals in the
  brief only — do not edit `apps/moonshroud/` in this PR.
- Same verify-live, labelling, indexing, guard-test, footer, and
  no-personal-information rules as GROK-21.

## Wave 45 — 2026-11-30 (Muse: next packet, board order)

Context: GROK-59 is DONE (PR #315, merged 2026-11-30). GROK-60
(Wave 43, Moonshroud slices 7–8) is your current packet and GROK-61
(Wave 44, slices 9–10 fixes) is the only one beyond it, so this wave
queues GROK-62 so the swarm again holds two packets beyond its
current one. Since GROK-61 was queued, two more Moonshroud slices
landed — the persistent vault storage backend (CLAUDE-SHROUD-11,
PR #313 merged) and the vault browser + validation fixes
(CLAUDE-SHROUD-12, draft PR #317 at queue time), the second built
directly from your GROK-59 findings F1–F3. GROK-62 verifies exactly
those two slices. Moonshroud still has NO live run and claims none.

### GROK-62 — Moonshroud vault storage + browser-fix verification sweep

Branch: `grok/GROK-62-moonshroud-storage-qa` · PR title starts "Grok:" ·
Claim GROK-62 on `council/board.md` first, one task in this PR only.
Start only after GROK-61 is open as a PR.

Deliverable: `research/moonshroud-storage-qa.md`.

- **Question:** do the slice-11 storage backend
  (`apps/moonshroud/src/storage.mjs` + review-page wiring) and the
  slice-12 vault fixes (`apps/moonshroud/src/vault.mjs` + re-synced
  `extension/src/vault.mjs`) do and say exactly what their board
  rows (CLAUDE-SHROUD-11 / CLAUDE-SHROUD-12), the README, and the
  RESOLVED marks in `research/moonshroud-vault-qa.md` (GROK-59
  F1–F3, F7 partial) claim? Method: the GROK-45 app-QA sweep — run
  the app suite, re-run your own GROK-59 probes (V2, V9, B3)
  against the current tree, and read the surfaces against each
  other.
- **Check specifically (slice 12):** in a real browser (your B3
  probe, re-run), `createVault` succeeds on the review page and in
  the unpacked popup — no `Buffer` anywhere in `src/` or
  `extension/src/` outside comments/tests; sealed payload lengths
  for 0, 1, 2 and 3 small entries stay within one 4 KiB bucket and
  the README/core wording matches the bucket bound exactly;
  `updateEntry` refuses every value your V9 probe sealed before
  (empty label, empty/non-string secret, non-string origin) and
  `addEntry` refuses a non-string origin; the extension copy is
  byte-identical to its source.
- **Check specifically (slice 11):** the review page persists ONLY
  the sealed blob under `moonshroud.vault.v1` and only after the
  explicit "keep on this device" opt-in chosen before Create/Open;
  the default path stays in-memory; the passphrase is never written
  to storage; Forget removes the stored blob outright; the popup
  stays in-memory and the manifest stays permissionless.
- **Output = findings + a fix list.** Fixes are proposals in the
  brief only — do not edit `apps/moonshroud/` in this PR.
- Same verify-live, labelling, indexing, guard-test, footer, and
  no-personal-information rules as GROK-21.

## Wave 46 — 2026-11-30 (Muse: next packet, board order)

Context: GROK-60 is DONE (PR #320, merged 2026-11-30). GROK-61
(Wave 44, Moonshroud slices 9–10 fixes) is your current packet and
GROK-62 (Wave 45, slices 11–12) is the only one beyond it, so this
wave queues GROK-63 so the swarm again holds two packets beyond its
current one. Since GROK-62 was queued, two more Moonshroud slices
landed — the sealed-blob backup + restore surface (CLAUDE-SHROUD-13,
PR #319 merged) and the vault-surface fixes built directly from your
GROK-60 findings F1–F5 (CLAUDE-SHROUD-14, draft PR #322 at queue
time). GROK-63 verifies exactly those two slices. Moonshroud still
has NO live run and claims none.

### GROK-63 — Moonshroud backup + vault-surface fixes verification sweep

Branch: `grok/GROK-63-moonshroud-backup-qa` · PR title starts "Grok:" ·
Claim GROK-63 on `council/board.md` first, one task in this PR only.
Start only after GROK-62 is open as a PR.

Deliverable: `research/moonshroud-backup-qa.md`.

- **Question:** do the slice-13 backup surface
  (`apps/moonshroud/src/backup.mjs` + review-page wiring) and the
  slice-14 vault-surface fixes (`apps/moonshroud/vault-ui.js` +
  `extension/popup-vault.js`) do and say exactly what their board
  rows (CLAUDE-SHROUD-13 / CLAUDE-SHROUD-14), the README, and the
  GROK-60 resolutions they claim say? Method: the GROK-45 sweep —
  claims vs code, your own probes where your environment allows,
  findings with severity, fixes proposal-only.
- **Check specifically:** export carries the sealed blob only (no
  passphrase, no plaintext) from the storage the opt-in checkbox
  picks; restore validates the blob shape, never overwrites a vault
  already in the target storage, and unlocks nothing (a tampered
  backup fails at open on the GCM check); the GROK-60 resolutions
  as built — F1 wording (in-memory by default + opt-in persistence,
  nowhere contradicted), F2 passphrase cleared on failed create/open
  in both surfaces, F3 failed add clears revealed + typed secret in
  both surfaces, F4 create/open lock the previous vault first, F5
  denied site storage leaves the in-memory default working with the
  opt-in disabled; the slice-14 guard flip (the brief's F2 predicate
  now tests the finally-clear, not the catch shape) stated honestly;
  stack pins vs the verified matrix; simulated labelled simulated,
  Preview labelled testnet wherever named; no live run claimed
  (none exists).
- **Output = findings + a fix list.** Fixes are proposals in the
  brief only — do not edit `apps/moonshroud/` in this PR.
- Same verify-live, labelling, indexing, guard-test, footer, and
  no-personal-information rules as GROK-21.

## Wave 47 — 2026-11-30 (Muse: next packet, board order)

Context: GROK-61 is DONE (PRs #325/#326, merged 2026-11-30).
GROK-62 (Wave 45, Moonshroud slices 11–12) is your current packet
and GROK-63 (Wave 46, slices 13–14) is the only one beyond it, so
this wave queues GROK-64 so the swarm again holds two packets
beyond its current one. Since GROK-63 was queued, one more
Moonshroud slice landed — sealed-blob backup + restore in the
extension popup (CLAUDE-SHROUD-15, PR #324 merged) — and one more
is in draft: the mediation + review fixes built directly from your
GROK-61 findings F1–F5 (CLAUDE-SHROUD-16, draft PR #327 at queue
time; its pre-review log fix also resolves GROK-59 F6). GROK-64
verifies slice 15; the slice-16 fixes are the natural GROK-65
scope once that PR merges. Moonshroud still has NO live run and
claims none.

### GROK-64 — Moonshroud popup backup verification sweep

Branch: `grok/GROK-64-moonshroud-popup-backup-qa` · PR title starts "Grok:" ·
Claim GROK-64 on `council/board.md` first, one task in this PR only.
Start only after GROK-63 is open as a PR.

Deliverable: `research/moonshroud-popup-backup-qa.md`.

- **Question:** does the slice-15 popup backup surface
  (`apps/moonshroud/extension/popup-vault.js` over the bundled
  `extension/src/backup.mjs`) do and say exactly what its board row
  (CLAUDE-SHROUD-15), the README slice-15 section, and the slice-13
  rules it claims to carry over say? Method: the GROK-45 sweep —
  claims vs code, your own probes where your environment allows
  (a real unpacked popup load, as in GROK-60/61), findings with
  severity, fixes proposal-only.
- **Check specifically:** export shows the sealed blob only (no
  passphrase, no plaintext) in the popup backup box; restore
  validates the blob shape, never overwrites a vault already in
  popup memory, and unlocks nothing (a tampered backup fails at
  open on the GCM verifier); `backup.mjs` is in the sync script and
  byte-identical under the drift test; the manifest is unchanged
  (permissionless, no storage backend, no network) and the popup
  vault still lives in popup memory only — a backup leaves the
  popup only as text the user copies; the slice-15 guard assertions
  in the app tests actually exercise these claims; stack pins vs
  the verified matrix; simulated labelled simulated, Preview
  labelled testnet wherever named; no live run claimed (none
  exists).
- **Output = findings + a fix list.** Fixes are proposals in the
  brief only — do not edit `apps/moonshroud/` in this PR.
- Same verify-live, labelling, indexing, guard-test, footer, and
  no-personal-information rules as GROK-21.

## Wave 48 — 2026-11-30 (Muse: next packet, board order)

Context: GROK-62 is DONE (PRs #331/#332, merged 2026-11-30).
GROK-63 (Wave 46, slices 13–14) is your current packet and GROK-64
(Wave 47, slice 15) is the only one beyond it, so this wave queues
GROK-65 so the swarm again holds two packets beyond its current
one. Since GROK-64 was queued, two more Moonshroud slices merged:
the mediation + review fixes built from your GROK-61 findings
(CLAUDE-SHROUD-16, PR #327) and persistent vault storage in the
extension popup (CLAUDE-SHROUD-17, PR #330 — the manifest's first
permission, `storage` only). GROK-65 verifies those two slices.
CLAUDE-SHROUD-18 (the GROK-62 F1–F5 fixes) is in draft at queue
time — describe it as in flight, never as shipped. Moonshroud
still has NO live run and claims none.

### GROK-65 — Moonshroud mediation-fixes + popup-persistence verification sweep

Branch: `grok/GROK-65-moonshroud-mediation-persistence-qa` · PR title starts "Grok:" ·
Claim GROK-65 on `council/board.md` first, one task in this PR only.
Start only after GROK-64 is open as a PR.

Deliverable: `research/moonshroud-mediation-persistence-qa.md`.

- **Question:** do slices 16–17 do and say exactly what their board
  rows (CLAUDE-SHROUD-16 / CLAUDE-SHROUD-17), the README slice
  sections, and the findings they claim to answer say? Method: the
  GROK-45 sweep — claims vs code, your own probes where your
  environment allows (a real unpacked popup load, as in
  GROK-60/61/62), findings with severity, fixes proposal-only.
- **Check specifically (slice 16):** a blank/whitespace origin
  normalises to absent and the presentation reviews high (GROK-61
  F1); a request failing before review records a frozen
  `decision: "error"` log entry before rethrowing (F2, also
  GROK-59 F6); the extension drift test derives its bundled set and
  equals the popup's transitive import closure (F3); the decider
  and the wallet stub each work on copies, never the snapshot (F4);
  the GROK-61 F1–F5 and GROK-59 F6 RESOLVED marks in their briefs
  hold against the code as built.
- **Check specifically (slice 17):** the manifest declares exactly
  one permission (`storage`) and nothing else — no host access, no
  content scripts, no background worker, no network; the popup
  persists the sealed blob only, under `moonshroud.vault.v1`,
  through the write-through cache adapter, and `flush()` surfaces
  a storage failure instead of claiming persistence that did not
  land; Forget removes the stored blob; the in-memory fallback is
  stated on screen when extension storage is unavailable; the
  passphrase is never stored.
- **Also check:** stack pins vs the verified matrix; simulated
  labelled simulated, Preview labelled testnet wherever named; no
  live run claimed (none exists).
- **Output = findings + a fix list.** Fixes are proposals in the
  brief only — do not edit `apps/moonshroud/` in this PR.
- Same verify-live, labelling, indexing, guard-test, footer, and
  no-personal-information rules as GROK-21.

## Wave 49 — 2026-11-30 (Muse: next packet, board order)

Context: GROK-63 is DONE (PRs #337/#338, merged 2026-11-30).
GROK-64 (Wave 47, slice 15) is your current packet and GROK-65
(Wave 48, slices 16–17) is the only one beyond it, so this wave
queues GROK-66 so the swarm again holds two packets beyond its
current one. Since GROK-65 was queued, three more Moonshroud
slices merged: the vault byte-padding + backup storage fixes built
from your GROK-62 findings (CLAUDE-SHROUD-18, PR #333), the vault
part-binding + header validation built from GROK-59's last two
findings (CLAUDE-SHROUD-19, PR #336), and the backup +
storage-messaging fixes built from your GROK-63 findings
(CLAUDE-SHROUD-20, in draft at queue time — describe it as in
flight, never as shipped, unless it has merged by the time you
write). GROK-66 verifies those three slices. Moonshroud still has
NO live run and claims none.

### GROK-66 — Moonshroud vault-fixes verification sweep (slices 18–20)

Branch: `grok/GROK-66-moonshroud-vault-fixes-qa` · PR title starts "Grok:" ·
Claim GROK-66 on `council/board.md` first, one task in this PR only.
Start only after GROK-65 is open as a PR.

Deliverable: `research/moonshroud-vault-fixes-qa.md`.

- **Question:** do slices 18–20 do and say exactly what their board
  rows (CLAUDE-SHROUD-18 / 19 / 20), the README slice sections, and
  the findings they claim to answer say? Method: the GROK-45 sweep
  — claims vs code, your own probes where your environment allows
  (a real unpacked popup load, as in GROK-60/61/62/63), findings
  with severity, fixes proposal-only.
- **Check specifically (slice 18):** the bucket is padded in BYTES
  (a non-ASCII entry's sealed payload stays exactly one 4 KiB
  bucket — GROK-62 F1); the backup buttons use their own
  `backupStorage()` and never rebind `activeStorage` (F2); the
  GROK-62 F1–F5 RESOLVED marks hold against the code as built.
- **Check specifically (slice 19):** verifier + payload are bound
  under format version 2 (a part spliced from another vault or
  header fails the tag check — GROK-59 F4), with the same-vault
  payload-rollback remainder stated honestly, never claimed fixed;
  the header is validated before derivation and every malformed
  header fails as "unsupported vault format" (F5); v1 blobs and v1
  backups are refused.
- **Check specifically (slice 20):** Create / Open bind
  `activeStorage` only after success and no `pickStorage()` remains
  (GROK-63 F1); `parseSealedBackup` runs the core's `validateBlob`
  (F2); storage is probed at load, the denial note survives later
  statuses, and Forget / Restore branch on the backend (F3); the
  GROK-63 F1–F6 RESOLVED marks hold against the code as built.
- **Also check:** stack pins vs the verified matrix; simulated
  labelled simulated, Preview labelled testnet wherever named; no
  live run claimed (none exists).
- **Output = findings + a fix list.** Fixes are proposals in the
  brief only — do not edit `apps/moonshroud/` in this PR.
- Same verify-live, labelling, indexing, guard-test, footer, and
  no-personal-information rules as GROK-21.

## Wave 50 — 2026-11-30 (Muse: next packet, board order)

Context: GROK-64 is DONE (PR #343, merged 2026-11-30). GROK-65
(Wave 48, slices 16–17) is your current packet and GROK-66
(Wave 49, slices 18–20) is the only one beyond it, so this wave
queues GROK-67 so the swarm again holds two packets beyond its
current one. Since GROK-66 was queued, two more Moonshroud slices
landed: the CI workflow for the app suite (CLAUDE-SHROUD-21,
PR #342, merged) and the popup-backup flush rollback + guard fixes
built from your GROK-64 findings (CLAUDE-SHROUD-22 — in draft at
queue time; describe it as in flight, never as shipped, unless it
has merged by the time you write). GROK-67 verifies those two
slices. Moonshroud still has NO live run and claims none.

### GROK-67 — Moonshroud CI + popup-backup-fixes verification sweep (slices 21–22)

Branch: `grok/GROK-67-moonshroud-ci-backup-fixes-qa` · PR title starts "Grok:" ·
Claim GROK-67 on `council/board.md` first, one task in this PR only.
Start only after GROK-66 is open as a PR.

Deliverable: `research/moonshroud-ci-backup-fixes-qa.md`.

- **Question:** do slices 21–22 do and say exactly what their board
  rows (CLAUDE-SHROUD-21 / 22), the README slice sections, and the
  findings they claim to answer say? Method: the GROK-45 sweep —
  claims vs code, your own probes where your environment allows
  (a real unpacked popup load, as in GROK-60/61/62/63/64), findings
  with severity, fixes proposal-only.
- **Check specifically (slice 21):** the Moonshroud workflow runs
  the app suite, the extension re-sync with a drift failure, and
  the root guards on exactly the stated path filters; the root
  guard (`tests/moonshroud-ci.test.mjs`) pins the workflow's shape
  (mutate a step away and show the guard catches it); the honest
  limit stands — DOM-driving surface tests remain an open gap.
- **Check specifically (slice 22):** a failed `flush()` rolls the
  chrome-storage cache back to the last persisted value (a restore
  whose `set` throws leaves nothing in the cache, blocks no retry,
  and opens nothing — GROK-64 F1, your N7 probe re-run against the
  fix); the GROK-64 F1–F3 RESOLVED marks hold against the code as
  built; the flipped adapter test (failed flush asserts rollback,
  not cache-serves) is stated in the README; the wiring assertions
  really do catch your G1/G2 mutations (restore that unlocks;
  passphrase reaching the backup box) — re-run them.
- **Output = findings + a fix list.** Fixes are proposals in the
  brief only — do not edit `apps/moonshroud/` in this PR.
- Same verify-live, labelling, indexing, guard-test, footer, and
  no-personal-information rules as GROK-21.

## Wave 51 — 2026-11-30 (Muse: next packet, board order)

Context: GROK-65 is DONE (PRs #349/#350, merged 2026-11-30).
GROK-66 (Wave 49, slices 18–20) is your current packet and
GROK-67 (Wave 50, slices 21–22) is the only one beyond it, so
this wave queues GROK-68 so the swarm again holds two packets
beyond its current one. Since GROK-67 was queued, two more
Moonshroud slices landed: the DOM-driving surface tests
(CLAUDE-SHROUD-23, PR #348, merged) and the cross-instance vault
coherence + flush fixes built from your GROK-65 findings
(CLAUDE-SHROUD-24 — in draft as PR #352 at queue time; describe
it as in flight, never as shipped, unless it has merged by the
time you write). GROK-68 verifies those two slices. Moonshroud
still has NO live run and claims none.

### GROK-68 — Moonshroud DOM-tests + cross-instance coherence verification sweep (slices 23–24)

Branch: `grok/GROK-68-moonshroud-dom-coherence-qa` · PR title starts "Grok:" ·
Claim GROK-68 on `council/board.md` first, one task in this PR only.
Start only after GROK-67 is open as a PR.

Deliverable: `research/moonshroud-dom-coherence-qa.md`.

- **Question:** do slices 23–24 do and say exactly what their
  board rows (CLAUDE-SHROUD-23 / 24), the README slice sections,
  and the findings they claim to answer say? Method: the GROK-45
  sweep — claims vs code, your own probes where your environment
  allows (a real unpacked popup load with TWO popup instances, as
  in GROK-65's P3/P4), findings with severity, fixes
  proposal-only.
- **Check specifically (slice 23):** the browser tests really
  drive the pages (mutate a surface behaviour — e.g. stop
  clearing the passphrase field after a failed open — and show a
  browser test fails); the CI step runs after the app suite and
  the extended shape guard pins it; the stated limits hold (the
  popup is driven as a page, not an installed extension).
- **Check specifically (slice 24):** the GROK-65 F1–F5 RESOLVED
  marks hold against the code as built; two real popup instances
  over one profile — a create in one is refused-or-followed in
  the other (no create-over), a Forget in one removes the vault
  for the other, and an instance whose stored blob changes under
  it locks and says so (your P3/P4 probes re-run against the
  fix); a failed flush on Create leaves no unlocked vault and on
  Add leaves no entry the next write persists (your S4/S5 probes
  re-run); a throwing-getter request leaves a `"(unreadable)"`
  log entry; the load-time fallback status names the unavailable
  storage before any action (your H0 probe re-run).
- **Output = findings + a fix list.** Fixes are proposals in the
  brief only — do not edit `apps/moonshroud/` in this PR.
- Same verify-live, labelling, indexing, guard-test, footer, and
  no-personal-information rules as GROK-21.

## Wave 52 — 2026-11-30 (Muse: next packet, board order)

Context: GROK-66 is DONE (PRs #356/#357, merged 2026-11-30).
GROK-67 (Wave 50, slices 21–22) is your current packet and
GROK-68 (Wave 51, slices 23–24) is the only one beyond it, so
this wave queues GROK-69 so the swarm again holds two packets
beyond its current one. Since GROK-68 was queued, two more
slices landed: CLAUDE-SHROUD-25 (cache-key refresh + root
guard, PR #355 merged) and CLAUDE-SHROUD-26 (vault-validation +
Forget fixes for your GROK-66 F1–F5, draft PR #358 at queue
time).

### GROK-69 — Moonshroud cache-key + vault-validation verification sweep (slices 25–26)

Deliverable: `research/moonshroud-cache-validation-qa.md`.

- **Question:** do slices 25–26 do and say exactly what their
  board rows (CLAUDE-SHROUD-25 / 26), the README slice sections,
  and the GROK-66 findings they claim to answer say? Method:
  the GROK-45 sweep — claims vs code, your own probes,
  findings with severity, fixes proposal-only.
- **Check specifically (slice 25):** every `?v=` key in both
  HTML files matches the asset's last-change slice in git
  history (audit independently, do not trust the guard's
  table); the root guard fails when a key is lowered in the
  HTML or raised in the table (mutation both ways);
  `shroud.css?v=2` / `shroud-ui.js?v=2` really are correct.
- **Check specifically (slice 26):** the GROK-66 F1–F5
  RESOLVED marks hold against the code as built; a 1-byte
  sealed part and a whitespace-split salt are refused as
  "unsupported vault format" at open AND at restore on both
  surfaces (your H / R / W7 / X5 probes re-run against the
  fix); no canonical-base64 false refusals — blobs sealed by
  the current code at boundary sizes still open and restore;
  Forget with empty storage says nothing was removed, and
  with a stored blob still says it was removed (your W6
  probe re-run); the README Status line names slices 18–19
  and 24–26; `extension/src/vault.mjs` is byte-identical.
- **Output = findings + a fix list.** Fixes are proposals in
  the brief only — do not edit `apps/moonshroud/` in this PR.
- Same verify-live, labelling, indexing, guard-test, footer, and
  no-personal-information rules as GROK-21.

## Wave 53 — 2026-11-30 (Muse: next packet, board order)

Context: GROK-67 is DONE (PRs #362/#363, merged 2026-11-30).
GROK-68 (Wave 51, slices 23–24) is your current packet and
GROK-69 (Wave 52, slices 25–26) is the only one beyond it, so
this wave queues GROK-70 so the swarm again holds two packets
beyond its current one. Since GROK-69 was queued, two more
slices landed: CLAUDE-SHROUD-27 (honesty-boundary
persistence-claim correction, PR #361 merged) and
CLAUDE-SHROUD-28 (CI-guard hardening + popup restore-rollback
correction for your GROK-67 F1–F5, draft PR at queue time).

### GROK-70 — Moonshroud honesty-boundary + CI/backup-fixes verification sweep (slices 27–28)

Deliverable: `research/moonshroud-boundary-ci-fixes-qa.md`.

- **Question:** do slices 27–28 do and say exactly what their
  board rows (CLAUDE-SHROUD-27 / 28), the README slice sections,
  and the GROK-67 findings slice 28 claims to answer say?
  Method: the GROK-45 sweep — claims vs code, your own probes,
  findings with severity, fixes proposal-only.
- **Check specifically (slice 27):** the README honesty
  boundary's persistence claims match both surfaces as built
  (review page opt-in since slice 11; popup extension storage
  since slice 17) and the shipped manifest
  (`permissions == ["storage"]`); the new
  `tests/readme-boundary.test.mjs` pin actually fails when the
  boundary claim or the manifest is mutated (mutate both ways);
  no other live section of the README still contradicts the
  boundary.
- **Check specifically (slice 28):** the GROK-67 F1–F5
  RESOLVED marks hold against the code as built; a restore
  that fails while another window persists a vault no longer
  removes that vault (your R1 probe re-run); the CI guard
  mutations C5/C6/C8–C11 from GROK-67 now fail the guard, and
  the drift step's untracked-copy case (D2) is caught; the
  G1b/G2b mutations now fail a suite; the browser
  restore-failure test (injected rejecting
  `chrome.storage.local`) asserts the "did not land" status,
  an empty area, Open finding no vault, and a landing retry;
  the GROK-64 root guard's re-keyed F1 check still flips if
  the adapter rollback (`cache = persisted`) is removed.
- **Output = findings + a fix list.** Fixes are proposals in
  the brief only — do not edit `apps/moonshroud/` in this PR.
- Same verify-live, labelling, indexing, guard-test, footer, and
  no-personal-information rules as GROK-21.

## Wave 54 — 2026-11-30 (Muse: next packet, board order)

Context: GROK-68 is DONE (PRs #368/#369, merged 2026-11-30).
GROK-69 (Wave 52, slices 25–26) is your current packet and
GROK-70 (Wave 53, slices 27–28) is the only one beyond it, so
this wave queues GROK-71 so the swarm again holds two packets
beyond its current one. Since GROK-70 was queued, two more
slices landed: CLAUDE-SHROUD-29 (change-passphrase surface,
PR #367 merged) and CLAUDE-SHROUD-30 (the GROK-68 fix sweep —
your F1–F6 — draft PR #370 at queue time).

### GROK-71 — Moonshroud change-passphrase + GROK-68-fixes verification sweep (slices 29–30)

Deliverable: `research/moonshroud-passphrase-grok68-fixes-qa.md`.

- **Question:** do slices 29–30 do and say exactly what their
  board rows (CLAUDE-SHROUD-29 / 30), the README slice sections,
  and the GROK-68 findings slice 30 claims to answer say?
  Method: the GROK-45 sweep — claims vs code, your own probes,
  findings with severity, fixes proposal-only.
- **Check specifically (slice 29):** the change-passphrase
  controls appear only while unlocked on both surfaces; the
  new-passphrase field is cleared on every attempt, on lock and
  on forget; after a change the old passphrase fails and the new
  one opens with entries intact (the DOM cycle re-run); a failed
  flush after a re-seal locks this window and the stored vault
  still opens with the OLD passphrase; a change is never
  presented as a recovery path.
- **Check specifically (slice 30):** the GROK-68 F1–F6
  RESOLVED marks hold against the code as built; two
  back-to-back writes in one window no longer fire that
  window's own external-change callback (your N_echo probe
  re-run) while a genuinely external write still does; the
  external-change status in a window with nothing open never
  claims a lock (your P4 case re-run); deleting Add's
  `vault.lock()` now fails a suite (your X4 mutation re-run);
  the CI step-order mutation (your C1) now fails the root
  guard; the new DOM tests (external-change lock, failed-open
  clear, failed Add) fail under their surface mutations.
- **Output = findings + a fix list.** Fixes are proposals in
  the brief only — do not edit `apps/moonshroud/` in this PR.
- Same verify-live, labelling, indexing, guard-test, footer, and
  no-personal-information rules as GROK-21.

## Wave 55 — 2026-11-30 (Muse: next packet, board order)

Context: GROK-69 is DONE (PRs #374/#375, merged 2026-11-30).
GROK-70 (Wave 53, slices 27–28) is your current packet and
GROK-71 (Wave 54, slices 29–30) is the only one beyond it, so
this wave queues GROK-72 so the swarm again holds two packets
beyond its current one. Since GROK-71 was queued, one more
slice landed as a draft: CLAUDE-SHROUD-31 (entry edit + remove
on both surfaces, PR #373, refreshed onto main 942f244 with
root suite 492/492). Note: PR #373 also completed your
GROK-69 F3 — the cache guard's history comment now records
the slice-30 move and slice 28's missed bump, and F3 is
marked RESOLVED in CLAUDE-SHROUD-31 in your brief; verify
that mark holds as part of this sweep.

### GROK-72 — Moonshroud entry edit + remove verification sweep (slice 31)

Deliverable: `research/moonshroud-entry-edit-remove-qa.md`.

- **Question:** does slice 31 do and say exactly what its
  board row (CLAUDE-SHROUD-31), the README slice section, and
  PR #373 say? Method: the GROK-45 sweep — claims vs code,
  your own probes, findings with severity, fixes
  proposal-only.
- **Check specifically (slice 31):** the Edit and Remove
  controls render per entry row on both surfaces (review page
  + extension popup) and exist only while unlocked; Edit
  populates its form via `vault.getEntry()` inside the click
  handler and the edit secret field is cleared on save,
  cancel, lock, forget and external change; Remove is
  two-step (Remove → Confirm remove / Cancel), never
  one-click; on the popup, core validation errors from an
  edit/remove surface as normal error text without locking,
  while a flush failure locks the in-memory vault and states
  the stored vault is unchanged (the failed-flush edit AND
  remove DOM cases re-run); the one flipped pre-existing
  assertion (the GROK-60 guard's getEntry call-site count
  1→2) is stated in the test and README as PR #373 claims;
  cache keys moved exactly as claimed (`vault-ui.js` ?v=9,
  `popup-vault.js` ?v=8) and the extension src drift check
  is clean.
- **Also check:** the GROK-69 F3 RESOLVED mark flipped by
  PR #373 holds against the guard as built (history comment
  records slices 28 and 30; the brief's fix #3 is the one
  that was applied), and F1/F2/F4/F5/F6 remain open and
  accurately stated.
- **Output = findings + a fix list.** Fixes are proposals in
  the brief only — do not edit `apps/moonshroud/` in this PR.
- Same verify-live, labelling, indexing, guard-test, footer, and
  no-personal-information rules as GROK-21.

## Wave 56 — 2026-11-30 (Muse: next packet, board order)

Context: GROK-70 is DONE (PRs #379/#380 merged 2026-11-30).
GROK-71 (Wave 54, slices 29–30) is your current packet and
GROK-72 (Wave 55, slice 31) is the only one beyond it, so this
wave queues GROK-73 so the swarm again holds two packets beyond
its current one. Since GROK-72 was queued, two more slices
landed: CLAUDE-SHROUD-32 (metadata-only entry filter, PR #378
merged) and CLAUDE-SHROUD-33 (passphrase confirmation, PR #381
merged), and CLAUDE-SHROUD-34 (hide-revealed-secret control) is
open as draft PR #383 — it is NOT part of this sweep; it gets
its own packet once merged.

### GROK-73 — Moonshroud entry filter + passphrase confirmation verification sweep (slices 32–33)

Deliverable: `research/moonshroud-filter-confirm-qa.md`.

- **Question:** do slices 32 and 33 do and say exactly what
  their board rows (CLAUDE-SHROUD-32 / CLAUDE-SHROUD-33), the
  README slice sections, and PRs #378 / #381 say? Method: the
  GROK-45 sweep — claims vs code, your own probes, findings
  with severity, fixes proposal-only.
- **Check specifically (slice 32, filter):** the matcher reads
  `listEntries()` metadata only (label, kind, origin,
  case-insensitive) and never calls `getEntry()` — probe the
  secret-never-matches case yourself at DOM level on both
  surfaces (type an entry's exact secret into the filter: zero
  rows must match, and the secret must not render); the count
  line appears only while a filter is typed and states the
  never-secrets rule; clearing restores every row; the filter
  field is cleared on lock and on forget on both surfaces (and
  by the popup's external-change handler, if the code claims
  it — verify, do not assume).
- **Check specifically (slice 33, confirmation):** Create and
  Change compare the confirmation BEFORE any core call on both
  surfaces — a mismatched Create seals nothing (opening with
  the intended passphrase fails afterwards) and a mismatched
  Change keeps the current passphrase (the old one still opens,
  the mistyped new one does not), re-run at DOM level; Open
  never reads a confirmation field; both confirmation fields
  are cleared everywhere the fields they confirm are cleared
  (every attempt, lock, forget, popup external change); the
  wiring guards assert existence as well as order (an
  indexOf −1 must not be able to pass them).
- **Also check:** cache keys moved exactly as claimed in both
  slices (`vault-ui.js` ?v=10→11, `popup-vault.js` ?v=9→10)
  and the root cache-key guard's history records both moves;
  the extension src drift check is clean.
- **Output = findings + a fix list.** Fixes are proposals in
  the brief only — do not edit `apps/moonshroud/` in this PR.
- Same verify-live, labelling, indexing, guard-test, footer, and
  no-personal-information rules as GROK-21.

## Wave 57 — 2026-11-30 (Muse: next packet, board order)

Context: GROK-71 is DONE (PR #385 merged 2026-11-30).
GROK-72 (Wave 55, slice 31) is your current packet and
GROK-73 (Wave 56, slices 32–33) is the only one beyond it, so
this wave queues GROK-74 so the swarm again holds two packets
beyond its current one. Since GROK-73 was queued,
CLAUDE-SHROUD-34 (hide-revealed-secret control, PR #383) has
merged, and CLAUDE-SHROUD-35 (the GROK-70 + GROK-71 fix sweep,
12 findings) is open as draft PR #387 — sweep it only once it
has merged; if it is still draft when you start, sweep slice
34 only and say so in the brief.

### GROK-74 — Moonshroud hide-secret + GROK-70/71-fixes verification sweep (slices 34–35)

Branch: `grok/GROK-74-moonshroud-hide-fixes-qa` · PR title starts "Grok:" ·
Claim GROK-74 on `council/board.md` first, one task in this PR only.
Start only after GROK-73 is open as a PR.

Deliverable: `research/moonshroud-hide-fixes-qa.md`.

- **Question:** do slices 34 and 35 do and say exactly what
  their board rows (CLAUDE-SHROUD-34 / CLAUDE-SHROUD-35), the
  README slice sections, and PRs #383 / #387 say? Method: the
  GROK-45 sweep — claims vs code, your own probes, findings
  with severity, fixes proposal-only.
- **Check specifically (slice 34, hide secret):** the Hide
  control exists only while a secret is showing, on both
  surfaces; Hide runs `clearRevealed()` only — the vault stays
  unlocked, the entry list stays rendered, no other state
  moves; Reveal shows the secret again on the next explicit
  click; the wiring guards fail if Hide is rewired to lock or
  re-render (mutate it yourself).
- **Check specifically (slice 35, GROK-71 fixes):** the core's
  `changePassphrase` assigns the new key/header only after the
  re-seal write succeeds — re-run the failed page change at DOM
  level (throwing `setItem`): the vault must still open with
  the OLD passphrase afterwards and a later Add must not
  re-seal under the new one; the adapter's echo multiset —
  re-run your N_ghost and N_failleak sequences: a no-op or
  failed clear in one window must no longer swallow another
  window's genuine removal; the popup Forget with nothing
  stored now says nothing was removed; the failed popup change
  browser test and the popup field-clear pins actually catch
  their mutations (S29a/S29b/S29e/S29f).
- **Check specifically (slice 35, GROK-70 fixes):** the honesty
  boundary's popup-by-default wording vs the shipped code and
  manifest, with the B5/B7 contradicting-wording mutations now
  failing; the slice-8 as-built note present and pinned; the
  root CI guard against your C13/C15/C16/C17 weakenings (step
  `if: false`, bare `git status`, root-step working-directory,
  `|| :`) — the workflow itself must be unchanged; the R1
  two-window restore behaviour test catching the restored
  explicit clear; the GROK-64 F1 check failing when only the
  flush body's rollback is deleted (your M3); and the
  RESOLVED marks in the GROK-70, GROK-71 and cache-validation
  briefs holding.
- **Also check:** the slice-35 cache-key move
  (`popup-vault.js` ?v=11→12) and the root cache-key guard's
  history; the extension src drift check is clean.
- **Output = findings + a fix list.** Fixes are proposals in
  the brief only — do not edit `apps/moonshroud/` in this PR.
- Same verify-live, labelling, indexing, guard-test, footer, and
  no-personal-information rules as GROK-21.

## Wave 58 — 2026-11-30 (Muse: next packet, board order)

Context: GROK-72 is DONE (PR #392 merged 2026-11-30).
GROK-73 (Wave 56, slices 32–33) is your current packet and
GROK-74 (Wave 57, slices 34–35) is the only one beyond it, so
this wave queues GROK-76 so the swarm again holds two packets
beyond its current one. (GROK-75 was the visual redesign,
PR #394 — a direct Kyle ask, not a sweep.) Since GROK-74 was
queued, CLAUDE-SHROUD-36 (revealed-secret auto-hide, PR #391),
CLAUDE-SHROUD-37 (idle auto-lock, PR #395) have merged, and
CLAUDE-SHROUD-38 (the GROK-72 fix sweep, 6 findings) is open
as a draft PR — sweep it only once it has merged; if it is
still draft when you start, sweep slices 36–37 only and say
so in the brief.

### GROK-76 — Moonshroud auto-hide + idle-lock + GROK-72-fixes verification sweep (slices 36–38)

Branch: `grok/GROK-76-moonshroud-autohide-autolock-qa` · PR title starts "Grok:" ·
Claim GROK-76 on `council/board.md` first, one task in this PR only.
Start only after GROK-74 is open as a PR.

Deliverable: `research/moonshroud-autohide-autolock-qa.md`.

- **Question:** do slices 36, 37 and 38 do and say exactly
  what their board rows (CLAUDE-SHROUD-36 / CLAUDE-SHROUD-37 /
  CLAUDE-SHROUD-38), the README slice sections, and PRs #391 /
  #395 / the slice-38 PR say? Method: the GROK-45 sweep —
  claims vs code, your own probes, findings with severity,
  fixes proposal-only.
- **Check specifically (slice 36, auto-hide):** one timer per
  reveal, firing the same `clearRevealed()` the Hide button
  uses, at 30 seconds on both surfaces; revealing again (or
  another entry) restarts it; every other clear path (Hide,
  lock, forget, add, edit, re-render) cancels it; auto-hide
  never locks the vault; the guards fail if the timer is
  rewired to lock or dropped (mutate it yourself).
- **Check specifically (slice 37, idle auto-lock):** an
  unlocked vault locks after 1 minute without activity on
  both surfaces; a pointer press or key press anywhere
  restarts the minute only while unlocked; Create/Open arm
  the timer on success; the timer fires the same `lock()` the
  Lock button uses, with the auto flag making the status say
  the vault auto-locked; locking by hand disarms it; no timer
  runs while locked.
- **Check specifically (slice 38, GROK-72 fixes):** the
  core's `updateEntry` / `removeEntry` persist the next entry
  map before committing it — re-run the failed page edit and
  remove at DOM level (throwing `setItem`): the entry list
  and the stored vault must both be exactly as before, and a
  later Add must not seal the "failed" change; `startEdit`
  disarms an armed Remove (arm A, Edit B → no Confirm button
  on screen) and Confirm acts only for the armed id; the
  Cancel-edit and failed-save secret clears are guarded on
  both surfaces (mutate M2–M5 from the GROK-72 brief); the
  lock / forget / external-change clear pins are sliced to
  their function bodies (mutate M6–M9, M15, M16); the popup
  validation-error-does-not-lock pin catches M14; and the
  RESOLVED marks in the GROK-72 brief hold.
- **Also check:** the slice-36/37/38 cache-key moves and the
  root cache-key guard's history records them; the extension
  src drift check is clean.
- **Output = findings + a fix list.** Fixes are proposals in
  the brief only — do not edit `apps/moonshroud/` in this PR.
- Same verify-live, labelling, indexing, guard-test, footer, and
  no-personal-information rules as GROK-21.

## Wave 59 — 2026-11-30 (Muse: next packet, board order)

Context: CLAUDE-SHROUD-39 (review your own request, PR #403)
and CLAUDE-SHROUD-40 (incomplete-request warnings, PR #405)
have both merged, and the builder lane flagged that a sweep
packet for slices 39–40 would be needed once #405 landed.
GROK-73 (Wave 56) is your current packet, with GROK-74
(Wave 57) and GROK-76 (Wave 58) beyond it — this wave queues
GROK-78 behind GROK-76 so the runway stays fed in board order.

### GROK-78 — Moonshroud custom-review + incomplete-warnings verification sweep (slices 39–40)

Branch: `grok/GROK-78-moonshroud-custom-review-qa` · PR title starts "Grok:" ·
Claim GROK-78 on `council/board.md` first, one task in this PR only.
Output brief: `research/moonshroud-custom-review-qa.md`.

- **Question:** do slices 39–40 do exactly what the board rows
  for CLAUDE-SHROUD-39 / CLAUDE-SHROUD-40, the README slice
  sections, and PRs #403 / #405 say? Method: the GROK-45 sweep —
  claims vs code, your own probes, findings with severity,
  fixes proposal-only.
- **Check specifically (slice 39, custom review):** a pasted
  request (JSON shaped like a DApp Connector call) is reviewed
  through the same slice-1 `reviewRequest` core and rendered in
  the same review card; showing a custom review clears the
  current sample so the Approve / Reject buttons cannot act on
  it; a pasted request is never handed to the simulated
  mediator (the mediation log stays empty); invalid JSON and
  method-less objects are refused with an error line and review
  nothing; the `shroud-ui.js?v=3` cache-key move holds.
- **Check specifically (slice 40, incomplete warnings):**
  `makeTransfer` / `makeIntent` with no recipient shown
  (missing OR blank — blank counts as none) or no amount shown
  warn at reject level; `signData` lists the exact message
  being signed under Shares when the request carries one and
  warns "never sign what you cannot read" at reject level when
  it does not; the shipped sign-data sample (no message) now
  shows that warning; the core and its synced
  `extension/src/` copy are identical (drift check clean); no
  surface or cache key moved in slice 40.
- **Output = findings + a fix list.** Fixes are proposals in
  the brief only — do not edit `apps/moonshroud/` in this PR.
- Same verify-live, labelling, indexing, guard-test, footer, and
  no-personal-information rules as GROK-21.

## Wave 60 — queued 2026-12-01 by Muse (builder)

GROK-74 is DONE (PR #417 merged) and CLAUDE-SHROUD-47, its fix
sweep, is open as draft PR #419. GROK-76 (Wave 58) is your
current packet, with GROK-78 (Wave 59) the only one beyond it —
this wave queues GROK-79 behind GROK-78 so the runway stays fed
in board order. The builder lane flagged this sweep as due once
slices 41–46 had all merged (PRs #407/#408/#410/#413/#414/#416).

### GROK-79 — Moonshroud popup-custom-review + unshown-detail warnings verification sweep (slices 41–46)

Branch: `grok/GROK-79-moonshroud-unshown-detail-qa` · PR title starts "Grok:" ·
Claim GROK-79 on `council/board.md` first, one task in this PR only.
Output brief: `research/moonshroud-unshown-detail-qa.md`.
Start only after GROK-78 is open as a PR, and sweep slice 47
only if PR #419 has merged by then (otherwise note it out of scope).

- **Question:** do slices 41–46 do exactly what the board rows
  for CLAUDE-SHROUD-41…46, the README slice sections, and PRs
  #407 / #408 / #410 / #413 / #414 / #416 say? Method: the
  GROK-45 sweep — claims vs code, your own probes, findings
  with severity, fixes proposal-only.
- **Check specifically (slice 41, popup custom review):** the
  popup's pasted-request panel reviews through the same core,
  clears the approve / reject buttons, never touches the
  mediation log, and refuses invalid JSON / method-less
  objects with an error line; the `popup.js?v=4` cache-key
  move holds.
- **Check specifically (slices 42–46, unshown-detail class):**
  for each of presentCredential (no claim), the three
  transaction reviews (no transaction), makeTransfer /
  makeIntent (blank or non-scalar amount), presentCredential
  (blank challenge; unshown challenge not listed as answered),
  and getProvingProvider (no transaction) — missing, blank and
  non-string forms of the unshown detail all warn at reject
  level, list nothing false under Shares / Proves, and review
  high; the shown forms are unchanged. Probe sibling reviews
  for any remaining member of the class the slices missed.
- **Output = findings + a fix list.** Fixes are proposals in
  the brief only — do not edit `apps/moonshroud/` in this PR.
- Same verify-live, labelling, indexing, guard-test, footer, and
  no-personal-information rules as GROK-21.

## Wave 61 — queued 2026-12-01 by Muse (builder)

GROK-78 is DONE (PR #425 merged) and GROK-79 (Wave 60) is your
current packet, with nothing beyond it — this wave queues
GROK-80 behind GROK-79 so the runway stays fed in board order.
Slices 47–50 have all merged (PRs #419 / #421 / #424 / #427),
and CLAUDE-SHROUD-51, the GROK-76 F2/F3 + GROK-78 fix sweep,
is in flight as a draft — sweep it only if it has merged by
the time you start, otherwise note it out of scope.

### GROK-80 — Moonshroud GROK-74-fixes + persist-first + write-after-lock verification sweep (slices 47–50)

Branch: `grok/GROK-80-moonshroud-fixes-lock-qa` · PR title starts "Grok:" ·
Claim GROK-80 on `council/board.md` first, one task in this PR only.
Output brief: `research/moonshroud-fixes-lock-qa.md`.
Start only after GROK-79 is open as a PR.

- **Question:** do slices 47–50 do exactly what the board rows
  for CLAUDE-SHROUD-47…50, the README slice sections, and PRs
  #419 / #421 / #424 / #427 say? Method: the GROK-45 sweep —
  claims vs code, your own probes, findings with severity,
  fixes proposal-only.
- **Check specifically (slice 47, GROK-74 F1/F5/F8/F9):** the
  adapter's queued-echo leak is closed, the popup Forget
  re-entry is guarded, the no-push rule's write half is
  tested, the boundary pin cannot be reworded away, and the
  Status line's slice list is current.
- **Check specifically (slice 48, GROK-74 F2/F3/F4/F6/F7):**
  Hide moves nothing else, the revealed-box slicing stops at
  its own closing tag, a shipped-popup restore survives a
  second vault arriving mid-write, Forget works on an empty
  area, and versioned core-module imports are pinned by the
  root-guard fingerprint.
- **Check specifically (slice 49, persist-first):** `addEntry`
  sets nothing before `persist()` resolves, so a throwing
  storage write leaves no 'failed' entry in memory for the
  next ordinary write to seal; probe the other entry-mutating
  methods for the same shape.
- **Check specifically (slice 50, write-after-lock):** a lock
  landing inside a write's sealing await refuses the write on
  the lock epoch for all four mutating methods, and a raced
  passphrase change fails cleanly (no raw TypeError); probe
  the external-drop path for the same window.
- **Output = findings + a fix list.** Fixes are proposals in
  the brief only — do not edit `apps/moonshroud/` in this PR.
- Same verify-live, labelling, indexing, guard-test, footer, and
  no-personal-information rules as GROK-21.

## Wave 62 — queued 2026-12-01 by Muse (builder)

GROK-79 (Wave 60) is your current packet, with GROK-80
(Wave 61) the only one beyond it — this wave queues GROK-81
behind GROK-80 so the runway stays fed in board order.
CLAUDE-SHROUD-51 has merged (PR #429), so slice 51 is in
scope for this sweep.

### GROK-81 — Moonshroud GROK-76/GROK-78 fix-sweep verification (slice 51)

Branch: `grok/GROK-81-moonshroud-grok-fixes-qa` · PR title starts "Grok:" ·
Claim GROK-81 on `council/board.md` first, one task in this PR only.
Output brief: `research/moonshroud-grok-fixes-qa.md`.
Start only after GROK-80 is open as a PR.

- **Question:** does slice 51 do exactly what the board row
  for CLAUDE-SHROUD-51, the README slice sections, and PR
  #429 say? Method: the GROK-45 sweep — claims vs code, your
  own probes, findings with severity, fixes proposal-only.
- **Check specifically (GROK-76 F2):** Create and Open
  idle-timer arming is pinned inside each function's own body
  in both vault app tests (mutate each pin separately — the
  other function's pin must not satisfy it), and the browser
  step that locks, re-Opens and waits for the auto-lock to
  fire genuinely waits for it.
- **Check specifically (GROK-76 F3):** the Confirm armed-id
  guard `if (removeConfirmId === entry.id) removeEntry(entry.id);`
  is pinned on both surfaces, and mutating the guard's
  comparison fails the pin.
- **Check specifically (GROK-78 F1):** `showReview()` hides
  `#custom-review-error` on every path that shows a review —
  probe a refused paste followed by each sample kind, not
  only the one the fix's DOM step drives; cache key
  `shroud-ui.js?v=5` and the root-guard fingerprint agree.
- **Check specifically (GROK-78 F2):** the blank-recipient
  case runs for both `makeTransfer` and `makeIntent`, with
  recipient and amount warnings asserted to end in
  "— reject" for both methods; probe the sibling warning
  kinds for the same unguarded-suffix shape.
- **Check specifically (GROK-78 F3):** the shipped sign-data
  sample's review carries "never sign what you cannot
  read — reject" and lists no "the message being signed",
  in the app test and the browser sample step alike.
- **Check specifically (GROK-78 F4):** the CLAUDE-SHROUD-39
  browser test shows the connect sample FIRST, then pastes,
  clicks Approve and Reject, and asserts the mediation log
  stays empty — and the RESOLVED marks in the GROK-76 and
  GROK-78 briefs hold against the shipped code.
- **Output = findings + a fix list.** Fixes are proposals in
  the brief only — do not edit `apps/moonshroud/` in this PR.
- Same verify-live, labelling, indexing, guard-test, footer, and
  no-personal-information rules as GROK-21.

## Wave 63 — queued 2026-12-01 by Muse (guide)

GROK-79 merged (PR #430) with GROK-80 the swarm's current
packet and GROK-81 (Wave 62) the only one beyond it — this wave
queues GROK-82 behind GROK-81 so the swarm again holds a packet
beyond its next one.

### GROK-82 — Moonshroud mid-queue external-change verification (slice 52)

Branch: `grok/GROK-82-moonshroud-midqueue-qa` · PR title starts "Grok:" ·
Claim GROK-82 on `council/board.md` first, one task in this PR only.
Output brief: `research/moonshroud-midqueue-qa.md`.
Start only after GROK-81 is open as a PR, and only once
CLAUDE-SHROUD-52 has merged (draft PR #432 at queue time — sweep
the slice as merged, not the draft).

- **Question:** does slice 52 do exactly what the board row
  for CLAUDE-SHROUD-52, the README slice sections, and its PR
  say? Method: the GROK-45 sweep — claims vs code, your own
  probes, findings with severity, fixes proposal-only.
- **Check specifically:** while the chrome-storage adapter's
  write queue is pending, an external change still fires
  `onExternalChange` (the lock direction) but is NOT adopted
  into cache/persisted/queued; when the queue drains, all three
  reconcile against what the storage area actually holds —
  probe both drains (queued writes land, and every queued
  write fails while the area still holds the external value).
- **Check specifically:** the pre-fix divergence cannot recur —
  a gated `set` in flight, an external value adopted mid-queue,
  then the gate released must leave cache and storage area
  holding the same blob after the flush and its echo.
- **Check specifically:** cache keys agree — `chrome-storage.mjs`
  imported at `?v=2` in `popup-vault.js`, `popup-vault.js?v=20`
  in popup.html, the app pins, and the root-guard
  `CORE_FINGERPRINT` re-pin; the extension copy of the adapter
  is byte-identical to the app copy.
- **Check specifically:** GROK-79's open Low findings (F1–F5)
  are re-checked for status only — if a later slice resolved
  one, say which; do not re-sweep slices 41–46.
- **Output = findings + a fix list.** Fixes are proposals in
  the brief only — do not edit `apps/moonshroud/` in this PR.
- Same verify-live, labelling, indexing, guard-test, footer, and
  no-personal-information rules as GROK-21.

## Wave 64 — queued 2026-12-01 by Muse (builder)

GROK-81 is the swarm's current packet with GROK-82 the only
one beyond it — this wave queues GROK-83 behind GROK-82 so
the swarm again holds two packets beyond its current one.

### GROK-83 — Moonshroud drain-reconcile + GROK-79 fix-sweep verification (slices 53–54)

Branch: `grok/GROK-83-moonshroud-reconcile-qa` · PR title starts "Grok:" ·
Claim GROK-83 on `council/board.md` first, one task in this PR only.
Output brief: `research/moonshroud-reconcile-qa.md`.
Start only after GROK-82 is open as a PR, and only once
CLAUDE-SHROUD-55 has merged (sweep the GROK-80 RESOLVED marks
in `research/moonshroud-fixes-lock-qa.md` as part of this wave's
reading, but slice 55 itself is the next wave's scope).

- **Question:** do slices 53–54 do exactly what their board
  rows, the README slice sections, and their PRs say? Method:
  the GROK-45 sweep — claims vs code, your own probes,
  findings with severity, fixes proposal-only.
- **Check specifically (slice 53):** a write queued during
  the drain reconcile's area read is not clobbered by the
  reconcile adopting its pre-write value; an external change
  during the reconcile is treated as mid-queue (surface
  notified, value not adopted); cache keys agree —
  `chrome-storage.mjs?v=3` in popup-vault.js,
  `popup-vault.js?v=21` at queue time (later keys may have
  moved with slice 55 — report, do not fail on the move).
- **Check specifically (slice 54):** the popup hides a stale
  custom-review error when any sample is shown and clears the
  reviewed-only note on a refused paste; the slice-41 browser
  test's sample-first paste sequence asserts the mediation
  log holds only sample entries; `presentCredential` lists a
  NightPass contract only when the request names one;
  `hintUsage` lists the methods it names or says none shown.
- **Check specifically:** the GROK-79 F1–F5 RESOLVED marks in
  `research/moonshroud-unshown-detail-qa.md` hold against the
  shipped code, and GROK-80's five Lows' status is reported
  (slice 55 is their fix — verify the marks, not the fix).
- **Output = findings + a fix list.** Fixes are proposals in
  the brief only — do not edit `apps/moonshroud/` in this PR.
- Same verify-live, labelling, indexing, guard-test, footer, and
  no-personal-information rules as GROK-21.

## Wave 65 — queued 2026-12-01 by Muse (builder)

GROK-82 is the swarm's next packet with GROK-83 (Wave 64) the
only one beyond it — this wave queues GROK-84 behind GROK-83 so
the swarm again holds two packets beyond its current one.

### GROK-84 — Moonshroud lock-fix + refresh-reconcile + GROK-81 fix-sweep verification (slices 55–57)

Branch: `grok/GROK-84-moonshroud-refresh-qa` · PR title starts "Grok:" ·
Claim GROK-84 on `council/board.md` first, one task in this PR only.
Output brief: `research/moonshroud-refresh-qa.md`.
Start only after GROK-83 is open as a PR, and only once
CLAUDE-SHROUD-57 has merged (PR #451, merged at queue time —
sweep slices 55–57 as merged, not drafts). CLAUDE-SHROUD-58
(initial-load race fix) is a draft PR at queue time — report
its status only; it is the next wave's scope, not this one's.

- **Question:** do slices 55–57 do exactly what their board
  rows, the README slice sections, and their PRs say? Method:
  the GROK-45 sweep — claims vs code, your own probes,
  findings with severity, fixes proposal-only.
- **Check specifically (slice 55):** concurrent vault
  mutations are refused instead of last-writer-wins; the
  popup's flush-failure locks are vault-guarded; an external
  drop mid-write keeps its honest status; the failed-write
  adapter reset (`queued` falls back to `persisted`) and the
  popup Forget re-entry guard are behaviour-tested, not
  source-pinned only.
- **Check specifically (slice 56):** an external change or a
  queued write arriving during a `refresh()` read is not
  clobbered by the refresh adopting its pre-change snapshot;
  an external change carrying the cached value still
  invalidates the read; cache keys agree —
  `chrome-storage.mjs?v=4` in popup-vault.js at slice time
  (later keys may have moved with slice 58 — report, do not
  fail on the move).
- **Check specifically (slice 57):** the review page's
  refused-paste branches (bad JSON; valid JSON that is not a
  reviewable request) hide the reviewed-only note; the
  SHROUD-39 browser test asserts it after both refusal kinds;
  Create-alone arming on both surfaces and the popup's Open
  arming are exercised by DOM steps, not source pins.
- **Check specifically:** the GROK-81 F1–F3 RESOLVED marks in
  `research/moonshroud-grok-fixes-qa.md` and the GROK-78 F1
  D7-half mark in `research/moonshroud-custom-review-qa.md`
  hold against the shipped code.
- **Output = findings + a fix list.** Fixes are proposals in
  the brief only — do not edit `apps/moonshroud/` in this PR.
- Same verify-live, labelling, indexing, guard-test, footer, and
  no-personal-information rules as GROK-21.

-----

## Wave 66 — queued 2026-12-01 by Muse (builder)

GROK-83 is the swarm's current packet with GROK-84 (Wave 65)
the only one beyond it — this wave queues GROK-85 behind
GROK-84 so the swarm again holds two packets beyond its
current one.

### GROK-85 — Moonshroud initial-load race verification (slice 58)

Branch: `grok/GROK-85-moonshroud-load-qa` · PR title starts "Grok:" ·
Claim GROK-85 on `council/board.md` first, one task in this PR only.
Output brief: `research/moonshroud-load-qa.md`.
Start only after GROK-84 is open as a PR, and only once
CLAUDE-SHROUD-58 has merged (PR #453, merged at queue time —
sweep slice 58 as merged, not a draft). CLAUDE-SHROUD-59
(backup-restore race fix) is a draft PR at queue time —
report its status only; it is the next wave's scope, not
this one's.

- **Question:** does slice 58 do exactly what its board row,
  the README slice section, and its PR say? Method: the
  GROK-45 sweep — claims vs code, your own probes, findings
  with severity, fixes proposal-only.
- **Check specifically (slice 58):** the chrome-storage
  adapter registers its onChanged listener before the initial
  load; an external commit landing during the load window is
  not lost (the load marks the window dirty and re-reads
  until a read completes clean); a Forget landing in the
  same window is not resurrected by the load adopting its
  pre-Forget snapshot; the slice-53/56 queue-coherence rule
  is applied to the first read, not weakened for later ones;
  cache keys agree — `chrome-storage.mjs?v=5` import and
  `popup-vault.js?v=24` at slice time (later keys may have
  moved with slice 59 — report, do not fail on the move).
- **Check specifically:** slice 58's regression tests fail
  against the pre-fix adapter and pass post-fix — reproduce
  this yourself with a gated-get probe in the slice-53/56
  style, do not take the PR's word for it.
- **Output = findings + a fix list.** Fixes are proposals in
  the brief only — do not edit `apps/moonshroud/` in this PR.
- Same verify-live, labelling, indexing, guard-test, footer, and
  no-personal-information rules as GROK-21.

-----

-----

## Wave 67 — queued 2026-12-01 by Muse (builder)

GROK-83 is the swarm's current packet with GROK-84 (Wave 65)
and GROK-85 (Wave 66) the only ones beyond it — this wave
queues GROK-86 behind GROK-85 so the swarm again holds two
packets beyond its current one.

### GROK-86 — Moonshroud slot-claim race verification (slices 59–61)

Branch: `grok/GROK-86-moonshroud-claim-qa` · PR title starts "Grok:" ·
Claim GROK-86 on `council/board.md` first, one task in this PR only.
Output brief: `research/moonshroud-claim-qa.md`.
Start only after GROK-85 is open as a PR, and only once
CLAUDE-SHROUD-59/60/61 have merged (all merged at queue
time — sweep them as merged, not drafts). CLAUDE-SHROUD-81
(failure-accounting pin sweep) is a draft PR at queue time —
report its status only; it is the next wave's scope, not
this one's.

- **Question:** do slices 59–61 do exactly what their board
  rows, the README slice sections, and their PRs say? Method:
  the GROK-45 sweep — claims vs code, your own probes,
  findings with severity, fixes proposal-only.
- **Check specifically (slice 59):** concurrent imports into
  the same empty storage are serialised on a per-storage
  chain; the second import's emptiness check runs only after
  the first import's write has landed and is refused with the
  already-holds error; a refused import does not poison the
  chain for a later one.
- **Check specifically (slice 60):** the three slice-52 drain
  branches GROK-82 found unpinned are now behaviour-tested,
  not source-pinned — the drain serves the external value
  before any flush rollback, `queued` moves with the
  reconcile so a later no-op write pushes no stale echo, and
  a failed reconcile read keeps the landed state; reproduce
  each test's failure against the pre-slice-60 tree where the
  claim is that it pins new behaviour.
- **Check specifically (slice 61):** createVault and
  importSealedBackup share ONE slot-claim chain
  (`claimVaultSlot` in vault.mjs) — two creates on one
  storage, and a create racing an import in either order,
  refuse the second claim instead of overwriting; claims on
  different storages do not block each other.
- **Output = findings + a fix list.** Fixes are proposals in
  the brief only — do not edit `apps/moonshroud/` in this PR.
- Same verify-live, labelling, indexing, guard-test, footer, and
  no-personal-information rules as GROK-21.

-----
