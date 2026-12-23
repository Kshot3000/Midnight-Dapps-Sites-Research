# NIGHT-ERGO — Honest Status

_Last updated: 2026-11-29 (v0.1 initial publication)_

## Verified (observed, this repo)

- Offline end-to-end cryptographic test suite: **4/4 tests pass** with
  `node --test tests/bridge.e2e.test.mjs` (Node, no network, no keys).
  Coverage: Ergo lock-box parsing, Watcher 60%+1 event consensus,
  4-of-7 Guard Ed25519 quorum signing/verification, shielded `zERG` and
  unshielded `rsERG` mint logic in simulation, burn-to-Ergo flow,
  emergency pause, and rejection of under-threshold / duplicate /
  rogue Guard signatures.
- Repository structure, contracts, adapters, and docs are published as
  a complete v0.1 prototype design.

## Not yet done (do not claim otherwise)

- The Midnight Compact contract (`contracts/midnight/ergo_bridge.compact`)
  targets `pragma language_version 0.27` and the adapter packages target
  Midnight.js 4.1.0. Current Midnight networks (Ledger 9) run Compact
  0.36.1, Midnight.js 5.0.1, proof server 9.0.2, indexer 4.4.101 —
  Midnight.js 4.x cannot transact on Ledger 9 networks. **Porting to the
  Ledger 9 stack is required before any live deployment.**
- The Compact contract has not been compiled; no ZK artifacts exist yet.
- The ErgoScript contracts (`contracts/ergo/*.es`) have not been compiled
  or tested with an Ergo toolchain / testnet node yet.
- No contract is deployed on any network (undeployed, Preview, Preprod,
  or Mainnet). No Watcher or Guard federation is running.
- No security audit has been performed.

## Roadmap

1. Port Compact contract + adapters to Compact 0.36.1 / Midnight.js 5.0.1 (Ledger 9).
2. Compile the Compact contract; generate ZK artifacts; unit-test circuits.
3. Compile ErgoScript contracts; deploy lock/event/guard boxes on Ergo testnet.
4. Deploy to Midnight Preview; run a live end-to-end test with test ERG (zero real value).
5. Publish the live run (tx ids, contract address) in this file.
6. Independent review / audit before any mainnet discussion.

**No bridge is live and no funds can move until step 5 is published here.**
