import assert from "node:assert/strict";
import { test } from "node:test";
import {
  contributionNullifier,
  drawCommitment,
  drawKey,
  memberCommitment,
  openSimulator,
} from "../src/simulator.mjs";

// Deterministic fixture bytes only. Real secrets, seeds and salts need
// secure randomness.
const bytes = (tag) => new Uint8Array(32).fill(tag);
const circleId = bytes(1);
const organizerSecret = bytes(9);
const UNITS = 10;

const secrets = { ada: bytes(2), bo: bytes(3), cy: bytes(4) };
const draws = {
  ada: { seed: 30, salt: bytes(12) },
  bo: { seed: 20, salt: bytes(13) },
  cy: { seed: 10, salt: bytes(14) },
};

async function circle(capacity = 3) {
  const sim = await openSimulator({
    circleId,
    capacity,
    contributionUnits: UNITS,
    organizerSecret,
  });
  const slots = {};
  for (const name of Object.keys(secrets)) slots[name] = await sim.join(secrets[name]);
  const who = {};
  for (const name of Object.keys(secrets)) who[name] = sim.member(secrets[name], slots[name]);
  return { sim, who, slots };
}

async function startedCircle() {
  const ctx = await circle();
  await ctx.sim.start();
  return ctx;
}

// One full round: everyone in `payers` contributes, everyone in `revealers`
// commits and reveals a draw seed, then the draw runs.
async function playRound(sim, who, { payers, revealers }) {
  for (const name of payers) await sim.contribute(who[name], UNITS);
  for (const name of revealers) await sim.commitDraw(who[name], draws[name]);
  for (const name of revealers) await sim.revealDraw(who[name], draws[name]);
  await sim.draw();
}

test("deployment seals the circle terms and rejects invalid ones", async () => {
  await assert.rejects(
    openSimulator({ circleId: bytes(0), capacity: 3, contributionUnits: UNITS, organizerSecret }),
    /Circle id must be nonzero/,
  );
  await assert.rejects(
    openSimulator({ circleId, capacity: 1, contributionUnits: UNITS, organizerSecret }),
    /between 2 and 8/,
  );
  await assert.rejects(
    openSimulator({ circleId, capacity: 9, contributionUnits: UNITS, organizerSecret }),
    /between 2 and 8/,
  );
  await assert.rejects(
    openSimulator({ circleId, capacity: 3, contributionUnits: 0, organizerSecret }),
    /Contribution must be positive/,
  );
  const { sim } = await circle();
  assert.equal(sim.ledger().memberCapacity, 3n);
  assert.equal(sim.ledger().contributionUnits, BigInt(UNITS));
  assert.equal(sim.ledger().started, false);
  // The draw and member domains are distinct.
  assert.notDeepEqual(
    drawCommitment(30n, draws.ada.salt),
    memberCommitment(secrets.ada),
  );
});

test("joining is unique and capped, and only the organizer can start", async () => {
  const sim = await openSimulator({
    circleId,
    capacity: 2,
    contributionUnits: UNITS,
    organizerSecret,
  });
  await assert.rejects(sim.start(), /at least two members/);
  await sim.join(secrets.ada);
  await assert.rejects(sim.join(secrets.ada), /already joined/);
  await sim.join(secrets.bo);
  await assert.rejects(sim.join(secrets.cy), /member capacity/);
  await assert.rejects(
    sim.evaluate("startCircle", { organizerSecret: secrets.ada }),
    /Organizer authorization required/,
  );
  await sim.start();
  assert.equal(sim.ledger().round, 1n);
  await assert.rejects(sim.join(bytes(5)), /already started/);
});

test("contributions are fixed-amount, once per member per round, and member-private", async () => {
  const { sim, who } = await startedCircle();
  const stranger = sim.member(bytes(7), 0);
  await assert.rejects(sim.contribute(stranger, UNITS), /does not match this slot/);
  await assert.rejects(sim.contribute(who.ada, UNITS - 1), /fixed circle amount/);
  await sim.contribute(who.ada, UNITS);
  await assert.rejects(sim.contribute(who.ada, UNITS), /already contributed this round/);
  assert.equal(sim.ledger().roundContributions.lookup(1n), 1n);

  // The public transcript carries the nullifier, never the member secret:
  // the nullifier for round 1 is present, and no ledger field equals a secret.
  const nullifier = contributionNullifier(1n, secrets.ada);
  assert.equal(sim.ledger().spentNullifiers.member(nullifier), true);
  assert.equal(sim.ledger().members.lookup(0n).toString(), memberCommitment(secrets.ada).toString());
  assert.notEqual(sim.ledger().members.lookup(0n).toString(), secrets.ada.toString());
});

