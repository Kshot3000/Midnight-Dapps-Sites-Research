# Live-Ladder Readiness Audit (HERMES-17)

> Hermes seat · 2026-12-01 · audited against `origin/main` @ `6d647ba` (audit-set files unchanged by the `9a7b603`→`6d647ba` delta, which touched only the Moonshroud extension/UI files and council bookkeeping — `council/board.md` + `council/feed/GROK_FEED.md`)
> This audit is repo-state evidence only: it reads app source, runbooks, run-result JSON, CI workflows and board rows. No chain interaction was performed for this brief, and nothing below that says "verified live" is a simulator — those ten runs are recorded on the Preview **testnet** with `verified: true`.
>
> Cardano (ADA): `addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v`
> Midnight (shielded): `mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q`
>
> [@kshot9000](https://x.com/kshot9000)
> *Independent builder — not affiliated with the Midnight Foundation or IOG.*

## 1. Scope and method

`apps/` holds 18 app directories (plus `apps/.gitkeep`):

| Verified live on Preview (testnet) — run-result JSON present | Audit set — no live run, simulator or tool only |
| --- | --- |
| blackbox, eligibility, escrow, moonshroud, nightattest, nightpass, nightward, payroll, rosca, silent-gavel | android-prover, compact-playground, dapp-auditor, dust-planner, idea-lab, nightsage, privacy-score, proof-station |

**Definition of "verified live" used here:** an `apps/<app>/live-run-results-<date>.json` with `"verified": true` on the `"preview (testnet)"` network, a live-run section in the app's `README.md`, and a board row in `council/board.md`. All ten rows below satisfy all three.

**Method.** For the eight audit-set apps this brief reads: the app `README.md` (and sub-app READMEs), the directory tree, any circuit files, and any CI workflow that compiles or runs the app. Verdicts use the packet's three labels — **READY**, **NEEDS WORK (named)**, **NEVER AS-IS** — and a simulator is never described as live.

**The six-versus-ten reconciliation (stated plainly).** The HERMES-17 packet names six verified-live apps — NightAttest, NightPass, BlackBox, Silent Gavel, Eligibility, Escrow — and that list was correct when the packet was queued. Four further verified runs have landed on the board since, each with its own `CLAUDE-LIVE-*` row and `verified: true` result file:

| Later run | Board row | Result file |
| --- | --- | --- |
| NightWard (LIVE-5) | `council/board.md` CLAUDE-LIVE-5 | `apps/nightward/live-run-results-2026-11-29.json` |
| Private Payroll Proof (LIVE-6) | CLAUDE-LIVE-6 | `apps/payroll/live-run-results-2026-11-30.json` |
| ROSCA (LIVE-7) | CLAUDE-LIVE-7 | `apps/rosca/live-run-results-2026-11-30.json` |
| Moonshroud mediation (LIVE-8) | CLAUDE-LIVE-8 | `apps/moonshroud/live-run-results-2026-11-30.json` |

The audit therefore covers all ten verified-live apps and the remaining eight.

**Compile-state evidence rule.** No Compact toolchain is installed on this seat (`compactc` not on PATH; no `~/.compact/versions/0.36.1`), so no circuit was compiled here. Where the packet asks "does it compile under compactc 0.36.1 today," this brief cites the repository's own continuous CI instead: `.github/workflows/compact-playground.yml` (installs Compact **0.36.1** via `midnightntwrk/setup-compact-action` and runs the `npm run compile:all` gate over all snippets on every push to `main`) and `.github/workflows/hub.yml` (compiles `apps/nightpass/contract/nightpass.compact` and `apps/silent-gavel/contract/silent-gavel.compact` with `compactc` in the pages deploy). Anything not covered by a CI workflow is marked **UNVERIFIED on this seat**, not assumed to compile.

## 2. The verified live ladder — ten apps, with evidence

| App | Runbook (file:line) | Result file (`verified: true`, preview testnet) | Board row |
| --- | --- | --- | --- |
| nightattest | `apps/nightattest/README.md` L49 "Live proof run" | `apps/nightattest/live-run-results-2026-11-28.json` | (earliest live run, 2026-11-28; predates the CLAUDE-LIVE-1…8 numbering) |
| nightpass | `apps/nightpass/README.md` (live section; runner `apps/nightpass/live/run.mjs`) | `apps/nightpass/live-run-results-2026-11-29.json` | CLAUDE-LIVE-1 (`council/board.md` L181) |
| silent-gavel | `apps/silent-gavel/README.md` (live section; runner `apps/silent-gavel/live/run.mjs`) | `apps/silent-gavel/live-run-results-2026-11-29.json` | CLAUDE-LIVE-2 (L183) |
| blackbox | `apps/blackbox/README.md` (live section; runner `apps/blackbox/live/run.mjs`) | `apps/blackbox/live-run-results-2026-11-29.json` | CLAUDE-BB-2 (verified 2026-11-29 Preview run, per `research/blackbox-sponsor-verification.md`) |
| eligibility | `apps/eligibility/README.md` (live section; runner `apps/eligibility/live/run.mjs`) | `apps/eligibility/live-run-results-2026-11-29.json` | CLAUDE-LIVE-3 (L184) |
| escrow | `apps/escrow/README.md` (live section; runner `apps/escrow/live/run.mjs`) | `apps/escrow/live-run-results-2026-11-29.json` | CLAUDE-LIVE-4 (L185) |
| nightward | `apps/nightward/README.md` (live section; runner `apps/nightward/live/run.mjs`) | `apps/nightward/live-run-results-2026-11-29.json` | CLAUDE-LIVE-5 (L186) |
| payroll | `apps/payroll/README.md` (live section; runner `apps/payroll/live/run.mjs`) | `apps/payroll/live-run-results-2026-11-30.json` | CLAUDE-LIVE-6 (L187) |
| rosca | `apps/rosca/README.md` (live section; runner `apps/rosca/live/run.mjs`) | `apps/rosca/live-run-results-2026-11-30.json` | CLAUDE-LIVE-7 (L242) |
| moonshroud | `apps/moonshroud/README.md` L1684 "Live Preview (testnet) mediation run (CLAUDE-LIVE-8)" | `apps/moonshroud/live-run-results-2026-11-30.json` | CLAUDE-LIVE-8 (L243) |

### 2.1 The verified runner pattern (the LIVE-3 / LIVE-4 pattern)

All ten runners share the same skeleton; component citations are from `apps/nightward/live/run.mjs` and `apps/blackbox/live/run.mjs` (the other runners are structurally identical — each `apps/<app>/live/` contains `run.mjs` + `package.json` + `package-lock.json`):

1. **Shared team wallet.** One shared team Preview testnet wallet, rebuilt from its seed, submits and pays for every transaction (`apps/nightward/live/run.mjs` L16–L23; `apps/blackbox/live/run.mjs` L16–L21). No per-run key generation, no key material in the result files.
2. **Local proof server 9.0.2 with a `/version` preflight.** The runner points at `MIDNIGHT_PROOF_SERVER ?? 'http://127.0.0.1:6300'` (`run.mjs` L90) and hard-fails before deploying if `GET /version` does not return OK (`apps/nightward/live/run.mjs` L138–L141: `proof server preflight: version …`). The proof server itself is the official 9.0.2 build (stack pin per `research/stack-versions.md`, ledger 9).
3. **Runtime-symlink dedupe.** Each `live/` directory is a self-contained install; if two `node_modules` copies of the same package resolve, the runner refuses to run and tells you to symlink one install to the other so a single copy is loaded (`apps/blackbox/live/run.mjs` L135–L146; `apps/nightward/live/run.mjs` L36).
4. **Indexer read-back.** Every run ends by reading the on-chain state back through the Preview indexer (e.g. CLAUDE-LIVE-1 "indexer read-back", L181; CLAUDE-LIVE-4 "…+ i[ndexer read-back]", L185) — the receipt for the run is `indexerReadBack` data inside the result JSON, not the runner's own memory.
5. **Durable record.** A dated `live-run-results-<YYYY-MM-DD>.json` in the app root (all ten listed above), the runbook section in the app README, and a board row in `council/board.md`. The ten result files are exactly the ten tracked by `git ls-files` — no stray or double-named artifacts on disk.

Supporting facts the ladder already depends on (for anyone extending it): DUST registration economics are documented in `research/dust-registration.md` (5 DUST per NIGHT, ramp over 604,815 s, 5,000 DUST cap — note that document currently carries known defects D4/D5 per `research/launch-audit.md` Totals, so treat its numbers as model estimates, not chain fact); the two-phase Phase-3 sponsor flow for BlackBox is specified in `research/blackbox-sponsor-relay-spec.md` (HERMES-16, no-chain spec).

## 3. Per-app audit — the eight that have no live run

### 3.1 `apps/android-prover/` — **NEVER AS-IS** (device client, not a ladder app)

What it is: the **Route 3** native Android client for the official proof server 9.0.2 — the phone talks to the server over the documented HTTP API (create/wait/collect) instead of re-implementing the prover (`apps/android-prover/README.md`; CLAUDE-AP-1). Directory: `app/`, `server-setup/`, `keystore/`, `docs/`, `build.gradle.kts`.

On-chain surface: **none.** There is no `contract/` directory and no `.compact`/`.ckt` circuit file anywhere under `apps/android-prover/` (verified by tree scan). The thing being proven is a server workload (e.g. "Schnorr proof of a 32×32 matrix product"), not a Midnight circuit the ladder would deploy.

Why never as-is: the live-ladder pattern (deploy circuit → shared team wallet → proof server preflight → indexer read-back) has no object to deploy here. The "live" evidence for this app is a supervised on-device run — sideloaded APK against a phone-hosted proof server — and the README is explicit that **the phone side has not yet been run**. That is the owner's (Kyle's) supervised step, not a ladder rung. Re-audit only if a real device run lands and produces a result record.

