import {
  TARGET_CHAIN_MIDNIGHT_HEX,
  computeCanonicalEventId,
  decodeErgoR6,
} from '../../shared-types/src/crypto.mjs';

/**
 * Parses and validates an Ergo Lock Box targeting Cardano's Midnight Network,
 * enforcing confirmation depth and register invariants (R4-R6).
 */
export function parseErgoLockBox(box, currentHeight, options = {}) {
  const {
    minConfirmations = 20,
    sourceNetwork = 'ergo-mainnet',
    targetNetwork = 'midnight-mainnet',
  } = options;

  const confirmations = currentHeight - box.inclusionHeight;
  if (confirmations < minConfirmations) {
    return {
      valid: false,
      reason: `Insufficient confirmations: ${confirmations} < ${minConfirmations}`,
    };
  }

  const { R4, R5, R6, R7 } = box.additionalRegisters ?? {};
  if (!R4 || !R5 || !R6) {
    return { valid: false, reason: 'Missing required registers R4, R5, or R6' };
  }

  if (String(R4).toLowerCase() !== TARGET_CHAIN_MIDNIGHT_HEX) {
    return { valid: false, reason: `Unsupported target chain in R4: ${R4}` };
  }

  const recipientBuf = Buffer.from(R5, 'hex');
  if (recipientBuf.length !== 32) {
    return { valid: false, reason: `Invalid R5 Midnight recipient length: ${recipientBuf.length}` };
  }

  let decodedR6;
  try {
    decodedR6 = decodeErgoR6(R6);
  } catch (err) {
    return { valid: false, reason: err.message };
  }

  const grossAmountNano = BigInt(box.value);
  const netAmountNano = grossAmountNano - decodedR6.bridgeFeeNano - decodedR6.networkFeeNano;
  if (netAmountNano <= 0n) {
    return { valid: false, reason: 'Net bridge amount after fees must be positive' };
  }

  const event = {
    direction: 'ERGO_TO_MIDNIGHT',
    sourceNetwork,
    targetNetwork,
    sourceTxId: box.transactionId,
    sourceBoxOrNonce: box.boxId,
    assetId: box.assetId ?? 'ERG',
    grossAmountNano,
    bridgeFeeNano: decodedR6.bridgeFeeNano,
    networkFeeNano: decodedR6.networkFeeNano,
    netAmountNano,
    recipientHex: recipientBuf.toString('hex'),
    assetMode: decodedR6.assetMode,
    viewingCommitmentHex: R7 ? String(R7).toLowerCase() : undefined,
  };

  const eventIdHex = computeCanonicalEventId(event);
  return {
    valid: true,
    confirmations,
    eventIdHex,
    event,
  };
}

/**
 * Simulates Rosen-style Layer 1 Watcher Consensus (60% + 1 active Watchers).
 */
export class WatcherConsensusTracker {
  constructor(totalActiveWatchers, quorumPercent = 60) {
    this.totalActiveWatchers = totalActiveWatchers;
    this.minWatchersRequired = Math.floor((totalActiveWatchers * quorumPercent) / 100) + 1;
    this.commitments = new Map(); // eventIdHex -> Set<watcherId>
  }

  submitCommitment(watcherId, eventIdHex) {
    if (!this.commitments.has(eventIdHex)) {
      this.commitments.set(eventIdHex, new Set());
    }
    const voters = this.commitments.get(eventIdHex);
    voters.add(watcherId);
    const count = voters.size;
    return {
      eventIdHex,
      watcherCount: count,
      minWatchersRequired: this.minWatchersRequired,
      quorumReached: count >= this.minWatchersRequired,
    };
  }
}
