import { createHash } from 'node:crypto';
import {
  computeCanonicalEventId,
  computeContractGuardAttestation,
} from '../../shared-types/src/crypto.mjs';

/**
 * Deterministic in-memory mirror of `contracts/midnight/ergo_bridge.compact`
 * used for local verification, integration testing, and Guard relayer dry-runs
 * before submitting ZK-proved transactions to Midnight's Proof Server (:6300).
 */
export class MidnightBridgeLedgerClient {
  constructor({ guardQuorumRoot, guardThreshold, guardQuorumSecretHex, networkId = 'midnight-mainnet' }) {
    if (guardThreshold < 1) throw new Error('guardThreshold must be >= 1');
    this.networkId = networkId;
    this.guardQuorumRoot = guardQuorumRoot;
    this.guardThreshold = guardThreshold;
    this._guardQuorumSecretHex = guardQuorumSecretHex; // Private witness (never on-chain)

    // Public ledger state mirroring `ergo_bridge.compact`
    this.processedEvents = new Set();
    this.burnCounter = 0n;
    this.burnRecords = new Map();
    this.shieldedBalances = new Map();   // recipientHex -> bigint (Zswap shielded zERG pool)
    this.unshieldedBalances = new Map(); // recipientHex -> bigint (Public rsERG pool)
    this.totalShieldedMinted = 0n;
    this.totalShieldedBurned = 0n;
    this.totalUnshieldedMinted = 0n;
    this.totalUnshieldedBurned = 0n;
    this.paused = false;
  }

  _verifyAttestation(eventIdHex, expectedAttestation) {
    const computed = computeContractGuardAttestation(this._guardQuorumSecretHex, eventIdHex);
    if (computed !== expectedAttestation) {
      throw new Error('Invalid Guard quorum attestation');
    }
  }

  /**
   * Executes `mintShieldedFromErgo` or `mintUnshieldedFromErgo` after Guard M-of-N
   * verification, enforcing pause checks and nullifier replay protection.
   */
  mintFromErgo({ eventIdHex, event, expectedAttestation }) {
    if (this.paused) {
      throw new Error('Bridge is currently paused');
    }
    const recomputedId = computeCanonicalEventId(event);
    if (recomputedId !== eventIdHex) {
      throw new Error('eventIdHex mismatch with canonical event payload');
    }
    if (this.processedEvents.has(eventIdHex)) {
      throw new Error('Replay rejected: eventId already processed');
    }

    this._verifyAttestation(eventIdHex, expectedAttestation);

    const amount = BigInt(event.netAmountNano);
    if (amount <= 0n) {
      throw new Error('Mint amount must be positive');
    }

    this.processedEvents.add(eventIdHex);

    if (event.assetMode === 'shielded') {
      const prev = this.shieldedBalances.get(event.recipientHex) ?? 0n;
      this.shieldedBalances.set(event.recipientHex, prev + amount);
      this.totalShieldedMinted += amount;
      return {
        tokenSymbol: 'zERG',
        pool: 'shielded',
        recipientHex: event.recipientHex,
        mintedAmountNano: amount,
        eventIdHex,
      };
    }

    if (event.assetMode === 'unshielded') {
      const prev = this.unshieldedBalances.get(event.recipientHex) ?? 0n;
      this.unshieldedBalances.set(event.recipientHex, prev + amount);
      this.totalUnshieldedMinted += amount;
      return {
        tokenSymbol: 'rsERG',
        pool: 'unshielded',
        recipientHex: event.recipientHex,
        mintedAmountNano: amount,
        eventIdHex,
      };
    }

    throw new Error(`Unsupported assetMode: ${event.assetMode}`);
  }

  /**
   * Executes `burnShieldedToErgo` or `burnUnshieldedToErgo` and emits a public
   * BurnRecord for Rosen Watchers & Guards to unlock ERG on the Ergo blockchain.
   */
  burnToErgo({ holderHex, assetMode, amountNano, ergoAddressEncoded, localViewingKeyHex, targetErgoNetwork = 'ergo-mainnet' }) {
    const amount = BigInt(amountNano);
    if (amount <= 0n) {
      throw new Error('Burn amount must be positive');
    }

    const poolMap = assetMode === 'shielded' ? this.shieldedBalances : this.unshieldedBalances;
    const currentBalance = poolMap.get(holderHex) ?? 0n;
    if (currentBalance < amount) {
      throw new Error(`Insufficient ${assetMode} balance: have ${currentBalance}, need ${amount}`);
    }

    poolMap.set(holderHex, currentBalance - amount);
    if (assetMode === 'shielded') {
      this.totalShieldedBurned += amount;
    } else {
      this.totalUnshieldedBurned += amount;
    }

    this.burnCounter += 1n;
    const burnId = this.burnCounter;
    const ergoRecipientHash = createHash('sha256').update(ergoAddressEncoded, 'utf8').digest('hex');
    const viewingCommitment = createHash('sha256')
      .update(Buffer.from(localViewingKeyHex, 'hex'))
      .update(Buffer.from(ergoRecipientHash, 'hex'))
      .digest('hex');

    const burnTxId = createHash('sha256')
      .update(`midnight-burn-tx:${burnId}:${ergoRecipientHash}:${amount}`)
      .digest('hex');

    const record = {
      burnId,
      burnTxId,
      assetMode,
      amountNano: amount,
      ergoRecipientHash,
      ergoAddressEncoded,
      viewingCommitment,
    };
    this.burnRecords.set(burnId, record);

    const canonicalExitEvent = {
      direction: 'MIDNIGHT_TO_ERGO',
      sourceNetwork: this.networkId,
      targetNetwork: targetErgoNetwork,
      sourceTxId: burnTxId,
      sourceBoxOrNonce: burnId.toString(10),
      assetId: 'ERG',
      grossAmountNano: amount,
      bridgeFeeNano: 0n,
      networkFeeNano: 0n,
      netAmountNano: amount,
      recipientHex: ergoRecipientHash,
      assetMode,
    };

    return {
      record,
      eventIdHex: computeCanonicalEventId(canonicalExitEvent),
      event: canonicalExitEvent,
    };
  }

  setPaused(nextPaused, governanceEventIdHex, expectedAttestation) {
    this._verifyAttestation(governanceEventIdHex, expectedAttestation);
    this.paused = Boolean(nextPaused);
  }

  getCirculatingSupply() {
    return {
      shieldedZergNano: this.totalShieldedMinted - this.totalShieldedBurned,
      unshieldedRsergNano: this.totalUnshieldedMinted - this.totalUnshieldedBurned,
      totalCirculatingNano:
        this.totalShieldedMinted -
        this.totalShieldedBurned +
        (this.totalUnshieldedMinted - this.totalUnshieldedBurned),
    };
  }
}
