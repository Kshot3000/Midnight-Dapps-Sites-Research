# Protocol Specification (`v1.0.0`)

## 1. Ergo Lock Box Register Schema (`bridge_lock.es`)

When a user locks ERG (or an approved Ergo native token) to bridge to Midnight, the output box sent to `ERGO_BRIDGE_LOCK_ADDRESS` MUST populate registers `R4–R6`:

| Register | Ergo Type | Encoding | Description |
| :--- | :--- | :--- | :--- |
| `R4` | `Coll[Byte]` | UTF-8 bytes | Target chain identifier: `"midnight"` (`0x6d69646e69676874`) |
| `R5` | `Coll[Byte]` | 32 raw bytes | Midnight recipient key/commitment (`ZswapCoinPublicKey` for shielded `zERG`, or 32-byte unshielded address hash for `rsERG`) |
| `R6` | `Coll[Byte]` | 1-byte mode + 8-byte big-endian bridgeFee + 8-byte big-endian networkFee | Mode `0x01` = Shielded `zERG`; Mode `0x02` = Unshielded `rsERG`. Total length = 17 bytes. |
| `R7` *(optional)* | `Coll[Byte]` | 32 raw bytes | Optional selective-disclosure viewing-key commitment for institutional/compliance auditing |

### Minimum Box Value & Dust Protection
- Every Ergo Lock Box MUST carry at least `MIN_BRIDGE_AMOUNT = 2_000_000_000` nanoERG (`2 ERG`) to cover the Rosen-style bridge fee (`max(1 ERG, 0.5% of amount)`) plus Ergo miner fee (`0.0011 ERG`) and prevent spam exhaustion of Watcher permits ([Rosen Bridge Fee Structure](https://docs.ergoplatform.com/eco/rosen/)).

---

## 2. Canonical Event ID Derivation

Both Watchers, Guards, and the Midnight contract derive `eventId` identically using SHA-256 over a length-delimited canonical payload:

```text
eventId = SHA-256(
  "ERGO_MIDNIGHT_BRIDGE_V1" || ":" ||
  direction                 || ":" ||  // "ERGO_TO_MIDNIGHT" | "MIDNIGHT_TO_ERGO"
  sourceNetwork             || ":" ||  // e.g. "ergo-mainnet" | "ergo-testnet"
  targetNetwork             || ":" ||  // e.g. "midnight-mainnet" | "midnight-preprod" | "midnight-undeployed"
  sourceTxId                || ":" ||  // 64-char hex tx hash
  sourceBoxOrNonce          || ":" ||  // Ergo boxId (64-char hex) or Midnight burnNonce (decimal)
  assetId                   || ":" ||  // "ERG" or 64-char Ergo tokenId
  netAmountNano             || ":" ||  // BigInt decimal string (after fees)
  recipientHex              || ":" ||  // 64-char hex Midnight key or Ergo address hex
  assetMode                            // "shielded" | "unshielded"
)
```

---

## 3. Midnight Compact Contract Interface (`ergo_bridge.compact`)

Compiled against `pragma language_version 0.27;` ([Compact Reference](https://docs.midnight.network/compact/reference/compact-reference)):

### Public Ledger State
- `guardQuorumRoot: Bytes<32>` — Commitment to the active Guard M-of-N public key set.
- `guardThreshold: Uint<16>` — Minimum required Guard signatures (`M`).
- `processedEvents: Set<Bytes<32>>` — Replay-protection nullifier set of executed Ergo → Midnight `eventId`s.
- `burnCounter: Counter` — Monotonic counter for Midnight → Ergo burn requests.
- `burnRecords: Map<Uint<64>, BurnRecord>` — Publicly auditable burn commitments observed by Watchers.
- `totalShieldedMinted: Uint<128>` & `totalUnshieldedMinted: Uint<128>` — Supply accounting invariants.
- `paused: Boolean` — Emergency circuit-breaker flag.

### Exported Circuits
1. `mintShieldedFromErgo(eventId, recipientKey, amount, nonce, guardAttestationHash)` — Verifies not paused, `eventId` unseen, valid Guard quorum witness commitment, marks `eventId` processed, updates `totalShieldedMinted`, and mints `zERG` via `mintShieldedToken(...)`.
2. `mintUnshieldedFromErgo(eventId, amount, guardAttestationHash)` — Verifies not paused, `eventId` unseen, valid Guard quorum witness commitment, marks `eventId` processed, updates `totalUnshieldedMinted`, and mints `rsERG` via `mintUnshieldedToken(...)`.
3. `burnShieldedToErgo(coin, ergoRecipientHash, amount)` — Accepts shielded `zERG` via `receiveShielded(coin)`, records a `BurnRecord` in `burnRecords` with disclosed amount and Ergo destination hash for Watchers/Guards to unlock on Ergo.
4. `burnUnshieldedToErgo(ergoRecipientHash, amount)` — Accepts unshielded `rsERG` via `receiveUnshielded(...)` and records a `BurnRecord` for Ergo unlock.
5. `setPaused(nextPaused, guardAttestationHash)` — Guard-quorum-gated emergency pause toggle.

---

## 4. Fee & Confirmation Parameters

| Parameter | Testnet / Preprod | Mainnet |
| :--- | :--- | :--- |
| Ergo Confirmations | `6` blocks (~12 min) | `20` blocks (~40 min) |
| Midnight Finality | Finalized block via Indexer | Finalized block via Blockfrost / Local Indexer |
| Watcher Quorum | `60% + 1` active Watchers | `60% + 1` active Watchers |
| Guard Quorum | `2-of-3` or `3-of-5` | `6-of-10` (or `7-of-11`) |
| Bridge Fee | `0.5%` (min `1 ERG`) | `0.5%` (min `1 ERG` or `$10` equivalent, matching [Rosen Bridge](https://docs.ergoplatform.com/eco/rosen/)) |
