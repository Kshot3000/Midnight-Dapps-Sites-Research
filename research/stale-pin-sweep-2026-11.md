# HERMES-9 — Research-library stale-pin sweep (2026-11-29)

**Question:** does any document in `research/` still carry a version pin or version claim that disagrees with the verified matrix — and which claims, dated or not, have gone stale since they were written?

**Packet:** queue item 5 of `council/feed/HERMES_NEXT_FEED.md`. Method per the packet: audit every document against the verified matrix, deliver a findings table (file, line, stale claim, correct value), correct our own docs with version and claim corrections only, and give historical records (dated evidence, run logs) an errata note instead of an edit.

## Verified matrix, re-checked for this sweep (2026-11-29)

Re-verified today, not assumed from `stack-versions.md`. Ground truth: `main` of the public [`midnightntwrk/midnight-docs`](https://github.com/midnightntwrk/midnight-docs) repo (raw `.mdx`), npm registry `latest` tags, Docker Hub tags, and the Lace GitHub releases API — all opened 2026-11-29.

| Component | Verified value | Checked against |
|---|---|---|
| Compact toolchain (`compact compile`) | **0.36.1** (language 0.28.0) | `docs/relnotes/support-matrix.mdx` on repo `main` (all three networks) |
| Compact devtools (`compact` CLI) | **0.5.1** in the matrix (0.5.3 is the newest published) | same |
| Compact runtime | **0.21.0** | matrix + npm `@midnight-ntwrk/compact-runtime` latest |
| Compact JS | **3.0.2** | matrix + npm latest (2026-11-17, the 1.1 patch) |
| Platform JS | **3.0.0** | matrix + npm latest |
| On-chain runtime (v4) | **4.0.2** | matrix + npm latest (2026-11-16) |
| Wallet SDK | **2.0.1** | matrix + npm `@midnightntwrk/wallet-sdk` latest |
| Midnight.js | **5.0.1** | matrix + npm `@midnight-ntwrk/midnight-js` latest |
| testkit-js | **5.0.1** | matrix + npm latest |
| DApp Connector API | **4.1.0** | matrix + npm latest (2026-11-05) |
| Proof server | **9.0.2** | matrix + Docker Hub tag (amd64 + arm64) |
| Midnight Indexer | **4.4.101** | matrix |
| Node | **2.1.101** | matrix |
| Ledger | **9** (networks run 9.1.0.1; `@midnightntwrk/ledger-v9` 1.0.2 computes 9.1.0.2) | matrix + `docs/relnotes/ledger-9.mdx` |
| Wallet — Lace | **2.5.2** is still the latest extension release | Lace GitHub `releases/latest` (2026-11-29) |

`research/stack-versions.md` already matches all of the above — it was built from the 2026-11-17 1.1 patch values (Compact JS 3.0.2, on-chain runtime 4.0.2) and needed no change.

**Cache warning found while re-verifying:** a fetched copy of the *live* `docs.midnight.network/relnotes/support-matrix` page served **pre-patch** content (toolchain 0.36.0 / Midnight.js 5.0.0 / Wallet SDK 2.0.0 / proof server 9.0.0) while the repo's `main` and a fresh browser render of the same URL both show the patched matrix (0.36.1 / 5.0.1 / 2.0.1 / 9.0.2). The live site is correct; the fetch path returned a stale cached copy. **Lesson recorded here for future sweeps: version claims get verified against the `midnight-docs` repo source (raw `.mdx`) or a fresh browser render, never from a single cached fetch.**

## Scope

All **94** markdown files under `research/` (including `compact-patterns/` and `upstream-drafts/`). Method: full inventory of version-shaped tokens, then a keyword-adjacent scan (toolchain / midnight-js / wallet-sdk / dapp-connector / proof-server / testkit / compact-js / platform-js / onchain / indexer / node / ledger) over every file, then per-line triage: fix (forward-looking claim that is now wrong), errata (dated evidence whose context has moved), or no action (legitimate historical references — ledger-8-era pins, dated run logs, accurate records of upstream drift).

## Findings table

| # | File | Line | Claim as written | Correct value / treatment |
|---|---|---|---|---|
| 1 | `research/example-patterns.md` | 254 | "fetched (quick start; see note: it targets the standalone `example-hello-world` repo, **toolchain 0.36.0**)" | **Errata added.** The live quick start now targets toolchain **0.36.1** — `docs/getting-started/hello-world.mdx` on `midnight-docs` `main` says "The Compact toolchain, version 0.36.1" (line 19) and "Install toolchain 0.36.1 with `compact update 0.36.1`" (line 138). The 0.36.0 state was pre-1.1-patch; the 2026-11-17 patch moved it. The page *still* targets the standalone `example-hello-world` repo, so only the version part is stale. |
| 2 | `research/example-patterns.md` | 271 | "the live hello-world quick start targets the standalone `midnightntwrk/example-hello-world` repo (Yarn, toolchain **0.36.0**) rather than the monorepo (npm, compiler 0.36.1)" | **Errata added.** Same root cause: the toolchain half of the drift (0.36.0 vs 0.36.1) was resolved upstream by the 1.1 patch — re-checked 2026-11-29 against the repo. The "standalone repo rather than the monorepo" half remains true as written. |
| 3 | `research/android-prover-feasibility.md` | 7 | "…proof server 9.0.2 **(ledger 1.0.2)** / node 2.1.101…" | **Flagged, no fix.** Not a version error — every number is right — but "(ledger 1.0.2)" is ambiguous shorthand for the `@midnightntwrk/ledger-v9` 1.0.2 client package (networks run ledger 9.1.0.1). Recorded here so a future reader doesn't chase it. |

**That is the complete findings set.** Everything else in `research/` checked clean.

## Verified and confirmed still correct (spot re-checks, 2026-11-29)

Claims that *could* have gone stale but were re-checked against ground truth today and still hold:

- **Lace "latest is 2.5.2"** (`research/stack-versions.md:34`) — still the latest extension release per the Lace GitHub releases API.
- **No-hyphen `@midnightntwrk/midnight-js` "latest 5.0.3"** (`research/glossary.md:248`, `research/stack-versions.md:38-39`, `research/launch-audit.md:38`) — npm `latest` is still 5.0.3. The "newer than the matrix, unverified, not recommended" label remains the right one.
- **`wallet-sdk-facade` 5.0.1 / `wallet-sdk` 2.0.1** (`research/blackbox-sponsor-verification.md`, checked 2026-11-29) — npm still agrees.
- **Documented upstream drifts that still hold today** (our notes about *their* pages, re-verified against `midnight-docs` `main` on 2026-11-29, so no errata needed):
  - `docs/compact/reference/ledger-adt.mdx` line 11 still reads "Compact language version 0.28.0, **compiler version 0.36.0**" — so `research/compact-patterns-outline.md:153`'s per-page note is accurate.
  - `docs/guides/networks-and-environments.mdx` still says "DApps on every network need **Wallet SDK 2.0.0, Midnight.js 5.0.0**" (its line-42 minimums) while its own line 583 says "test there with **Wallet SDK 2.0.1, Midnight.js 5.0.1**" — the internal inconsistency `research/glossary.md:247` flags is still live.
  - The ledger-8-era guide pages (`/guides/browser-dapp`, `/guides/local-proving`, the token tutorials, `node-toolkit`'s 1.2.0/4.1.1 check pins, the dapp-connector API reference header v4.0.1) remain as recorded in `research/stack-versions.md` §"Upstream pages checked" — these are the subject of our open upstream issue (PR #200, draft).
- **All forward-looking stack-pin lines** across the 35 briefs and 10 QA docs (`0.36.1 / 5.0.1 / 2.0.1 / 4.1.0 / 9.0.2 / 4.4.101 / 2.1.101 / 0.28.0 / 0.21.0`) — match the re-verified matrix.
- **Documented (not stale) version drifts inside our own library** — recorded as facts with their own labels, left untouched: `midnight-examples` pins `dapp-connector-api` 4.0.1 while the matrix pin is 4.1.0 (`research/example-patterns.md:28,270`, `research/wallet-prover-e2e.md:92` — Muse's decision 2026-11-24, recorded in `stack-versions.md` note 8); the `@midnightntwrk/midnight-js` (no hyphen) 5.0.2/5.0.3 publications vs the matrix's 5.0.1; devtools 0.5.3 published vs 0.5.1 in the matrix.
- **Dated run evidence and compile gates** (everywhere — `research/compact-patterns/README.md` GATE lines, `research/local-stack-verification.md`, `research/wallet-prover-e2e.md`, `research/in-app-prove-verification.md`, `research/nightpass-credential-model.md`'s cited NightAttest run) — correct as historical record of what was actually run, on what date, with what versions. Per the packet, these get errata notes only if their context moved; none of it moved.
- **`upstream-drafts/`** (2 files): `midnight-docs-issues.md` was re-verified against the specs on 2026-11-29 (one finding dropped as resolved, recorded in the draft); `proof-server-host-option.md` re-verified 2026-11-25 against tag `proof-server-9.0.2` and `main`. No stale pins in either.

## What was NOT verified

- No chain interaction of any kind: Preview, Preprod and Mainnet were not touched; this is a documentation sweep.
- Docker Hub *digests* were not re-fetched (only that the `9.0.2` tag exists, per `stack-versions.md`'s 2026-11-24/25 checks, which stand).
- The *content* of upstream page bodies beyond the version strings was not re-read — only the version claims in scope.

**Bottom line:** the library is in good shape — two errata notes added (both the same upstream fix, the 1.1 patch's hello-world toolchain bump), one ambiguity flagged, zero forward-looking pins wrong. The bigger finding is methodological: a cached fetch of the official matrix page served pre-patch versions, so "the live site" and "the docs repo" can disagree; future sweeps verify against the repo source.

Support — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000) · thanks to the Midnight team — [@midnightntwrk](https://github.com/midnightntwrk) — for the stack this work stands on.

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
