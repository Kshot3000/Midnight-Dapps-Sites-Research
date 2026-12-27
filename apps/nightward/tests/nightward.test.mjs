import assert from "node:assert/strict";
import { test } from "node:test";
import { consentCommitment, consentLeaf, donorKey, issuerKey, openSimulator } from "../src/simulator.mjs";
import { askerIdFor, createRequest, isAnswered, requestKeyOf } from "../src/asker-request.mjs";
import { consentFor, createDonorCredential, grantedConsent } from "../src/donor-credential.mjs";

// Deterministic fixture bytes only. Real secrets and nonces need secure randomness.
// Purpose codes and criteria classes are small simulator enums by convention only:
// purpose 1 = "AI training", purpose 2 = "clinical research"; class 1 = "cohort A", class 2 = "cohort B".
const bytes = (tag) => new Uint8Array(32).fill(tag);
const issuerSecret = bytes(1);
const issuerDigest = issuerKey(issuerSecret);
const alice = { secret: bytes(2), purpose: 1n, criteriaClass: 1n };
const bob = { secret: bytes(3), purpose: 2n, criteriaClass: 2n };
const aliceCommitment = consentCommitment(donorKey(alice.secret), alice.purpose, alice.criteriaClass);
const bobCommitment = consentCommitment(donorKey(bob.secret), bob.purpose, bob.criteriaClass);
const FAR_FUTURE = 100n;
const buyer = bytes(50);
const ask = (kind, tag, purpose = 1n, criteriaClass = 1n, askerId = buyer) => ({ kind, askerId, purpose, criteriaClass, nonce: bytes(tag) });
const askLicence = (tag, payment = 500n, purpose = 1n, criteriaClass = 1n) => ({ ...ask("licence", tag, purpose, criteriaClass), payment });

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
  assert.notDeepEqual(consentCommitment(donorKey(alice.secret), 2n, alice.criteriaClass), aliceCommitment);
  assert.notDeepEqual(consentCommitment(donorKey(alice.secret), alice.purpose, 2n), aliceCommitment);
  assert.notDeepEqual(consentCommitment(donorKey(bob.secret), alice.purpose, alice.criteriaClass), aliceCommitment);
  assert.notDeepEqual(consentCommitment(donorKey(issuerSecret), alice.purpose, alice.criteriaClass), issuerDigest);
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

test("an in-scope criteria presentation succeeds, once per request", async () => {
  const sim = await granted();
  await assert.rejects(sim.presentCriteria(alice, ask("criteria", 0), FAR_FUTURE), /Request nonce must be nonzero/);
  await assert.rejects(sim.presentCriteria(alice, ask("criteria", 10, 1n, 1n, bytes(0)), FAR_FUTURE), /Asker identity must be nonzero/);
  await sim.presentCriteria(alice, ask("criteria", 10), FAR_FUTURE);
  assert.equal(sim.ledger().presentationCount, 1n);
  assert.equal(isAnswered(sim.ledger(), ask("criteria", 10)), true);
  await assert.rejects(sim.presentCriteria(alice, ask("criteria", 10), FAR_FUTURE), /already been answered/);
  assert.equal(sim.ledger().presentationCount, 1n);
});

test("an out-of-scope presentation is rejected and the request is not consumed", async () => {
  const sim = await granted();
  // Alice consented to purpose 1 / class 1 only. Asking about purpose 2
  // or class 2 fails — and the failed ask spends nothing.
  await assert.rejects(sim.presentCriteria(alice, ask("criteria", 10, 2n, 1n), FAR_FUTURE), /purpose does not cover/);
  await assert.rejects(sim.presentCriteria(alice, ask("criteria", 10, 1n, 2n), FAR_FUTURE), /criteria class does not cover/);
  assert.equal(isAnswered(sim.ledger(), ask("criteria", 10)), false);
  assert.equal(sim.ledger().presentationCount, 0n);
  // A request with the same nonce can still be answered in scope.
  await sim.presentCriteria(alice, ask("criteria", 10), FAR_FUTURE);
  assert.equal(sim.ledger().presentationCount, 1n);
  // Bob's consent covers the other scope.
  await sim.presentCriteria(bob, ask("criteria", 11, 2n, 2n), FAR_FUTURE);
  assert.equal(sim.ledger().presentationCount, 2n);
});

