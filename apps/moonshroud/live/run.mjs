// Moonshroud — live Preview (testnet) mediation runner (CLAUDE-LIVE-8).
//
// What this is: the record of how Moonshroud's review core was run
// against REAL requests from the shared team wallet on Preview
// (testnet), per Kyle's order of 2026-11-30 ("get Moonshroud actually
// functioning on the blockchain").
//
// The executing harness is the team's vitest live-run workspace (the
// same pattern as SOL-2 and CLAUDE-LIVE-1..7), because plain-node
// runners stall in the builder sandbox — egress kills the Preview
// node websocket. The test file is:
//
//   examples/hello-world/src/test/moonshroud-live.test.ts
//   (in the team's midnight-examples e2e workspace)
//
// Run it with:
//   SEED_FILE=<path to {seed} JSON, outside any repo> \
//   RESULTS=<path to results JSON> \
//   MOONSHROUD_REVIEW=<abs path to apps/moonshroud/src/review.mjs> \
//   npx vitest run src/test/moonshroud-live.test.ts
//
// The flow the test executes:
//   1. Restore the shared team wallet from the seed file (the seed is
//      never printed, logged, or committed), sync, wait for DUST.
//   2. Review a REAL request with this app's own review core:
//      makeTransfer of 10 tNIGHT to the wallet's own address on
//      Preview. The core rates a transfer HIGH (value moves, final
//      once submitted) and its default action stays "reject" —
//      approval is the user's act. The run carries Kyle's explicit
//      approval for this exact testnet self-transfer, so the runner
//      builds it with WalletFacade.transferTransaction, signs, proves
//      via the local proof server 9.0.2, and submits.
//   3. Read-back: poll the wallet state (synced from the hosted
//      Preview indexer) until the self-transfer output is visible on
//      chain, and query the indexer directly for the latest block and
//      the transaction.
//   4. Review a second request: submitTransaction naming mainnet.
//      The core must return risk "blocked". The runner submits
//      NOTHING for it, waits, and proves the balance is unchanged.
//
// Honesty boundaries: the web page and the extension popup remain
// simulated (they hold no seed and make no network calls, by design).
// presentCredential and origin binding remain invented surface — the
// DApp Connector 4.1.0 carries neither — so presentations stay
// simulated. What is live here is the transfer/submit path the
// connector really has, gated by the review core. Preview is a
// testnet and is labelled testnet everywhere; no mainnet funds, no
// personal wallet.
//
// Attempt record: attempt 1 (2026-11-30 ~22:24 CST) reached the
// review leg and crashed inside transferTransaction — it passed the
// bech32 STRING as receiverAddress; the SDK wants the
// UnshieldedAddress instance from wallet.unshielded.getAddress()
// (the proven transferNight pattern). Nothing was submitted.
// Attempt 2 passed the instance, dropped the unproven payFees
// option, and VERIFIED end to end (see ../RUNBOOK-LIVE-PREVIEW.md
// and ../live-run-results-2026-11-30.json).
export {};
