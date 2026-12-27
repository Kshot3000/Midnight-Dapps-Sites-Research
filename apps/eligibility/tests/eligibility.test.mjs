import assert from "node:assert/strict";
import { test } from "node:test";
import { credentialCommitment, credentialLeaf, holderKey, issuerKey, openSimulator, requestKey } from "../src/simulator.mjs";
import { createRequest, isAnswered, requestKeyOf, siteIdFor } from "../src/site-request.mjs";
import { createHolderCredential, credentialFor, issuedCredential } from "../src/holder-credential.mjs";

// Deterministic fixture bytes only. Real secrets and nonces need secure randomness.
const bytes = (tag) => new Uint8Array(32).fill(tag);
const issuerSecret = bytes(1);
const issuerDigest = issuerKey(issuerSecret);
const alice = { secret: bytes(2), attribute: 30n }; // e.g. attested age 30
const bob = { secret: bytes(3), attribute: 19n }; // e.g. attested age 19
const aliceCommitment = credentialCommitment(holderKey(alice.secret), alice.attribute);
const bobCommitment = credentialCommitment(holderKey(bob.secret), bob.attribute);
const FAR_FUTURE = 100n;
const OVER_21 = 21n;
const shop = bytes(50);
const ask = (tag, threshold = OVER_21, siteId = shop) => ({ siteId, threshold, nonce: bytes(tag) });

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
  assert.notDeepEqual(credentialCommitment(holderKey(alice.secret), 31n), aliceCommitment);
  assert.notDeepEqual(credentialCommitment(holderKey(bob.secret), alice.attribute), aliceCommitment);
  assert.notDeepEqual(credentialCommitment(holderKey(issuerSecret), alice.attribute), issuerDigest);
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

test("a holder who meets the threshold answers a request, once per request", async () => {
  const sim = await issued();
  await assert.rejects(sim.presentEligibility(alice, ask(0), FAR_FUTURE), /Request nonce must be nonzero/);
  await assert.rejects(sim.presentEligibility(alice, ask(10, 0n), FAR_FUTURE), /Threshold must be positive/);
  await assert.rejects(sim.presentEligibility(alice, ask(10, OVER_21, bytes(0)), FAR_FUTURE), /Site identity must be nonzero/);
  await sim.presentEligibility(alice, ask(10), FAR_FUTURE);
  assert.equal(sim.ledger().acceptedCount, 1n);
  assert.equal(isAnswered(sim.ledger(), ask(10)), true);
  await sim.presentEligibility(alice, ask(11), FAR_FUTURE);
  await assert.rejects(sim.presentEligibility(alice, ask(10), FAR_FUTURE), /already been answered/);
  assert.equal(sim.ledger().acceptedCount, 2n);
});

test("a holder below the threshold is rejected and the request is not consumed", async () => {
  const sim = await issued();
  await assert.rejects(sim.presentEligibility(bob, ask(10), FAR_FUTURE), /does not meet the threshold/);
  assert.equal(isAnswered(sim.ledger(), ask(10)), false);
  assert.equal(sim.ledger().acceptedCount, 0n);
  // The same request can still be answered by a holder who meets it.
  await sim.presentEligibility(alice, ask(10), FAR_FUTURE);
  assert.equal(sim.ledger().acceptedCount, 1n);
  // Bob does meet a threshold his attested attribute satisfies.
  await sim.presentEligibility(bob, ask(11, 18n), FAR_FUTURE);
  assert.equal(sim.ledger().acceptedCount, 2n);
});

test("the attested attribute is bound: a holder cannot present a different attribute", async () => {
  const sim = await issued();
  // Bob was attested 19. Claiming 30 in the witness computes a commitment
  // the issuer never issued, so no leaf matches.
  await assert.rejects(
    sim.presentEligibility({ ...bob, attribute: 30n }, ask(10), FAR_FUTURE),
    /No active credential path available|Credential is not in the current active tree/,
  );
  // Alice lowering her own attribute also breaks the binding.
  await assert.rejects(
    sim.presentEligibility({ ...alice, attribute: 29n }, ask(10), FAR_FUTURE),
    /No active credential path available|Credential is not in the current active tree/,
  );
  assert.equal(sim.ledger().acceptedCount, 0n);
});

