import assert from "node:assert/strict";
import { test } from "node:test";
import { ecMul, ecMulGenerator } from "@midnight-ntwrk/compact-runtime";
import { jubjub } from "@noble/curves/misc.js";
import { ticketFor } from "../src/contract.mjs";
import { readTotals } from "../src/tally.mjs";
import { bytes, person, start } from "./helpers.mjs";

const people = [person(1, 1200n), person(2, 45_000n), { ...person(3, 7n), lace: true }, person(4, 3_000_000_000n)];

test("a whole vote: sign in, vote, add up, open with two keepers", async () => {
  const vote = await start(people);
  await vote.ready();
  for (const who of people) { await vote.prove(who); await vote.signIn(who); }
  await vote.vote(people[0], "yes");
  await vote.vote(people[1], "no");
  await vote.vote(people[2], "yes");
  await vote.vote(people[3], "abstain");
  vote.close();
  await vote.addAll();
  await vote.open(0);
  await vote.open(2);
  const { totals, keepers } = readTotals(vote.poll.ledger());
  assert.deepEqual(totals, { yes: 1207n, no: 45_000n, abstain: 3_000_000_000n });
  await assert.rejects(vote.poll.call("publish", {}, { ...totals, yes: 1208n }, ...keepers), /not the totals/);
  await vote.poll.call("publish", {}, totals, ...keepers);
  assert.deepEqual(vote.poll.ledger().result, { is_some: true, value: totals });
  await assert.rejects(vote.poll.call("publish", {}, totals, ...keepers), /already published/);
});

test("any two keepers can open the totals", async () => {
  for (const pair of [[0, 1], [1, 2]]) {
    const vote = await start(people);
    await vote.ready();
    await vote.prove(people[0]); await vote.signIn(people[0]); await vote.vote(people[0], "no");
    vote.close(); await vote.addAll();
    await vote.open(pair[0]);
    assert.throws(() => readTotals(vote.poll.ledger()), /Two keepers/);
    await vote.open(pair[1]);
    const { totals, keepers } = readTotals(vote.poll.ledger());
    assert.deepEqual(totals, { yes: 0n, no: 1200n, abstain: 0n });
    await vote.poll.call("publish", {}, totals, ...keepers);
  }
});

test("a key proves only its own address", async () => {
  const vote = await start(people);
  const { key } = vote.answerFor(people[0]);
  await assert.rejects(vote.poll.call("proveKey", {}, key, people[1].hash), /does not belong/);
  for (const at of [0, 9, 23, 24, 27]) {
    const near = people[0].hash.slice(); near[at] ^= 1;
    await assert.rejects(vote.poll.call("proveKey", {}, key, near), /does not belong/);
  }
});

