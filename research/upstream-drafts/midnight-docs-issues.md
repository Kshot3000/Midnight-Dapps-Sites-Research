DRAFT — not filed. Held for Kshot's weekly batch; would be posted publicly under his account. Do not file.

# Docs accuracy: "Writing a contract" example opens with a pragma the current compiler rejects, and the wallet developer guide still installs ledger-8-era packages with the wrong DUST role

**Repo:** [midnightntwrk/midnight-docs](https://github.com/midnightntwrk/midnight-docs)
**Component:** documentation (guides, Compact reference, SDKs)
**Re-verified:** 2026-11-29 against the live docs site (both pages fetched 2026-11-29) and against my live local-stack runs of 2026-11-24/25 (links below). Two findings below — each with the page, what it says, what I observed, and a suggested fix. Nothing here is mainnet: all evidence is from the local stack and read-only official pages.

## Summary

I'm building dapps on Midnight and I verified the documented paths against the current toolchain (Compact 0.36.1, language 0.28.0 — the versions the [compatibility matrix](https://docs.midnight.network/relnotes/support-matrix) names for Mainnet, Preview, and Preprod). Two official pages carry content the current toolchain and current specs no longer support.

## Findings

### 1. "Writing a contract" — the flagship example opens with `pragma language_version 0.27;`, which the current compiler rejects

- **Page:** [Writing a contract](https://docs.midnight.network/compact/reference/writing) — fetched 2026-11-29; the opening code block still starts with `pragma language_version 0.27;`.
- **What I observed:** compiler 0.36.1 accepts exactly `pragma language_version 0.28;`. Compiling a contract with `0.27` fails with `language version 0.28.0 mismatch` (exit 255). Tested 2026-11-24 on my local stack. The [compatibility matrix](https://docs.midnight.network/relnotes/support-matrix) (fetched 2026-11-29) says of toolchain 0.36.1: "Language version 0.28.0" — so the page's example cannot compile with the matrix's own pinned toolchain.
- **Suggested fix:** update the example (and any other quoted examples) to `pragma language_version 0.28;`.

### 2. Wallet developer guide — installs ledger-8-era packages (deprecated npm scope) and states the DUST role as 4; the current role is 2

- **Page:** [Midnight wallet SDK](https://docs.midnight.network/sdks/official/wallet-developer-guide) — fetched 2026-11-29.
- **What it says:** the install block is `npm install @midnight-ntwrk/wallet-sdk-facade @midnight-ntwrk/wallet-sdk-hd @midnight-ntwrk/wallet-sdk-address-format @midnight-ntwrk/wallet-sdk-unshielded-wallet @midnight-ntwrk/wallet-sdk-shielded @midnight-ntwrk/wallet-sdk-dust-wallet @midnight-ntwrk/ledger-v8` — the dashed `@midnight-ntwrk` scope for the wallet SDK packages plus `@midnight-ntwrk/ledger-v8` (ledger 8). The derivation section states `4 (Roles.Dust): DUST token operations`.
- **What I observed:** against the current specs — fetched 2026-11-29 — the [compatibility matrix](https://docs.midnight.network/relnotes/support-matrix) lists Wallet SDK 2.0.1 as npm `@midnightntwrk/wallet-sdk` (undashed scope), and the [Keys and addresses](https://docs.midnight.network/concepts/keys-and-addresses) page — "The facts on this page match Wallet SDK 2.0.1 … and ledger 9" — assigns **`Roles.Dust` = 2**; role 4 is `Roles.EcdsaUnshielded` (the ECDSA unshielded signing key). The deprecated-scope problem on this page was previously reported in [#1238](https://github.com/midnightntwrk/midnight-docs/issues/1238) (closed 2026-08-24, no comments); the page still carries the stale install block and role table in my 2026-11-29 fetch.
- **Suggested fix:** refresh the install block to the current package set/scope (per the compatibility matrix) and fix the role table to match the ledger-9 role constants, or explicitly mark the page as a legacy (ledger-8) reference so developers don't copy its install block.

## Re-verification log — why this batch is smaller than the one drafted 2026-11-28

The batch was first drafted 2026-11-28 with six findings. Before filing I re-verified every one against the live site on **2026-11-29** (per the team's "drop anything that no longer reproduces" rule), and the docs site had been restructured in the meantime:

- **Dropped — "hello-world quickstart uses `yarn` in an npm-only project":** superseded. The quickstart moved from `guides/hello-world` (now 404) to [`getting-started/hello-world`](https://docs.midnight.network/getting-started/hello-world) (fetched 2026-11-29) and now targets `midnightntwrk/example-hello-world` with Yarn as the documented package manager (the repo pins `yarn@1.22.22` via `packageManager`; `corepack enable` is the documented setup).
- **Dropped — "documented compile paths no longer exist":** superseded. I cloned `example-hello-world` and confirmed the documented flow: the page tells the reader to *create* `contracts/hello-world.compact`, and the repo's `compile` script is exactly the documented `compact compile contracts/hello-world.compact contracts/managed/hello-world`.
- **Dropped — "quoted compile output disagrees (rows=26 vs 36)":** no longer a discrepancy. The new page's quoted output (`Compiling 1 circuits: / circuit "storeMessage" (k=6, rows=26)`) now matches the README of the repo it points to. Honesty note: the `rows=` line is emitted by the ZKIR final-compilation stage, which my offline toolchain (0.36.1, 7fa3a117c) skips — I ran the page's exact contract through `compactc` (exit 0, "Warning: ZKIR not found; skipping final circuit compilation") — so I am reporting that page and README agree, not independently re-measuring the rows figure.
- **Dropped — "manage-dust Preview reset-date self-contradiction (6 vs 7 November)":** no longer reproduces. The [Manage DUST](https://docs.midnight.network/guides/manage-dust) page was rewritten (fetched 2026-11-29); neither date line appears. The compatibility matrix is consistent: "Preview relaunched as a new chain on 7 November 2026."

## Prior art / related (checked 2026-11-28, 23 open issues)

A read-only search of issues in `midnightntwrk/midnight-docs` on 2026-11-28 (terms included `language_version`, `yarn`, `wallet-developer`, `manage-dust`, `0.27`) found no open issue covering finding 1 or 2 as stated here. Related, not duplicates:

- [#1238](https://github.com/midnightntwrk/midnight-docs/issues/1238) (closed 2026-08-24, no comments): the deprecated `@midnight-ntwrk` scope on the wallet developer guide — predates finding 2; the page was not updated, which is why 2 still stands (and now also carries the role-table error).
- [#1587](https://github.com/midnightntwrk/midnight-docs/issues/1587) (open): replace the Quickstart page's `create-mn-app` content with the `midnight-examples` scaffolder — same page family, different drift; the 2026-11-29 restructure may have moved the target of that issue.
- [#1708](https://github.com/midnightntwrk/midnight-docs/issues/1708) (open): seven guides still use `setNetworkId`, removed in Midnight.js 5 — same class of stale API references.
- [#1487](https://github.com/midnightntwrk/midnight-docs/issues/1487) (open): Test and debug page code samples don't run as written — same class, different page.

## Evidence in my research briefs (public repo)

- [Compact patterns outline](https://github.com/Kshot3000/Midnight-Dapps-Sites-Research/blob/main/research/compact-patterns-outline.md) — the `0.27` rejection test and the fetched writing-page body (finding 1).
- [Stack versions brief, §B](https://github.com/Kshot3000/Midnight-Dapps-Sites-Research/blob/main/research/stack-versions.md) — the ledger-8-era label for the wallet developer guide (finding 2).
- [Local stack verification brief, §7](https://github.com/Kshot3000/Midnight-Dapps-Sites-Research/blob/main/research/local-stack-verification.md) — the original hello-world quickstart friction items (superseded by the 2026-11-29 restructure; kept for the record).
- [DUST registration brief, §9](https://github.com/Kshot3000/Midnight-Dapps-Sites-Research/blob/main/research/dust-registration.md) — the manage-dust date contradiction (superseded by the page rewrite; kept for the record).

Thank you for considering this.
