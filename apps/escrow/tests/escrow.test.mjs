import assert from "node:assert/strict";
import { test } from "node:test";
import { PHASE, amountCommitment, arbiterKey, clientKey, freelancerKey, openSimulator } from "../src/simulator.mjs";

const bytes = (fill) => new Uint8Array(32).fill(fill);
const escrowId = bytes(1);
const clientSecret = bytes(11);
const freelancerSecret = bytes(22);
const arbiterSecret = bytes(33);
const strangerSecret = bytes(44);
const amount = { amount: 500n, nonce: bytes(55) };
const workDigest = bytes(66);
const deliveryEnd = 100;
const reviewEnd = 200;
const resolveEnd = 300;
const options = {
  escrowId,
  clientDigest: clientKey(clientSecret),
  freelancerDigest: freelancerKey(freelancerSecret),
  arbiterDigest: arbiterKey(arbiterSecret),
  amountDigest: amountCommitment(escrowId, amount.amount, amount.nonce),
  deliveryDeadline: BigInt(deliveryEnd),
  reviewDeadline: BigInt(reviewEnd),
  resolveDeadline: BigInt(resolveEnd),
};

async function funded() {
  const sim = await openSimulator(options);
  await sim.fund(clientSecret, amount);
  return sim;
}

async function delivered() {
  const sim = await funded();
  await sim.claimDelivery(freelancerSecret, workDigest);
  return sim;
}

test("deployment seals the role digests, the amount commitment and ordered deadlines", async () => {
  await assert.rejects(openSimulator({ ...options, reviewDeadline: 100n }), /ordered/);
  await assert.rejects(openSimulator({ ...options, resolveDeadline: 200n }), /ordered/);
  await assert.rejects(openSimulator({ ...options, clientDigest: bytes(0) }), /Client digest must be nonzero/);
  await assert.rejects(openSimulator({ ...options, freelancerDigest: options.clientDigest }), /different roles/);
  await assert.rejects(openSimulator({ ...options, amountDigest: bytes(0) }), /Amount commitment must be nonzero/);
  const sim = await openSimulator(options);
  const state = sim.ledger();
  assert.equal(state.phase, PHASE.OPEN);
  assert.deepEqual(state.clientDigest, options.clientDigest);
  assert.notDeepEqual(state.clientDigest, clientSecret);
  assert.notDeepEqual(state.freelancerDigest, freelancerSecret);
  // Role keys are domain-separated: the same secret is not interchangeable across roles.
  assert.notDeepEqual(clientKey(clientSecret), freelancerKey(clientSecret));
  assert.notDeepEqual(amountCommitment(bytes(9), amount.amount, amount.nonce), options.amountDigest);
});

test("only the client can fund, and only with the committed amount opening", async () => {
  const sim = await openSimulator(options);
  await assert.rejects(sim.fund(freelancerSecret, amount), /Client authorization/);
  await assert.rejects(sim.fund(strangerSecret, amount), /Client authorization/);
  await assert.rejects(sim.fund(clientSecret, { ...amount, amount: 499n }), /does not match the committed amount/);
  await assert.rejects(sim.fund(clientSecret, { ...amount, nonce: bytes(56) }), /does not match the committed amount/);
  await assert.rejects(sim.fund(clientSecret, { amount: 0n, nonce: bytes(57) }), /must be positive/);
  assert.equal(sim.ledger().phase, PHASE.OPEN);
  await sim.fund(clientSecret, amount);
  assert.equal(sim.ledger().phase, PHASE.FUNDED);
  await assert.rejects(sim.fund(clientSecret, amount), /not open/);
});

test("the locked amount and its nonce never land in the public ledger fields", async () => {
  const sim = await delivered();
  const state = sim.ledger();
  assert.deepEqual(state.amountDigest, options.amountDigest);
  assert.notDeepEqual(state.amountDigest, amount.nonce);
  assert.deepEqual(state.workDigest, workDigest);
  assert.equal("amount" in state, false);
});

test("only the freelancer can claim delivery, and only before the delivery deadline", async () => {
  const sim = await funded();
  await assert.rejects(sim.claimDelivery(clientSecret, workDigest), /Freelancer authorization/);
  await assert.rejects(sim.claimDelivery(freelancerSecret, bytes(0)), /Work commitment must be nonzero/);
  sim.advanceTo(deliveryEnd);
  await assert.rejects(sim.claimDelivery(freelancerSecret, workDigest), /Delivery deadline has passed/);
  assert.equal(sim.ledger().phase, PHASE.FUNDED);

  const inTime = await funded();
  inTime.advanceTo(deliveryEnd - 1);
  await inTime.claimDelivery(freelancerSecret, workDigest);
  assert.equal(inTime.ledger().phase, PHASE.DELIVERED);
  await assert.rejects(inTime.claimDelivery(freelancerSecret, workDigest), /not funded/);
});

