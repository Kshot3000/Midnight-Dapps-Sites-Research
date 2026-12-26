import assert from "node:assert/strict";
import { test } from "node:test";
import { Phase, Vote, ballotCommitment, decodeOpening, encodeOpening, openSimulator, organizerKey, voterKey } from "../src/simulator.mjs";

const bytes = (fill) => new Uint8Array(32).fill(fill);
const hex = (value) => Buffer.from(value).toString("hex");
const organizer = bytes(1);
const [ada, ben, cleo, outsider] = [11, 12, 13, 99].map(bytes);
const castDeadline = 100;
const countDeadline = 200;
const options = { organizerSecret: organizer, proposalId: bytes(7), castDeadline, countDeadline };

async function enrolled(voters = [ada, ben, cleo], overrides = {}) {
  const sim = await openSimulator({ ...options, ...overrides });
  for (const secret of voters) await sim.enrol(organizer, voterKey(secret));
  return sim;
}

async function opened(voters, overrides) {
  const sim = await enrolled(voters, overrides);
  await sim.openVoting(organizer);
  return sim;
}

// Every byte string in a value, as hex, so secrets can be searched for.
function allBytes(value, found = [], seen = new Set()) {
  if (value instanceof Uint8Array) found.push(hex(value));
  else if (value && typeof value === "object" && !seen.has(value)) {
    seen.add(value);
    for (const child of value instanceof Map ? [...value].flat() : Object.values(value)) allBytes(child, found, seen);
  }
  return found;
}

const tally = ({ yes, no, abstain }) => [yes, no, abstain].map(Number);

test("deployment seals the organizer, proposal and ordered deadlines", async () => {
  await assert.rejects(openSimulator({ ...options, proposalId: bytes(0) }), /nonzero/);
  await assert.rejects(openSimulator({ ...options, castDeadline: 0 }), /positive and ordered/);
  await assert.rejects(openSimulator({ ...options, countDeadline: castDeadline }), /positive and ordered/);
  const state = (await openSimulator(options)).ledger();
  assert.deepEqual(state.organizerPk, organizerKey(organizer));
  assert.deepEqual(state.proposalId, options.proposalId);
  assert.equal(state.phase, Phase.ENROLMENT);
  assert.notDeepEqual(organizerKey(ada), voterKey(ada));
});

test("only the organizer enrols voters, once each, and opening freezes the list", async () => {
  const sim = await openSimulator(options);
  await assert.rejects(sim.enrol(ada, voterKey(ada)), /Only the organizer/);
  await assert.rejects(sim.openVoting(organizer), /No voters are enrolled/);
  await sim.enrol(organizer, voterKey(ada));
  await assert.rejects(sim.enrol(organizer, voterKey(ada)), /already enrolled/);
  await assert.rejects(sim.openVoting(ada), /Only the organizer/);
  await assert.rejects(sim.cast(ada, Vote.YES), /Voting is not open/);
  await sim.openVoting(organizer);
  await assert.rejects(sim.openVoting(organizer), /already open/);
  await assert.rejects(sim.enrol(organizer, voterKey(ben)), /Enrolment is closed/);
  assert.equal(sim.ledger().enrolled, 1n);
});

test("voting cannot be opened once its deadline has passed", async () => {
  const sim = await enrolled();
  sim.advanceTo(castDeadline);
  await assert.rejects(sim.openVoting(organizer), /deadline has passed/);
});

test("someone who is not enrolled cannot vote, even with an enrolled voter's path", async () => {
  const sim = await opened();
  await assert.rejects(sim.cast(outsider, Vote.YES), /Not an enrolled voter/);
  const stolen = sim.ledger().voters.findPathForLeaf(voterKey(ada));
  await assert.rejects(sim.cast(outsider, Vote.YES, stolen), /Path is not for this voter/);
  assert.equal(sim.ledger().ballots.size(), 0n);
});

test("a voter gets one ballot and cannot change it", async () => {
  const sim = await opened();
  await sim.cast(ada, Vote.YES);
  const { marker, salt } = sim.openingFor(ada, Vote.YES);
  await assert.rejects(sim.cast(ada, Vote.YES), /already voted/);
  await assert.rejects(sim.cast(ada, Vote.NO), /already voted/);
  assert.equal(sim.ledger().ballots.size(), 1n);
  assert.deepEqual(sim.ledger().ballots.lookup(marker), ballotCommitment(Vote.YES, salt));
});

test("casting and counting follow the exact deadlines", async () => {
  const sim = await opened();
  sim.advanceTo(castDeadline - 1);
  await sim.cast(ada, Vote.YES);
  await sim.cast(ben, Vote.NO);
  await assert.rejects(sim.count(sim.openingFor(ada, Vote.YES)), /Voting is still open/);
  sim.advanceTo(castDeadline);
  await assert.rejects(sim.cast(cleo, Vote.NO), /Voting has closed/);
  sim.advanceTo(countDeadline - 1);
  await sim.count(sim.openingFor(ada, Vote.YES));
  sim.advanceTo(countDeadline);
  await assert.rejects(sim.count(sim.openingFor(ben, Vote.NO)), /Counting has ended/);
  assert.deepEqual(tally(sim.ledger()), [1, 0, 0]);
  assert.equal(sim.ledger().counted.size(), 1n);
  assert.equal(sim.ledger().ballots.size(), 2n);
});

