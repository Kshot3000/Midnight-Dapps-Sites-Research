import assert from "node:assert/strict";
import { test } from "node:test";
import { credentialCommitment, credentialLeaf, holderKey, issuerKey, openSimulator } from "../src/simulator.mjs";
import { createRequest, isAnswered, requestKeyOf, verifierIdFor } from "../src/verifier-request.mjs";
import { createHolderCredential, credentialFor, issuedCredential } from "../src/holder-credential.mjs";

// Deterministic fixture bytes only. Real secrets and nonces need secure randomness.
// Salary figures are whole currency units per year, by simulator convention only.
const bytes = (tag) => new Uint8Array(32).fill(tag);
const issuerSecret = bytes(1);
const issuerDigest = issuerKey(issuerSecret);
const alice = { secret: bytes(2), salary: 85000n, tenureMonths: 30n };
const bob = { secret: bytes(3), salary: 42000n, tenureMonths: 8n };
const aliceCommitment = credentialCommitment(holderKey(alice.secret), alice.salary, alice.tenureMonths);
const bobCommitment = credentialCommitment(holderKey(bob.secret), bob.salary, bob.tenureMonths);
const FAR_FUTURE = 100n;
const lender = bytes(50);
const askSalary = (tag, threshold = 50000n, verifierId = lender) => ({ fact: "salary", verifierId, threshold, nonce: bytes(tag) });
const askTenure = (tag, threshold = 24n, verifierId = lender) => ({ fact: "tenure", verifierId, threshold, nonce: bytes(tag) });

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
  assert.notDeepEqual(credentialCommitment(holderKey(alice.secret), 86000n, alice.tenureMonths), aliceCommitment);
  assert.notDeepEqual(credentialCommitment(holderKey(alice.secret), alice.salary, 31n), aliceCommitment);
  assert.notDeepEqual(credentialCommitment(holderKey(bob.secret), alice.salary, alice.tenureMonths), aliceCommitment);
  assert.notDeepEqual(credentialCommitment(holderKey(issuerSecret), alice.salary, alice.tenureMonths), issuerDigest);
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

test("a holder who meets the salary threshold answers a request, once per request", async () => {
  const sim = await issued();
  await assert.rejects(sim.presentCompensation(alice, askSalary(0), FAR_FUTURE), /Request nonce must be nonzero/);
  await assert.rejects(sim.presentCompensation(alice, askSalary(10, 50000n, bytes(0)), FAR_FUTURE), /Verifier identity must be nonzero/);
  await assert.rejects(sim.presentCompensation(alice, askSalary(10, 0n), FAR_FUTURE), /Threshold must be positive/);
  await sim.presentCompensation(alice, askSalary(10), FAR_FUTURE);
  assert.equal(sim.ledger().acceptedCount, 1n);
  assert.equal(isAnswered(sim.ledger(), askSalary(10)), true);
  await sim.presentCompensation(alice, askSalary(11), FAR_FUTURE);
  await assert.rejects(sim.presentCompensation(alice, askSalary(10), FAR_FUTURE), /already been answered/);
  assert.equal(sim.ledger().acceptedCount, 2n);
});

test("a holder below the salary threshold is rejected and the request is not consumed", async () => {
  const sim = await issued();
  await assert.rejects(sim.presentCompensation(bob, askSalary(10), FAR_FUTURE), /does not meet the threshold/);
  assert.equal(isAnswered(sim.ledger(), askSalary(10)), false);
  assert.equal(sim.ledger().acceptedCount, 0n);
  // The same request can still be answered by a holder who meets it.
  await sim.presentCompensation(alice, askSalary(10), FAR_FUTURE);
  assert.equal(sim.ledger().acceptedCount, 1n);
  // Bob does meet a threshold his attested salary satisfies.
  await sim.presentCompensation(bob, askSalary(11, 40000n), FAR_FUTURE);
  assert.equal(sim.ledger().acceptedCount, 2n);
});

test("tenure proofs work the same way, independently of salary", async () => {
  const sim = await issued();
  await sim.presentTenure(alice, askTenure(10), FAR_FUTURE);
  assert.equal(sim.ledger().acceptedCount, 1n);
  await assert.rejects(sim.presentTenure(bob, askTenure(11), FAR_FUTURE), /does not meet the threshold/);
  assert.equal(isAnswered(sim.ledger(), askTenure(11)), false);
  await sim.presentTenure(bob, askTenure(11, 6n), FAR_FUTURE);
  assert.equal(sim.ledger().acceptedCount, 2n);
  await assert.rejects(sim.presentTenure(alice, askTenure(12, 0n), FAR_FUTURE), /Threshold must be positive/);
});