test("the attribute value never lands in the public ledger fields", async () => {
  const sim = await issued();
  await sim.presentEligibility(alice, ask(10), FAR_FUTURE);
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
  await sim.presentEligibility(alice, ask(10), 2n);
  await sim.advanceEpoch(issuerSecret);
  await sim.advanceEpoch(issuerSecret);
  // Still valid at the expiry epoch itself.
  await sim.presentEligibility(alice, ask(11), 2n);
  await sim.advanceEpoch(issuerSecret);
  await assert.rejects(sim.presentEligibility(alice, ask(12), 2n), /Credential has expired/);

  const sim2 = await widget();
  await sim2.issue(issuerSecret, aliceCommitment, 2n);
  const livePath = sim2.ledger().activeCredentials.findPathForLeaf(credentialLeaf(aliceCommitment, 2n));
  assert.ok(livePath);
  await assert.rejects(
    sim2.presentEligibility({ ...alice, path: livePath }, ask(10), 99n),
    /Path does not match the credential/,
  );
});

test("revocation invalidates the credential and double revocation is rejected", async () => {
  const sim = await issued();
  await sim.presentEligibility(alice, ask(10), FAR_FUTURE);
  await sim.revoke(issuerSecret, aliceCommitment);
  assert.deepEqual(sim.ledger().credentials.lookup(aliceCommitment), {
    slot: 0n,
    active: false,
    expiresAtEpoch: FAR_FUTURE,
  });
  await assert.rejects(sim.revoke(issuerSecret, aliceCommitment), /already revoked/);
  await assert.rejects(
    sim.presentEligibility(alice, ask(11), FAR_FUTURE),
    /No active credential path available|Credential is not in the current active tree/,
  );
  // Bob is unaffected.
  await sim.presentEligibility(bob, ask(11, 18n), FAR_FUTURE);
  assert.equal(sim.ledger().acceptedCount, 2n);
});

test("answering a lower threshold does not answer, or use up, the site's request", async () => {
  const sim = await issued();
  const request = ask(10);
  // Bob, attested 19, reuses the site's nonce but swaps in thresholds he meets.
  await sim.presentEligibility(bob, { ...request, threshold: 19n }, FAR_FUTURE);
  await sim.presentEligibility(bob, { ...request, threshold: 1n }, FAR_FUTURE);
  assert.equal(sim.ledger().acceptedCount, 2n);
  assert.equal(isAnswered(sim.ledger(), request), false);
  // The request is still open for a holder who does meet it.
  await sim.presentEligibility(alice, request, FAR_FUTURE);
  assert.equal(isAnswered(sim.ledger(), request), true);
});

test("an answer given to one site does not count for another", async () => {
  const sim = await issued();
  const request = ask(10);
  await sim.presentEligibility(alice, { ...request, siteId: bytes(51) }, FAR_FUTURE);
  assert.equal(isAnswered(sim.ledger(), request), false);
});

test("the request key depends on the site, the threshold and the nonce", () => {
  const key = requestKeyOf(ask(10));
  assert.deepEqual(key, requestKey(shop, OVER_21, bytes(10)));
  for (const other of [ask(11), ask(10, 20n), ask(10, 22n), ask(10, OVER_21, bytes(51))]) {
    assert.notDeepEqual(requestKeyOf(other), key);
  }
});