test("the granted scope is bound: a holder cannot widen purpose or class in the witness", async () => {
  const sim = await granted();
  // Claiming a wider scope in either witness computes a commitment the
  // issuer never granted, so no leaf matches.
  await assert.rejects(
    sim.presentCriteria({ ...alice, purpose: 2n }, ask("criteria", 10, 2n, 1n), FAR_FUTURE),
    /No active consent path available|Consent is not in the current active tree/,
  );
  await assert.rejects(
    sim.presentCriteria({ ...alice, criteriaClass: 2n }, ask("criteria", 10, 1n, 2n), FAR_FUTURE),
    /No active consent path available|Consent is not in the current active tree/,
  );
  assert.equal(sim.ledger().presentationCount, 0n);
});

test("a licence is recorded against a live in-scope consent, with its public payment", async () => {
  const sim = await granted();
  await assert.rejects(sim.licence(alice, askLicence(10, 0n), FAR_FUTURE), /payment must be positive/);
  await sim.licence(alice, askLicence(10), FAR_FUTURE);
  assert.equal(sim.ledger().licenceCount, 1n);
  // The licence is stored under the buyer's request key, with the scope
  // and the payment that were checked, all public.
  const licence = { purpose: 1n, scopeClass: 1n, payment: 500n };
  assert.deepEqual(sim.ledger().licences.lookup(requestKeyOf(askLicence(10))), licence);
  await assert.rejects(sim.licence(alice, askLicence(10), FAR_FUTURE), /already been answered/);
  // An out-of-scope licence fails and records nothing.
  await assert.rejects(sim.licence(alice, askLicence(11, 500n, 2n, 1n), FAR_FUTURE), /purpose does not cover/);
  assert.equal(sim.ledger().licences.member(requestKeyOf(askLicence(11, 500n, 2n, 1n))), false);
  assert.equal(sim.ledger().licenceCount, 1n);
});