test("the attested facts are bound: a holder cannot inflate salary or tenure in the witness", async () => {
  const sim = await issued();
  // Bob was attested 42000 / 8 months. Claiming more in either witness
  // computes a commitment the issuer never issued, so no leaf matches.
  await assert.rejects(
    sim.presentCompensation({ ...bob, salary: 90000n }, askSalary(10), FAR_FUTURE),
    /No active credential path available|Credential is not in the current active tree/,
  );
  await assert.rejects(
    sim.presentTenure({ ...bob, tenureMonths: 36n }, askTenure(10), FAR_FUTURE),
    /No active credential path available|Credential is not in the current active tree/,
  );
  // Even lowering one fact breaks the binding, because both are committed.
  await assert.rejects(
    sim.presentCompensation({ ...alice, tenureMonths: 29n }, askSalary(10), FAR_FUTURE),
    /No active credential path available|Credential is not in the current active tree/,
  );
  assert.equal(sim.ledger().acceptedCount, 0n);
});

test("neither fact, nor the employer, ever lands in the public ledger fields", async () => {
  const sim = await issued();
  await sim.presentCompensation(alice, askSalary(10), FAR_FUTURE);
  await sim.presentTenure(alice, askTenure(11), FAR_FUTURE);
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
  await sim.presentCompensation(alice, askSalary(10), 2n);
  await sim.advanceEpoch(issuerSecret);
  await sim.advanceEpoch(issuerSecret);
  // Still valid at the expiry epoch itself.
  await sim.presentTenure(alice, askTenure(11), 2n);
  await sim.advanceEpoch(issuerSecret);
  await assert.rejects(sim.presentCompensation(alice, askSalary(12), 2n), /Credential has expired/);

  const sim2 = await payroll();
  await sim2.issue(issuerSecret, aliceCommitment, 2n);
  const livePath = sim2.ledger().activeCredentials.findPathForLeaf(credentialLeaf(aliceCommitment, 2n));
  assert.ok(livePath);
  await assert.rejects(
    sim2.presentCompensation({ ...alice, path: livePath }, askSalary(10), 99n),
    /Path does not match the credential/,
  );
});

test("revocation ends presentations (employment ended) and double revocation is rejected", async () => {
  const sim = await issued();
  await sim.presentCompensation(alice, askSalary(10), FAR_FUTURE);
  await sim.revoke(issuerSecret, aliceCommitment);
  assert.deepEqual(sim.ledger().credentials.lookup(aliceCommitment), {
    slot: 0n,
    active: false,
    expiresAtEpoch: FAR_FUTURE,
  });
  await assert.rejects(sim.revoke(issuerSecret, aliceCommitment), /already revoked/);
  await assert.rejects(
    sim.presentTenure(alice, askTenure(11), FAR_FUTURE),
    /No active credential path available|Credential is not in the current active tree/,
  );
  // Bob is unaffected.
  await sim.presentCompensation(bob, askSalary(11, 40000n), FAR_FUTURE);
  assert.equal(sim.ledger().acceptedCount, 2n);
});

test("answering an easier question does not answer, or use up, the verifier's request", async () => {
  const sim = await issued();
  for (const [request, present, easier] of [
    [askSalary(10), "presentCompensation", 40000n],
    [askTenure(11), "presentTenure", 6n],
  ]) {
    // Bob, attested 42000 / 8 months, reuses the verifier's nonce but
    // swaps in a threshold he meets.
    await sim[present](bob, { ...request, threshold: easier }, FAR_FUTURE);
    assert.equal(isAnswered(sim.ledger(), request), false);
    // The request is still open for a holder who does meet it.
    await sim[present](alice, request, FAR_FUTURE);
    assert.equal(isAnswered(sim.ledger(), request), true);
  }
});

test("an answer about one fact does not count for the other, even with the same number", async () => {
  const sim = await issued();
  const tenure = askTenure(10, 8n);
  const salary = askSalary(10, 8n);
  await sim.presentTenure(bob, tenure, FAR_FUTURE);
  assert.equal(isAnswered(sim.ledger(), tenure), true);
  assert.equal(isAnswered(sim.ledger(), salary), false);
  const other = await issued();
  await other.presentCompensation(bob, salary, FAR_FUTURE);
  assert.equal(isAnswered(other.ledger(), salary), true);
  assert.equal(isAnswered(other.ledger(), tenure), false);
});

test("an answer given to one verifier does not count for another", async () => {
  const sim = await issued();
  await sim.presentCompensation(alice, askSalary(10, 50000n, bytes(51)), FAR_FUTURE);
  assert.equal(isAnswered(sim.ledger(), askSalary(10)), false);
});

