# Technical Architecture: Ergo ↔ Cardano Midnight Privacy Bridge

## 1. Executive Design Goal

Bringing the **[Ergo Blockchain](https://www.ergoblockchain.org/developers)** onto **[Cardano's Midnight Privacy Blockchain](https://dev.to/midnight-aliit/midnight-mainnet-is-live-the-privacy-stack-just-got-real-4d65)** requires reconciling two fundamentally different execution models:

| Dimension | Ergo Blockchain | Cardano Midnight Network |
| :--- | :--- | :--- |
| **Ledger Model** | Extended UTXO (eUTXO) with registers `R4–R9` and Sigma Protocols ([ErgoDocs](https://docs.ergoplatform.com/dev/scs/sigma/sigma-prop/)) | Hybrid Dual-State Model: shielded Zswap UTXOs + unshielded public ledger via the Kachina Protocol ([Tokens on Midnight](https://docs.midnight.network/tokens/overview)) |
| **Consensus & Finality** | Proof-of-Work (Autolykos) — probabilistic finality requiring confirmation depth (`>= 20` blocks) | Cardano Partner Chain — Substrate-based block production transitioning to Cardano SPOs ([Midnight Mainnet](https://dev.to/midnight-aliit/midnight-mainnet-is-live-the-privacy-stack-just-got-real-4d65)) |
| **Smart Contract Language** | ErgoScript (`sigmaProp`) ([ErgoDocs](https://docs.ergoplatform.com/dev/scs/sigma/sigma-prop/)) | Compact (`pragma language_version 0.27;`) compiling to ZK circuits + TypeScript APIs ([Compact Reference](https://docs.midnight.network/compact/reference/compact-reference)) |
| **Fee & Resource Model** | ERG (nanoERG) paid per transaction | Dual-token: **NIGHT** (unshielded governance/value) generates **DUST** (shielded, non-transferable regenerating resource for execution) ([Tokens on Midnight](https://docs.midnight.network/tokens/overview)) |
| **Privacy Primitives** | Sigma Protocols (non-interactive zero-knowledge proofs of discrete logs / ring signatures) | Client-side ZK-SNARK proofs generated via local Proof Server (`localhost:6300`), explicit `disclose(...)` selective disclosure ([Midnight.js](https://docs.midnight.network/sdks/official/midnight-js)) |

---

## 2. Why an Extended Rosen Bridge Architecture?

**[Rosen Bridge](https://docs.ergoplatform.com/eco/rosen/)** is Ergo's production cross-chain bridge (already live for Cardano, Bitcoin, Ethereum, BSC, Dogecoin, Runes, and Firo) using an **Ergo-centric two-layer consensus model** ([rosen-bridge/guard-service](https://github.com/rosen-bridge/guard-service)):

1. **Layer 1 — Watchers**: Open, permissionless participants who stake **RSN** collateral, monitor source and destination chains, and post signed event commitments onto Ergo. Once **60% + 1** of active Watchers agree on a confirmed event, an on-chain **Event Trigger Box** is created on Ergo.
2. **Layer 2 — Guards**: A federated M-of-N set of high-collateral operators who independently re-verify every Event Trigger against their own full nodes/indexers before co-signing execution transactions via multi-signature or Threshold Signature Schemes (TSS).

### Adapting Rosen to Midnight's Privacy Model
While standard Rosen minimizes destination-chain smart contracts, Midnight's **programmable privacy** requires a thin, audited **Compact** bridge contract (`contracts/midnight/ergo_bridge.compact`) on Midnight to:
- Mint **shielded tokens (`zERG`)** via `mintShieldedToken(...)` so users gain Zswap confidentiality immediately upon arrival ([Token Transfers](https://docs.midnight.network/examples/contracts/token-transfers)).
- Mint **unshielded tokens (`rsERG`)** via `mintUnshieldedToken(...)` for users who want transparent DeFi composability ([Tokens on Midnight](https://docs.midnight.network/tokens/overview)).
- Enforce **on-chain replay protection** via a `Set<Bytes<32>>` of processed `eventId` nullifiers.
- Verify **Guard M-of-N attestations** and support **selective disclosure** (optional viewing keys / compliance proofs) without leaking the recipient's shielded balance or counterparty graph.

---

## 3. Dual-Pool Asset Architecture (`zERG` vs. `rsERG`)

As documented in [Tokens on Midnight](https://docs.midnight.network/tokens/overview), Midnight maintains shielded and unshielded tokens in **separate pools** — there is no native protocol opcode to convert a single token color between shielded and unshielded states.

To solve this cleanly while maintaining a strict **1:1 ERG backing invariant** on Ergo:

- **Pool A — Shielded `zERG`**: Domain separator `pad(32, "ergo:zERG")`. Minted with `mintShieldedToken` into a shielded Zswap coin owned by the user's `ZswapCoinPublicKey`. On exit, the user calls `burnShieldedToErgo` sending the coin to the contract / shielded burn address and explicitly disclosing `(amount, ergoRecipientHash, nonce)`.
- **Pool B — Unshielded `rsERG`**: Domain separator `pad(32, "ergo:rsERG")`. Minted with `mintUnshieldedToken` into the public ledger. On exit, the user calls `burnUnshieldedToErgo` via `receiveUnshielded(color, amount)` and discloses the Ergo destination address.
- **Total Supply Invariant**:
  $$\text{Locked ERG on Ergo} \ge \text{Circulating } z\text{ERG} + \text{Circulating } rs\text{ERG} + \text{Accrued Bridge Fees}$$

---

## 4. End-to-End Cross-Chain Flows

### Flow A: Ergo → Midnight (Lock & Mint)
1. **Lock on Ergo**: User constructs a transaction via `@fleet-sdk/core` (`packages/ergo-adapter/src/lockTxBuilder.ts`) sending ERG (or an approved Ergo token) to the compiled `bridge_lock.es` P2S address with registers:
   - `R4`: `Coll[Byte]` — Target chain identifier (`"midnight"`).
   - `R5`: `Coll[Byte]` — 32-byte Midnight recipient commitment (`ZswapCoinPublicKey` for shielded `zERG`, or unshielded address hash for `rsERG`).
   - `R6`: `Coll[Byte]` — Encoded mode flag (`0x01` = shielded `zERG`, `0x02` = unshielded `rsERG`) + bridge fee & network fee parameters.
2. **Watcher Observation**: Watchers wait for `ERGO_CONFIRMATIONS_REQUIRED` (default `20` blocks on Ergo), parse `R4–R6`, compute the canonical `eventId = SHA256("ERGO_TO_MIDNIGHT_V1" || boxId || txId || amount || recipient || mode)`, and post commitments to `event_trigger.es`.
3. **Guard Verification & Quorum Signing**: Once the Event Trigger reaches `60% + 1` Watcher consensus on Ergo, each Guard independently queries its own Ergo node to verify the Lock Box exists and is confirmed, then signs `eventId` using Ed25519 (or TSS).
4. **Midnight Minting & Local ZK Proving**: Once `M-of-N` Guard signatures are collected, the Guard Coordinator submits a call to `mintShieldedFromErgo` or `mintUnshieldedFromErgo` on `ergo_bridge.compact`. The local Proof Server (`http://127.0.0.1:6300`) produces the ZK proof, and the transaction is submitted via Blockfrost (`https://midnight-mainnet.blockfrost.io/api/v0?project_id=...`) or local node (`ws://localhost:9944`).

### Flow B: Midnight → Ergo (Burn & Unlock)
1. **Burn on Midnight**: User invokes `burnShieldedToErgo` (passing a `ShieldedCoinInfo` created for the burn) or `burnUnshieldedToErgo` in `ergo_bridge.compact`, explicitly calling `disclose(...)` only on the burn amount, asset mode, and target Ergo P2PK/P2S address bytes. The contract increments `burnNonce` and records a canonical `burnCommitment` on the public ledger.
2. **Watcher Observation**: Watchers subscribe to Midnight's GraphQL indexer (`indexerWS`) for new `burnCommitments` emitted by the bridge contract address.
3. **Guard Verification & Ergo Unlock**: Guards independently verify the finalized Midnight burn event via Blockfrost / local indexer, construct the Ergo unlock transaction spending the Guard-controlled `bridge_lock.es` boxes (minus bridge fee and Watcher reward distribution), co-sign via Ergo Sigma `atLeast(M, guardPubKeys)`, and broadcast to Ergo.

---

## 5. Why Midnight's Late-2026 Hua Phase Amplifies This Bridge

As Midnight transitions through its **Mōhalu** (mid-2026 SPO decentralization & DUST Capacity Exchange) and **Hua** (late-2026 Hybrid DApps) milestones ([Midnight Mainnet](https://dev.to/midnight-aliit/midnight-mainnet-is-live-the-privacy-stack-just-got-real-4d65)), this bridge enables **Ergo-native assets (ERG, SigUSD, SigRSV, RSN)** to access programmable ZK privacy, confidential DeFi orderbooks, and selective-disclosure institutional workflows on Midnight while preserving Ergo's Proof-of-Work auditability and eUTXO settlement guarantees.
