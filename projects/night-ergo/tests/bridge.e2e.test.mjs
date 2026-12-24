import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';

import {
  TARGET_CHAIN_MIDNIGHT_HEX,
  calculateBridgeFee,
  computeContractGuardAttestation,
  encodeErgoR6,
  generateGuardKeyPair,
} from '../packages/shared-types/src/crypto.mjs';
import {
  WatcherConsensusTracker,
  parseErgoLockBox,
} from '../packages/ergo-adapter/src/watcherScanner.mjs';
import { GuardFederationCoordinator } from '../packages/guard-coordinator/src/coordinator.mjs';
import { MidnightBridgeLedgerClient } from '../packages/midnight-adapter/src/bridgeClient.mjs';

function setupBridgeFixture() {
  const guards = Array.from({ length: 7 }, (_, i) => generateGuardKeyPair(`guard-${i + 1}`));
  const guardQuorumSecretHex = randomBytes(32).toString('hex');
  const coordinator = new GuardFederationCoordinator({
    registeredGuards: guards.map(({ guardId, publicKeyPem }) => ({ guardId, publicKeyPem })),
    thresholdM: 4,
    guardQuorumSecretHex,
  });

  const midnightBridge = new MidnightBridgeLedgerClient({
    guardQuorumRoot: coordinator.quorumRoot,
    guardThreshold: 4,
    guardQuorumSecretHex,
    networkId: 'midnight-mainnet',
  });

  return { guards, guardQuorumSecretHex, coordinator, midnightBridge };
}

test('End-to-end Ergo -> Midnight Shielded zERG lock, 60%+1 Watcher consensus, 4-of-7 Guard quorum, mint & burn back to Ergo', () => {
  const { guards, coordinator, midnightBridge } = setupBridgeFixture();

  const recipientShieldedPubKey = randomBytes(32).toString('hex');
  const grossAmountNano = 500_000_000_000n; // 500 ERG
  const bridgeFeeNano = calculateBridgeFee(grossAmountNano); // 0.5% = 2.5 ERG
  const networkFeeNano = 2_000_000n; // 0.002 ERG

  assert.equal(bridgeFeeNano, 2_500_000_000n);

  const ergoLockBox = {
    boxId: randomBytes(32).toString('hex'),
    transactionId: randomBytes(32).toString('hex'),
    inclusionHeight: 1_500_000,
    value: grossAmountNano,
    additionalRegisters: {
      R4: TARGET_CHAIN_MIDNIGHT_HEX,
      R5: recipientShieldedPubKey,
      R6: encodeErgoR6('shielded', bridgeFeeNano, networkFeeNano),
    },
  };

  // 1. Watcher rejects unconfirmed box (< 20 confirmations)
  const unconfirmed = parseErgoLockBox(ergoLockBox, 1_500_010, { minConfirmations: 20 });
  assert.equal(unconfirmed.valid, false);
  assert.match(unconfirmed.reason, /Insufficient confirmations/);

  // 2. Watcher parses confirmed box (>= 20 confirmations)
  const parsed = parseErgoLockBox(ergoLockBox, 1_500_025, { minConfirmations: 20 });
  assert.equal(parsed.valid, true);
  assert.equal(parsed.event.assetMode, 'shielded');
  assert.equal(parsed.event.netAmountNano, grossAmountNano - bridgeFeeNano - networkFeeNano);

  // 3. Layer 1 Rosen-style Watcher 60%+1 consensus (5 active watchers => 4 required)
  const watcherTracker = new WatcherConsensusTracker(5, 60);
  assert.equal(watcherTracker.submitCommitment('w1', parsed.eventIdHex).quorumReached, false);
  assert.equal(watcherTracker.submitCommitment('w2', parsed.eventIdHex).quorumReached, false);
  assert.equal(watcherTracker.submitCommitment('w3', parsed.eventIdHex).quorumReached, false);
  const quorumResult = watcherTracker.submitCommitment('w4', parsed.eventIdHex);
  assert.equal(quorumResult.quorumReached, true);

  // 4. Layer 2 Guard Federation 4-of-7 Ed25519 signing
  const signatures = guards.slice(0, 4).map((g) => coordinator.signAsGuard(g, parsed.event));
  const verifiedBundle = coordinator.verifyQuorumBundle(parsed.event, signatures);
  assert.equal(verifiedBundle.validSignerIds.length, 4);

  // 5. Midnight Compact contract mints Shielded zERG
  const mintReceipt = midnightBridge.mintFromErgo({
    eventIdHex: verifiedBundle.eventIdHex,
    event: verifiedBundle.event,
    expectedAttestation: verifiedBundle.expectedAttestation,
  });
  assert.equal(mintReceipt.tokenSymbol, 'zERG');
  assert.equal(mintReceipt.pool, 'shielded');
  assert.equal(mintReceipt.mintedAmountNano, parsed.event.netAmountNano);
  assert.equal(midnightBridge.getCirculatingSupply().shieldedZergNano, parsed.event.netAmountNano);

  // 6. Replay attack MUST be rejected deterministically
  assert.throws(
    () =>
      midnightBridge.mintFromErgo({
        eventIdHex: verifiedBundle.eventIdHex,
        event: verifiedBundle.event,
        expectedAttestation: verifiedBundle.expectedAttestation,
      }),
    /Replay rejected/
  );

  // 7. User burns 100 zERG on Midnight to unlock ERG back on Ergo
  const burnAmount = 100_000_000_000n;
  const burnResult = midnightBridge.burnToErgo({
    holderHex: recipientShieldedPubKey,
    assetMode: 'shielded',
    amountNano: burnAmount,
    ergoAddressEncoded: '9gNvAv97W71Wm33GoXgSQBFJxinFubKvE6wh2dEhFTSgYEe783j',
    localViewingKeyHex: randomBytes(32).toString('hex'),
  });

  assert.equal(burnResult.record.burnId, 1n);
  assert.equal(burnResult.event.direction, 'MIDNIGHT_TO_ERGO');
  assert.equal(
    midnightBridge.getCirculatingSupply().shieldedZergNano,
    parsed.event.netAmountNano - burnAmount
  );

  // 8. Guards co-sign the Midnight -> Ergo unlock event
  const exitSigs = guards.slice(2, 6).map((g) => coordinator.signAsGuard(g, burnResult.event));
  const exitQuorum = coordinator.verifyQuorumBundle(burnResult.event, exitSigs);
  assert.equal(exitQuorum.validSignerIds.length, 4);
});