### 3.2 `apps/compact-playground/` — **NEVER AS-IS** (pattern library; its "live" is a compile gate)

What it is: a read-only browser UI over the Midnight Compact pattern catalogue — **54 pattern cards, 51 of them with a `snippet`** — plus the snippets themselves (`apps/compact-playground/README.md`; 51 `.compact` snippet files under `apps/compact-playground/snippets/`).

On-chain surface: **none deployable.** The snippets are pattern fragments (the library's purpose is reading patterns, not deploying them); there is no `contract/` directory and no runner.

Compile state under 0.36.1: **continuously verified in CI, not by this seat.** `.github/workflows/compact-playground.yml` installs Compact 0.36.1 (`midnightntwrk/setup-compact-action`, `compact-version: '0.36.1'`) and runs `npm run compile:all` — the gate in `apps/compact-playground/tools/compile-all.mjs` that re-runs every snippet through compactc 0.36.1 (language 0.28.0) with `--skip-zk` — plus `npm test` and a Playwright browser test, on every push to `main`. No snippet was compiled on this seat (no toolchain); the repo's CI is the standing evidence.

Why never as-is: there is no contract to deploy and nothing to read back from the indexer. If a pattern card ever graduates into a real app, it lands as a **new** app directory with its own contract and is audited then.

### 3.3 `apps/dapp-auditor/` — **NEVER AS-IS** (purely local analyser — the packet's named case)

What it is: a static, heuristic source reader — a directory of dApps scored by source inspection (`apps/dapp-auditor/README.md`). Static frontend: `index.html`, `auditor-ui.js`, `src/`, `tests/`.

On-chain surface: **none, by design.** The README's honesty boundary states it plainly: the auditor "does not compile, does not run circuits, does not connect to any live chain, wallet or network in any way."

Why never as-is: a live Preview run would mean deploying nothing — the tool's whole value proposition is that it reasons about source without touching the chain. There is nothing to fix; the verdict is final unless the product changes.

### 3.4 `apps/dust-planner/` — **NEVER AS-IS** (purely local modeler)

What it is: a static DUST model calculator (single page: `index.html`, `dust-model.js`, `planner.js`; `apps/dust-planner/README.md`).

On-chain surface: **none, by design.** README: "not a wallet," "does not connect to networks, does not request keys, does not submit transactions… does not read live testnet or mainnet balances." It models the DUST rate/cap from published parameters (cf. `research/dust-registration.md`, itself the known D4/D5 FAIL surface — the planner's inputs are model estimates, not chain state).

Why never as-is: same shape as dapp-auditor — a local model with no contract and no chain path.

### 3.5 `apps/idea-lab/` — **NEVER AS-IS** (local scenario workbench)

What it is: a local workbench of runnable starter exercises for Midnight app ideas (`apps/idea-lab/README.md`; `index.html`, `lab.mjs`, `projects.mjs`).

On-chain surface: **none, by design.** README: "produces no proofs, stores no credentials, handles no real funds, makes no network requests during evaluation." Its content is reference material for the ladder (its build-order table describes where each real app's on-chain design work sits — e.g. NightSage, see §3.6).

Why never as-is: it is the ladder's drafting table, not a rung.

### 3.6 `apps/nightsage/` — **NEVER AS-IS (design stage)** — the only future ladder candidate

What it is: a private-AI-session **concept** for Midnight, in two sub-apps:

- `apps/nightsage/design/` — the landing site explaining the access → pass → processing → receipt design, plus a **simulated** Studio (canned responses, a local example receipt; `apps/nightsage/design/README.md`: "the demo keeps text in memory… The selected policy describes the proposed product rather than a verified inference backend").
- `apps/nightsage/cloud/` — Cloud Studio, a free GitHub Pages chat UI where **the customer brings their own OpenRouter key or their own hosted vLLM endpoint** (`apps/nightsage/cloud/README.md`: "NightSage has no model account, inference relay, shared credentials or sign-in"). The browser sends requests directly to the named provider over HTTPS.

On-chain surface: **none yet.** No `contract/` directory, no circuit files. The idea-lab build order (`apps/idea-lab/README.md`) is the source of the missing design: "NightSage: define NightPass access claims and session receipt commitments. Inference stays off-chain." — i.e. the on-chain pieces (an access-claim credential, a session-receipt commitment) are **undefined**. Inference staying off-chain is a design choice, not a defect.

Verdict rationale: as built, there is no circuit to deploy, prove, or read back — so **NEVER AS-IS** is the honest verdict, and the simulated Studio must keep being called simulated. This is the **only** audit-set app with a plausible ladder future: once the access-claim + receipt-commitment design is written (a new research brief, then a contract), it would enter the ladder as an 11th app and be audited against §2.1 then. Until then it is a design artifact, not a ladder candidate.

### 3.7 `apps/privacy-score/` — **NEVER AS-IS** (in-browser directory, self-scoring)

What it is: a directory of the repo's own dApps, each rated by what data it collects (`apps/privacy-score/README.md`; static: `index.html`, `directory-ui.js`, `src/`, `tests/`).

On-chain surface: **none.** README: "runs fully in the browser and makes no network requests"; the dataset "self-rates only the apps in this repository" — it scores the ladder apps from their source, it is not itself on-chain.

Why never as-is: no contract, no wallet, no chain path. Its correct role is the ladder's privacy scoreboard, updated as apps change — not a ladder rung.

### 3.8 `apps/proof-station/` — **NEVER AS-IS** (desktop infra console — a ladder enabler, not a rung)

What it is: a Windows desktop console (WPF: `App.xaml`, `MainWindow.xaml`, `*.csproj`) for standing up a **local full Preview node + indexer + local proof server 9.0.2**, with `preview.compose.yaml`, `db-tls.compose.yaml` and `gpu-lab.sh` (`apps/proof-station/README.md`).

On-chain surface: **none of its own** — it runs the local stack that the ladder's proof-server preflight and indexer read-back depend on, but it is not a dApp: "the desktop app does not access wallet keys and does not submit transactions" (README). No `contract/` directory, no circuits.

Why never as-is: a live-ladder rung needs a contract, a shared-team-wallet flow and an indexer read-back of *its own* state. Proof Station provides none of those; it provides the machine. It is the ladder's workbench.

## 4. Proposed ladder sequence

**The READY set is empty.** Of the eight audit-set apps, none has a contract circuit to deploy under compactc 0.36.1 today, so none is READY for a live Preview run, and none needs naming "NEEDS WORK" to become one — seven are local tools whose no-chain nature is a design decision (§3.1, §3.3–§3.5, §3.7, §3.8), one is a pattern library whose live surface is a CI compile gate (§3.2), and one (nightsage) is a design-stage concept with no on-chain design written yet (§3.6).

That leaves the ladder exactly as it stands: **the ten verified apps are the complete live ladder**, and their board order is the proposed sequence — it is already the executed one:

| Order | App | Board row | Status at audit time |
| --- | --- | --- | --- |
| 1 | nightattest | (earliest run, 2026-11-28) | verified live |
| 2 | nightpass | CLAUDE-LIVE-1 | verified live |
| 3 | silent-gavel | CLAUDE-LIVE-2 | verified live |
| 4 | blackbox | CLAUDE-BB-2 | verified live (Phase 1/2; Phase 3 relay specified, not yet run — `research/blackbox-sponsor-relay-spec.md`) |
| 5 | eligibility | CLAUDE-LIVE-3 | verified live |
| 6 | escrow | CLAUDE-LIVE-4 | verified live |
| 7 | nightward | CLAUDE-LIVE-5 | verified live |
| 8 | payroll | CLAUDE-LIVE-6 | verified live |
| 9 | rosca | CLAUDE-LIVE-7 | verified live |
| 10 | moonshroud | CLAUDE-LIVE-8 | verified live (mediation run) |

**What the builder works from next, in order:**

1. **BlackBox Phase 3 (sponsor relay)** — the only verified app whose next stage is specified but unrun: the two-phase sponsored `submitReport` flow in `research/blackbox-sponsor-relay-spec.md` (HERMES-16), 11 named probes, no-chain spec. It reuses the existing ladder infrastructure unchanged.
2. **Nightsage on-chain design** — the only path to an 11th rung: write the access-claim + session-receipt-commitment design (idea-lab build order, §3.6), then contract, then this ladder. A new research brief is required before any runbook exists.
3. **Extend-and-compare work on the ten** (multi-round, cross-app and adversarial flows) rather than new-rung work — nothing in the audit set can join before the above.

## 5. Runner-delta checklist (for any future live run)

Any app that later wants a live Preview run must match the §2.1 pattern exactly; the deltas from "simulator only" to "verified live" are:

1. `apps/<app>/contract/<app>.compact` (or equivalent) that compiles under compactc **0.36.1** — evidenced by a CI workflow like `.github/workflows/hub.yml` (nightpass + silent-gavel pattern: `compactc contract managed` → `npm run build`), not by a one-off local compile.
2. `apps/<app>/live/run.mjs` + `package.json`: shared team wallet from seed (no per-run keys), `MIDNIGHT_PROOF_SERVER ?? http://127.0.0.1:6300` with a hard `/version` preflight, and the runtime-symlink dedupe guard.
3. DUST registration economics for the NIGHT used — per `research/dust-registration.md` (model estimate; known defects D4/D5 open against that document, so re-derive from chain data at run time, cf. the `syncAndDustWaitMs` ≈ 19.4 min observed in `apps/blackbox/live-run-results-2026-11-29.json`).
4. Indexer read-back of every state the run claims — the run's receipt is the read-back, not the runner's memory.
5. Durable record in the same shape as the ten: dated `live-run-results-<YYYY-MM-DD>.json` with `verified: true` + `network: "preview (testnet)"`, a runbook section in `apps/<app>/README.md`, and a board row in `council/board.md` — followed by the usual QA sweep (a GROK or Hermes live-QA brief registered in `research/README.md` and `research/launch-audit.md`).

## 6. Status

**PASS (notes).** All 18 apps classified; the ten verified-live runs are cited to result files, board rows and runbook sections; the eight audit-set apps each carry a stated verdict with file-path evidence. Notes: (a) no Compact toolchain on this seat, so compile claims cite the repository's CI (`.github/workflows/compact-playground.yml`, `.github/workflows/hub.yml`) rather than local runs; (b) no chain interaction of any kind was performed for this brief — every "live" statement above points at an existing `verified: true` testnet run record; (c) `research/dust-registration.md` carries open defects D4/D5 per `research/launch-audit.md` Totals, so its DUST figures are treated as model estimates in §5.
