import {
  computeCanonicalEventId,
  computeContractGuardAttestation,
  computeGuardQuorumRoot,
  signEventId,
  verifyEventSignature,
} from '../../shared-types/src/crypto.mjs';

/**
 * Layer 2 Guard Federation Coordinator (Rosen-style M-of-N verification & signing).
 *
 * Guards independently verify source-chain events before signing. Once M unique
 * registered Guards sign the canonical eventId, the coordinator produces the
 * quorum bundle and Midnight contract attestation.
 */
export class GuardFederationCoordinator {
  constructor({ registeredGuards, thresholdM, guardQuorumSecretHex }) {
    if (!Array.isArray(registeredGuards) || registeredGuards.length === 0) {
      throw new Error('registeredGuards must be a non-empty array');
    }
    if (thresholdM < 1 || thresholdM > registeredGuards.length) {
      throw new Error(`Invalid thresholdM=${thresholdM} for N=${registeredGuards.length}`);
    }
    this.registeredGuards = new Map(
      registeredGuards.map((g) => [g.guardId, g.publicKeyPem])
    );
    this.thresholdM = thresholdM;
    this.totalGuardsN = registeredGuards.length;
    this.quorumRoot = computeGuardQuorumRoot(registeredGuards);
    this._guardQuorumSecretHex = guardQuorumSecretHex;
  }

  /**
   * Produces an individual Guard's Ed25519 signature over a verified event.
   */
  signAsGuard(guardKeyPair, event) {
    const eventIdHex = computeCanonicalEventId(event);
    const signatureHex = signEventId(eventIdHex, guardKeyPair.privateKeyPem);
    return {
      guardId: guardKeyPair.guardId,
      publicKeyPem: guardKeyPair.publicKeyPem,
      signatureHex,
    };
  }

  /**
   * Verifies that at least M distinct registered Guards produced valid Ed25519
   * signatures for the canonical eventId. Rejects duplicate signers, unknown
   * keys, forged signatures, and under-threshold bundles.
   */
  verifyQuorumBundle(event, signatures) {
    const eventIdHex = computeCanonicalEventId(event);
    const validSigners = new Set();

    for (const sig of signatures) {
      const expectedPubKey = this.registeredGuards.get(sig.guardId);
      if (!expectedPubKey) {
        continue; // Ignore unregistered signer
      }
      if (validSigners.has(sig.guardId)) {
        continue; // Deduplicate repeated signatures from same Guard
      }
      if (verifyEventSignature(eventIdHex, sig.signatureHex, expectedPubKey)) {
        validSigners.add(sig.guardId);
      }
    }

    if (validSigners.size < this.thresholdM) {
      throw new Error(
        `Guard quorum not met: ${validSigners.size}/${this.thresholdM} valid signatures`
      );
    }

    const expectedAttestation = computeContractGuardAttestation(
      this._guardQuorumSecretHex,
      eventIdHex
    );

    return {
      eventIdHex,
      event,
      validSignerIds: [...validSigners],
      thresholdM: this.thresholdM,
      totalGuardsN: this.totalGuardsN,
      expectedAttestation,
    };
  }
}