test("a full three-round circle pays each member once and completes", async () => {
  const { sim, who, slots } = await startedCircle();
  const all = ["ada", "bo", "cy"];

  // Round 1: Ada has the highest revealed seed and claims the 30-unit pot.
  await playRound(sim, who, { payers: all, revealers: all });
  assert.equal(sim.ledger().receiverByRound.lookup(1n), BigInt(slots.ada));
  await assert.rejects(sim.claim(who.bo), /drawn receiver/);
  await sim.claim(who.ada);
  assert.equal(sim.ledger().totalPaidOut, 30n);
  assert.equal(sim.ledger().round, 2n);

  // Round 2: Ada's seed is still the highest, but a paid member is skipped,
  // so Bo (next highest) is drawn.
  await playRound(sim, who, { payers: all, revealers: all });
  assert.equal(sim.ledger().receiverByRound.lookup(2n), BigInt(slots.bo));
  await sim.claim(who.bo);
  assert.equal(sim.ledger().totalPaidOut, 60n);

  // Round 3: only Cy is unpaid, so Cy is drawn and the circle completes.
  await playRound(sim, who, { payers: all, revealers: all });
  assert.equal(sim.ledger().receiverByRound.lookup(3n), BigInt(slots.cy));
  await sim.claim(who.cy);
  assert.equal(sim.ledger().paidCount, 3n);
  assert.equal(sim.ledger().totalPaidOut, 90n);
  assert.equal(sim.ledger().completed, true);
  await assert.rejects(sim.contribute(who.ada, UNITS), /not in a contribution round/);
});

test("a withheld reveal is forfeited for the round and the draw still finishes", async () => {
  const { sim, who, slots } = await startedCircle();
  const all = ["ada", "bo", "cy"];
  for (const name of all) await sim.contribute(who[name], UNITS);
  // Cy commits the highest seed but never reveals it.
  for (const name of all) await sim.commitDraw(who[name], draws[name]);
  await sim.revealDraw(who.ada, draws.ada);
  await sim.revealDraw(who.bo, draws.bo);
  await sim.draw();
  assert.equal(sim.ledger().forfeitedDraws.member(drawKey(1n, BigInt(slots.cy))), true);
  // Ada wins among the revealed seeds, despite Cy's higher committed seed.
  assert.equal(sim.ledger().receiverByRound.lookup(1n), BigInt(slots.ada));
});

test("draw openings must match their commitments, and commits are once per round", async () => {
  const { sim, who } = await startedCircle();
  await sim.contribute(who.ada, UNITS);
  await sim.commitDraw(who.ada, draws.ada);
  await assert.rejects(sim.commitDraw(who.ada, draws.ada), /already committed/);
  await assert.rejects(
    sim.revealDraw(who.ada, { seed: 99, salt: draws.ada.salt }),
    /does not match its commitment/,
  );
  await sim.revealDraw(who.ada, draws.ada);
  await assert.rejects(sim.revealDraw(who.ada, draws.ada), /already revealed/);
});

test("a member who missed a round cannot claim, and the pot is only what was paid in", async () => {
  const { sim, who, slots } = await startedCircle();
  // Round 1 completes normally with Ada as receiver.
  await playRound(sim, who, { payers: ["ada", "bo", "cy"], revealers: ["ada", "bo", "cy"] });
  await sim.claim(who.ada);

  // Round 2: Cy does not contribute, but commits and reveals the winning
  // seed (use a fresh high seed for Cy this round).
  draws.cy = { seed: 99, salt: bytes(15) };
  await sim.contribute(who.ada, UNITS);
  await sim.contribute(who.bo, UNITS);
  for (const name of ["ada", "bo", "cy"]) await sim.commitDraw(who[name], draws[name]);
  for (const name of ["ada", "bo", "cy"]) await sim.revealDraw(who[name], draws[name]);
  await sim.draw();
  assert.equal(sim.ledger().receiverByRound.lookup(2n), BigInt(slots.cy));
  await assert.rejects(sim.claim(who.cy), /missed a round/);
  // Nothing was paid out for round 2: the pot stays unclaimed.
  assert.equal(sim.ledger().totalPaidOut, 30n);
  assert.equal(sim.ledger().roundContributions.lookup(2n), 2n);
});
