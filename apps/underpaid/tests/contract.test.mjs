import assert from "node:assert/strict";
import { test } from "node:test";
import { ecAdd, ecMul, ecMulGenerator, ecNeg } from "@midnight-ntwrk/compact-runtime";
import { inviteKey, memberEntry, newSeat, randomBytes, sealPay, seatNumber, speakingMark } from "../src/contract.mjs";
import { countUp, readTotal } from "../src/total.mjs";
import { start } from "./helpers.mjs";

const pays = [58_000, 71_500, 64_000, 90_000, 61_200];
const sum = (list) => list.reduce((a, b) => a + b, 0);
async function finish(world, order = world.people.map((_, i) => i)) {
  for (const i of order) await world.contract.call("addPay", world.people[i], world.id, BigInt(i));
  const total = await readTotal(world.group());
  await world.contract.call("openTotal", {}, world.id, BigInt(total));
  return total;
}
/** Everything the network sees of one call. */
const transcript = ({ context }) => JSON.stringify(context.callProofDataTrace.map(({ publicTranscript }) => publicTranscript), (_, v) => typeof v === "bigint" ? v.toString() : v instanceof Uint8Array ? Buffer.from(v).toString("hex") : v);

const hexOf = (value) => Buffer.from(memberEntry(value)).toString("hex").replace(/(00)+$/, "");

test("everyone's locks cancel out, in any order", async () => {
  for (const order of [undefined, [4, 1, 3, 0, 2]]) {
    const world = await start(pays);
    assert.equal(await finish(world, order), sum(pays));
    const group = world.group();
    assert.equal(group.stage, "done");
    assert.equal(group.total / group.seats.length, 68_940);
  }
});

test("the smallest and a full group both work", async () => {
  assert.equal(await finish(await start([20_000, 20_000, 500_000])), 540_000);
  const many = Array.from({ length: 100 }, (_, i) => 30_000 + i * 731);
  const world = await start(many, { close: false });
  await assert.rejects(world.contract.call("join", { invite: world.invite, seat: newSeat(50_000) }, world.id), /This group is full/);
  await world.contract.call("closeSeats", { opener: world.opener }, world.id);
  assert.equal(await finish(world), sum(many));
});

test("nothing can be read until the last person is in", async () => {
  const world = await start(pays);
  for (const i of [0, 1, 2, 3]) await world.contract.call("addPay", world.people[i], world.id, BigInt(i));
  const group = world.group();
  assert.throws(() => readTotal(group), /Not everyone/);
  await assert.rejects(countUp(group.lockedSum, 0, 4 * 500_000), /No total fits/);
  await assert.rejects(world.contract.call("openTotal", {}, world.id, BigInt(sum(pays.slice(0, 4)))), /Not everyone has added/);
});

test("only everybody else together could work out one person's pay", async () => {
  const world = await start(pays);
  const before = world.group();
  await world.contract.call("addPay", world.people[0], world.id, 0n);
  // The running sum is now just the first person's lock.
  const { lockedSum } = world.group();
  const zero = ecMulGenerator(0n);
  const keys = before.seats.map(({ key }) => key);
  const unlock = (helpers) => helpers.reduce((point, i) => ecAdd(point, ecMul(keys[0], world.people[i].seat.scalar)), lockedSum);
  // Seat 0's lock is minus the shared key with each later seat.
  assert.equal(await countUp(unlock([1, 2, 3, 4]), 0, 500_000), pays[0]);
  for (const left of [1, 2, 3, 4]) {
    await assert.rejects(countUp(unlock([1, 2, 3, 4].filter((i) => i !== left)), 0, 500_000), /No total fits/);
  }
  assert.notDeepEqual(ecAdd(lockedSum, ecNeg(ecMulGenerator(BigInt(pays[0])))), zero);
});

test("the wrong total is refused, and the right one is final", async () => {
  const world = await start(pays);
  for (const i of pays.keys()) await world.contract.call("addPay", world.people[i], world.id, BigInt(i));
  await assert.rejects(world.contract.call("openTotal", {}, world.id, BigInt(sum(pays) - 1)), /not the total/);
  await world.contract.call("openTotal", {}, world.id, BigInt(sum(pays)));
  await assert.rejects(world.contract.call("openTotal", {}, world.id, BigInt(sum(pays))), /no total to open/);
});

test("pay is fixed when you join", async () => {
  const world = await start(pays);
  const other = { ...world.people[0], seat: { ...world.people[0].seat, pay: 99_000n } };
  await assert.rejects(world.contract.call("addPay", other, world.id, 0n), /not the pay you sealed/);
  await world.contract.call("addPay", world.people[0], world.id, 0n);
  await assert.rejects(world.contract.call("addPay", world.people[0], world.id, 0n), /already added/);
});

test("nobody can add pay for someone else's seat", async () => {
  const world = await start(pays);
  await assert.rejects(world.contract.call("addPay", world.people[0], world.id, 1n), /not your seat/);
  await assert.rejects(world.contract.call("addPay", world.people[0], world.id, 9n), /no such seat/);
});

