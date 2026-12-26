import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createCircuitContext,
  createConstructorContext,
  sampleContractAddress,
} from "@midnight-ntwrk/compact-runtime";
import { Contract, ledger, pureCircuits } from "../managed/nightpass/contract/index.js";
import { createRequest, isAnswered, verifierIdFor } from "../src/verifier-request.mjs";

// Deterministic fixture bytes only. Real secrets and challenges need secure randomness.
const bytes = (tag) => new Uint8Array(32).fill(tag);
const coinPublicKey = "00".repeat(32);
const issuerSecret = bytes(1);
const issuerDigest = pureCircuits.issuerKey(issuerSecret);
const issuer = { issuerSecret };
const alice = { holderSecret: bytes(2) };
const bob = { holderSecret: bytes(3) };
const aliceCommitment = pureCircuits.credentialCommitment(alice.holderSecret);
const bobCommitment = pureCircuits.credentialCommitment(bob.holderSecret);
const FAR_FUTURE = 100n;
const site = "https://members.example";
const siteId = await verifierIdFor(site);

const contract = new Contract({
  issuerSecret: ({ privateState }) => [privateState, privateState.issuerSecret],
  holderSecret: ({ privateState }) => [privateState, privateState.holderSecret],
  holderPath: ({ privateState, ledger: publicState }, leaf) => {
    const path = privateState.path ?? publicState.activeCredentials.findPathForLeaf(leaf);
    assert.ok(path, "No active credential path available");
    return [privateState, path];
  },
});

function deploy(digest = issuerDigest) {
  return contract.initialState(createConstructorContext({}, coinPublicKey), digest);
}

async function passport() {
  const address = sampleContractAddress();
  let state = (await deploy()).currentContractState.data;

  function evaluate(circuit, value, privateState) {
    const context = createCircuitContext({
      circuitId: circuit,
      contractAddress: address,
      coinPublicKeyOrZswapState: coinPublicKey,
      contractState: state,
      privateState,
    });
    const args = value === undefined ? [] : Array.isArray(value) ? value : [value];
    return contract.impureCircuits[circuit](context, ...args);
  }

  return {
    ledger: () => ledger(state),
    evaluate,
    async call(circuit, value, privateState) {
      const result = await evaluate(circuit, value, privateState);
      state = result.context.callContext.currentQueryContext.state;
      return result;
    },
  };
}

test("deployment pins a nonzero issuer digest with a separate hash domain", async () => {
  await assert.rejects(deploy(bytes(0)), /Issuer digest must be nonzero/);
  const sim = await passport();
  assert.deepEqual(sim.ledger().issuerDigest, issuerDigest);
  assert.notDeepEqual(pureCircuits.credentialCommitment(issuerSecret), issuerDigest);
  assert.equal(sim.ledger().issuedCount, 0n);
  assert.equal(sim.ledger().epoch, 0n);
});

test("only the issuer can issue, revoke or advance the epoch", async () => {
  const sim = await passport();
  await assert.rejects(
    sim.call("issue", [aliceCommitment, FAR_FUTURE], { issuerSecret: issuerDigest }),
    /Issuer authorization required/,
  );
  await assert.rejects(
    sim.call("advanceEpoch", undefined, { issuerSecret: alice.holderSecret }),
    /Issuer authorization required/,
  );
  assert.equal(sim.ledger().issuedCount, 0n);
  assert.equal(sim.ledger().epoch, 0n);

  await sim.call("issue", [aliceCommitment, FAR_FUTURE], issuer);
  await assert.rejects(
    sim.call("revoke", aliceCommitment, { issuerSecret: alice.holderSecret }),
    /Issuer authorization required/,
  );
  assert.deepEqual(sim.ledger().credentials.lookup(aliceCommitment), {
    slot: 0n,
    active: true,
    expiresAtEpoch: FAR_FUTURE,
  });
  await sim.call("advanceEpoch", undefined, issuer);
  assert.equal(sim.ledger().epoch, 1n);
});

test("issuance rejects zero, duplicates and already-expired credentials", async () => {
  const sim = await passport();
  await assert.rejects(sim.call("issue", [bytes(0), FAR_FUTURE], issuer), /Credential commitment must be nonzero/);
  await assert.rejects(sim.call("revoke", bobCommitment, issuer), /Credential commitment was never issued/);
  await assert.rejects(sim.call("issue", [aliceCommitment, 0n], issuer), /Credential expiry must be in the future/);
  await sim.call("issue", [aliceCommitment, FAR_FUTURE], issuer);
  await assert.rejects(sim.call("issue", [aliceCommitment, FAR_FUTURE], issuer), /already been issued/);
  await sim.call("issue", [bobCommitment, 5n], issuer);
  assert.equal(sim.ledger().issuedCount, 2n);
  assert.deepEqual(sim.ledger().credentials.lookup(bobCommitment), {
    slot: 1n,
    active: true,
    expiresAtEpoch: 5n,
  });
});

