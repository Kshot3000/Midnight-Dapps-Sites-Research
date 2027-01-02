import assert from "node:assert/strict";
import { TEST_DOLLARS, escrow, pureCircuits, testDollars } from "../../../apps/escrow/src/contracts.mjs";
import { fromHex, readContract } from "../../../apps/escrow/src/chain.mjs";
import { dueTo, lockedCoin, readNote, sealNote } from "../../../apps/escrow/src/job.mjs";
import * as sender from "../../../apps/escrow/src/send.mjs";
import { loadForPage } from "../page-sender.mjs";
import { random, seconds, waitUntil } from "../scenario.mjs";

const [RELEASED, REFUNDED, SPLIT] = [4n, 5n, 6n];
const WEEK = 7 * 24 * 3600, color = fromHex(TEST_DOLLARS.color);

export default {
  // The contract holds real coins of the test network, so the page's own sender runs it.
  load: (provider, app) => loadForPage(provider, app, { contract: escrow, pure: pureCircuits, sender, read: (address) => readContract("preview", address) }),

  async run({ deploy, pure, check, wallet, uses }) {
    // One test wallet plays everybody. So whatever goes into the jobs has to come back to it.
    const had = await wallet.holds(TEST_DOLLARS.color);
    await uses("Took 10,000 test dollars", "take", testDollars, TEST_DOLLARS.address, "take", { freshNonce: random() }, async ({ holds }) => await holds(TEST_DOLLARS.color) > had);
    await wallet.settled();
    const start = await wallet.holds(TEST_DOLLARS.color);

    const person = (secrets) => ({ clientSecret: random(), freelancerSecret: random(), arbiterSecret: random(), inviteSecret: random(), ...secrets });
    // Deadlines are seconds from now: delivery, review, and the arbiter's answer.
    const open = async (what, amount, ...deadlines) => {
      const tag = random(), locked = { amount, nonce: random() }, invite = random();
      const [client, freelancer, arbiter, stranger] = [1, 2, 3, 4].map(() => person({ amountOpening: locked }));
      const job = await deploy(what, [
        tag, color, pure.clientKey(client.clientSecret), pure.inviteKey(invite), pure.arbiterKey(arbiter.arbiterSecret),
        pure.amountCommitment(tag, locked.amount, locked.nonce), ...deadlines.map((after) => BigInt(seconds() + after)),
      ]);
      return { ...job, locked, client, freelancer: { ...freelancer, inviteSecret: invite }, arbiter, stranger, note: await sealNote(locked, "https://example.com/work.zip") };
    };
    const begin = async (job) => {
      await job.does("The client locked the money", job.client, "fund");
      await job.does("The freelancer took the job with the client's invitation", job.freelancer, "join");
    };
    /** One side takes what is theirs out of the contract. left: what the other side left behind. */
    const collect = (job, what, asFreelancer, left) => job.does(what, { ...job[asFreelancer ? "freelancer" : "client"], coin: lockedCoin(job.locked, color, left) }, "collect", asFreelancer);
    const ends = async (job, phase, what) => {
      const record = await job.read();
      assert.equal(record.phase, phase);
      assert.equal(dueTo(job.locked, record, true) + dueTo(job.locked, record, false), job.locked.amount);
      check(what);
    };

    const paid = await open("A client hired a freelancer", 750n, WEEK, 2 * WEEK, 3 * WEEK);
    await paid.refuses("Work can't be delivered before the money is in", "Escrow is not funded", paid.freelancer, "claimDelivery", paid.note);
    await paid.refuses("The client can't lock less than agreed", "does not match the committed amount", { ...paid.client, amountOpening: { ...paid.locked, amount: 400n } }, "fund");
    await paid.does("The client locked 750 test dollars, a private coin", paid.client, "fund");
    await sender.inspect(await readContract("preview", paid.address), { contract: escrow, address: paid.address, coin: lockedCoin(paid.locked, color), color, prover: paid.prover });
    check("The freelancer checked that the money is really there and that nobody can change the contract");
    await paid.refuses("A stranger can't take the job", "This invitation is for another job", paid.stranger, "join");
    await paid.does("The freelancer took the job with the client's invitation", paid.freelancer, "join");
    await paid.refuses("The client can't call it off any more", "no delivery to accept", paid.client, "endEarly", false);
    await paid.refuses("A stranger can't deliver", "Freelancer authorization required", paid.stranger, "claimDelivery", paid.note);
    await paid.does("The freelancer delivered, with a locked note", paid.freelancer, "claimDelivery", paid.note);
    assert.equal(await readNote(paid.locked, (await paid.read()).delivery), "https://example.com/work.zip");
    assert.equal(await readNote({ nonce: random() }, (await paid.read()).delivery), undefined);
    check("The client read the note, and a stranger couldn't");
    await paid.refuses("The freelancer can't accept their own work", "Client authorization required", paid.freelancer, "endEarly", false);
    await paid.refuses("Nobody can take the money before the job is over", "The money is still locked", { ...paid.freelancer, coin: lockedCoin(paid.locked, color) }, "collect", true);
    await paid.does("The client accepted the work", paid.client, "endEarly", false);
    await paid.refuses("The client can't take the money back after that", "went to the other side", { ...paid.client, coin: lockedCoin(paid.locked, color) }, "collect", false);
    await collect(paid, "The freelancer collected 750 test dollars", true);
    await paid.refuses("It can't be collected twice", "already collected", { ...paid.freelancer, coin: lockedCoin(paid.locked, color) }, "collect", true);
    await ends(paid, RELEASED, "The first job ended paid");

    const shared = await open("A second job started", 500n, WEEK, 2 * WEEK, 3 * WEEK);
    await begin(shared);
    await shared.does("The client offered to split it", { ...shared.client, splitShare: 300n }, "offerSplit", false);
    await shared.does("The client took the offer back", { ...shared.client, splitShare: 0n }, "offerSplit", false);
    await shared.does("The freelancer offered another split", { ...shared.freelancer, splitShare: 350n }, "offerSplit", true);
    await shared.refuses("The client can't accept different terms", "do not match the open offer", { ...shared.client, splitShare: 300n }, "acceptSplit");
    await shared.does("The client accepted it", { ...shared.client, splitShare: 350n }, "acceptSplit");
    await collect(shared, "The freelancer collected their share", true);
    await collect(shared, "The client collected the rest", false, 150n);
    await ends(shared, SPLIT, "The second job ended split, and the shares stayed private");

    const disputed = await open("A third job started", 500n, WEEK, 2 * WEEK, 3 * WEEK);
    await begin(disputed);
    await disputed.does("The freelancer delivered", disputed.freelancer, "claimDelivery", disputed.note);
    await disputed.does("The client disputed the work", disputed.client, "openDispute", false);
    await disputed.refuses("A stranger can't decide it", "Arbiter authorization required", disputed.stranger, "resolveDispute", true);
    await disputed.does("The arbiter decided for the client", disputed.arbiter, "resolveDispute", false);
    await collect(disputed, "The client collected the money", false);
    await ends(disputed, REFUNDED, "The third job ended refunded");

    const dropped = await open("A fourth job started", 500n, WEEK, 2 * WEEK, 3 * WEEK);
    await dropped.does("The client locked the money", dropped.client, "fund");
    await dropped.does("Nobody had taken the job, so the client called it off", dropped.client, "endEarly", false);
    await collect(dropped, "The client collected the money", false);
    await ends(dropped, REFUNDED, "The fourth job ended refunded");

    // These three end because a deadline passes.
    const late = await open("A fifth job started, due in minutes", 500n, 400, 500, 600);
    await begin(late);
    await late.refuses("The client can't take the money back early", "has not passed", late.client, "settleOverdue");
    const ignored = await open("A sixth job started, reviewed in minutes", 500n, 500, 530, 1200);
    await begin(ignored);
    await ignored.does("The freelancer delivered", ignored.freelancer, "claimDelivery", ignored.note);
    const undecided = await open("A seventh job started, decided in minutes", 500n, 500, 600, 630);
    await begin(undecided);
    await undecided.does("The freelancer delivered", undecided.freelancer, "claimDelivery", undecided.note);
    await undecided.does("The freelancer asked for the arbiter", undecided.freelancer, "openDispute", true);
    await undecided.refuses("It can't be settled while the arbiter has time", "still has time to decide", undecided.stranger, "settleOverdue");

    await waitUntil(Number((await late.read()).deliveryDeadline));
    await late.does("Nothing was delivered, so anyone could send the money back", late.stranger, "settleOverdue");
    await collect(late, "The client collected the money", false);
    await ends(late, REFUNDED, "The fifth job ended refunded");
    await waitUntil(Number((await ignored.read()).reviewDeadline));
    await ignored.does("The client never answered, so anyone could release the money", ignored.stranger, "settleOverdue");
    await collect(ignored, "The freelancer collected the money", true);
    await ends(ignored, RELEASED, "The sixth job ended paid");
    await waitUntil(Number((await undecided.read()).resolveDeadline));
    await undecided.does("The arbiter never answered, so anyone could settle it", undecided.stranger, "settleOverdue");
    await collect(undecided, "The freelancer collected the money", true);
    await ends(undecided, RELEASED, "The seventh job ended paid, because the work was delivered");

    await wallet.settled();
    assert.equal(await wallet.holds(TEST_DOLLARS.color), start);
    check("Every test dollar that went into the seven contracts came back out");
  },
};