test("joining needs the invite, a believable pay and an open list", async () => {
  const world = await start(pays, { close: false });
  const join = (person, id = world.id) => world.contract.call("join", person, id);
  await assert.rejects(join({ invite: randomBytes(), seat: newSeat(50_000) }), /invite is not for this group/);
  await assert.rejects(join({ invite: world.invite, seat: newSeat(19_999) }), /outside the range/);
  await assert.rejects(join({ invite: world.invite, seat: newSeat(500_001) }), /outside the range/);
  await assert.rejects(join({ invite: world.invite, seat: newSeat(50_000) }, randomBytes()), /no such group/);
  await assert.rejects(world.contract.call("closeSeats", { opener: randomBytes() }, world.id), /Only the person who opened/);
  await world.contract.call("closeSeats", { opener: world.opener }, world.id);
  await assert.rejects(join({ invite: world.invite, seat: newSeat(50_000) }), /closed to new people/);
  await assert.rejects(world.contract.call("closeSeats", { opener: world.opener }, world.id), /already closed/);
});

test("two people are too few, because the average would give each other's pay away", async () => {
  const world = await start([50_000, 60_000], { close: false });
  await assert.rejects(world.contract.call("closeSeats", { opener: world.opener }, world.id), /at least three/);
});

test("a group cannot be opened twice or with a backwards range", async () => {
  const world = await start([], { close: false });
  const open = (id, lowest, highest) => world.contract.call("openGroup", { opener: randomBytes() }, id, inviteKey(randomBytes()), lowest, highest);
  await assert.rejects(open(world.id, 1n, 2n), /already open/);
  await assert.rejects(open(randomBytes(), 5n, 5n), /must be above/);
});

test("groups on one contract do not touch each other", async () => {
  const one = await start(pays);
  const two = await start([40_000, 41_000, 45_000], { contract: one.contract });
  await assert.rejects(one.contract.call("addPay", one.people[0], two.id, 0n), /not your seat/);
  assert.equal(await finish(two), 126_000);
  assert.equal(await finish(one), sum(pays));
  await assert.rejects(one.contract.call("speakUp", one.people[0], two.id, 0n), /did not add your pay/);
});

test("people below the average can say so once, without showing their seat", async () => {
  const world = await start(pays); // The average is 68,940.
  const speak = (i, percent) => world.contract.call("speakUp", world.people[i], world.id, BigInt(percent));
  await assert.rejects(speak(0, 0), /no average yet/);
  await finish(world);
  const answer = await speak(0, 10); // 58,000 is 15.9% below.
  await speak(4, 10); // 61,200 is 11.2% below.
  await speak(2, 0);
  await assert.rejects(speak(0, 10), /already spoken up/);
  await assert.rejects(speak(0, 20), /not that far below/);
  await assert.rejects(speak(2, 10), /not that far below/); // 7.2% below.
  await assert.rejects(speak(1, 0), /not that far below/);
  await assert.rejects(speak(0, 15), /Choose 0, 10 or 20/);
  await assert.rejects(world.contract.call("speakUp", { seat: newSeat(30_000) }, world.id, 0n), /did not add your pay/);
  assert.deepEqual(world.group().claims, { 0: 1, 10: 2, 20: 0 });

  // What the network sees of the call names neither the seat nor the pay.
  const seen = transcript(answer);
  const { secret, pay } = world.people[0].seat;
  assert.ok(seen.includes(hexOf(speakingMark(secret, world.id, 10n))));
  assert.ok(!seen.includes(hexOf(sealPay(world.id, secret, pay))));
  assert.ok(!seen.includes(Buffer.from(secret).toString("hex")));
});

test("being exactly average is not being below it", async () => {
  const world = await start([50_000, 50_000, 50_000]);
  await finish(world);
  await assert.rejects(world.contract.call("speakUp", world.people[0], world.id, 0n), /not that far below/);
});

test("joining and adding show no pay", async () => {
  const world = await start(pays, { close: false });
  const person = { invite: world.invite, seat: newSeat(77_777) };
  const joined = await world.contract.call("join", person, world.id);
  await world.contract.call("closeSeats", { opener: world.opener }, world.id);
  const added = await world.contract.call("addPay", person, world.id, 5n);
  assert.equal(seatNumber(world.group(), person.seat), 5);
  const pay = "d12f01"; // 77,777, lowest byte first
  assert.ok(transcript(await world.contract.call("openGroup", { opener: world.opener }, randomBytes(), 1n, 77_777n, 99_999n)).includes(pay));
  for (const call of [joined, added]) {
    const seen = transcript(call);
    assert.ok(seen.includes(hexOf(sealPay(world.id, person.seat.secret, person.seat.pay))));
    for (const hidden of [pay, hexOf(person.seat.scalar), ...[person.seat.secret, world.invite].map((bytes) => Buffer.from(bytes).toString("hex"))]) assert.ok(!seen.includes(hidden));
  }
});
