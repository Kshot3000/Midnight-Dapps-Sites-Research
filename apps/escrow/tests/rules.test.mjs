import assert from "node:assert/strict";
import { test } from "node:test";
import { openBook } from "../src/book.mjs";
import { amountCommitment, arbiterKey, clientKey, inviteKey, splitPad } from "../src/contracts.mjs";
import { arbiterCode, invitation, publicKey, readArbiterCode, readLink } from "../src/links.mjs";
import { offeredShare, soundOffer } from "../src/job.mjs";
import { clock, fairTimes, reviewTime, stepsFor, timetable } from "../src/rules.mjs";
import { openSimulator } from "../src/simulator.mjs";

const bytes = (fill, length = 32) => new Uint8Array(length).fill(fill);
const START = 1_800_000_000, [client, freelancer, arbiter, invite, note, wallet] = [bytes(1), bytes(2), bytes(3), bytes(4), bytes(5, 128), bytes(6)];
const amount = { amount: 750n, nonce: bytes(7) };
const [deliveryDeadline, reviewDeadline, resolveDeadline] = timetable(86_400, START);

/** What each step on the page sends. */
const DO = {
  fund: (sim) => sim.fund(client, amount),
  join: (sim) => sim.join(invite, freelancer),
  callOff: (sim) => sim.acceptRelease(client),
  deliver: (sim) => sim.claimDelivery(freelancer, note),
  release: (sim) => sim.acceptRelease(client),
  giveBack: (sim) => sim.freelancerRefund(freelancer),
  settle: (sim) => sim.settleOverdue(),
  decide: (sim) => sim.resolveDispute(arbiter, true),
  dispute: (sim, role) => role === "client" ? sim.clientDispute(client) : sim.freelancerDispute(freelancer),
  offerSplit: (sim, role) => role === "client" ? sim.clientOfferSplit(client, amount, 500n) : sim.freelancerOfferSplit(freelancer, amount, 500n),
  withdrawSplit: (sim, role) => role === "client" ? sim.clientOfferSplit(client, amount, 0n) : sim.freelancerOfferSplit(freelancer, amount, 0n),
  acceptSplit: (sim, role) => role === "client" ? sim.clientAcceptSplit(client, amount, 500n) : sim.freelancerAcceptSplit(freelancer, amount, 500n),
  collect: (sim, role) => role === "client" ? sim.clientCollect(client, amount, wallet) : sim.freelancerCollect(freelancer, amount, wallet),
};

/** Plays the given steps, each as "role step" or a number of seconds to let pass. */
async function play(steps, judged = true) {
  let time = START;
  const id = bytes(8), sim = await openSimulator({
    escrowId: id, token: bytes(9), clientDigest: clientKey(client), inviteDigest: inviteKey(invite), arbiterDigest: judged ? arbiterKey(arbiter) : 0n,
    amountDigest: amountCommitment(id, amount.amount, amount.nonce), deliveryDeadline, reviewDeadline, resolveDeadline,
  });
  sim.advanceTo(time);
  for (const step of steps) {
    if (typeof step === "number") { sim.advanceTo(time += step); continue; }
    const [role, name] = step.split(" ");
    await DO[name](sim, role);
  }
  return { sim, time };
}

test("the contract takes every step the page offers, wherever a job stands", async () => {
  const toReview = Number(reviewDeadline) - START, toResolve = Number(resolveDeadline) - START, toDeliver = Number(deliveryDeadline) - START;
  const started = ["client fund", "invited join"], tried = new Set();
  for (const path of [
    [], ["client fund"], started, [...started, "client offerSplit"], [...started, "freelancer offerSplit"], [...started, "client dispute"],
    [...started, "freelancer deliver"], [...started, "freelancer deliver", "client offerSplit"], [...started, "freelancer deliver", "freelancer dispute"],
    [...started, "freelancer deliver", "client release"], [...started, "freelancer giveBack"], [...started, "client offerSplit", "freelancer acceptSplit"],
    [...started, "client offerSplit", "freelancer acceptSplit", "client collect"], [...started, "freelancer deliver", "client release", "freelancer collect"],
    ["client fund", toDeliver - 61], ["client fund", toDeliver - 30], ["client fund", toDeliver + 30], [...started, toDeliver + 30],
    [...started, "freelancer deliver", toReview - 61], [...started, "freelancer deliver", toReview + 30],
    [...started, "client dispute", toDeliver + 5], [...started, "client dispute", toResolve - 61], [...started, "client dispute", toResolve + 30],
  ]) for (const judged of [true, false]) {
    if (!judged && path.some((step) => /dispute/.test(step))) continue;
    for (const role of ["client", "freelancer", "invited", "arbiter", undefined]) {
      if (role === "freelancer" && !path.includes("invited join")) continue;
      const { sim, time } = await play(path, judged), { steps } = stepsFor(sim.ledger(), role, time);
      for (const step of steps) {
        const again = await play(path, judged);
        await DO[step](again.sim, role);
        tried.add(step);
      }
    }
  }
  assert.deepEqual([...tried].sort(), Object.keys(DO).sort());
});