test("counting rejects changed, unknown and repeated ballots without touching the tally", async () => {
  const sim = await opened();
  await sim.cast(ada, Vote.NO);
  sim.advanceTo(castDeadline);
  const opening = sim.openingFor(ada, Vote.NO);
  await assert.rejects(sim.count({ ...opening, vote: Vote.YES }), /does not match/);
  await assert.rejects(sim.count({ ...opening, salt: bytes(5) }), /does not match/);
  await assert.rejects(sim.count(sim.openingFor(ben, Vote.NO)), /No such ballot/);
  assert.deepEqual(tally(sim.ledger()), [0, 0, 0]);
  await sim.count(opening);
  await assert.rejects(sim.count(opening), /already counted/);
  assert.deepEqual(tally(sim.ledger()), [0, 1, 0]);
});

test("a helper with an opening code can open that ballot, but not early and not differently", async () => {
  const sim = await opened();
  await sim.cast(ada, Vote.NO);
  await sim.cast(ben, Vote.YES);
  const code = encodeOpening(sim.findOpening(ada));
  for (const secret of [ada, voterKey(ada)]) assert.ok(!code.includes(hex(secret)));
  await assert.rejects(sim.count(decodeOpening(code)), /Voting is still open/);
  sim.advanceTo(castDeadline);
  await assert.rejects(sim.count({ ...decodeOpening(code), vote: Vote.YES }), /does not match/);
  const altered = code.slice(0, -1) + (code.endsWith("0") ? "1" : "0");
  await assert.rejects(sim.count(decodeOpening(altered)), /does not match/);

  const other = await opened();
  await other.cast(ada, Vote.NO);
  other.advanceTo(castDeadline);
  await assert.rejects(other.count(decodeOpening(code)), /No such ballot/);

  // Messaging apps can wrap or capitalize a pasted code.
  await sim.count(decodeOpening("  " + code.toUpperCase().replace(/(.{40})/g, "$1\n")));
  assert.deepEqual(tally(sim.ledger()), [0, 1, 0]);
  await assert.rejects(sim.count(decodeOpening(code)), /already counted/);
});

test("incomplete and unusable opening codes are refused before the contract is called", async () => {
  const sim = await opened();
  await sim.cast(ada, Vote.YES);
  const code = encodeOpening(sim.findOpening(ada));
  for (const bad of ["", "hello", code.slice(0, -1), code + "0", code.slice(1), code.replace(/.$/, "g")]) {
    assert.throws(() => decodeOpening(bad), /not a complete opening code/);
  }
  const voteAt = "veilvote1-".length + 64;
  assert.throws(() => decodeOpening(code.slice(0, voteAt) + "03" + code.slice(voteAt + 2)), /no valid vote/);
});

test("a voter's secret alone is enough to find their vote again", async () => {
  const sim = await opened();
  const votes = [[ada, Vote.YES], [ben, Vote.NO], [cleo, Vote.ABSTAIN]];
  assert.equal(sim.findOpening(ada), null);
  for (const [secret, vote] of votes) await sim.cast(secret, vote);
  for (const [secret, vote] of votes) assert.deepEqual(sim.findOpening(secret), sim.openingFor(secret, vote));
  assert.equal(sim.findOpening(outsider), null);
});

test("the tally matches the ballots that were cast", async () => {
  const votes = [[ada, Vote.YES], [ben, Vote.ABSTAIN], [cleo, Vote.YES]];
  const sim = await opened();
  for (const [secret, vote] of votes) await sim.cast(secret, vote);
  sim.advanceTo(castDeadline);
  for (const [secret, vote] of votes.toReversed()) await sim.count(sim.openingFor(secret, vote));
  assert.deepEqual(tally(sim.ledger()), [2, 0, 1]);
});

test("the public record of a cast has no secret, salt, voter key or readable vote", async () => {
  const sim = await opened();
  const records = [];
  for (const vote of [Vote.YES, Vote.NO, Vote.ABSTAIN]) {
    const result = await sim.evaluate("cast", { secret: ada, vote });
    const [record] = result.context.callProofDataTrace;
    const { marker, salt } = sim.openingFor(ada, vote);
    const published = allBytes(record.publicTranscript);
    assert.ok(published.includes(hex(marker)), "the search must be able to see published bytes");
    for (const secret of [ada, salt, voterKey(ada)]) assert.ok(!published.includes(hex(secret)));
    // Blank the commitment: the three votes must then be indistinguishable.
    const commitment = hex(ballotCommitment(vote, salt));
    assert.ok(published.includes(commitment));
    records.push(published.map((value) => (value === commitment ? "commitment" : value)));
  }
  assert.deepEqual(records[1], records[0]);
  assert.deepEqual(records[2], records[0]);
});

test("one voter's ballots cannot be matched across proposals or deployments", async () => {
  const sims = [await opened(), await opened(), await opened(undefined, { proposalId: bytes(8) })];
  const seen = new Set();
  for (const sim of sims) {
    await sim.cast(ada, Vote.YES);
    const [[marker, commitment]] = sim.ledger().ballots;
    seen.add(hex(marker)).add(hex(commitment));
  }
  assert.equal(seen.size, sims.length * 2);
});
