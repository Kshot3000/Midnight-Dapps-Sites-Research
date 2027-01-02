import assert from "node:assert/strict";
import { test } from "node:test";
import { PHASE, amountCommitment, arbiterKey, clientKey, freelancerKey, inviteKey, openSimulator } from "../src/simulator.mjs";
import { coinNonce } from "../src/contracts.mjs";
import { offeredShare, readNote, sealNote } from "../src/job.mjs";

const hex = (value) => Buffer.from(value).toString("hex");

const bytes = (fill, length = 32) => new Uint8Array(length).fill(fill);
const escrowId = bytes(1);
const clientSecret = bytes(11);
const freelancerSecret = bytes(22);
const arbiterSecret = bytes(33);
const strangerSecret = bytes(44);
const inviteSecret = bytes(45);
const amount = { amount: 500n, nonce: bytes(55) };
const note = bytes(66, 128);
const deliveryEnd = 100;
const reviewEnd = 200;
const resolveEnd = 300;
const options = {
  escrowId,
  token: bytes(88),
  clientDigest: clientKey(clientSecret),
  inviteDigest: inviteKey(inviteSecret),
  arbiterDigest: arbiterKey(arbiterSecret),
  amountDigest: amountCommitment(escrowId, amount.amount, amount.nonce),
  deliveryDeadline: BigInt(deliveryEnd),
  reviewDeadline: BigInt(reviewEnd),
  resolveDeadline: BigInt(resolveEnd),
};

async function funded(changes) {
  const sim = await openSimulator({ ...options, ...changes });
  await sim.fund(clientSecret, amount);
  await sim.join(inviteSecret, freelancerSecret);
  return sim;
}

async function delivered() {
  const sim = await funded();
  await sim.claimDelivery(freelancerSecret, note);
  return sim;
}

test("deployment seals the role digests, the amount commitment and ordered deadlines", async () => {
  await assert.rejects(openSimulator({ ...options, reviewDeadline: 100n }), /ordered/);
  await assert.rejects(openSimulator({ ...options, resolveDeadline: 200n }), /ordered/);
  await assert.rejects(openSimulator({ ...options, clientDigest: 0n }), /Client digest must be nonzero/);
  await assert.rejects(openSimulator({ ...options, inviteDigest: 0n }), /Invitation digest must be nonzero/);
  await assert.rejects(openSimulator({ ...options, token: bytes(0) }), /token must be nonzero/);
  await assert.rejects(openSimulator({ ...options, amountDigest: 0n }), /Amount commitment must be nonzero/);
  const sim = await openSimulator(options);
  const state = sim.ledger();
  assert.equal(state.phase, PHASE.OPEN);
  assert.equal(state.clientDigest, options.clientDigest);
  assert.equal(state.freelancerDigest, 0n);
  // Role keys are domain-separated: the same secret is not interchangeable across roles.
  assert.notEqual(clientKey(clientSecret), freelancerKey(clientSecret));
  assert.notEqual(amountCommitment(bytes(9), amount.amount, amount.nonce), options.amountDigest);
});

test("only the client can fund, and only with the committed amount opening", async () => {
  const sim = await openSimulator(options);
  await assert.rejects(sim.fund(freelancerSecret, amount), /Client authorization/);
  await assert.rejects(sim.fund(strangerSecret, amount), /Client authorization/);
  await assert.rejects(sim.fund(clientSecret, { ...amount, amount: 499n }), /does not match the committed amount/);
  await assert.rejects(sim.fund(clientSecret, { ...amount, nonce: bytes(56) }), /does not match the committed amount/);
  const nothing = { amount: 0n, nonce: bytes(57) };
  const empty = await openSimulator({ ...options, amountDigest: amountCommitment(escrowId, 0n, nothing.nonce) });
  await assert.rejects(empty.fund(clientSecret, nothing), /must be positive/);
  assert.equal(sim.ledger().phase, PHASE.OPEN);
  await sim.fund(clientSecret, amount);
  assert.equal(sim.ledger().phase, PHASE.FUNDED);
  await assert.rejects(sim.fund(clientSecret, amount), /not open/);
});

test("the locked amount and its nonce never land in the public ledger fields", async () => {
  const sim = await delivered();
  const state = sim.ledger();
  assert.equal(state.amountDigest, options.amountDigest);
  assert.deepEqual(state.delivery, note);
  assert.equal("amount" in state, false);
});