test("an active holder can answer fresh challenges and each challenge can be accepted once", async () => {
  const sim = await passport();
  await sim.call("issue", [aliceCommitment, FAR_FUTURE], issuer);
  await sim.call("issue", [bobCommitment, FAR_FUTURE], issuer);
  await assert.rejects(sim.call("present", [bytes(0), FAR_FUTURE, siteId], alice), /Verifier challenge must be nonzero/);
  const first = bytes(10);
  const second = bytes(11);
  await sim.call("present", [first, FAR_FUTURE, siteId], alice);
  await sim.call("present", [second, FAR_FUTURE, siteId], alice);
  await assert.rejects(sim.call("present", [first, FAR_FUTURE, siteId], bob), /Verifier challenge has already been used/);
  assert.equal(sim.ledger().acceptedChallenges.size(), 2n);
});

test("expiry is enforced: presentation fails once the epoch passes the credential's expiry", async () => {
  const sim = await passport();
  await sim.call("issue", [aliceCommitment, 2n], issuer);
  const challenge = bytes(10);
  await sim.call("present", [challenge, 2n, siteId], alice);
  await sim.call("advanceEpoch", undefined, issuer);
  await sim.call("advanceEpoch", undefined, issuer);
  assert.equal(sim.ledger().epoch, 2n);
  // Still valid at the expiry epoch itself.
  await sim.call("present", [bytes(11), 2n, siteId], alice);
  await sim.call("advanceEpoch", undefined, issuer);
  assert.equal(sim.ledger().epoch, 3n);
  await assert.rejects(sim.call("present", [bytes(12), 2n, siteId], alice), /Credential has expired/);
  assert.equal(isAnswered(sim.ledger(), { verifierId: siteId, challenge: bytes(12) }), false);
});

test("a holder cannot extend their own expiry: a later date does not match the issued leaf", async () => {
  const sim = await passport();
  await sim.call("issue", [aliceCommitment, 2n], issuer);
  const leaf = pureCircuits.credentialLeaf(aliceCommitment, 2n);
  const path = sim.ledger().activeCredentials.findPathForLeaf(leaf);
  assert.ok(path);
  await assert.rejects(
    sim.call("present", [bytes(10), 99n, siteId], { ...alice, path }),
    /Path does not match the credential/,
  );
  assert.equal(sim.ledger().acceptedChallenges.isEmpty(), true);
});

test("revocation invalidates the credential and double revocation is rejected", async () => {
  const sim = await passport();
  await sim.call("issue", [aliceCommitment, FAR_FUTURE], issuer);
  await sim.call("issue", [bobCommitment, FAR_FUTURE], issuer);
  await sim.call("present", [bytes(10), FAR_FUTURE, siteId], alice);
  await sim.call("revoke", aliceCommitment, issuer);
  assert.deepEqual(sim.ledger().credentials.lookup(aliceCommitment), {
    slot: 0n,
    active: false,
    expiresAtEpoch: FAR_FUTURE,
  });
  const leaf = pureCircuits.credentialLeaf(aliceCommitment, FAR_FUTURE);
  assert.equal(sim.ledger().activeCredentials.findPathForLeaf(leaf), undefined);
  await assert.rejects(sim.call("revoke", aliceCommitment, issuer), /already revoked/);
  await assert.rejects(
    sim.call("present", [bytes(11), FAR_FUTURE, siteId], alice),
    /No active credential path available|Credential is not in the current active tree/,
  );
  // Bob is unaffected.
  await sim.call("present", [bytes(11), FAR_FUTURE, siteId], bob);
  assert.equal(isAnswered(sim.ledger(), { verifierId: siteId, challenge: bytes(11) }), true);
});

test("a copycat site cannot pass off a holder's answer as its own login elsewhere", async () => {
  const sim = await passport();
  await sim.call("issue", [aliceCommitment, FAR_FUTURE], issuer);
  const request = await createRequest(`${site}/login?next=1`);
  assert.deepEqual(request.verifierId, siteId, "a site is its origin, whatever the page");

  // The copycat asked members.example for a login and shows Alice its challenge.
  // Her app answers for the address she is really on.
  const copycatId = await verifierIdFor("https://members-login.example");
  assert.notDeepEqual(copycatId, siteId);
  await sim.call("present", [request.challenge, FAR_FUTURE, copycatId], alice);
  assert.equal(isAnswered(sim.ledger(), request), false);
  assert.equal(isAnswered(sim.ledger(), { ...request, verifierId: copycatId }), true);

  // The real request was not used up.
  await sim.call("present", [request.challenge, FAR_FUTURE, request.verifierId], alice);
  assert.equal(isAnswered(sim.ledger(), request), true);
});

test("a presentation publishes neither the site nor its challenge", async () => {
  const sim = await passport();
  await sim.call("issue", [aliceCommitment, FAR_FUTURE], issuer);
  const request = await createRequest(site);
  const { context } = await sim.call("present", [request.challenge, FAR_FUTURE, request.verifierId], alice);
  const call = context.callProofDataTrace.at(-1);
  const hex = (value) => Buffer.from(value).toString("hex");
  const published = JSON.stringify(call.publicTranscript, (_, value) =>
    value instanceof Uint8Array ? hex(value) : typeof value === "bigint" ? value.toString() : value);
  assert.ok(published.includes(hex(pureCircuits.requestKey(request.verifierId, request.challenge))), "the scan can see published bytes");
  assert.ok(!published.includes(hex(request.challenge)));
  assert.ok(!published.includes(hex(request.verifierId)));
  assert.ok(!published.includes(hex(aliceCommitment)));
});

test("a request needs a web address", async () => {
  await assert.rejects(createRequest("file:///tmp/page.html"), /identified by its web address/);
});