test("people only see steps that are theirs", async () => {
  const { sim, time } = await play(["client fund"]), at = (role) => stepsFor(sim.ledger(), role, time).steps;
  assert.deepEqual([at("client"), at("invited"), at("arbiter"), at(undefined)], [["callOff"], ["join"], [], []]);
  await sim.join(invite, freelancer);
  assert.deepEqual(at("client"), ["offerSplit", "dispute"]);
  assert.deepEqual(at("invited"), []);
  assert.equal(at("freelancer")[0], "deliver");
  await sim.claimDelivery(freelancer, note);
  assert.deepEqual(at("client"), ["release", "offerSplit", "dispute"]);
});

test("the deadlines leave time to lock the money, and never less than half an hour to check", () => {
  assert.deepEqual(timetable(1800, 0), [2160n, 4020n, 5880n]);
  assert.deepEqual(timetable(604_800, 0), [605_160n, 605_160n + 259_260n, 605_160n + 2n * 259_260n]);
  assert.deepEqual([0, 61, 3600, 172_800].map(clock), ["0:00", "1:01", "1:00:00", "2 days"]);
});

test("a job with deadlines this page never gives is refused, and the others say how long a review takes", () => {
  for (const [seconds, words] of [[1800, "30 minutes"], [86_400, "1 day"], [604_800, "3 days"]]) {
    const [deliver, review, resolve] = timetable(seconds, START), times = { deliveryDeadline: deliver, reviewDeadline: review, resolveDeadline: resolve };
    assert.ok(fairTimes(times));
    assert.equal(reviewTime(times), words);
    // A silent client would never pay, the freelancer's win would come in a hundred years, or a dispute would be over at once.
    for (const wrong of [{ reviewDeadline: review + 3_153_600_000n, resolveDeadline: resolve + 3_153_600_000n }, { resolveDeadline: resolve + 3_153_600_000n }, { resolveDeadline: 1n }, { reviewDeadline: deliver + 60n }]) {
      assert.ok(!fairTimes({ ...times, ...wrong }));
    }
  }
});

test("an offer that could never be paid is noticed", () => {
  const offer = (share, splitFrom = 1n) => ({ splitFrom, splitRound: 1n, splitSeal: splitPad(amount.nonce, 1n) + share });
  assert.equal(offeredShare(amount, offer(500n)), 500n);
  for (const share of [1n, 749n]) assert.ok(soundOffer(amount, offer(share)));
  for (const share of [-1n, 0n, 750n, 9_000n]) assert.ok(!soundOffer(amount, offer(share)));
  assert.ok(soundOffer(amount, offer(9_000n, 0n)), "no offer is open");
});

test("an invitation carries everything the freelancer needs, and a damaged one is noticed", () => {
  const address = "ab".repeat(32), job = { title: "Ein Logo für Ann’s Bäckerei", amount: 750n, nonce: bytes(200), invite: bytes(251) };
  const link = invitation("https://example.com/", address, job), { hash } = new URL(link);
  assert.deepEqual(readLink(hash), { address, offer: job });
  assert.deepEqual(readLink(`#job=${address}`), { address });
  for (const end of [3, 20, 60]) assert.deepEqual(readLink(hash.slice(0, -end)), { address, broken: true });
  for (const other of ["", "#real", "#job=12", `#job=${address}0`]) assert.equal(readLink(other), undefined);
});

test("an arbiter's code and a wallet's keys are read, and typing mistakes are caught", () => {
  const digest = arbiterKey(arbiter), code = arbiterCode(digest);
  assert.equal(code.length, 72);
  assert.equal(readArbiterCode(`  ${code}\n`), digest);
  for (const wrong of ["", code.slice(1), `${code}0`, `arbiter-${"f".repeat(64)}`, `arbiter-${"0".repeat(64)}`]) assert.throws(() => readArbiterCode(wrong), /isn’t an arbiter’s code/);
  // Made by Midnight's own address library.
  const coin = "mn_shield-cpk_preview1qy352euf40x77qfrg4ncn27dauqjx3t83x4ummcpydzk0zdtehhsc78tz8";
  assert.equal(publicKey(coin), "0123456789abcdef".repeat(4));
  assert.equal(publicKey("mn_shield-epk_preview1lmwt4xrk2sepplkuh2v8v4pjzrldew5cwe2ryy87mjafsaj5xggqq84nh0"), "fedcba9876543210".repeat(4));
  assert.equal(publicKey("0a".repeat(32)), "0a".repeat(32));
  for (const wrong of ["", "nonsense", coin.slice(0, -1), coin.replace("q", "p"), coin.replace("preview", "mainnet")]) assert.throws(() => publicKey(wrong), /can’t read/);
});

test("the browser's notes come back as they were, and a browser that can't keep them says so", () => {
  const kept = new Map(), storage = { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value) };
  const job = { title: "A logo", amount: 750n, nonce: bytes(9), client: bytes(1) };
  openBook(storage).note("aa", job);
  openBook(storage).note("aa", { freelancer: bytes(2) });
  assert.deepEqual(openBook(storage).of("aa"), { ...job, freelancer: bytes(2) });
  assert.deepEqual(openBook(storage).becomeArbiter(bytes(3)), bytes(3));
  assert.deepEqual(openBook(storage).becomeArbiter(bytes(4)), bytes(3));
  openBook(storage).forget("aa");
  assert.deepEqual([openBook(storage).all(), openBook(storage).arbiter()], [[], bytes(3)]);
  assert.throws(() => openBook({ getItem: () => null, setItem: () => { throw new Error("full"); } }).note("aa", job), /full/);
});
