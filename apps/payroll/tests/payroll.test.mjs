import assert from "node:assert/strict";
import { test } from "node:test";
import { credentialCommitment, credentialLeaf, issuerKey, openSimulator } from "../src/simulator.mjs";

// Deterministic fixture bytes only. Real secrets and challenges need secure randomness.
// Salary figures are whole currency units per year, by simulator convention only.
const bytes = (tag) => new Uint8Array(32).fill(tag);
const issuerSecret = bytes(1);
const issuerDigest = issuerKey(issuerSecret);
const alice = { secret: bytes(2), salary: 85000n, tenureMonths: 30n };
const bob = { secret: bytes(3), salary: 42000n, tenureMonths: 8n };
const aliceCommitment = credentialCommitment(alice.secret, alice.salary, alice.tenureMonths);
const bobCommitment = credentialCommitment(bob.secret, bob.salary, bob.tenureMonths);
const FAR_FUTURE = 100n;

async function payroll() {
  return openSimulator(issuerDigest);
}

async function issued() {
  const sim = await payroll();
  await sim.issue(issuerSecret, aliceCommitment, FAR_FUTURE);
  await sim.issue(issuerSecret, bobCommitment, FAR_FUTURE);
  return sim;
}

test("deployment pins a nonzero issuer digest with separate hash domains", async () => {
  await assert.rejects(openSimulator(bytes(0)), /Issuer digest must be nonzero/);
  const sim = await payroll();
  assert.deepEqual(sim.ledger().issuerDigest, issuerDigest);
  assert.equal(sim.ledger().issuedCount, 0n);
  assert.equal(sim.ledger().acceptedCount, 0n);
  // Both facts are bound into the commitment: changing either one is a
  // different credential, and the same facts under another holder's
  // secret are a different credential too.
  assert.notDeepEqual(credentialCommitment(alice.secret, 86000n, alice.tenureMonths), aliceCommitment);
  assert.notDeepEqual(credentialCommitment(alice.secret, alice.salary, 31n), aliceCommitment);
  assert.notDeepEqual(credentialCommitment(bob.secret, alice.salary, alice.tenureMonths), aliceCommitment);
  assert.notDeepEqual(credentialCommitment(issuerSecret, alice.salary, alice.tenureMonths), issuerDigest);
});

test("only the issuer can issue, revoke or advance the epoch", async () => {
  const sim = await payroll();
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
  const sim = await payroll();
  await assert.rejects(sim.issue(issuerSecret, bytes(0), FAR_FUTURE), /Credential commitment must be nonzero/);
  await assert.rejects(sim.revoke(issuerSecret, bobCommitment), /Credential commitment was never issued/);
  await assert.rejects(sim.issue(issuerSecret, aliceCommitment, 0n), /Credential expiry must be in the future/);
  await sim.issue(issuerSecret, aliceCommitment, FAR_FUTURE);
  await assert.rejects(sim.issue(issuerSecret, aliceCommitment, FAR_FUTURE), /already been issued/);
  assert.equal(sim.ledger().issuedCount, 1n);
});

test("a holder who meets the salary threshold answers a fresh challenge, once per challenge", async () => {
  const sim = await issued();
  await assert.rejects(sim.presentCompensation(alice, bytes(0), 50000n, FAR_FUTURE), /Verifier challenge must be nonzero/);
  await assert.rejects(sim.presentCompensation(alice, bytes(10), 0n, FAR_FUTURE), /Threshold must be positive/);
  await sim.presentCompensation(alice, bytes(10), 50000n, FAR_FUTURE);
  assert.equal(sim.ledger().acceptedCount, 1n);
  assert.equal(sim.ledger().acceptedChallenges.member(bytes(10)), true);
  await sim.presentCompensation(alice, bytes(11), 50000n, FAR_FUTURE);
  await assert.rejects(sim.presentCompensation(alice, bytes(10), 50000n, FAR_FUTURE), /already been used/);
  assert.equal(sim.ledger().acceptedCount, 2n);
});

test("a holder below the salary threshold is rejected and the challenge is not consumed", async () => {
  const sim = await issued();
  await assert.rejects(sim.presentCompensation(bob, bytes(10), 50000n, FAR_FUTURE), /does not meet the threshold/);
  assert.equal(sim.ledger().acceptedChallenges.member(bytes(10)), false);
  assert.equal(sim.ledger().acceptedCount, 0n);
  // The same fresh challenge can still be answered by a holder who meets it.
  await sim.presentCompensation(alice, bytes(10), 50000n, FAR_FUTURE);
  assert.equal(sim.ledger().acceptedCount, 1n);
  // Bob does meet a threshold his attested salary satisfies.
  await sim.presentCompensation(bob, bytes(11), 40000n, FAR_FUTURE);
  assert.equal(sim.ledger().acceptedCount, 2n);
});