test("client acceptance releases, and a released escrow can never refund", async () => {
  const sim = await delivered();
  await assert.rejects(sim.acceptRelease(freelancerSecret), /Client authorization/);
  await sim.acceptRelease(clientSecret);
  assert.equal(sim.ledger().phase, PHASE.RELEASED);
  await assert.rejects(sim.refundIfExpired(), /not funded/);
  await assert.rejects(sim.clientDispute(clientSecret), /can be disputed/);
  await assert.rejects(sim.acceptRelease(clientSecret), /no delivery to accept/);
});

test("an undelivered escrow refunds after the delivery deadline and can never release", async () => {
  const sim = await funded();
  await assert.rejects(sim.refundIfExpired(), /has not passed/);
  sim.advanceTo(deliveryEnd);
  await sim.refundIfExpired();
  assert.equal(sim.ledger().phase, PHASE.REFUNDED);
  await assert.rejects(sim.claimDelivery(freelancerSecret, workDigest), /not funded/);
  await assert.rejects(sim.acceptRelease(clientSecret), /no delivery to accept/);
});

test("a silent client past the review deadline releases the delivery", async () => {
  const sim = await delivered();
  await assert.rejects(sim.releaseAfterReview(), /has not ended/);
  sim.advanceTo(reviewEnd);
  await sim.releaseAfterReview();
  assert.equal(sim.ledger().phase, PHASE.RELEASED);
});

test("disputes need a funded or delivered escrow, and only the arbiter resolves them", async () => {
  const sim = await delivered();
  await assert.rejects(sim.resolveDispute(arbiterSecret, true), /not disputed/);
  await assert.rejects(sim.clientDispute(strangerSecret), /Client authorization/);
  await sim.clientDispute(clientSecret);
  assert.equal(sim.ledger().phase, PHASE.DISPUTED);
  assert.equal(sim.ledger().disputedFrom, PHASE.DELIVERED);
  await assert.rejects(sim.resolveDispute(clientSecret, true), /Arbiter authorization/);
  await assert.rejects(sim.resolveDispute(strangerSecret, false), /Arbiter authorization/);
  await sim.resolveDispute(arbiterSecret, false);
  assert.equal(sim.ledger().phase, PHASE.REFUNDED);
  await assert.rejects(sim.resolveDispute(arbiterSecret, true), /not disputed/);
});

test("a freelancer dispute resolved for release ends released", async () => {
  const sim = await funded();
  await sim.freelancerDispute(freelancerSecret);
  assert.equal(sim.ledger().disputedFrom, PHASE.FUNDED);
  await sim.resolveDispute(arbiterSecret, true);
  assert.equal(sim.ledger().phase, PHASE.RELEASED);
});

test("nobody can dispute an escrow without an arbiter, so it still refunds or releases", async () => {
  const noArbiter = { ...options, arbiterDigest: bytes(0) };
  const undelivered = await openSimulator(noArbiter);
  await undelivered.fund(clientSecret, amount);
  await assert.rejects(undelivered.clientDispute(clientSecret), /no arbiter/);
  await assert.rejects(undelivered.freelancerDispute(freelancerSecret), /no arbiter/);
  undelivered.advanceTo(deliveryEnd);
  await undelivered.refundIfExpired();
  assert.equal(undelivered.ledger().phase, PHASE.REFUNDED);

  const claimed = await openSimulator(noArbiter);
  await claimed.fund(clientSecret, amount);
  await claimed.claimDelivery(freelancerSecret, workDigest);
  await assert.rejects(claimed.clientDispute(clientSecret), /no arbiter/);
  claimed.advanceTo(reviewEnd);
  await claimed.releaseAfterReview();
  assert.equal(claimed.ledger().phase, PHASE.RELEASED);
});

test("a freelancer who delivered nothing cannot block the refund once the delivery deadline passes", async () => {
  const sim = await funded();
  sim.advanceTo(deliveryEnd);
  await assert.rejects(sim.freelancerDispute(freelancerSecret), /delivery deadline has passed/);
  await assert.rejects(sim.clientDispute(clientSecret), /delivery deadline has passed/);
  await sim.refundIfExpired();
  assert.equal(sim.ledger().phase, PHASE.REFUNDED);
});

test("a client cannot block the release once the review deadline passes", async () => {
  const lastMoment = await delivered();
  lastMoment.advanceTo(reviewEnd - 1);
  await lastMoment.clientDispute(clientSecret);
  assert.equal(lastMoment.ledger().phase, PHASE.DISPUTED);

  const sim = await delivered();
  sim.advanceTo(reviewEnd);
  await assert.rejects(sim.clientDispute(clientSecret), /review deadline has passed/);
  await assert.rejects(sim.freelancerDispute(freelancerSecret), /review deadline has passed/);
  await sim.releaseAfterReview();
  assert.equal(sim.ledger().phase, PHASE.RELEASED);
});