test("signing in needs the right key, amount, ticket and ballot", async () => {
  const vote = await start(people);
  const [alice, bob] = people;
  await assert.rejects(vote.signIn(alice), /keepers are not ready/);
  await vote.ready();
  await assert.rejects(vote.signIn(alice), /Prove this address's key/);
  await vote.prove(alice); await vote.prove(bob);
  await assert.rejects(vote.signIn(alice, { ada: 1201n }), /not in the snapshot/);
  await assert.rejects(vote.signIn(alice, { state: { snapshotPath: vote.snapshot.path(1) } }), /not in the snapshot/);
  await assert.rejects(vote.signIn(alice, { ticket: bytes(9) }), /did not sign/);
  await assert.rejects(vote.signIn(alice, { state: { signature: vote.answerFor(bob).signature } }), /did not sign/);
  const elsewhere = vote.answerFor(alice, ticketFor(alice.ticket.secret), "ab".repeat(32));
  await assert.rejects(vote.signIn(alice, { state: { signature: elsewhere.signature } }), /did not sign/);
  await vote.signIn(alice);
  await assert.rejects(vote.signIn(alice), /already signed in/);
  // The same checks for a wallet that wraps the text like Lace.
  const lacy = people[2];
  await vote.prove(lacy);
  await assert.rejects(vote.signIn(lacy, { ticket: bytes(9) }), /did not sign/);
  await assert.rejects(vote.signIn(lacy, { ada: 8n }), /not in the snapshot/);
  await assert.rejects(vote.signIn(lacy, { state: { signature: vote.answerFor(lacy, undefined, undefined, false).signature } }), /did not sign/);
  await vote.signIn(lacy);
});

test("one ticket votes once, with its own amount", async () => {
  const vote = await start(people);
  await vote.ready();
  const [alice, bob] = people;
  await vote.prove(alice); await vote.signIn(alice);
  await assert.rejects(vote.vote(bob, "yes"), /not on the roll/);
  await assert.rejects(vote.vote(alice, "yes", { ticket: { ...alice.ticket, ada: 5000n } }), /not on the roll/);
  await vote.vote(alice, "yes");
  await assert.rejects(vote.vote(alice, "no"), /already voted/);
});

test("nothing can be opened early, by a stranger, or with a ballot missing", async () => {
  const vote = await start(people);
  await vote.ready();
  for (const who of people.slice(0, 2)) { await vote.prove(who); await vote.signIn(who); await vote.vote(who, "yes"); }
  const [[marker]] = vote.poll.ledger().ballots;
  await assert.rejects(vote.open(0), /still open/);
  await assert.rejects(vote.poll.call("addBallot", {}, marker), /still open/);
  vote.close();
  await assert.rejects(vote.vote(people[0], "yes"), /Voting has ended/);
  await vote.poll.call("addBallot", {}, marker);
  await assert.rejects(vote.poll.call("addBallot", {}, marker), /already been added/);
  await assert.rejects(vote.open(0), /not been added yet/);
  await vote.addAll().catch(() => {});
  for (const [id] of vote.poll.ledger().ballots) if (!vote.poll.ledger().added.member(id)) await vote.poll.call("addBallot", {}, id);
  await assert.rejects(vote.open(0, vote.keepers[1]), /not this keeper's key/);
  await vote.open(0);
});

test("the public record never shows a choice", async () => {
  const seen = [];
  for (const choice of ["yes", "no", "abstain"]) {
    const vote = await start(people);
    await vote.ready(); await vote.prove(people[0]); await vote.signIn(people[0]); await vote.vote(people[0], choice);
    const [[, { answers }]] = vote.poll.ledger().ballots;
    const points = answers.flatMap(({ hint, spare, body }) => [hint, spare, body]).map(({ x }) => x);
    assert.equal(new Set(points).size, 9, "every part of a ballot looks different");
    seen.push(...points);
  }
  assert.equal(new Set(seen).size, 27);
});

const mixes = [-4, -3, -2, -1, 0, 1, 2, 3, 4];

// Until 2027-01-01 the contract locked each amount once per pair of keepers with
// the same secret number, and one keeper could add and subtract the three locks
// to read any ballot alone. This tries every such mix of up to four of each.
test("one keeper alone can't take the lock off a ballot, two can", async () => {
  const vote = await start(people);
  await vote.ready(); await vote.prove(people[0]); await vote.signIn(people[0]); await vote.vote(people[0], "yes");
  const [[, { answers: [{ hint, spare, body }] }]] = vote.poll.ledger().ballots;
  const point = ({ x, y }) => jubjub.Point.fromAffine({ x, y });
  const amount = point(ecMulGenerator(people[0].ada));
  const part = (slot) => point(ecMul(hint, vote.keepers[slot]));
  const times = (base) => new Map(mixes.map((n) => [n, n < 0 ? base.negate().multiplyUnsafe(BigInt(-n)) : base.multiplyUnsafe(BigInt(n))]));
  const opens = (...parts) => {
    const rows = [point(spare), ...parts].map(times), locked = times(point(body)), target = times(amount);
    const sums = rows.reduce((all, row) => all.flatMap((sum) => mixes.map((n) => sum.add(row.get(n)))), [jubjub.Point.ZERO]);
    return [1, 2, 3, 4].some((n) => { const left = target.get(n).subtract(locked.get(n)); return sums.some((sum) => sum.equals(left)); });
  };
  for (const slot of [0, 1, 2]) assert.equal(opens(part(slot)), false, `keeper ${slot + 1}`);
  for (const [i, j] of [[0, 1], [0, 2], [1, 2]]) assert.equal(opens(part(i), part(j)), true, `keepers ${i + 1} and ${j + 1}`);
});