test("tenure proofs work the same way, independently of salary", async () => {
  const sim = await issued();
  await sim.presentTenure(alice, bytes(10), 24n, FAR_FUTURE);
  assert.equal(sim.ledger().acceptedCount, 1n);
  await assert.rejects(sim.presentTenure(bob, bytes(11), 24n, FAR_FUTURE), /does not meet the threshold/);
  assert.equal(sim.ledger().acceptedChallenges.member(bytes(11)), false);
  await sim.presentTenure(bob, bytes(11), 6n, FAR_FUTURE);
  assert.equal(sim.ledger().acceptedCount, 2n);
  await assert.rejects(sim.presentTenure(alice, bytes(12), 0n, FAR_FUTURE), /Threshold must be positive/);
});

test("the attested facts are bound: a holder cannot inflate salary or tenure in the witness", async () => {
  const sim = await issued();
  // Bob was attested 42000 / 8 months. Claiming more in either witness
  // computes a commitment the issuer never issued, so no leaf matches.
  await assert.rejects(
    sim.presentCompensation({ ...bob, salary: 90000n }, bytes(10), 50000n, FAR_FUTURE),
    /No active credential path available|Credential is not in the current active tree/,
  );
  await assert.rejects(
    sim.presentTenure({ ...bob, tenureMonths: 36n }, bytes(10), 24n, FAR_FUTURE),
    /No active credential path available|Credential is not in the current active tree/,
  );
  // Even lowering one fact breaks the binding, because both are committed.
  await assert.rejects(
    sim.presentCompensation({ ...alice, tenureMonths: 29n }, bytes(10), 50000n, FAR_FUTURE),
    /No active credential path available|Credential is not in the current active tree/,
  );
  assert.equal(sim.ledger().acceptedCount, 0n);
});

test("neither fact, nor the employer, ever lands in the public ledger fields", async () => {
  const sim = await issued();
  await sim.presentCompensation(alice, bytes(10), 50000n, FAR_FUTURE);
  await sim.presentTenure(alice, bytes(11), 24n, FAR_FUTURE);
  const state = sim.ledger();
  assert.equal("salary" in state, false);
  assert.equal("holderSalary" in state, false);
  assert.equal("tenureMonths" in state, false);
  assert.equal("holderTenureMonths" in state, false);
  assert.equal("employer" in state, false);
  assert.deepEqual(state.credentials.lookup(aliceCommitment), {
    slot: 0n,
    active: true,
    expiresAtEpoch: FAR_FUTURE,
  });
  assert.notDeepEqual(aliceCommitment, alice.secret);
});

test("expiry is enforced and a holder cannot extend their own expiry", async () => {
  const sim = await payroll();
  await sim.issue(issuerSecret, aliceCommitment, 2n);
  await sim.presentCompensation(alice, bytes(10), 50000n, 2n);
  await sim.advanceEpoch(issuerSecret);
  await sim.advanceEpoch(issuerSecret);
  // Still valid at the expiry epoch itself.
  await sim.presentTenure(alice, bytes(11), 24n, 2n);
  await sim.advanceEpoch(issuerSecret);
  await assert.rejects(sim.presentCompensation(alice, bytes(12), 50000n, 2n), /Credential has expired/);

  const sim2 = await payroll();
  await sim2.issue(issuerSecret, aliceCommitment, 2n);
  const livePath = sim2.ledger().activeCredentials.findPathForLeaf(credentialLeaf(aliceCommitment, 2n));
  assert.ok(livePath);
  await assert.rejects(
    sim2.presentCompensation({ ...alice, path: livePath }, bytes(10), 50000n, 99n),
    /Path does not match the credential/,
  );
});

test("revocation ends presentations (employment ended) and double revocation is rejected", async () => {
  const sim = await issued();
  await sim.presentCompensation(alice, bytes(10), 50000n, FAR_FUTURE);
  await sim.revoke(issuerSecret, aliceCommitment);
  assert.deepEqual(sim.ledger().credentials.lookup(aliceCommitment), {
    slot: 0n,
    active: false,
    expiresAtEpoch: FAR_FUTURE,
  });
  await assert.rejects(sim.revoke(issuerSecret, aliceCommitment), /already revoked/);
  await assert.rejects(
    sim.presentTenure(alice, bytes(11), 24n, FAR_FUTURE),
    /No active credential path available|Credential is not in the current active tree/,
  );
  // Bob is unaffected.
  await sim.presentCompensation(bob, bytes(11), 40000n, FAR_FUTURE);
  assert.equal(sim.ledger().acceptedCount, 2n);
});