test("no records, donor identity or un-asked scope ever land in the public ledger fields", async () => {
  const sim = await granted();
  await sim.presentCriteria(alice, ask("criteria", 10), FAR_FUTURE);
  await sim.licence(alice, askLicence(11), FAR_FUTURE);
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

test("an auditor presentation works once per request and reveals only the asked scope", async () => {
  const sim = await granted();
  await sim.presentAudit(alice, ask("audit", 10), FAR_FUTURE);
  assert.equal(sim.ledger().auditCount, 1n);
  // An answered request cannot be answered again, by this donor or anyone.
  await assert.rejects(sim.presentAudit(alice, ask("audit", 10), FAR_FUTURE), /already been answered/);
  // The auditor cannot widen the question beyond the granted scope.
  await assert.rejects(sim.presentAudit(alice, ask("audit", 11, 2n, 1n), FAR_FUTURE), /purpose does not cover/);
  assert.equal(sim.ledger().auditCount, 1n);
});

test("expiry is enforced and a holder cannot extend their own consent window", async () => {
  const sim = await nightward();
  await sim.grant(issuerSecret, aliceCommitment, 2n);
  await sim.presentCriteria(alice, ask("criteria", 10), 2n);
  await sim.advanceEpoch(issuerSecret);
  await sim.advanceEpoch(issuerSecret);
  // Still valid at the window's final epoch itself.
  await sim.presentAudit(alice, ask("audit", 11), 2n);
  await sim.advanceEpoch(issuerSecret);
  await assert.rejects(sim.presentCriteria(alice, ask("criteria", 12), 2n), /Consent has expired/);
  await assert.rejects(sim.licence(alice, askLicence(12), 2n), /Consent has expired/);

  const sim2 = await nightward();
  await sim2.grant(issuerSecret, aliceCommitment, 2n);
  const livePath = sim2.ledger().activeConsents.findPathForLeaf(consentLeaf(aliceCommitment, 2n));
  assert.ok(livePath);
  await assert.rejects(
    sim2.presentCriteria({ ...alice, path: livePath }, ask("criteria", 10), 99n),
    /Path does not match the consent/,
  );
});

test("revocation stops new licences and presentations — but never claws back a recorded licence", async () => {
  const sim = await granted();
  await sim.licence(alice, askLicence(10), FAR_FUTURE);
  await sim.revoke(issuerSecret, aliceCommitment);
  assert.deepEqual(sim.ledger().consents.lookup(aliceCommitment), {
    slot: 0n,
    active: false,
    expiresAtEpoch: FAR_FUTURE,
  });
  await assert.rejects(sim.revoke(issuerSecret, aliceCommitment), /already revoked/);
  await assert.rejects(
    sim.presentCriteria(alice, ask("criteria", 11), FAR_FUTURE),
    /No active consent path available|Consent is not in the current active tree/,
  );
  await assert.rejects(
    sim.licence(alice, askLicence(11), FAR_FUTURE),
    /No active consent path available|Consent is not in the current active tree/,
  );
  // The licence recorded before revocation stays recorded. That is the
  // honest limit of revocation: it stops new use, it does not recall a
  // subset already delivered off-chain, and it does not erase history.
  assert.deepEqual(sim.ledger().licences.lookup(requestKeyOf(askLicence(10))), { purpose: 1n, scopeClass: 1n, payment: 500n });
  assert.equal(sim.ledger().licenceCount, 1n);
  // Bob is unaffected.
  await sim.presentCriteria(bob, ask("criteria", 11, 2n, 2n), FAR_FUTURE);
  assert.equal(sim.ledger().presentationCount, 2n);
});

test("answering about another scope does not answer, or use up, the asker's request", async () => {
  // A donor reuses the asker's nonce but swaps in the scope they did consent to.
  for (const [circuit, request] of [
    ["presentCriteria", ask("criteria", 10, 2n, 2n)],
    ["presentAudit", ask("audit", 11, 2n, 2n)],
    ["licence", askLicence(12, 500n, 2n, 2n)],
  ]) {
    const sim = await granted();
    await sim[circuit](alice, { ...request, purpose: 1n, criteriaClass: 1n }, FAR_FUTURE);
    assert.equal(isAnswered(sim.ledger(), request), false, circuit);
    // The request is still open for a donor whose consent covers it.
    await sim[circuit](bob, request, FAR_FUTURE);
    assert.equal(isAnswered(sim.ledger(), request), true, circuit);
  }
});

test("purpose and class are bound separately, so swapping only one does not count", async () => {
  const sim = await nightward();
  const mixed = { secret: bytes(5), purpose: 1n, criteriaClass: 2n };
  await sim.grant(issuerSecret, consentCommitment(donorKey(mixed.secret), 1n, 2n), FAR_FUTURE);
  for (const [circuit, make] of [["presentCriteria", "criteria"], ["presentAudit", "audit"]]) {
    await sim[circuit](mixed, ask(make, 10, 1n, 2n), FAR_FUTURE);
    for (const [purpose, criteriaClass] of [[1n, 1n], [2n, 2n], [2n, 1n]]) {
      assert.equal(isAnswered(sim.ledger(), ask(make, 10, purpose, criteriaClass)), false);
    }
  }
});

test("a licence with another payment does not answer the buyer's request or take its place", async () => {
  const sim = await granted();
  await sim.licence(alice, askLicence(10, 1n), FAR_FUTURE);
  assert.equal(isAnswered(sim.ledger(), askLicence(10)), false);
  assert.equal(sim.ledger().licences.member(requestKeyOf(askLicence(10))), false);
  await sim.licence(alice, askLicence(10), FAR_FUTURE);
  assert.equal(sim.ledger().licences.lookup(requestKeyOf(askLicence(10))).payment, 500n);
});

test("an answer of one kind, or to one asker, does not count for another", async () => {
  const circuits = { criteria: "presentCriteria", audit: "presentAudit", licence: "licence" };
  const requests = { criteria: ask("criteria", 10), audit: ask("audit", 10), licence: askLicence(10) };
  for (const kind of Object.keys(circuits)) {
    const sim = await granted();
    await sim[circuits[kind]](alice, requests[kind], FAR_FUTURE);
    for (const [other, request] of Object.entries(requests)) {
      assert.equal(isAnswered(sim.ledger(), request), other === kind, kind + " against " + other);
    }
    assert.equal(isAnswered(sim.ledger(), { ...requests[kind], askerId: bytes(51) }), false, kind + ": another asker");
  }
});

test("checks and audits publish the request key but not the asker, scope, nonce or secret", async () => {
  const sim = await nightward();
  const holder = { secret: bytes(4), purpose: 0x1122334455667788n, criteriaClass: 0x2233445566778899n };
  await sim.grant(issuerSecret, consentCommitment(donorKey(holder.secret), holder.purpose, holder.criteriaClass), FAR_FUTURE);
  const hex = (value) => Buffer.from(value).toString("hex");
  const littleEndian = (value) => {
    const buffer = Buffer.alloc(8);
    buffer.writeBigUInt64LE(value);
    return buffer;
  };
  const transcriptOf = async (circuit, request, ...payment) => {
    const result = await sim.evaluate(
      circuit,
      { holderSecret: holder.secret, holderPurpose: holder.purpose, holderCriteriaClass: holder.criteriaClass },
      request.askerId, request.purpose, request.criteriaClass, ...payment, request.nonce, FAR_FUTURE,
    );
    const [call] = result.context.callProofDataTrace;
    const transcript = JSON.stringify(call.publicTranscript, (_, value) =>
      value instanceof Uint8Array ? hex(value) : typeof value === "bigint" ? String(value) : value);
    assert.ok(transcript.includes(hex(requestKeyOf(request))), circuit + ": request key is public");
    for (const [name, value] of Object.entries({ asker: request.askerId, nonce: request.nonce, secret: holder.secret, "donor key": donorKey(holder.secret) })) {
      assert.ok(!transcript.includes(hex(value)), circuit + ": " + name + " must not be public");
    }
    return transcript;
  };
  const scope = [holder.purpose, holder.criteriaClass].map((value) => hex(littleEndian(value)));
  for (const [circuit, kind] of [["presentCriteria", "criteria"], ["presentAudit", "audit"]]) {
    const transcript = await transcriptOf(circuit, ask(kind, 0xb2, holder.purpose, holder.criteriaClass, bytes(0xa1)));
    for (const value of scope) assert.ok(!transcript.includes(value), circuit + ": scope must not be public");
  }
  // A licence publishes its scope by design. This also shows the search above can find one.
  const request = { ...askLicence(0xb2, 500n, holder.purpose, holder.criteriaClass), askerId: bytes(0xa1) };
  const transcript = await transcriptOf("licence", request, request.payment);
  for (const value of scope) assert.ok(transcript.includes(value), "licence: scope is public");
});

test("an asker makes a new random request each time and is named by its web origin", async () => {
  const scope = { purpose: 1, criteriaClass: 1 };
  const first = await createRequest("https://research.example/ask?step=2", "criteria", scope);
  const second = await createRequest("https://research.example", "criteria", scope);
  assert.deepEqual(first.askerId, second.askerId);
  assert.notDeepEqual(first.askerId, await askerIdFor("https://research.example.test"));
  assert.notDeepEqual(first.nonce, second.nonce);
  await assert.rejects(createRequest("https://research.example", "licence", scope), /payment must be positive/);
  await assert.rejects(createRequest("https://research.example", "records", scope), /Ask for criteria/);
  await assert.rejects(askerIdFor("file:///tmp/page.html"), /identified by its web address/);

  const sim = await granted();
  await sim.presentCriteria(alice, first, FAR_FUTURE);
  assert.equal(isAnswered(sim.ledger(), first), true);
  assert.equal(isAnswered(sim.ledger(), second), false);
});

test("a donor can withdraw their own consent without the issuer, and only their own", async () => {
  const sim = await granted();
  await sim.licence(alice, askLicence(80), FAR_FUTURE);
  const open = ask("criteria", 81);

  // Knowing the public commitment is not enough: the secret and the exact scope are needed.
  for (const stranger of [
    { ...alice, secret: bytes(9) },
    { ...alice, secret: issuerSecret },
    { ...alice, purpose: 2n },
    { ...alice, criteriaClass: 2n },
  ]) {
    await assert.rejects(sim.withdraw(stranger), /No consent was granted for this donor and scope/);
  }
  assert.equal(sim.ledger().consents.lookup(aliceCommitment).active, true);

  const oldPath = sim.ledger().activeConsents.findPathForLeaf(consentLeaf(aliceCommitment, FAR_FUTURE));
  await sim.withdraw(alice);
  assert.deepEqual(sim.ledger().consents.lookup(aliceCommitment), { slot: 0n, active: false, expiresAtEpoch: FAR_FUTURE });
  await assert.rejects(sim.presentCriteria({ ...alice, path: oldPath }, open, FAR_FUTURE), /not in the current active tree/);
  await assert.rejects(sim.licence({ ...alice, path: oldPath }, askLicence(82), FAR_FUTURE), /not in the current active tree/);
  await assert.rejects(sim.presentAudit({ ...alice, path: oldPath }, ask("audit", 83), FAR_FUTURE), /not in the current active tree/);
  assert.equal(isAnswered(sim.ledger(), open), false);

  // It is final, whoever tries: no second end, and no new grant of the same consent.
  await assert.rejects(sim.withdraw(alice), /Consent has already ended/);
  await assert.rejects(sim.revoke(issuerSecret, aliceCommitment), /Consent is already revoked/);
  await assert.rejects(sim.grant(issuerSecret, aliceCommitment, FAR_FUTURE), /already been granted/);

  // The recorded licence stays, and another donor is unaffected.
  assert.equal(sim.ledger().licences.member(requestKeyOf(askLicence(80))), true);
  await sim.presentCriteria(bob, ask("criteria", 84, 2n, 2n), FAR_FUTURE);
});

test("a donor cannot withdraw a revoked consent, but can withdraw one whose window has ended", async () => {
  const sim = await nightward();
  await sim.grant(issuerSecret, aliceCommitment, 1n);
  await sim.grant(issuerSecret, bobCommitment, FAR_FUTURE);
  await sim.revoke(issuerSecret, bobCommitment);
  await assert.rejects(sim.withdraw(bob), /Consent has already ended/);
  await sim.advanceEpoch(issuerSecret);
  await sim.advanceEpoch(issuerSecret);
  await sim.withdraw(alice);
  assert.equal(sim.ledger().consents.lookup(aliceCommitment).active, false);
});

test("withdrawing publishes the commitment but not the donor's secret or scope", async () => {
  const sim = await nightward();
  const holder = { secret: bytes(4), purpose: 0x1122334455667788n, criteriaClass: 0x2233445566778899n };
  const commitment = consentCommitment(donorKey(holder.secret), holder.purpose, holder.criteriaClass);
  await sim.grant(issuerSecret, commitment, FAR_FUTURE);
  const hex = (value) => Buffer.from(value).toString("hex");
  const littleEndian = (value) => {
    const buffer = Buffer.alloc(8);
    buffer.writeBigUInt64LE(value);
    return buffer;
  };
  const result = await sim.evaluate("withdraw", { holderSecret: holder.secret, holderPurpose: holder.purpose, holderCriteriaClass: holder.criteriaClass });
  const [call] = result.context.callProofDataTrace;
  const transcript = JSON.stringify(call.publicTranscript, (_, value) =>
    value instanceof Uint8Array ? hex(value) : typeof value === "bigint" ? String(value) : value);
  assert.ok(transcript.includes(hex(commitment)), "commitment is public");
  assert.ok(!transcript.includes(hex(holder.secret)), "secret must not be public");
  assert.ok(!transcript.includes(hex(donorKey(holder.secret))), "donor key must not be public");
  for (const value of [holder.purpose, holder.criteriaClass]) {
    assert.ok(!transcript.includes(hex(littleEndian(value))), "scope must not be public");
  }
});

test("everything the issuer holds about a donor is not enough to answer or withdraw as them", async () => {
  const sim = await nightward();
  const { secret, donorKey: key } = createDonorCredential();
  const scope = { purpose: 1n, criteriaClass: 1n };
  const commitment = consentFor(key, scope); // The issuer needs only the key and the scope.
  await sim.grant(issuerSecret, commitment, FAR_FUTURE);
  const path = sim.ledger().activeConsents.findPathForLeaf(consentLeaf(commitment, FAR_FUTURE));
  assert.ok(path);

  // The issuer also knows the leaf's real place in the tree.
  for (const guess of [key, commitment, issuerSecret]) {
    const impostor = { ...scope, secret: guess, path };
    await assert.rejects(sim.presentCriteria(impostor, ask("criteria", 90), FAR_FUTURE), /Path does not match the consent/);
    await assert.rejects(sim.licence(impostor, askLicence(91), FAR_FUTURE), /Path does not match the consent/);
    await assert.rejects(sim.presentAudit(impostor, ask("audit", 92), FAR_FUTURE), /Path does not match the consent/);
    await assert.rejects(sim.withdraw(impostor), /No consent was granted for this donor and scope/);
  }
  assert.equal(isAnswered(sim.ledger(), ask("criteria", 90)), false);

  // The donor's own secret works for the same requests.
  await sim.presentCriteria({ ...scope, secret }, ask("criteria", 90), FAR_FUTURE);
  await sim.withdraw({ ...scope, secret });
  assert.equal(grantedConsent(sim.ledger(), key, scope).active, false);
});

test("a donor can check that the issuer recorded their key and the agreed scope", async () => {
  const sim = await nightward();
  const mine = createDonorCredential();
  const other = createDonorCredential();
  assert.notDeepEqual(mine.secret, other.secret);
  assert.notDeepEqual(mine.donorKey, mine.secret);
  const agreed = { purpose: 1, criteriaClass: 1 };
  assert.equal(grantedConsent(sim.ledger(), mine.donorKey, agreed), null);
  // A wider scope, or someone else's key, is not the consent the donor agreed to.
  await sim.grant(issuerSecret, consentFor(mine.donorKey, { purpose: 2, criteriaClass: 1 }), FAR_FUTURE);
  await sim.grant(issuerSecret, consentFor(other.donorKey, agreed), FAR_FUTURE);
  assert.equal(grantedConsent(sim.ledger(), mine.donorKey, agreed), null);
  await sim.grant(issuerSecret, consentFor(mine.donorKey, agreed), 5n);
  assert.deepEqual(grantedConsent(sim.ledger(), mine.donorKey, agreed), { slot: 2n, active: true, expiresAtEpoch: 5n });
});
