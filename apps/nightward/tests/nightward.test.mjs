import assert from "node:assert/strict";
import { test } from "node:test";
import { consentCommitment, consentLeaf, issuerKey, openSimulator } from "../src/simulator.mjs";

// Deterministic fixture bytes only. Real secrets and challenges need secure randomness.
// Purpose codes and criteria classes are small simulator enums by convention only:
// purpose 1 = "AI training", purpose 2 = "clinical research"; class 1 = "cohort A", class 2 = "cohort B".
const bytes = (tag) => new Uint8Array(32).fill(tag);
const issuerSecret = bytes(1);
const issuerDigest = issuerKey(issuerSecret);
const alice = { secret: bytes(2), purpose: 1n, criteriaClass: 1n };
const bob = { secret: bytes(3), purpose: 2n, criteriaClass: 2n };
const aliceCommitment = consentCommitment(alice.secret, alice.purpose, alice.criteriaClass);
const bobCommitment = consentCommitment(bob.secret, bob.purpose, bob.criteriaClass);
const FAR_FUTURE = 100n;

async function nightward() {
  return openSimulator(issuerDigest);
}

async function granted() {
  const sim = await nightward();
  await sim.grant(issuerSecret, aliceCommitment, FAR_FUTURE);
  await sim.grant(issuerSecret, bobCommitment, FAR_FUTURE);
  return sim;
}

test("deployment pins a nonzero issuer digest with separate hash domains", async () => {
  await assert.rejects(openSimulator(bytes(0)), /Issuer digest must be nonzero/);
  const sim = await nightward();
  assert.deepEqual(sim.ledger().issuerDigest, issuerDigest);
  assert.equal(sim.ledger().grantedCount, 0n);
  assert.equal(sim.ledger().licenceCount, 0n);
  // Both scope fields are bound into the commitment: changing either one
  // is a different consent, and the same scope under another donor's
  // secret is a different consent too.
  assert.notDeepEqual(consentCommitment(alice.secret, 2n, alice.criteriaClass), aliceCommitment);
  assert.notDeepEqual(consentCommitment(alice.secret, alice.purpose, 2n), aliceCommitment);
  assert.notDeepEqual(consentCommitment(bob.secret, alice.purpose, alice.criteriaClass), aliceCommitment);
  assert.notDeepEqual(consentCommitment(issuerSecret, alice.purpose, alice.criteriaClass), issuerDigest);
});

test("only the issuer can grant, revoke or advance the epoch", async () => {
  const sim = await nightward();
  await assert.rejects(sim.grant(alice.secret, aliceCommitment, FAR_FUTURE), /Issuer authorization required/);
  await assert.rejects(sim.advanceEpoch(alice.secret), /Issuer authorization required/);
  await sim.grant(issuerSecret, aliceCommitment, FAR_FUTURE);
  await assert.rejects(sim.revoke(alice.secret, aliceCommitment), /Issuer authorization required/);
  assert.deepEqual(sim.ledger().consents.lookup(aliceCommitment), {
    slot: 0n,
    active: true,
    expiresAtEpoch: FAR_FUTURE,
  });
  await sim.advanceEpoch(issuerSecret);
  assert.equal(sim.ledger().epoch, 1n);
});

test("grant rejects zero, duplicate and already-closed consent windows", async () => {
  const sim = await nightward();
  await assert.rejects(sim.grant(issuerSecret, bytes(0), FAR_FUTURE), /Consent commitment must be nonzero/);
  await assert.rejects(sim.revoke(issuerSecret, bobCommitment), /Consent commitment was never granted/);
  await assert.rejects(sim.grant(issuerSecret, aliceCommitment, 0n), /Consent window must end in the future/);
  await sim.grant(issuerSecret, aliceCommitment, FAR_FUTURE);
  await assert.rejects(sim.grant(issuerSecret, aliceCommitment, FAR_FUTURE), /already been granted/);
  assert.equal(sim.ledger().grantedCount, 1n);
});

