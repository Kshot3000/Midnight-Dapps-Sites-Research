import assert from "node:assert/strict";
import { test } from "node:test";
import { credentialCommitment, credentialLeaf, issuerKey, openSimulator } from "../src/simulator.mjs";

// Deterministic fixture bytes only. Real secrets and challenges need secure randomness.
const bytes = (tag) => new Uint8Array(32).fill(tag);
const issuerSecret = bytes(1);
const issuerDigest = issuerKey(issuerSecret);
const alice = { secret: bytes(2), attribute: 30n }; // e.g. attested age 30
const bob = { secret: bytes(3), attribute: 19n }; // e.g. attested age 19
const aliceCommitment = credentialCommitment(alice.secret, alice.attribute);
const bobCommitment = credentialCommitment(bob.secret, bob.attribute);
const FAR_FUTURE = 100n;
const OVER_21 = 21n;

async function widget() {
  return openSimulator(issuerDigest);
}

async function issued() {
  const sim = await widget();
  await sim.issue(issuerSecret, aliceCommitment, FAR_FUTURE);
  await sim.issue(issuerSecret, bobCommitment, FAR_FUTURE);
  return sim;
}

test("deployment pins a nonzero issuer digest with separate hash domains", async () => {
  await assert.rejects(openSimulator(bytes(0)), /Issuer digest must be nonzero/);
  const sim = await widget();
  assert.deepEqual(sim.ledger().issuerDigest, issuerDigest);
  assert.equal(sim.ledger().issuedCount, 0n);
  assert.equal(sim.ledger().acceptedCount, 0n);
  // The attribute is bound into the commitment: same holder, different
  // attested attribute is a different credential, and vice versa.
  assert.notDeepEqual(credentialCommitment(alice.secret, 31n), aliceCommitment);
  assert.notDeepEqual(credentialCommitment(bob.secret, alice.attribute), aliceCommitment);
  assert.notDeepEqual(credentialCommitment(issuerSecret, alice.attribute), issuerDigest);
});

test("only the issuer can issue, revoke or advance the epoch", async () => {
  const sim = await widget();
  await assert.rejects(sim.issue(alice.secret, aliceCommitment, FAR_FUTURE), /Issuer authorization required/);
  await assert.rejects(sim.advanceEpoch(alice.secret), /Issuer authorization required/);
  await sim.issue(issuerSecret, aliceCommitment, FAR_FUTURE);
  await assert.rejects(sim.revoke(alice.secret, aliceCommitment), /Issuer authorization required/);
  assert.deepEqual(sim.ledger().credentials.lookup(aliceCommitment), {
    slot: 0n,
    active: true,
    expiresAtEpoch: FAR_FUTURE,
  });
  await sim.advanceEpoch(issuerSecret);
  assert.equal(sim.ledger().epoch, 1n);
});

test("issuance rejects zero, duplicate and already-expired credentials", async () => {
  const sim = await widget();
  await assert.rejects(sim.issue(issuerSecret, bytes(0), FAR_FUTURE), /Credential commitment must be nonzero/);
  await assert.rejects(sim.revoke(issuerSecret, bobCommitment), /Credential commitment was never issued/);
  await assert.rejects(sim.issue(issuerSecret, aliceCommitment, 0n), /Credential expiry must be in the future/);
  await sim.issue(issuerSecret, aliceCommitment, FAR_FUTURE);
  await assert.rejects(sim.issue(issuerSecret, aliceCommitment, FAR_FUTURE), /already been issued/);
  assert.equal(sim.ledger().issuedCount, 1n);
});

test("a holder who meets the threshold answers a fresh challenge, once per challenge", async () => {
  const sim = await issued();
  await assert.rejects(sim.presentEligibility(alice, bytes(0), OVER_21, FAR_FUTURE), /Verifier challenge must be nonzero/);
  await assert.rejects(sim.presentEligibility(alice, bytes(10), 0n, FAR_FUTURE), /Threshold must be positive/);
  await sim.presentEligibility(alice, bytes(10), OVER_21, FAR_FUTURE);
  assert.equal(sim.ledger().acceptedCount, 1n);
  assert.equal(sim.ledger().acceptedChallenges.member(bytes(10)), true);
  await sim.presentEligibility(alice, bytes(11), OVER_21, FAR_FUTURE);
  await assert.rejects(sim.presentEligibility(alice, bytes(10), OVER_21, FAR_FUTURE), /already been used/);
  assert.equal(sim.ledger().acceptedCount, 2n);
});