test("a dispute the arbiter never decides settles as if nobody had disputed", async () => {
  const claimed = await delivered();
  await assert.rejects(claimed.settleUndecidedDispute(), /not disputed/);
  await claimed.clientDispute(clientSecret);
  claimed.advanceTo(resolveEnd - 1);
  await assert.rejects(claimed.settleUndecidedDispute(), /still has time/);
  claimed.advanceTo(resolveEnd);
  await assert.rejects(claimed.resolveDispute(arbiterSecret, false), /time to decide has passed/);
  await claimed.settleUndecidedDispute();
  assert.equal(claimed.ledger().phase, PHASE.RELEASED);
  await assert.rejects(claimed.settleUndecidedDispute(), /not disputed/);

  const undelivered = await funded();
  await undelivered.freelancerDispute(freelancerSecret);
  undelivered.advanceTo(resolveEnd);
  await undelivered.settleUndecidedDispute();
  assert.equal(undelivered.ledger().phase, PHASE.REFUNDED);
});

test("the arbiter can decide up to the last moment", async () => {
  const sim = await delivered();
  await sim.clientDispute(clientSecret);
  sim.advanceTo(resolveEnd - 1);
  await sim.resolveDispute(arbiterSecret, false);
  assert.equal(sim.ledger().phase, PHASE.REFUNDED);
});

test("a client who disputes early cannot lock the freelancer out of claiming delivery", async () => {
  const sim = await funded();
  await sim.clientDispute(clientSecret);
  await assert.rejects(sim.claimDelivery(clientSecret, workDigest), /Freelancer authorization/);
  await sim.claimDelivery(freelancerSecret, workDigest);
  assert.equal(sim.ledger().phase, PHASE.DISPUTED);
  assert.equal(sim.ledger().disputedFrom, PHASE.DELIVERED);
  assert.deepEqual(sim.ledger().workDigest, workDigest);
  await assert.rejects(sim.claimDelivery(freelancerSecret, bytes(67)), /not funded/);
  sim.advanceTo(resolveEnd);
  await sim.settleUndecidedDispute();
  assert.equal(sim.ledger().phase, PHASE.RELEASED);

  const late = await funded();
  await late.clientDispute(clientSecret);
  late.advanceTo(deliveryEnd);
  await assert.rejects(late.claimDelivery(freelancerSecret, workDigest), /Delivery deadline has passed/);
});

test("either side can end a dispute, but only in the other side's favour", async () => {
  for (const start of [funded, delivered]) {
    for (const time of [0, resolveEnd]) {
      const release = await start();
      await release.clientDispute(clientSecret);
      release.advanceTo(time);
      for (const secret of [freelancerSecret, arbiterSecret, strangerSecret]) {
        await assert.rejects(release.acceptRelease(secret), /Client authorization/);
      }
      assert.equal(release.ledger().phase, PHASE.DISPUTED);
      await release.acceptRelease(clientSecret);
      assert.equal(release.ledger().phase, PHASE.RELEASED);
      await assert.rejects(release.freelancerRefund(freelancerSecret), /nothing to refund/);
      await assert.rejects(release.resolveDispute(arbiterSecret, false), /not disputed/);

      const refund = await start();
      await refund.freelancerDispute(freelancerSecret);
      refund.advanceTo(time);
      for (const secret of [clientSecret, arbiterSecret, strangerSecret]) {
        await assert.rejects(refund.freelancerRefund(secret), /Freelancer authorization/);
      }
      assert.equal(refund.ledger().phase, PHASE.DISPUTED);
      await refund.freelancerRefund(freelancerSecret);
      assert.equal(refund.ledger().phase, PHASE.REFUNDED);
      await assert.rejects(refund.acceptRelease(clientSecret), /no delivery to accept/);
      await assert.rejects(refund.settleUndecidedDispute(), /not disputed/);
    }
  }
});

test("the freelancer can hand the job back without a dispute or an arbiter", async () => {
  for (const arbiterDigest of [options.arbiterDigest, bytes(0)]) {
    const sim = await openSimulator({ ...options, arbiterDigest });
    await assert.rejects(sim.freelancerRefund(freelancerSecret), /nothing to refund/);
    await sim.fund(clientSecret, amount);
    await assert.rejects(sim.acceptRelease(clientSecret), /no delivery to accept/);
    await assert.rejects(sim.freelancerRefund(clientSecret), /Freelancer authorization/);
    await sim.freelancerRefund(freelancerSecret);
    assert.equal(sim.ledger().phase, PHASE.REFUNDED);
    await assert.rejects(sim.freelancerRefund(freelancerSecret), /nothing to refund/);
  }
  const claimed = await delivered();
  await claimed.freelancerRefund(freelancerSecret);
  assert.equal(claimed.ledger().phase, PHASE.REFUNDED);
});
