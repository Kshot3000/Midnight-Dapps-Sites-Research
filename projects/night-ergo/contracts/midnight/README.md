# Midnight Compact Bridge Contract (`ergo_bridge.compact`)

This directory contains the Midnight zero-knowledge smart contract written in **[Compact (`pragma language_version 0.27`)](https://docs.midnight.network/compact/reference/writing)**.

## Compiling the Contract

```bash
compact compile contracts/midnight/ergo_bridge.compact contracts/midnight/managed/ergo-bridge
```

Compilation outputs:
- `managed/ergo-bridge/contract/index.cjs` & `index.d.ts` — Generated TypeScript bindings consumed by `packages/midnight-adapter`.
- `managed/ergo-bridge/keys/` — Prover and verifier keys loaded by `NodeZkConfigProvider` (`@midnight-ntwrk/midnight-js-node-zk-config-provider`).
- `managed/ergo-bridge/zkir/` — Zero-Knowledge Intermediate Representation circuits executed by the local Proof Server (`http://127.0.0.1:6300`).

## Dual Token Pools
Because Midnight tracks shielded and unshielded assets in separate pools ([Tokens on Midnight](https://docs.midnight.network/tokens/overview)), this contract exposes two domain-separated token colors:
- **`ergo:zERG`** — Shielded Zswap wrapped ERG (`mintShieldedToken` / `receiveShielded`).
- **`ergo:rsERG`** — Unshielded public wrapped ERG (`mintUnshieldedToken` / `receiveUnshielded`).
