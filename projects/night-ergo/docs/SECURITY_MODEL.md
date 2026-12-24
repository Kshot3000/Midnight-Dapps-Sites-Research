# Security Model & Threat Analysis

This document specifies the security invariants, cryptographic assumptions, and mitigations for `ergo-midnight-bridge`.

## 1. Security Invariants

1. **1:1 Reserve Backing**: Every unit of `zERG` and `rsERG` minted on Midnight MUST correspond to an equal or greater amount of ERG locked in the audited Ergo `bridge_lock.es` vault (net of deterministic bridge fees).
2. **Zero Replay / Double-Minting**: Every cross-chain `eventId` is domain-separated (`ERGO_TO_MIDNIGHT_V1` / `MIDNIGHT_TO_ERGO_V1`) and inserted into an append-only `Set<Bytes<32>>` (`processedEvents`) inside `ergo_bridge.compact` before any token is minted. Attempting to replay a valid Guard attestation fails deterministically.
3. **Two-Layer Independent Verification**: Following [Rosen Bridge](https://docs.ergoplatform.com/eco/rosen/) and [rosen-bridge/guard-service](https://github.com/rosen-bridge/guard-service), Watchers cannot move funds and Guards never blindly trust Watcher reports. Guards independently verify finalized source-chain state from their own Ergo nodes and Midnight indexers.
4. **Private Witness Isolation**: Per [Midnight Proving Locally](https://docs.midnight.network/guides/local-proving) and [Midnight.js Private State Security](https://docs.midnight.network/api-reference/midnight-js), all private witness data (user secret keys, viewing keys, shielded coin nonces) remains strictly local on the user's or operator's machine and is proved via a local Proof Server (`http://127.0.0.1:6300`), with private state encrypted at rest via AES-256-GCM (PBKDF2-SHA256, 600,000 iterations).

---

## 2. Threat Matrix & Mitigations

| Threat Vector | Impact | Mitigation in `ergo-midnight-bridge` |
| :--- | :--- | :--- |
| **Malicious Watcher Collusion** | Fake lock/burn reports | Watchers must stake RSN collateral (slashed on fraud). Guards independently re-verify every event against full Ergo/Midnight nodes (proven in July 2026 when Rosen Guards rejected 84 invalid Cardano events per [ErgoDocs](https://docs.ergoplatform.com/eco/rosen/)). |
| **Ergo Chain Reorg / Fork** | Minting against an orphaned Ergo lock tx | Watchers and Guards require `>= 20` PoW confirmations on Ergo before triggering or signing mints. |
| **Replay Attack (Cross-Network or Same-Network)** | Double minting or double unlocking | `eventId` hashes `(protocolDomain, sourceChainId, targetChainId, txId, boxIdOrNonce, amount, recipient, assetMode)`. Midnight contract checks `!processedEvents.member(eventId)` before inserting. |
| **Under-Threshold / Forged Guard Signatures** | Unauthorized minting of `zERG` / `rsERG` | `guard-coordinator` enforces unique signer public keys drawn strictly from the registered Guard set and verifies `validSignatures >= thresholdM` (`M-of-N`, e.g. 4-of-7 or 6-of-10). |
| **Metadata / Privacy Leakage on Midnight** | Deanonymizing shielded users | Shielded mints use `mintShieldedToken` to a fresh `ZswapCoinPublicKey`. Only the public lock-box commitment and disclosed burn destination appear on public ledgers; internal Midnight transfers remain fully Zswap-shielded. |
| **Compromised Hosted RPC / Indexer** | Stale or spoofed chain reads | Guards run independent local Ergo nodes and verify Midnight finality via redundant Blockfrost / self-hosted Midnight indexers ([Networks & Environments](https://docs.midnight.network/guides/networks-and-environments)). |
| **DUST Exhaustion on Guard Relayers** | Liveness stall on Midnight mints | Guard relayer wallets hold dedicated NIGHT balances to continuously regenerate DUST (7-day full recharge cycle per [Midnight Mainnet](https://dev.to/midnight-aliit/midnight-mainnet-is-live-the-privacy-stack-just-got-real-4d65)) and monitor DUST thresholds via alerting. |

---

## 3. Auditability & Emergency Controls

- **Ergo-Centric Audit Trail**: Every Watcher report, Event Trigger, and Guard unlock transaction is permanently auditable on Ergo's public eUTXO ledger.
- **Circuit Breaker (`paused` Ledger Flag)**: `ergo_bridge.compact` includes a Guard-quorum-controlled `paused: Boolean` flag that halts new mints while preserving users' ability to inspect state and audit locked reserves.
- **Guard Set Rotation**: Guard public key updates require a supermajority (`M-of-N`) co-signed rotation transaction on both Ergo (`bridge_lock.es` box migration) and Midnight (`rotateGuardRoot` circuit).
