# Deployment Guide (Local Devnet, Preprod & Mainnet)

## 1. Prerequisites
- **Node.js ≥ 22** (required for `@midnight-ntwrk/midnight-js-*` SDK packages per [Midnight Networks & Environments](https://docs.midnight.network/guides/networks-and-environments)).
- **Docker** (for the local Midnight Proof Server and optional `undeployed` local node/indexer).
- **Compact Compiler** (`compact` CLI v0.27+) from [Midnight Docs](https://docs.midnight.network/compact/reference/writing).
- **Ergo Node** (or Ergo Explorer API) + `@fleet-sdk/core` for compiling and deploying the ErgoScript P2S addresses.
- **Blockfrost Project ID** for Midnight `preprod` or `mainnet` (note: Midnight retired its self-hosted Mainnet and Preprod indexer/RPC endpoints in October–November 2026; see [Migration Guide](https://docs.midnight.network/guides/networks-and-environments)).

---

## 2. Environment Endpoints Reference

| Midnight Network | Indexer (GraphQL) | Node RPC | Proof Server |
| :--- | :--- | :--- | :--- |
| `undeployed` (local Docker) | `http://localhost:8088/api/v4/graphql` | `ws://localhost:9944` | `http://127.0.0.1:6300` |
| `preprod` (Blockfrost) | `https://midnight-preprod.blockfrost.io/api/v0?project_id=...` | `https://rpc.midnight-preprod.blockfrost.io?project_id=...` | `http://127.0.0.1:6300` |
| `mainnet` (Blockfrost) | `https://midnight-mainnet.blockfrost.io/api/v0?project_id=...` | `https://rpc.midnight-mainnet.blockfrost.io?project_id=...` | `http://127.0.0.1:6300` |

> **Security Rule**: Always run the Midnight Proof Server locally (`http://127.0.0.1:6300`) so private witness data never leaves your host ([Local Proving Guide](https://docs.midnight.network/guides/local-proving)).

---

## 3. Step-by-Step Deployment

### Step 1: Verify Core Cryptographic Logic Locally
```bash
node --test tests/bridge.e2e.test.mjs
```

### Step 2: Compile the Midnight Compact Contract
```bash
npm run compact:compile
```
This produces the TypeScript contract bindings, prover keys, verifier keys, and ZKIR files under `contracts/midnight/managed/ergo-bridge/`.

### Step 3: Start Local Midnight Proof Server (and Local Node if `undeployed`)
```bash
# For preprod/mainnet (proof server only):
docker compose up -d midnight-proof-server

# For local undeployed devnet (node + indexer + proof server):
docker compose --profile local-dev up -d
```

### Step 4: Compile & Fund Ergo Contracts
1. Insert the Guard Federation's compressed secp256k1 public keys into `contracts/ergo/bridge_lock.es` and `contracts/ergo/guard_sign_box.es`.
2. Compile the ErgoScript files to P2S addresses using Ergo AppKit (`org.ergoplatform:ergo-appkit_2.12:6.0.0`) or `@fleet-sdk/compiler`.
3. Record the resulting `ERGO_BRIDGE_LOCK_ADDRESS` and `ERGO_EVENT_TRIGGER_ADDRESS` in `.env`.

### Step 5: Deploy `ergo_bridge.compact` on Midnight
1. Ensure your deployment wallet has **NIGHT** (generating sufficient **DUST** for deployment fees).
2. Configure `MIDNIGHT_NETWORK` and `BLOCKFROST_PROJECT_ID` in `.env`.
3. Assemble `MidnightProviders` via `packages/midnight-adapter/src/providers.ts` and call `deployContract(...)` with the initial `guardQuorumRoot` and `guardThreshold`.
4. Save the deployed contract address to `MIDNIGHT_BRIDGE_CONTRACT_ADDRESS` in `.env`.

### Step 6: Launch Watchers & Guard Coordinators
- Distribute Guard Ed25519/TSS key shares securely across independent operators (never store multiple Guard keys on a single machine).
- Monitor Guard DUST balances and Ergo/Midnight node sync status continuously.