test("only the freelancer can claim delivery, and only before the delivery deadline", async () => {
  const sim = await funded();
  await assert.rejects(sim.claimDelivery(clientSecret, note), /Freelancer authorization/);
  await assert.rejects(sim.claimDelivery(freelancerSecret, bytes(0, 128)), /delivery note must not be empty/);
  sim.advanceTo(deliveryEnd);
  await assert.rejects(sim.claimDelivery(freelancerSecret, note), /Delivery deadline has passed/);
  assert.equal(sim.ledger().phase, PHASE.FUNDED);

  const inTime = await funded();
  inTime.advanceTo(deliveryEnd - 1);
  await inTime.claimDelivery(freelancerSecret, note);
  assert.equal(inTime.ledger().phase, PHASE.DELIVERED);
  await assert.rejects(inTime.claimDelivery(freelancerSecret, note), /not funded/);
});

test("client acceptance releases, and a released escrow can never refund", async () => {
  const sim = await delivered();
  await assert.rejects(sim.acceptRelease(freelancerSecret), /Client authorization/);
  await sim.acceptRelease(clientSecret);
  assert.equal(sim.ledger().phase, PHASE.RELEASED);
  await assert.rejects(sim.settleOverdue(), /nothing to settle/);
  await assert.rejects(sim.clientDispute(clientSecret), /can be disputed/);
  await assert.rejects(sim.acceptRelease(clientSecret), /no delivery to accept/);
});

test("an undelivered escrow refunds after the delivery deadline and can never release", async () => {
  const sim = await funded();
  await assert.rejects(sim.settleOverdue(), /has not passed/);
  sim.advanceTo(deliveryEnd);
  await sim.settleOverdue();
  assert.equal(sim.ledger().phase, PHASE.REFUNDED);
  await assert.rejects(sim.claimDelivery(freelancerSecret, note), /not funded/);
  await assert.rejects(sim.acceptRelease(clientSecret), /no delivery to accept/);
});

test("a silent client past the review deadline releases the delivery", async () => {
  const sim = await delivered();
  await assert.rejects(sim.settleOverdue(), /has not ended/);
  sim.advanceTo(reviewEnd);
  await sim.settleOverdue();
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
  const noArbiter = { arbiterDigest: 0n };
  const undelivered = await funded(noArbiter);
  await assert.rejects(undelivered.clientDispute(clientSecret), /no arbiter/);
  await assert.rejects(undelivered.freelancerDispute(freelancerSecret), /no arbiter/);
  undelivered.advanceTo(deliveryEnd);
  await undelivered.settleOverdue();
  assert.equal(undelivered.ledger().phase, PHASE.REFUNDED);

  const claimed = await funded(noArbiter);
  await claimed.claimDelivery(freelancerSecret, note);
  await assert.rejects(claimed.clientDispute(clientSecret), /no arbiter/);
  claimed.advanceTo(reviewEnd);
  await claimed.settleOverdue();
  assert.equal(claimed.ledger().phase, PHASE.RELEASED);
});

test("a freelancer who delivered nothing cannot block the refund once the delivery deadline passes", async () => {
  const sim = await funded();
  sim.advanceTo(deliveryEnd);
  await assert.rejects(sim.freelancerDispute(freelancerSecret), /delivery deadline has passed/);
  await assert.rejects(sim.clientDispute(clientSecret), /delivery deadline has passed/);
  await sim.settleOverdue();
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
  await sim.settleOverdue();
  assert.equal(sim.ledger().phase, PHASE.RELEASED);
});

test("a dispute the arbiter never decides settles as if nobody had disputed", async () => {
  const claimed = await delivered();
  await claimed.clientDispute(clientSecret);
  claimed.advanceTo(resolveEnd - 1);
  await assert.rejects(claimed.settleOverdue(), /still has time/);
  claimed.advanceTo(resolveEnd);
  await assert.rejects(claimed.resolveDispute(arbiterSecret, false), /time to decide has passed/);
  await claimed.settleOverdue();
  assert.equal(claimed.ledger().phase, PHASE.RELEASED);
  await assert.rejects(claimed.settleOverdue(), /nothing to settle/);

  const undelivered = await funded();
  await undelivered.freelancerDispute(freelancerSecret);
  undelivered.advanceTo(resolveEnd);
  await undelivered.settleOverdue();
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
  await assert.rejects(sim.claimDelivery(clientSecret, note), /Freelancer authorization/);
  await sim.claimDelivery(freelancerSecret, note);
  assert.equal(sim.ledger().phase, PHASE.DISPUTED);
  assert.equal(sim.ledger().disputedFrom, PHASE.DELIVERED);
  assert.deepEqual(sim.ledger().delivery, note);
  await assert.rejects(sim.claimDelivery(freelancerSecret, bytes(67, 128)), /not funded/);
  sim.advanceTo(resolveEnd);
  await sim.settleOverdue();
  assert.equal(sim.ledger().phase, PHASE.RELEASED);

  const late = await funded();
  await late.clientDispute(clientSecret);
  late.advanceTo(deliveryEnd);
  await assert.rejects(late.claimDelivery(freelancerSecret, note), /Delivery deadline has passed/);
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
      await assert.rejects(refund.settleOverdue(), /nothing to settle/);
    }
  }
});

