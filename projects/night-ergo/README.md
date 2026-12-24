# NIGHT-ERGO — Ergo on Midnight

> **Status — v0.1 prototype, NOT live (2026-11-29).** This repo is the design + offline prototype for a Rosen-style Ergo ↔ Midnight bridge. What is verified today: the offline Node.js cryptographic test suite passes **4/4** (`node --test tests/bridge.e2e.test.mjs`) — lock-box parsing, Watcher 60%+1 consensus, 4-of-7 Guard Ed25519 quorum, shielded/unshielded mint logic, burn-to-Ergo flow, and replay / under-quorum rejection, all in a local simulation.
>
> What is **not** done yet, honestly: the Compact contract is written for language version 0.27 and has **not been compiled or deployed** — Midnight's current Ledger 9 networks run Compact 0.36.1 / Midnight.js 5.0.1 / proof server 9.0.2, so porting to that stack is step one before any live network test. The ErgoScript contracts have not been compiled with an Ergo toolchain yet. **No bridge is live, no funds can move, and this code must not be used with real ERG.** The roadmap is: port → compile → deploy to Midnight Preview → live testnet run with test ERG → audit → only then talk about mainnet. See [STATUS.md](STATUS.md).


A production-oriented architecture, smart contract suite, and modular TypeScript/Node.js bridge implementation connecting the **[Ergo Blockchain](https://www.ergoblockchain.org/developers)** (eUTXO Proof-of-Work) to **[Cardano's Midnight Privacy Blockchain](https://docs.midnight.network/guides/networks-and-environments)** (Zero-Knowledge Dual-State Partner Chain).

This design extends the battle-tested two-layer **Watcher + Guard** model pioneered by **[Rosen Bridge](https://docs.ergoplatform.com/eco/rosen/)** so that **ERG** and Ergo native tokens can move seamlessly onto Midnight as either:

1. **Shielded Wrapped ERG (`zERG`)** — minted via Midnight's [`mintShieldedToken`](https://docs.midnight.network/examples/contracts/token-transfers) into Zswap-shielded UTXOs for private balances, confidential counterparties, and selective disclosure.
2. **Unshielded Wrapped ERG (`rsERG`)** — minted via [`mintUnshieldedToken`](https://docs.midnight.network/examples/contracts/token-transfers) for transparent DeFi composability on Midnight's public ledger.

---

## Architecture at a Glance

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│                         ERGO BLOCKCHAIN (eUTXO / PoW)                        │
│  [User Wallet] ──► [Bridge Lock Box (ErgoScript)]                            │
│                    R4: targetChain ("midnight")                              │
│                    R5: recipientCommitment / shieldedPubKey                  │
│                    R6: assetMode ("shielded" | "unshielded") + bridgeFee     │
└───────────────────────────────┬──────────────────────────────────────────────┘
                                │ (1) Confirmations >= ERGO_CONFIRMATIONS
                                ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│                  LAYER 1: ROSEN-STYLE WATCHER NETWORK                        │
│  • Monitors Ergo Lock Boxes & Midnight Burn Events                           │
│  • Stakes RSN collateral for Sybil resistance & slashing                     │
│  • Posts Event Commitments on Ergo Event Trigger (60% + 1 Quorum)            │
└───────────────────────────────┬──────────────────────────────────────────────┘
                                │ (2) Approved Event Trigger on Ergo
                                ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│                LAYER 2: GUARD FEDERATION (M-of-N TSS / Multisig)             │
│  • Independently verifies source-chain finality (Ergo Node / Blockfrost)     │
│  • Rejects invalid, forked, or duplicate events                              │
│  • Signs canonical domain-separated attestation (Ed25519 / TSS quorum)       │
└───────────────────────────────┬──────────────────────────────────────────────┘
                                │ (3) M-of-N Guard Attestation + ZK Proof
                                ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│               CARDANO MIDNIGHT PRIVACY BLOCKCHAIN (Compact v0.27)            │
│  [ErgoMidnightBridge.compact]                                                │
│  • Verifies Guard M-of-N quorum & checks eventId against nullifier Set       │
│  • Mints Shielded zERG (Zswap) OR Unshielded rsERG (Public Ledger)           │
│  • Supports Burn-to-Ergo with Ergo address disclosure & viewing-key proofs   │
│  • Local Proof Server (:6300) generates client-side ZK proofs                │
└──────────────────────────────────────────────────────────────────────────────┘
```

## Repository Structure

```text
ergo-midnight-bridge/
├── contracts/
│   ├── ergo/
│   │   ├── bridge_lock.es          # ErgoScript lock/unlock vault contract
│   │   ├── event_trigger.es        # Watcher 60%+1 consensus event trigger
│   │   └── guard_sign_box.es       # Guard quorum & collateral enforcement
│   └── midnight/
│       ├── ergo_bridge.compact     # Midnight Compact v0.27 bridge contract (zERG & rsERG)
│       └── README.md               # Compilation & ZK artifact guide
├── packages/
│   ├── shared-types/               # Canonical types, SHA-256 event hashing, Ed25519 quorum crypto
│   ├── ergo-adapter/               # @fleet-sdk/core lock tx builder & lock-box scanner
│   ├── midnight-adapter/           # Midnight.js providers (Blockfrost & undeployed), witnesses & bridge client
│   └── guard-coordinator/          # Independent event verification & M-of-N signing coordinator
├── tests/
│   └── bridge.e2e.test.mjs         # Runnable end-to-end cryptographic bridge test suite
├── docs/
│   ├── ARCHITECTURE.md             # Full technical architecture & Kachina dual-state integration
│   ├── SECURITY_MODEL.md           # Threat model, replay protection, slashing & auditability
│   ├── PROTOCOL_SPEC.md            # Ergo register schema, Compact circuits & fee model
│   ├── DEPLOYMENT_GUIDE.md         # Local (undeployed), Preprod & Mainnet (Blockfrost) runbook
│   └── GITHUB_MUSE_UPLOAD.md       # Instructions for uploading this repo to GitHub via Muse agent
├── .github/workflows/ci.yml        # GitHub Actions CI pipeline
├── docker-compose.yml              # Local devnet stack (Midnight node/indexer/proof-server + services)
├── .env.example                    # Environment configuration template
└── package.json                    # Workspace scripts & dependencies
```

## Quick Start & Verification

### 1. Run the Offline End-to-End Cryptographic Test Suite
No external network or RPC keys are required to verify the core bridge state machine, Ergo lock-box parser, Guard M-of-N Ed25519 quorum verification, shielded/unshielded minting, burn-to-Ergo flow, and replay/under-quorum attack protections:

```bash
node --test tests/bridge.e2e.test.mjs
```

### 2. Install Full SDK Dependencies (Node.js ≥ 22 for Midnight.js)
Per the [Midnight Networks & Environments Guide](https://docs.midnight.network/guides/networks-and-environments), production deployment requires Node.js 22+ and Docker:

```bash
cp .env.example .env
npm install
```

### 3. Compile the Midnight Compact Contract
Install the Compact compiler toolchain from [Midnight Docs](https://docs.midnight.network/compact/reference/writing) and compile:

```bash
compact compile contracts/midnight/ergo_bridge.compact contracts/midnight/managed/ergo-bridge
```

### 4. Start Local Development Stack
```bash
docker compose up -d
```

## Key Technical Grounding & References
- **Midnight Mainnet & Architecture**: Hybrid dual-state ledger (shielded Zswap UTXOs + unshielded public ledger via the Kachina protocol), NIGHT and DUST dual-token model ([Tokens on Midnight](https://docs.midnight.network/tokens/overview)).
- **Midnight Endpoints (Late 2026)**: Midnight retired its hosted Mainnet and Preprod indexer/RPC endpoints in October–November 2026; production and preprod connect via Blockfrost (`https://midnight-mainnet.blockfrost.io/api/v0?project_id=...`) with a local Proof Server on port `6300` ([Networks & Environments](https://docs.midnight.network/guides/networks-and-environments)).
- **Midnight.js SDK**: Modular provider architecture (`@midnight-ntwrk/midnight-js-*`) ([Midnight.js API Reference](https://docs.midnight.network/api-reference/midnight-js)).
- **Rosen Bridge**: Ergo-centric Watcher/Guard architecture with Ergo-recorded auditability and M-of-N Guard execution ([Rosen Bridge ErgoDocs](https://docs.ergoplatform.com/eco/rosen/), [rosen-bridge/guard-service](https://github.com/rosen-bridge/guard-service)).
- **Ergo Development**: ErgoScript `sigmaProp` ([ErgoDocs](https://docs.ergoplatform.com/dev/scs/sigma/sigma-prop/)) and `@fleet-sdk/core` ([Fleet SDK](https://fleet-sdk.github.io/docs/transaction-building)).

## Uploading to GitHub via Muse Agent
See [`docs/GITHUB_MUSE_UPLOAD.md`](docs/GITHUB_MUSE_UPLOAD.md) for exact repository metadata, suggested GitHub topics, branch protection rules, and ready-to-run git commands.

## License
MIT — see [`LICENSE`](LICENSE).


---

## Support / Built by

Built by **@kshot9000** — an independent builder, not a member of the Ergo, Cardano, Midnight, or Rosen Bridge teams. All repos are public and open source; help, reviews, and PRs are welcome and appreciated.

- Ergo (ERG): `9fcM5RWnAjmP4vx5bnW6yohB6H9bLq8sJbaPLHtwZLtQPB32Pvy`
- Cardano (ADA): `addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v`
- Midnight (shielded): `mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q`