test("the call's public transcript carries the request key but not the site, threshold or nonce", async () => {
  const sim = await issued();
  const threshold = 0x1122334455667788n;
  const holder = { secret: bytes(4), attribute: 2n ** 63n };
  await sim.issue(issuerSecret, credentialCommitment(holderKey(holder.secret), holder.attribute), FAR_FUTURE);
  const request = { siteId: bytes(0xa1), threshold, nonce: bytes(0xb2) };
  const result = await sim.evaluate(
    "presentEligibility",
    { holderSecret: holder.secret, holderAttribute: holder.attribute },
    request.siteId, request.threshold, request.nonce, FAR_FUTURE,
  );
  const hex = (value) => Buffer.from(value).toString("hex");
  const [call] = result.context.callProofDataTrace;
  const transcript = JSON.stringify(call.publicTranscript, (_, value) =>
    value instanceof Uint8Array ? hex(value) : typeof value === "bigint" ? String(value) : value);
  const littleEndian = Buffer.alloc(8);
  littleEndian.writeBigUInt64LE(threshold);
  assert.ok(transcript.includes(hex(requestKeyOf(request))), "request key is public");
  for (const [name, value] of Object.entries({ site: request.siteId, nonce: request.nonce, threshold: littleEndian, secret: holder.secret, "holder key": holderKey(holder.secret) })) {
    assert.ok(!transcript.includes(hex(value)), name + " must not be public");
  }
});

test("a site makes a new random request each time and is named by its web origin", async () => {
  const first = await createRequest("https://shop.example/checkout?step=2", 21);
  const second = await createRequest("https://shop.example", 21);
  assert.deepEqual(first.siteId, second.siteId);
  assert.notDeepEqual(first.siteId, await siteIdFor("https://shop.example.test"));
  assert.notDeepEqual(first.nonce, second.nonce);
  await assert.rejects(createRequest("https://shop.example", 0), /Threshold must be positive/);
  await assert.rejects(siteIdFor("file:///tmp/page.html"), /identified by its web address/);

  const sim = await issued();
  await sim.presentEligibility(alice, first, FAR_FUTURE);
  assert.equal(isAnswered(sim.ledger(), first), true);
  assert.equal(isAnswered(sim.ledger(), second), false);
});

test("everything the issuer holds about a holder is not enough to answer as them", async () => {
  const sim = await widget();
  const { secret, holderKey: key } = createHolderCredential();
  const attribute = 30n;
  const commitment = credentialFor(key, attribute); // The issuer needs only the key and the attribute.
  await sim.issue(issuerSecret, commitment, FAR_FUTURE);
  const path = sim.ledger().activeCredentials.findPathForLeaf(credentialLeaf(commitment, FAR_FUTURE));
  assert.ok(path);
  // The issuer also knows the leaf's real place in the tree.
  for (const guess of [key, commitment, issuerSecret]) {
    await assert.rejects(
      sim.presentEligibility({ secret: guess, attribute, path }, ask(10), FAR_FUTURE),
      /Path does not match the credential/,
    );
  }
  assert.equal(isAnswered(sim.ledger(), ask(10)), false);
  // The holder's own secret works for the same request.
  await sim.presentEligibility({ secret, attribute }, ask(10), FAR_FUTURE);
  assert.equal(isAnswered(sim.ledger(), ask(10)), true);
});

test("a holder can check that the issuer recorded their key and attribute", async () => {
  const sim = await widget();
  const mine = createHolderCredential();
  const other = createHolderCredential();
  assert.notDeepEqual(mine.secret, other.secret);
  assert.notDeepEqual(mine.holderKey, mine.secret);
  assert.equal(issuedCredential(sim.ledger(), mine.holderKey, 30), null);
  // Another attribute, or someone else's key, is not this holder's credential.
  await sim.issue(issuerSecret, credentialFor(mine.holderKey, 29), FAR_FUTURE);
  await sim.issue(issuerSecret, credentialFor(other.holderKey, 30), FAR_FUTURE);
  assert.equal(issuedCredential(sim.ledger(), mine.holderKey, 30), null);
  await sim.issue(issuerSecret, credentialFor(mine.holderKey, 30), 5n);
  assert.deepEqual(issuedCredential(sim.ledger(), mine.holderKey, 30), { slot: 2n, active: true, expiresAtEpoch: 5n });
});