test("an in-scope criteria presentation succeeds, once per fresh challenge", async () => {
  const sim = await granted();
  await assert.rejects(sim.presentCriteria(alice, bytes(0), 1n, 1n, FAR_FUTURE), /Challenge must be nonzero/);
  await sim.presentCriteria(alice, bytes(10), 1n, 1n, FAR_FUTURE);
  assert.equal(sim.ledger().presentationCount, 1n);
  assert.equal(sim.ledger().acceptedChallenges.member(bytes(10)), true);
  await assert.rejects(sim.presentCriteria(alice, bytes(10), 1n, 1n, FAR_FUTURE), /already been used/);
  assert.equal(sim.ledger().presentationCount, 1n);
});

test("an out-of-scope presentation is rejected and the challenge is not consumed", async () => {
  const sim = await granted();
  // Alice consented to purpose 1 / class 1 only. Asking about purpose 2
  // or class 2 fails — and the failed ask spends nothing.
  await assert.rejects(sim.presentCriteria(alice, bytes(10), 2n, 1n, FAR_FUTURE), /purpose does not cover/);
  await assert.rejects(sim.presentCriteria(alice, bytes(10), 1n, 2n, FAR_FUTURE), /criteria class does not cover/);
  assert.equal(sim.ledger().acceptedChallenges.member(bytes(10)), false);
  assert.equal(sim.ledger().presentationCount, 0n);
  // The same fresh challenge can still be answered in scope.
  await sim.presentCriteria(alice, bytes(10), 1n, 1n, FAR_FUTURE);
  assert.equal(sim.ledger().presentationCount, 1n);
  // Bob's consent covers the other scope.
  await sim.presentCriteria(bob, bytes(11), 2n, 2n, FAR_FUTURE);
  assert.equal(sim.ledger().presentationCount, 2n);
});

test("the granted scope is bound: a holder cannot widen purpose or class in the witness", async () => {
  const sim = await granted();
  // Claiming a wider scope in either witness computes a commitment the
  // issuer never granted, so no leaf matches.
  await assert.rejects(
    sim.presentCriteria({ ...alice, purpose: 2n }, bytes(10), 2n, 1n, FAR_FUTURE),
    /No active consent path available|Consent is not in the current active tree/,
  );
  await assert.rejects(
    sim.presentCriteria({ ...alice, criteriaClass: 2n }, bytes(10), 1n, 2n, FAR_FUTURE),
    /No active consent path available|Consent is not in the current active tree/,
  );
  assert.equal(sim.ledger().presentationCount, 0n);
});

test("a licence is recorded against a live in-scope consent, with its public payment", async () => {
  const sim = await granted();
  await assert.rejects(sim.licence(alice, bytes(0), bytes(10), 1n, 1n, 500n, FAR_FUTURE), /Licence id must be nonzero/);
  await assert.rejects(sim.licence(alice, bytes(20), bytes(10), 1n, 1n, 0n, FAR_FUTURE), /payment must be positive/);
  await sim.licence(alice, bytes(20), bytes(10), 1n, 1n, 500n, FAR_FUTURE);
  assert.equal(sim.ledger().licenceCount, 1n);
  // The recorded licence carries only what was disclosed at licence
  // time: the scope class asked and the (public) payment amount.
  assert.deepEqual(sim.ledger().licences.lookup(bytes(20)), { scopeClass: 1n, payment: 500n });
  await assert.rejects(sim.licence(alice, bytes(20), bytes(11), 1n, 1n, 500n, FAR_FUTURE), /already been recorded/);
  // An out-of-scope licence fails and records nothing.
  await assert.rejects(sim.licence(alice, bytes(21), bytes(11), 2n, 1n, 500n, FAR_FUTURE), /purpose does not cover/);
  assert.equal(sim.ledger().licences.member(bytes(21)), false);
  assert.equal(sim.ledger().licenceCount, 1n);
});

