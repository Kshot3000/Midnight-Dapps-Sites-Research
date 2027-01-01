import assert from "node:assert/strict";
import { random, seconds, waitUntil } from "../scenario.mjs";

const [RELEASED, REFUNDED, SPLIT] = [4n, 5n, 6n];
const WEEK = 7 * 24 * 3600;

export default {
  witnesses: {
    clientSecret: ({ privateState }) => [privateState, privateState.secret],
    freelancerSecret: ({ privateState }) => [privateState, privateState.secret],
    arbiterSecret: ({ privateState }) => [privateState, privateState.secret],
    amountOpening: ({ privateState }) => [privateState, privateState.amount],
    splitTerms: ({ privateState }) => [privateState, privateState.split],
  },

  async run({ deploy, pure, check }) {
    const amount = { amount: 500n, nonce: random() };
    const [client, freelancer, arbiter, stranger] = [1, 2, 3, 4].map(() => ({ secret: random(), amount }));
    const work = random();

    // Deadlines are seconds from now: delivery, review, and the arbiter's answer.
    const open = (what, ...deadlines) => {
      const tag = random();
      return deploy(what, [
        tag, pure.clientKey(client.secret), pure.freelancerKey(freelancer.secret), pure.arbiterKey(arbiter.secret),
        pure.amountCommitment(tag, amount.amount, amount.nonce), ...deadlines.map((after) => BigInt(seconds() + after)),
      ]);
    };
    const ends = async (job, phase, what) => { assert.equal((await job.read()).phase, phase); check(what); };

    const paid = await open("A client hired a freelancer", WEEK, 2 * WEEK, 3 * WEEK);
    await paid.refuses("Work can't be delivered before the client commits", "Escrow is not funded", freelancer, "claimDelivery", work);
    await paid.refuses("The client can't commit a different amount", "does not match the committed amount", { ...client, amount: { ...amount, amount: 400n } }, "fund");
    await paid.does("The client committed the amount, kept sealed", client, "fund");
    await paid.refuses("A stranger can't deliver", "Freelancer authorization required", stranger, "claimDelivery", work);
    await paid.does("The freelancer delivered", freelancer, "claimDelivery", work);
    await paid.refuses("The freelancer can't accept their own work", "Client authorization required", freelancer, "acceptRelease");
    await paid.does("The client accepted", client, "acceptRelease");
    await paid.refuses("It can't be refunded after that", "nothing to refund", freelancer, "freelancerRefund");
    await ends(paid, RELEASED, "The first job ended released");

    const shared = await open("A second job started", WEEK, 2 * WEEK, 3 * WEEK);
    const first = { share: 300n, nonce: random() };
    const second = { share: 350n, nonce: random() };
    await shared.does("The client committed the amount", client, "fund");
    await shared.does("The client offered to split it", { ...client, split: first }, "offerSplit", false);
    await shared.does("The client took the offer back", client, "withdrawSplit");
    await shared.does("The freelancer offered another split", { ...freelancer, split: second }, "offerSplit", true);
    await shared.refuses("The client can't accept different terms", "do not match the open offer", { ...client, split: first }, "acceptSplit");
    await shared.does("The client accepted it", { ...client, split: second }, "acceptSplit");
    await ends(shared, SPLIT, "The second job ended split, and the shares stayed sealed");

    const disputed = await open("A third job started", WEEK, 2 * WEEK, 3 * WEEK);
    await disputed.does("The client committed the amount", client, "fund");
    await disputed.does("The freelancer delivered", freelancer, "claimDelivery", work);
    await disputed.does("The client disputed the work", client, "openDispute", false);
    await disputed.refuses("A stranger can't decide it", "Arbiter authorization required", stranger, "resolveDispute", true);
    await disputed.does("The arbiter decided for the client", arbiter, "resolveDispute", false);
    await ends(disputed, REFUNDED, "The third job ended refunded");

    const dropped = await open("A fourth job started", WEEK, 2 * WEEK, 3 * WEEK);
    await dropped.does("The client committed the amount", client, "fund");
    await dropped.does("The freelancer gave it back", freelancer, "freelancerRefund");
    await ends(dropped, REFUNDED, "The fourth job ended refunded");

    // These three end because a deadline passes.
    const late = await open("A fifth job started, due in minutes", 300, 400, 500);
    await late.does("The client committed the amount", client, "fund");
    await late.refuses("The client can't take it back early", "has not passed", client, "settleOverdue");
    const lateDue = Number((await late.read()).deliveryDeadline);

    const ignored = await open("A sixth job started, reviewed in minutes", 400, 430, 1000);
    await ignored.does("The client committed the amount", client, "fund");
    await ignored.does("The freelancer delivered", freelancer, "claimDelivery", work);
    const ignoredDue = Number((await ignored.read()).reviewDeadline);

    const undecided = await open("A seventh job started, decided in minutes", 400, 500, 530);
    await undecided.does("The client committed the amount", client, "fund");
    await undecided.does("The freelancer delivered", freelancer, "claimDelivery", work);
    await undecided.does("The freelancer asked for the arbiter", freelancer, "openDispute", true);
    await undecided.refuses("It can't be settled while the arbiter has time", "still has time to decide", stranger, "settleOverdue");
    const undecidedDue = Number((await undecided.read()).resolveDeadline);

    await waitUntil(lateDue);
    await late.does("Nothing was delivered, so anyone could refund it", stranger, "settleOverdue");
    await ends(late, REFUNDED, "The fifth job ended refunded");
    await waitUntil(ignoredDue);
    await ignored.does("The client never answered, so anyone could release it", stranger, "settleOverdue");
    await ends(ignored, RELEASED, "The sixth job ended released");
    await waitUntil(undecidedDue);
    await undecided.does("The arbiter never answered, so anyone could settle it", stranger, "settleOverdue");
    await ends(undecided, RELEASED, "The seventh job ended released, because the work was delivered");
  },
};
