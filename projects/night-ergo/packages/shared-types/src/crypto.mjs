import { createHash, generateKeyPairSync, sign, verify } from 'node:crypto';

export const PROTOCOL_DOMAIN = 'ERGO_MIDNIGHT_BRIDGE_V1';
export const TARGET_CHAIN_MIDNIGHT_HEX = Buffer.from('midnight', 'utf8').toString('hex');
export const ASSET_MODE_BYTE = Object.freeze({
  shielded: 0x01,
  unshielded: 0x02,
});

/**
 * Computes the canonical 32-byte SHA-256 eventId shared across Ergo Watchers,
 * Guard Federation nodes, and Midnight's `ergo_bridge.compact` contract.
 *
 * @param {object} event
 * @returns {string} 64-char lowercase hex SHA-256 digest
 */
export function computeCanonicalEventId(event) {
  const required = [
    'direction',
    'sourceNetwork',
    'targetNetwork',
    'sourceTxId',
    'sourceBoxOrNonce',
    'assetId',
    'netAmountNano',
    'recipientHex',
    'assetMode',
  ];
  for (const field of required) {
    if (event[field] === undefined || event[field] === null || event[field] === '') {
      throw new Error(`Missing required canonical event field: ${field}`);
    }
  }
  if (BigInt(event.netAmountNano) <= 0n) {
    throw new Error('netAmountNano must be strictly positive');
  }

  const canonical = [
    PROTOCOL_DOMAIN,
    event.direction,
    event.sourceNetwork,
    event.targetNetwork,
    String(event.sourceTxId).toLowerCase(),
    String(event.sourceBoxOrNonce).toLowerCase(),
    String(event.assetId),
    BigInt(event.netAmountNano).toString(10),
    String(event.recipientHex).toLowerCase(),
    event.assetMode,
  ].join(':');

  return createHash('sha256').update(canonical, 'utf8').digest('hex');
}

/**
 * Computes a deterministic Rosen-style bridge fee: max(minFeeNano, floor(gross * bps / 10000)).
 */
export function calculateBridgeFee(grossAmountNano, feeBps = 50n, minFeeNano = 1_000_000_000n) {
  const gross = BigInt(grossAmountNano);
  if (gross <= 0n) throw new Error('grossAmountNano must be positive');
  const percentageFee = (gross * BigInt(feeBps)) / 10_000n;
  return percentageFee > BigInt(minFeeNano) ? percentageFee : BigInt(minFeeNano);
}

/**
 * Generates an Ed25519 keypair for a Guard Federation member.
 */
export function generateGuardKeyPair(guardId) {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  return {
    guardId,
    publicKeyPem: publicKey.export({ type: 'spki', format: 'pem' }).toString(),
    privateKeyPem: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
  };
}

/**
 * Signs a canonical 32-byte eventIdHex using a Guard's Ed25519 private key.
 */
export function signEventId(eventIdHex, privateKeyPem) {
  const msg = Buffer.from(eventIdHex, 'hex');
  if (msg.length !== 32) {
    throw new Error('eventIdHex must be a 32-byte hex digest');
  }
  const sig = sign(null, msg, privateKeyPem);
  return sig.toString('hex');
}

/**
 * Verifies a single Guard Ed25519 signature over eventIdHex.
 */
export function verifyEventSignature(eventIdHex, signatureHex, publicKeyPem) {
  const msg = Buffer.from(eventIdHex, 'hex');
  const sig = Buffer.from(signatureHex, 'hex');
  if (msg.length !== 32 || sig.length !== 64) {
    return false;
  }
  return verify(null, msg, publicKeyPem, sig);
}

/**
 * Computes a Merkle-style SHA-256 commitment root over the sorted Guard public keys.
 */
export function computeGuardQuorumRoot(registeredGuards) {
  const sorted = [...registeredGuards]
    .map((g) => `${g.guardId}:${g.publicKeyPem.trim()}`)
    .sort();
  return createHash('sha256').update(sorted.join('\n'), 'utf8').digest('hex');
}

/**
 * Computes the off-chain Guard attestation commitment matching `computeGuardCommitment`
 * in `contracts/midnight/ergo_bridge.compact`.
 */
export function computeContractGuardAttestation(guardQuorumSecretHex, eventIdHex) {
  return createHash('sha256')
    .update(Buffer.from(guardQuorumSecretHex, 'hex'))
    .update(Buffer.from(eventIdHex, 'hex'))
    .digest('hex');
}

/**
 * Encodes Ergo Lock Box Register R6:
 *   [1 byte assetMode][8 bytes big-endian bridgeFee][8 bytes big-endian networkFee]
 */
export function encodeErgoR6(assetMode, bridgeFeeNano, networkFeeNano) {
  const modeByte = ASSET_MODE_BYTE[assetMode];
  if (!modeByte) {
    throw new Error(`Unsupported assetMode: ${assetMode}`);
  }
  const buf = Buffer.alloc(17);
  buf.writeUInt8(modeByte, 0);
  buf.writeBigUInt64BE(BigInt(bridgeFeeNano), 1);
  buf.writeBigUInt64BE(BigInt(networkFeeNano), 9);
  return buf.toString('hex');
}

/**
 * Decodes Ergo Lock Box Register R6 back into structured parameters.
 */
export function decodeErgoR6(r6Hex) {
  const buf = Buffer.from(r6Hex, 'hex');
  if (buf.length !== 17) {
    throw new Error(`Invalid R6 length: expected 17 bytes, got ${buf.length}`);
  }
  const modeByte = buf.readUInt8(0);
  let assetMode;
  if (modeByte === ASSET_MODE_BYTE.shielded) {
    assetMode = 'shielded';
  } else if (modeByte === ASSET_MODE_BYTE.unshielded) {
    assetMode = 'unshielded';
  } else {
    throw new Error(`Unknown asset mode byte in R6: 0x${modeByte.toString(16)}`);
  }
  const bridgeFeeNano = buf.readBigUInt64BE(1);
  const networkFeeNano = buf.readBigUInt64BE(9);
  return { assetMode, bridgeFeeNano, networkFeeNano };
}