test("the freelancer can hand the job back without a dispute or an arbiter", async () => {
  for (const arbiterDigest of [options.arbiterDigest, 0n]) {
    const sim = await openSimulator({ ...options, arbiterDigest });
    await sim.join(inviteSecret, freelancerSecret);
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

const split = 300n;
const other = 200n;

async function disputed() {
  const sim = await delivered();
  await sim.clientDispute(clientSecret);
  return sim;
}

test("each side can offer a split and only the other side can accept it", async () => {
  for (const start of [funded, delivered, disputed]) {
    const fromClient = await start();
    await assert.rejects(fromClient.freelancerAcceptSplit(freelancerSecret, amount, split), /no split offer/);
    for (const secret of [freelancerSecret, arbiterSecret, strangerSecret]) {
      await assert.rejects(fromClient.clientOfferSplit(secret, amount, split), /Client authorization/);
    }
    await fromClient.clientOfferSplit(clientSecret, amount, split);
    assert.equal(fromClient.ledger().splitFrom, 1n);
    for (const secret of [clientSecret, arbiterSecret, strangerSecret]) {
      await assert.rejects(fromClient.freelancerAcceptSplit(secret, amount, split), /Freelancer authorization/);
    }
    await fromClient.freelancerAcceptSplit(freelancerSecret, amount, split);
    assert.equal(fromClient.ledger().phase, PHASE.SPLIT);

    const fromFreelancer = await start();
    for (const secret of [clientSecret, arbiterSecret, strangerSecret]) {
      await assert.rejects(fromFreelancer.freelancerOfferSplit(secret, amount, split), /Freelancer authorization/);
    }
    await fromFreelancer.freelancerOfferSplit(freelancerSecret, amount, split);
    assert.equal(fromFreelancer.ledger().splitFrom, 2n);
    for (const secret of [freelancerSecret, arbiterSecret, strangerSecret]) {
      await assert.rejects(fromFreelancer.clientAcceptSplit(secret, amount, split), /Client authorization/);
    }
    await fromFreelancer.clientAcceptSplit(clientSecret, amount, split);
    assert.equal(fromFreelancer.ledger().phase, PHASE.SPLIT);
  }
});

test("a split must be a real part of the agreed amount, and only the exact offer can be accepted", async () => {
  const sim = await disputed();
  for (const share of [500n, 501n, 2n ** 64n - 1n]) {
    await assert.rejects(sim.clientOfferSplit(clientSecret, amount, share), /leave both sides something/);
  }
  await assert.rejects(sim.clientOfferSplit(clientSecret, { ...amount, amount: 900n }, split), /committed amount/);
  assert.equal(sim.ledger().splitFrom, 0n);
  await sim.clientOfferSplit(clientSecret, amount, split);
  await assert.rejects(sim.freelancerAcceptSplit(freelancerSecret, amount, 301n), /do not match the open offer/);
  await assert.rejects(sim.freelancerAcceptSplit(freelancerSecret, { ...amount, amount: 501n }, split), /committed amount/);
  assert.equal(sim.ledger().phase, PHASE.DISPUTED);
  for (const share of [1n, 499n]) {
    await sim.clientOfferSplit(clientSecret, amount, share);
  }
});

test("an offer that was replaced, withdrawn or overtaken by events cannot be accepted", async () => {
  const replaced = await delivered();
  await replaced.clientOfferSplit(clientSecret, amount, split);
  await replaced.clientOfferSplit(clientSecret, amount, other);
  await assert.rejects(replaced.freelancerAcceptSplit(freelancerSecret, amount, split), /do not match the open offer/);
  await replaced.freelancerOfferSplit(freelancerSecret, amount, split);
  await assert.rejects(replaced.clientAcceptSplit(freelancerSecret, amount, split), /Client authorization/);
  assert.equal(replaced.ledger().phase, PHASE.DELIVERED);
  await assert.rejects(replaced.freelancerOfferSplit(strangerSecret, amount, 0n), /Freelancer authorization/);
  await replaced.freelancerOfferSplit(freelancerSecret, amount, 0n);
  await assert.rejects(replaced.clientAcceptSplit(clientSecret, amount, split), /no split offer/);
  await assert.rejects(replaced.freelancerOfferSplit(freelancerSecret, amount, 0n), /no split offer/);

  // The freelancer offers a cheap way out, then delivers after all.
  const claimed = await funded();
  await claimed.freelancerOfferSplit(freelancerSecret, amount, other);
  await claimed.claimDelivery(freelancerSecret, note);
  await assert.rejects(claimed.clientAcceptSplit(clientSecret, amount, other), /no split offer/);

  await claimed.freelancerOfferSplit(freelancerSecret, amount, other);
  await claimed.freelancerDispute(freelancerSecret);
  await assert.rejects(claimed.clientAcceptSplit(clientSecret, amount, other), /no split offer/);

  const early = await funded();
  await early.clientDispute(clientSecret);
  await early.freelancerOfferSplit(freelancerSecret, amount, other);
  await early.claimDelivery(freelancerSecret, note);
  await assert.rejects(early.clientAcceptSplit(clientSecret, amount, other), /no split offer/);
});

test("splits close exactly when the escrow could settle on its own, and the old endings still work", async () => {
  for (const [start, end, phase] of [
    [funded, deliveryEnd, PHASE.REFUNDED],
    [delivered, reviewEnd, PHASE.RELEASED],
    [disputed, resolveEnd, PHASE.RELEASED],
  ]) {
    const late = await start();
    await late.freelancerOfferSplit(freelancerSecret, amount, split);
    late.advanceTo(end);
    await assert.rejects(late.clientAcceptSplit(clientSecret, amount, split), /Too late to split/);
    await assert.rejects(late.clientOfferSplit(clientSecret, amount, split), /Too late to split/);
    await late.settleOverdue();
    assert.equal(late.ledger().phase, phase);
    await assert.rejects(late.clientAcceptSplit(clientSecret, amount, split), /nothing to split/);

    const inTime = await start();
    await inTime.freelancerOfferSplit(freelancerSecret, amount, split);
    inTime.advanceTo(end - 1);
    await inTime.clientAcceptSplit(clientSecret, amount, split);
    assert.equal(inTime.ledger().phase, PHASE.SPLIT);
  }
});

test("a split is final, needs a funded escrow, works with no arbiter and stays private", async () => {
  const sim = await openSimulator({ ...options, arbiterDigest: 0n });
  const share = 317n; // Neither part equals a public deadline.
  await assert.rejects(sim.clientOfferSplit(clientSecret, amount, share), /nothing to split/);
  await sim.fund(clientSecret, amount);
  await sim.join(inviteSecret, freelancerSecret);
  await sim.clientOfferSplit(clientSecret, amount, share);
  const { splitSeal } = sim.ledger();
  // The same offer looks different each time, so nobody can tell a repeat from a change.
  await sim.clientOfferSplit(clientSecret, amount, share);
  assert.notEqual(sim.ledger().splitSeal, splitSeal);
  assert.equal(offeredShare(amount, sim.ledger()), share);
  await sim.freelancerAcceptSplit(freelancerSecret, amount, share);
  for (const value of Object.values(sim.ledger())) {
    assert.notEqual(value, share);
    assert.notEqual(value, amount.amount - share);
    assert.notDeepEqual(value, amount.nonce);
  }
  sim.advanceTo(resolveEnd);
  await assert.rejects(sim.acceptRelease(clientSecret), /no delivery to accept/);
  await assert.rejects(sim.freelancerRefund(freelancerSecret), /nothing to refund/);
  await assert.rejects(sim.settleOverdue(), /nothing to settle/);
  await assert.rejects(sim.claimDelivery(freelancerSecret, note), /not funded/);
  await assert.rejects(sim.clientDispute(clientSecret), /Only a funded or delivered/);
});

test("only the invitation takes the job, once, and until then the client can call it off", async () => {
  const sim = await openSimulator(options);
  await assert.rejects(sim.join(strangerSecret, strangerSecret), /for another job/);
  await sim.fund(clientSecret, amount);
  await assert.rejects(sim.clientDispute(clientSecret), /Nobody has taken this job/);
  await sim.join(inviteSecret, freelancerSecret);
  assert.equal(sim.ledger().freelancerDigest, freelancerKey(freelancerSecret));
  await assert.rejects(sim.join(inviteSecret, strangerSecret), /already taken/);
  // From here on the client can't simply take the money back.
  await assert.rejects(sim.acceptRelease(clientSecret), /no delivery to accept/);

  const alone = await openSimulator(options);
  await alone.fund(clientSecret, amount);
  await alone.acceptRelease(clientSecret);
  assert.equal(alone.ledger().phase, PHASE.REFUNDED);
  await assert.rejects(alone.join(inviteSecret, freelancerSecret), /can no longer be taken/);

  const late = await openSimulator(options);
  late.advanceTo(deliveryEnd);
  await assert.rejects(late.join(inviteSecret, freelancerSecret), /deadline has passed/);
});

const clientWallet = bytes(91), freelancerWallet = bytes(92);
const value = ({ outputs }) => outputs.map(({ coinInfo, recipient }) => [coinInfo.value, recipient.is_left ? Number(`0x${recipient.left.slice(0, 2)}`) : "contract"]);

test("funding takes exactly the agreed coin", async () => {
  const sim = await openSimulator(options);
  const { inputs, outputs: [{ coinInfo, recipient }] } = await sim.fund(clientSecret, amount);
  assert.deepEqual(inputs, []);
  assert.deepEqual(coinInfo, { nonce: hex(coinNonce(amount.nonce)), type: hex(options.token), value: 500n });
  assert.deepEqual([recipient.is_left, recipient.right], [false, sim.address]);
});

test("the winner collects everything, once, and the other side nothing", async () => {
  for (const [end, winner, loser] of [
    [(sim) => sim.acceptRelease(clientSecret), "freelancer", "client"],
    [(sim) => sim.freelancerRefund(freelancerSecret), "client", "freelancer"],
  ]) {
    const sim = await delivered();
    const collect = { client: () => sim.clientCollect(clientSecret, amount, clientWallet), freelancer: () => sim.freelancerCollect(freelancerSecret, amount, freelancerWallet) };
    await assert.rejects(collect[winner](), /still locked/);
    await end(sim);
    await assert.rejects(collect[loser](), /went to the other side/);
    await assert.rejects(sim[`${winner}Collect`](strangerSecret, amount, bytes(93)), /authorization/);
    await assert.rejects(sim[`${winner}Collect`](winner === "client" ? clientSecret : freelancerSecret, { ...amount, amount: 501n }, bytes(93)), /committed amount/);
    const moved = await collect[winner]();
    assert.deepEqual(moved.inputs, [{ nonce: hex(coinNonce(amount.nonce)), type: hex(options.token), value: 500n, mt_index: 0n }]);
    assert.deepEqual(value(moved), [[500n, winner === "client" ? 91 : 92]]);
    await assert.rejects(collect[winner](), /already collected/);
    await assert.rejects(collect[loser](), /went to the other side/);
  }
});

test("after a split both collect their own share, in either order, and nothing is left", async () => {
  for (const order of [["client", "freelancer"], ["freelancer", "client"]]) {
    const sim = await delivered();
    await sim.clientOfferSplit(clientSecret, amount, split);
    await sim.freelancerAcceptSplit(freelancerSecret, amount, split);
    const shares = { client: [200n, 91], freelancer: [300n, 92] };
    const collect = { client: () => sim.clientCollect(clientSecret, amount, clientWallet), freelancer: () => sim.freelancerCollect(freelancerSecret, amount, freelancerWallet) };
    const first = await collect[order[0]](), rest = shares[order[1]][0];
    assert.deepEqual(value(first), [shares[order[0]], [rest, "contract"]]);
    await assert.rejects(collect[order[0]](), /already collected/);
    const second = await collect[order[1]]();
    // The contract's own sum for the coin that stayed behind is the one the network made.
    assert.deepEqual(second.inputs, [{ ...first.outputs[1].coinInfo, mt_index: 0n }]);
    assert.deepEqual(value(second), [shares[order[1]]]);
    await assert.rejects(collect[order[1]](), /already collected/);
  }
});

test("only the two sides can read the delivery note", async () => {
  const sealed = await sealNote(amount, "https://example.com/logo.zip – viel Spaß");
  assert.equal(sealed.length, 128);
  assert.equal(await readNote(amount, sealed), "https://example.com/logo.zip – viel Spaß");
  assert.equal(await readNote({ nonce: bytes(56) }, sealed), undefined);
  assert.notDeepEqual(await sealNote(amount, "same"), await sealNote(amount, "same"));
  await assert.rejects(sealNote(amount, "x".repeat(101)), /up to 100 letters/);
});