test("each call's public transcript carries the request key but not the verifier, threshold, nonce or secret", async () => {
  const sim = await issued();
  const threshold = 0x1122334455667788n;
  const holder = { secret: bytes(4), salary: 2n ** 63n, tenureMonths: 2n ** 62n };
  await sim.issue(issuerSecret, credentialCommitment(holderKey(holder.secret), holder.salary, holder.tenureMonths), FAR_FUTURE);
  const hex = (value) => Buffer.from(value).toString("hex");
  const littleEndian = (value) => {
    const buffer = Buffer.alloc(8);
    buffer.writeBigUInt64LE(value);
    return buffer;
  };
  for (const [circuit, ask] of [["presentCompensation", askSalary], ["presentTenure", askTenure]]) {
    const request = ask(0xb2, threshold, bytes(0xa1));
    const result = await sim.evaluate(
      circuit,
      { holderSecret: holder.secret, holderSalary: holder.salary, holderTenureMonths: holder.tenureMonths },
      request.verifierId, request.threshold, request.nonce, FAR_FUTURE,
    );
    const [call] = result.context.callProofDataTrace;
    const transcript = JSON.stringify(call.publicTranscript, (_, value) =>
      value instanceof Uint8Array ? hex(value) : typeof value === "bigint" ? String(value) : value);
    assert.ok(transcript.includes(hex(requestKeyOf(request))), circuit + ": request key is public");
    const hidden = { verifier: request.verifierId, nonce: request.nonce, threshold: littleEndian(threshold), secret: holder.secret, "holder key": holderKey(holder.secret) };
    for (const [name, value] of Object.entries(hidden)) {
      assert.ok(!transcript.includes(hex(value)), circuit + ": " + name + " must not be public");
    }
  }
});

test("a verifier makes a new random request each time and is named by its web origin", async () => {
  const first = await createRequest("https://lender.example/apply?step=2", "salary", 50000);
  const second = await createRequest("https://lender.example", "salary", 50000);
  assert.deepEqual(first.verifierId, second.verifierId);
  assert.notDeepEqual(first.verifierId, await verifierIdFor("https://lender.example.test"));
  assert.notDeepEqual(first.nonce, second.nonce);
  await assert.rejects(createRequest("https://lender.example", "salary", 0), /Threshold must be positive/);
  await assert.rejects(createRequest("https://lender.example", "bonus", 1), /Ask about salary or tenure/);
  await assert.rejects(verifierIdFor("file:///tmp/page.html"), /identified by its web address/);

  const sim = await issued();
  await sim.presentCompensation(alice, first, FAR_FUTURE);
  assert.equal(isAnswered(sim.ledger(), first), true);
  assert.equal(isAnswered(sim.ledger(), second), false);
});

test("everything the issuer holds about a holder is not enough to answer as them", async () => {
  const sim = await payroll();
  const { secret, holderKey: key } = createHolderCredential();
  const facts = { salary: 85000n, tenureMonths: 30n };
  const commitment = credentialFor(key, facts); // The issuer needs only the key and the two facts.
  await sim.issue(issuerSecret, commitment, FAR_FUTURE);
  const path = sim.ledger().activeCredentials.findPathForLeaf(credentialLeaf(commitment, FAR_FUTURE));
  assert.ok(path);
  for (const [present, request] of [["presentCompensation", askSalary(10)], ["presentTenure", askTenure(11)]]) {
    // The issuer also knows the leaf's real place in the tree.
    for (const guess of [key, commitment, issuerSecret]) {
      await assert.rejects(
        sim[present]({ secret: guess, ...facts, path }, request, FAR_FUTURE),
        /Path does not match the credential/,
      );
    }
    assert.equal(isAnswered(sim.ledger(), request), false);
    // The holder's own secret works for the same request.
    await sim[present]({ secret, ...facts }, request, FAR_FUTURE);
    assert.equal(isAnswered(sim.ledger(), request), true);
  }
});

test("a holder can check that the issuer recorded their key, salary and tenure", async () => {
  const sim = await payroll();
  const mine = createHolderCredential();
  const other = createHolderCredential();
  const facts = { salary: 85000, tenureMonths: 30 };
  assert.notDeepEqual(mine.secret, other.secret);
  assert.notDeepEqual(mine.holderKey, mine.secret);
  // Another salary or tenure, or someone else's key, is not this holder's credential.
  await sim.issue(issuerSecret, credentialFor(mine.holderKey, { ...facts, salary: 84999 }), FAR_FUTURE);
  await sim.issue(issuerSecret, credentialFor(mine.holderKey, { ...facts, tenureMonths: 29 }), FAR_FUTURE);
  await sim.issue(issuerSecret, credentialFor(other.holderKey, facts), FAR_FUTURE);
  assert.equal(issuedCredential(sim.ledger(), mine.holderKey, facts), null);
  await sim.issue(issuerSecret, credentialFor(mine.holderKey, facts), 5n);
  assert.deepEqual(issuedCredential(sim.ledger(), mine.holderKey, facts), { slot: 3n, active: true, expiresAtEpoch: 5n });
});