test("a holder below the threshold is rejected and the challenge is not consumed", async () => {
  const sim = await issued();
  await assert.rejects(sim.presentEligibility(bob, bytes(10), OVER_21, FAR_FUTURE), /does not meet the threshold/);
  assert.equal(sim.ledger().acceptedChallenges.member(bytes(10)), false);
  assert.equal(sim.ledger().acceptedCount, 0n);
  // The same fresh challenge can still be answered by a holder who meets it.
  await sim.presentEligibility(alice, bytes(10), OVER_21, FAR_FUTURE);
  assert.equal(sim.ledger().acceptedCount, 1n);
  // Bob does meet a threshold his attested attribute satisfies.
  await sim.presentEligibility(bob, bytes(11), 18n, FAR_FUTURE);
  assert.equal(sim.ledger().acceptedCount, 2n);
});

test("the attested attribute is bound: a holder cannot present a different attribute", async () => {
  const sim = await issued();
  // Bob was attested 19. Claiming 30 in the witness computes a commitment
  // the issuer never issued, so no leaf matches.
  await assert.rejects(
    sim.presentEligibility({ ...bob, attribute: 30n }, bytes(10), OVER_21, FAR_FUTURE),
    /No active credential path available|Credential is not in the current active tree/,
  );
  // Alice lowering her own attribute also breaks the binding.
  await assert.rejects(
    sim.presentEligibility({ ...alice, attribute: 29n }, bytes(10), OVER_21, FAR_FUTURE),
    /No active credential path available|Credential is not in the current active tree/,
  );
  assert.equal(sim.ledger().acceptedCount, 0n);
});

test("the attribute value never lands in the public ledger fields", async () => {
  const sim = await issued();
  await sim.presentEligibility(alice, bytes(10), OVER_21, FAR_FUTURE);
  const state = sim.ledger();
  assert.equal("attribute" in state, false);
  assert.equal("holderAttribute" in state, false);
  assert.deepEqual(state.credentials.lookup(aliceCommitment), {
    slot: 0n,
    active: true,
    expiresAtEpoch: FAR_FUTURE,
  });
  assert.notDeepEqual(aliceCommitment, alice.secret);
});

test("expiry is enforced and a holder cannot extend their own expiry", async () => {
  const sim = await widget();
  await sim.issue(issuerSecret, aliceCommitment, 2n);
  await sim.presentEligibility(alice, bytes(10), OVER_21, 2n);
  await sim.advanceEpoch(issuerSecret);
  await sim.advanceEpoch(issuerSecret);
  // Still valid at the expiry epoch itself.
  await sim.presentEligibility(alice, bytes(11), OVER_21, 2n);
  await sim.advanceEpoch(issuerSecret);
  await assert.rejects(sim.presentEligibility(alice, bytes(12), OVER_21, 2n), /Credential has expired/);

  const sim2 = await widget();
  await sim2.issue(issuerSecret, aliceCommitment, 2n);
  const livePath = sim2.ledger().activeCredentials.findPathForLeaf(credentialLeaf(aliceCommitment, 2n));
  assert.ok(livePath);
  await assert.rejects(
    sim2.presentEligibility({ ...alice, path: livePath }, bytes(10), OVER_21, 99n),
    /Path does not match the credential/,
  );
});

test("revocation invalidates the credential and double revocation is rejected", async () => {
  const sim = await issued();
  await sim.presentEligibility(alice, bytes(10), OVER_21, FAR_FUTURE);
  await sim.revoke(issuerSecret, aliceCommitment);
  assert.deepEqual(sim.ledger().credentials.lookup(aliceCommitment), {
    slot: 0n,
    active: false,
    expiresAtEpoch: FAR_FUTURE,
  });
  await assert.rejects(sim.revoke(issuerSecret, aliceCommitment), /already revoked/);
  await assert.rejects(
    sim.presentEligibility(alice, bytes(11), OVER_21, FAR_FUTURE),
    /No active credential path available|Credential is not in the current active tree/,
  );
  // Bob is unaffected.
  await sim.presentEligibility(bob, bytes(11), 18n, FAR_FUTURE);
  assert.equal(sim.ledger().acceptedCount, 2n);
});
