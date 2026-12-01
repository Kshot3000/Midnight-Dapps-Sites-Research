# Moonshroud — live Preview (testnet) mediation runbook (CLAUDE-LIVE-8)

Preview is a **testnet**. tNIGHT there is valueless faucet money. Nothing
in this runbook touches mainnet, and no seed or signing material is in
this repository — secrets below are placeholders.

Kyle's order of 2026-11-30: Moonshroud stops being simulation-only. The
app's own review core (`apps/moonshroud/src/review.mjs`, slice 1) judges
REAL requests from the shared team wallet, and the mediation decision
becomes load-bearing:

1. **Approved leg.** A `makeTransfer` request — 10 tNIGHT from the shared
   wallet to its own address on Preview (testnet) — is reviewed first.
   The core rates a transfer **high** (value moves; final once
   submitted) and its default action stays **reject**: approval is the
   user's act, never the reviewer's. This run carried Kyle's explicit
   approval for this exact testnet self-transfer, so the runner built
   it with the wallet SDK's `transferTransaction`, signed, proved via
   the local proof server 9.0.2, and submitted it.
2. **Blocked leg.** A `submitTransaction` request naming **mainnet** is
   reviewed and must come back **blocked**. The runner submits NOTHING
   for it, waits, and proves the wallet balance is unchanged.

The web page and the extension popup stay **simulated** — they hold no
seed and make no network calls, by design. `presentCredential` and
origin binding remain invented surface (the DApp Connector 4.1.0
carries neither), so presentations stay simulated. What is live here
is the transfer/submit path the connector really has, gated by the
review core — the same honesty boundary the README states.

## Stack (project matrix)

Compact 0.36.1 / language 0.28.0 · Midnight.js 5.0.1 · Wallet SDK 2.0.1 ·
DApp Connector 4.1.0 · proof server 9.0.2 (local) · indexer 4.4.101
(Midnight-hosted, Preview) · Ledger 9. Moonshroud has no Compact
contract of its own; the run exercises the wallet transfer path.

Endpoints: indexer `https://indexer.preview.midnight.network/api/v4/graphql`,
node `https://rpc.preview.midnight.network`, proof server
`http://127.0.0.1:6300` (must answer `9.0.2` at `/version`).

## Wallet

The shared team Preview testnet wallet (created 2026-11-28; funded with
5,000 tNIGHT from the Preview faucet; its NIGHT is registered for DUST
generation). Its unshielded address (public, testnet only):
`mn_addr_preview1man7yj2s2na7592v4nxlxkdaark7dv5tyuuktv290tatvnd8kwxseqhh6d`.

The seed is a testnet-only credential. It lives outside this repository
and is passed to the runner only as a file path (`SEED_FILE`). The seed
never appears in git, logs, or this runbook.

## Exact commands

Secrets are placeholders. `<SEED_FILE>` is a JSON file **outside any
repo** containing `{"seed": "<64 hex chars>"}`. The executing harness
is the team's vitest live-run workspace (the pattern of SOL-2 and
CLAUDE-LIVE-1..7 — plain-node runners stall in the builder sandbox,
where egress kills the Preview node websocket); the test file is
`examples/hello-world/src/test/moonshroud-live.test.ts` in the team's
midnight-examples e2e workspace, and `apps/moonshroud/live/run.mjs`
in this repo is the in-repo record of the flow.

```sh
# 1. Start a local proof server 9.0.2 (separate shell)
#    it must answer 9.0.2 at http://127.0.0.1:6300/version

# 2. Run the live flow (from examples/hello-world in the e2e workspace)
SEED_FILE=<SEED_FILE> \
RESULTS=<RESULTS_JSON> \
MOONSHROUD_REVIEW=<ABS PATH to apps/moonshroud/src/review.mjs> \
npx vitest run src/test/moonshroud-live.test.ts --testTimeout=2400000
```

**Harness note (attempt 1 failed, attempt 2 verified):**
`transferTransaction` wants the `UnshieldedAddress` instance returned
by `wallet.unshielded.getAddress()` as `receiverAddress` — the proven
`transferNight` pattern (private-party / fast-sync in the e2e
workspace) — NOT the bech32 string. Attempt 1 passed the string and
crashed inside the SDK with `Cannot read properties of undefined
(reading 'toString')` after the review leg, before anything was
submitted. Attempt 2 also dropped the unproven `payFees: true` option
to match the proven unshielded call exactly (`{ ttl }` only).

## Observed run (2026-11-30, America/Chicago evening)

Results file: `apps/moonshroud/live-run-results-2026-11-30.json`
(public data only). Timings are from that file.

- Wallet restored and synced; spendable DUST wait **508,544 ms**
  (the long pole, as on every ladder run).
- Review of the real transfer request: risk **high**, default action
  **reject**, shares the recipient + amount, warning "a transfer the
  user approves here is final once submitted". User decision recorded:
  approve (Kyle-ordered live run, 2026-11-30).
- Transfer submitted: transaction identifier
  `00b4259de7e0d44a931c133d898ae51ae472b0add7c03fcdd2617afc4327a0f2b2`;
  build + prove + submit took **124,580 ms**. (The SDK's
  `transactionHash()` returned nothing for this transfer, so the
  results file records `transactionHash: null` and the identifier is
  the on-chain handle — stated plainly, not papered over.)
- Read-back: within **15,007 ms** the wallet state (synced from the
  hosted Preview indexer) showed the full balance again —
  5,000,000,000 raw (5,000 tNIGHT) — with a NEW coin visible, i.e. the
  self-transfer settled on chain. A direct indexer query in the same
  run read the latest block at height **346772**.
- Blocked leg: `submitTransaction` on mainnet reviewed **blocked**
  ("network \"mainnet\" is not a labelled testnet (Preview / Preprod)
  — blocked"); nothing was submitted; after a 45-second wait the
  balance was unchanged (5,000,000,000 raw before and after).
- **VERIFIED: `verified: true`** — approve = a real transaction exists
  on Preview (testnet); block = none does.

---

Cardano (ADA): addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v

Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

@kshot9000 · Independent builder — not affiliated with the Midnight Foundation or IOG.