test("no records, donor identity or un-asked scope ever land in the public ledger fields", async () => {
  const sim = await granted();
  await sim.presentCriteria(alice, bytes(10), 1n, 1n, FAR_FUTURE);
  await sim.licence(alice, bytes(20), bytes(11), 1n, 1n, 500n, FAR_FUTURE);
  const state = sim.ledger();
  assert.equal("records" in state, false);
  assert.equal("dataset" in state, false);
  assert.equal("donor" in state, false);
  assert.equal("holderPurpose" in state, false);
  assert.equal("holderCriteriaClass" in state, false);
  assert.deepEqual(state.consents.lookup(aliceCommitment), {
    slot: 0n,
    active: true,
    expiresAtEpoch: FAR_FUTURE,
  });
  assert.notDeepEqual(aliceCommitment, alice.secret);
});

test("an auditor presentation works once per fresh challenge and reveals only the asked scope", async () => {
  const sim = await granted();
  await sim.presentAudit(alice, bytes(10), 1n, 1n, FAR_FUTURE);
  assert.equal(sim.ledger().auditCount, 1n);
  // A spent challenge cannot be reused — by the auditor, or by anyone.
  await assert.rejects(sim.presentAudit(alice, bytes(10), 1n, 1n, FAR_FUTURE), /already been used/);
  await assert.rejects(sim.presentCriteria(alice, bytes(10), 1n, 1n, FAR_FUTURE), /already been used/);
  // The auditor cannot widen the question beyond the granted scope.
  await assert.rejects(sim.presentAudit(alice, bytes(11), 2n, 1n, FAR_FUTURE), /purpose does not cover/);
  assert.equal(sim.ledger().auditCount, 1n);
});

test("expiry is enforced and a holder cannot extend their own consent window", async () => {
  const sim = await nightward();
  await sim.grant(issuerSecret, aliceCommitment, 2n);
  await sim.presentCriteria(alice, bytes(10), 1n, 1n, 2n);
  await sim.advanceEpoch(issuerSecret);
  await sim.advanceEpoch(issuerSecret);
  // Still valid at the window's final epoch itself.
  await sim.presentAudit(alice, bytes(11), 1n, 1n, 2n);
  await sim.advanceEpoch(issuerSecret);
  await assert.rejects(sim.presentCriteria(alice, bytes(12), 1n, 1n, 2n), /Consent has expired/);
  await assert.rejects(sim.licence(alice, bytes(20), bytes(12), 1n, 1n, 500n, 2n), /Consent has expired/);

  const sim2 = await nightward();
  await sim2.grant(issuerSecret, aliceCommitment, 2n);
  const livePath = sim2.ledger().activeConsents.findPathForLeaf(consentLeaf(aliceCommitment, 2n));
  assert.ok(livePath);
  await assert.rejects(
    sim2.presentCriteria({ ...alice, path: livePath }, bytes(10), 1n, 1n, 99n),
    /Path does not match the consent/,
  );
});

test("revocation stops new licences and presentations — but never claws back a recorded licence", async () => {
  const sim = await granted();
  await sim.licence(alice, bytes(20), bytes(10), 1n, 1n, 500n, FAR_FUTURE);
  await sim.revoke(issuerSecret, aliceCommitment);
  assert.deepEqual(sim.ledger().consents.lookup(aliceCommitment), {
    slot: 0n,
    active: false,
    expiresAtEpoch: FAR_FUTURE,
  });
  await assert.rejects(sim.revoke(issuerSecret, aliceCommitment), /already revoked/);
  await assert.rejects(
    sim.presentCriteria(alice, bytes(11), 1n, 1n, FAR_FUTURE),
    /No active consent path available|Consent is not in the current active tree/,
  );
  await assert.rejects(
    sim.licence(alice, bytes(21), bytes(11), 1n, 1n, 500n, FAR_FUTURE),
    /No active consent path available|Consent is not in the current active tree/,
  );
  // The licence recorded before revocation stays recorded. That is the
  // honest limit of revocation: it stops new use, it does not recall a
  // subset already delivered off-chain, and it does not erase history.
  assert.deepEqual(sim.ledger().licences.lookup(bytes(20)), { scopeClass: 1n, payment: 500n });
  assert.equal(sim.ledger().licenceCount, 1n);
  // Bob is unaffected.
  await sim.presentCriteria(bob, bytes(11), 2n, 2n, FAR_FUTURE);
  assert.equal(sim.ledger().presentationCount, 2n);
});