test('Supports Unshielded rsERG minting independently of Shielded zERG pool', () => {
  const { guards, coordinator, midnightBridge } = setupBridgeFixture();

  const recipientUnshieldedHex = randomBytes(32).toString('hex');
  const grossAmountNano = 10_000_000_000n; // 10 ERG
  const bridgeFeeNano = calculateBridgeFee(grossAmountNano); // min 1 ERG
  const networkFeeNano = 1_100_000n;

  const box = {
    boxId: randomBytes(32).toString('hex'),
    transactionId: randomBytes(32).toString('hex'),
    inclusionHeight: 2_000_000,
    value: grossAmountNano,
    additionalRegisters: {
      R4: TARGET_CHAIN_MIDNIGHT_HEX,
      R5: recipientUnshieldedHex,
      R6: encodeErgoR6('unshielded', bridgeFeeNano, networkFeeNano),
    },
  };

  const parsed = parseErgoLockBox(box, 2_000_030, { minConfirmations: 20 });
  assert.equal(parsed.valid, true);
  assert.equal(parsed.event.assetMode, 'unshielded');

  const sigs = guards.slice(0, 5).map((g) => coordinator.signAsGuard(g, parsed.event));
  const bundle = coordinator.verifyQuorumBundle(parsed.event, sigs);
  const receipt = midnightBridge.mintFromErgo({
    eventIdHex: bundle.eventIdHex,
    event: bundle.event,
    expectedAttestation: bundle.expectedAttestation,
  });

  assert.equal(receipt.tokenSymbol, 'rsERG');
  assert.equal(midnightBridge.getCirculatingSupply().unshieldedRsergNano, parsed.event.netAmountNano);
  assert.equal(midnightBridge.getCirculatingSupply().shieldedZergNano, 0n);
});

test('Rejects under-threshold Guard signatures, duplicate signer stuffing, and rogue signers', () => {
  const { guards, coordinator } = setupBridgeFixture();
  const rogueGuard = generateGuardKeyPair('rogue-99');

  const dummyEvent = {
    direction: 'ERGO_TO_MIDNIGHT',
    sourceNetwork: 'ergo-mainnet',
    targetNetwork: 'midnight-mainnet',
    sourceTxId: randomBytes(32).toString('hex'),
    sourceBoxOrNonce: randomBytes(32).toString('hex'),
    assetId: 'ERG',
    grossAmountNano: 50_000_000_000n,
    bridgeFeeNano: 1_000_000_000n,
    networkFeeNano: 1_100_000n,
    netAmountNano: 48_998_900_000n,
    recipientHex: randomBytes(32).toString('hex'),
    assetMode: 'shielded',
  };

  // Only 3 valid guards + 1 duplicate + 1 rogue guard => must fail 4-of-7 threshold
  const badSigs = [
    coordinator.signAsGuard(guards[0], dummyEvent),
    coordinator.signAsGuard(guards[1], dummyEvent),
    coordinator.signAsGuard(guards[2], dummyEvent),
    coordinator.signAsGuard(guards[0], dummyEvent), // duplicate
    coordinator.signAsGuard(rogueGuard, dummyEvent), // unregistered
  ];

  assert.throws(
    () => coordinator.verifyQuorumBundle(dummyEvent, badSigs),
    /Guard quorum not met: 3\/4/
  );
});

test('Emergency circuit breaker halts minting when paused by Guard quorum', () => {
  const { guards, guardQuorumSecretHex, coordinator, midnightBridge } = setupBridgeFixture();

  const governanceEventId = randomBytes(32).toString('hex');
  const attestation = computeContractGuardAttestation(guardQuorumSecretHex, governanceEventId);

  // Pause bridge
  midnightBridge.setPaused(true, governanceEventId, attestation);
  assert.equal(midnightBridge.paused, true);

  // Subsequent mint must be rejected while paused
  const event = {
    direction: 'ERGO_TO_MIDNIGHT',
    sourceNetwork: 'ergo-mainnet',
    targetNetwork: 'midnight-mainnet',
    sourceTxId: randomBytes(32).toString('hex'),
    sourceBoxOrNonce: randomBytes(32).toString('hex'),
    assetId: 'ERG',
    grossAmountNano: 20_000_000_000n,
    bridgeFeeNano: 1_000_000_000n,
    networkFeeNano: 1_100_000n,
    netAmountNano: 18_998_900_000n,
    recipientHex: randomBytes(32).toString('hex'),
    assetMode: 'shielded',
  };
  const sigs = guards.slice(0, 4).map((g) => coordinator.signAsGuard(g, event));
  const bundle = coordinator.verifyQuorumBundle(event, sigs);

  assert.throws(
    () =>
      midnightBridge.mintFromErgo({
        eventIdHex: bundle.eventIdHex,
        event: bundle.event,
        expectedAttestation: bundle.expectedAttestation,
      }),
    /Bridge is currently paused/
  );
});
