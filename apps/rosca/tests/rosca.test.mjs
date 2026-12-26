import assert from "node:assert/strict";
import { test } from "node:test";
import {
  contributionNullifier,
  drawCommitment,
  drawKey,
  drawTicket,
  DRAW_WINDOW_SECONDS,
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

const all = ["ada", "bo", "cy"];
const MAX_SEED = 2n ** 64n - 1n;

async function contributeAll(sim, who) {
  for (const name of all) await sim.contribute(who[name], UNITS);
}

// The winner worked out from public ledger data alone, the way any observer
// can: add up the revealed numbers, hash one ticket per slot, highest wins.
function expectedWinner(sim, round, names, slots, picks = draws) {
  const total = names.reduce((sum, name) => sum + BigInt(picks[name].seed), 0n);
  const ticket = (name) => drawTicket(circleId, drawKey(BigInt(round), BigInt(slots[name])), total);
  assert.equal(sim.ledger().seedTotals.lookup(BigInt(round)), total);
  return names.reduce((best, name) => (ticket(name) > ticket(best) ? name : best));
}

// One full round: everyone contributes, every unpaid member commits and
// reveals a draw seed, the draw runs, and the receiver claims.
async function playRound(sim, who, slots, unpaid) {
  const round = sim.ledger().round;
  await contributeAll(sim, who);
  for (const name of all.filter((name) => !unpaid.includes(name))) {
    await assert.rejects(sim.commitDraw(who[name], draws[name]), /already been paid/);
  }
  for (const name of unpaid) await sim.commitDraw(who[name], draws[name]);
  for (const name of unpaid) await sim.revealDraw(who[name], draws[name]);
  await sim.draw();
  const winner = expectedWinner(sim, round, unpaid, slots);
  assert.equal(sim.ledger().receiverByRound.lookup(round), BigInt(slots[winner]));
  return winner;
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
  for (const drawWindowSeconds of [0, 3599, 2592001]) {
    await assert.rejects(
      openSimulator({ circleId, capacity: 3, contributionUnits: UNITS, organizerSecret, drawWindowSeconds }),
      /between one hour and thirty days/,
    );
  }
  const { sim } = await circle();
  assert.equal(sim.ledger().memberCapacity, 3n);
  assert.equal(sim.ledger().contributionUnits, BigInt(UNITS));
  assert.equal(sim.ledger().started, false);
  // The draw and member domains are distinct.
  assert.notDeepEqual(
    drawCommitment(circleId, drawKey(1n, 0n), 30n, draws.ada.salt),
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

test("contributions are fixed-amount, once per member per round, and keep the secret off the ledger", async () => {
  const { sim, who } = await startedCircle();
  const stranger = sim.member(bytes(7), 0);
  await assert.rejects(sim.contribute(stranger, UNITS), /does not belong to this circle/);
  await assert.rejects(sim.contribute(who.ada, UNITS - 1), /fixed circle amount/);
  await sim.contribute(who.ada, UNITS);
  await assert.rejects(sim.contribute(who.ada, UNITS), /already contributed this round/);
  assert.equal(sim.ledger().roundContributions.lookup(1n), 1n);

  // The ledger carries the nullifier, never the member secret:
  // the nullifier for round 1 is present, and no ledger field equals a secret.
  const nullifier = contributionNullifier(1n, secrets.ada);
  assert.equal(sim.ledger().spentNullifiers.member(nullifier), true);
  assert.equal(sim.ledger().members.lookup(0n).toString(), memberCommitment(secrets.ada).toString());
  assert.notEqual(sim.ledger().members.lookup(0n).toString(), secrets.ada.toString());
});

// Everything a circuit call puts in its public transaction, as text.
async function publicData(sim, circuit, who, ...args) {
  const result = await sim.evaluate(circuit, who, ...args);
  return result.context.callProofDataTrace.flatMap(({ publicTranscript }) => publicTranscript.map((op) =>
    JSON.stringify(op, (key, value) => {
      if (value instanceof Uint8Array) return Buffer.from(value).toString("hex");
      return typeof value === "bigint" ? String(value) : value;
    })));
}

test("a contribution shows that a member paid, not which one", async () => {
  const { sim, who } = await startedCircle();
  const seen = {};
  for (const name of all) seen[name] = await publicData(sim, "contribute", who[name], BigInt(UNITS));
  // From the same state, the three transactions differ in one thing only: the
  // one-time code (and its hash in the tree), which needs the secret to make.
  const code = (name) => Buffer.from(contributionNullifier(1n, secrets[name])).toString("hex");
  for (const name of ["bo", "cy"]) {
    assert.equal(seen[name].length, seen.ada.length);
    const differing = seen[name].flatMap((op, index) => (op === seen.ada[index] ? [] : [index]));
    assert.equal(differing.length, 3, name);
    assert.equal(differing.filter((index) => seen[name][index].includes(code(name))).length, 2, name);
  }
  // A wrong slot changes nothing, because the slot is never asked for.
  assert.deepEqual(await publicData(sim, "contribute", { ...who.ada, memberSlot: 2n }, BigInt(UNITS)), seen.ada);
});

test("entering the draw does not point at the member's own payments", async () => {
  const { sim, who, slots } = await startedCircle();
  const paidWith = Object.fromEntries(all.map((name) => [name, new Set()]));
  const pay = async (name) => {
    const values = (await publicData(sim, "contribute", who[name], BigInt(UNITS))).join().match(/[0-9a-f]{40,}/g);
    // The member tree's root is the same for everyone, so it identifies nobody.
    const root = sim.ledger().memberTree.root().field;
    const rootHex = Buffer.from(root.toString(16).padStart(64, "0"), "hex").reverse().toString("hex");
    for (const value of values) if (!rootHex.startsWith(value)) paidWith[name].add(value);
    await sim.contribute(who[name], UNITS);
  };
  for (const name of all) await pay(name);
  for (const name of all) await sim.commitDraw(who[name], draws[name]);
  for (const name of all) await sim.revealDraw(who[name], draws[name]);
  await sim.draw();
  const first = expectedWinner(sim, 1, all, slots);
  await sim.claim(who[first]);
  for (const name of all) await pay(name);
  for (const name of all.filter((name) => name !== first)) {
    assert.equal(paidWith[name].size, 4, "a code and a tree hash for each of two rounds");
    const entry = (await publicData(
      sim, "commitDraw", { ...who[name], drawSeed: 30n, drawSalt: draws[name].salt }, BigInt(sim.now()),
    )).join();
    for (const value of paidWith[name]) assert.ok(!entry.includes(value), name);
  }
});

test("someone else's payment, or an outsider's slot, does not get anyone into the draw", async () => {
  const { sim, who } = await startedCircle();
  await sim.contribute(who.ada, UNITS);
  await sim.contribute(who.cy, UNITS);
  await assert.rejects(sim.commitDraw(who.bo, draws.bo), /missed a round/);
  // Ada's paid-up secret cannot be used from Bo's slot.
  await assert.rejects(sim.commitDraw({ ...who.ada, memberSlot: who.bo.memberSlot }, draws.bo), /does not match this slot/);
});

test("the largest circle fits: eight members over eight rounds", async () => {
  const sim = await openSimulator({ circleId, capacity: 8, contributionUnits: UNITS, organizerSecret });
  const members = [];
  for (let slot = 0; slot < 8; slot += 1) {
    const secret = bytes(20 + slot);
    members.push(sim.member(secret, await sim.join(secret)));
  }
  await sim.start();
  let unpaid = [...members];
  for (let round = 1n; round <= 8n; round += 1n) {
    for (const member of members) await sim.contribute(member, UNITS);
    for (const member of unpaid) await sim.commitDraw(member, draws.ada);
    for (const member of unpaid) await sim.revealDraw(member, draws.ada);
    await sim.draw();
    const winner = members[Number(sim.ledger().receiverByRound.lookup(round))];
    await sim.claim(winner);
    unpaid = unpaid.filter((member) => member !== winner);
  }
  assert.equal(sim.ledger().completed, true);
  assert.equal(sim.ledger().totalPaidOut, 640n);
});

test("a full three-round circle pays each member once and completes", async () => {
  const { sim, who, slots } = await startedCircle();
  let unpaid = [...all];
  for (const round of [1, 2, 3]) {
    const winner = await playRound(sim, who, slots, unpaid);
    for (const name of all.filter((name) => name !== winner)) {
      await assert.rejects(sim.claim(who[name]), /drawn receiver/);
    }
    await sim.claim(who[winner]);
    unpaid = unpaid.filter((name) => name !== winner);
    assert.equal(sim.ledger().totalPaidOut, BigInt(round * 30));
  }
  assert.equal(sim.ledger().paidCount, 3n);
  assert.equal(sim.ledger().completed, true);
  await assert.rejects(sim.contribute(who.ada, UNITS), /not in a contribution round/);
});

test("committing the largest number gives no advantage", async () => {
  const { sim, who, slots } = await startedCircle();
  await contributeAll(sim, who);
  const start = sim.save();
  let cyWins = 0;
  const games = 60;
  // Each game starts from the same open round, so only the numbers differ.
  for (let game = 1; game <= games; game += 1) {
    sim.restore(start);
    const picks = {
      ada: { seed: game * 7919, salt: bytes(12) },
      bo: { seed: game * 104729, salt: bytes(13) },
      cy: { seed: MAX_SEED, salt: bytes(14) },
    };
    for (const name of all) await sim.commitDraw(who[name], picks[name]);
    for (const name of all) await sim.revealDraw(who[name], picks[name]);
    await sim.draw();
    const winner = expectedWinner(sim, 1, all, slots, picks);
    assert.equal(sim.ledger().receiverByRound.lookup(1n), BigInt(slots[winner]));
    if (winner === "cy") cyWins += 1;
  }
  // Under the old highest-number rule Cy won every game. A fair share is 20.
  assert.ok(cyWins >= 8 && cyWins <= 32, "Cy won " + cyWins + " of " + games);
});

test("nobody can commit after seeing a number, and reveals wait for everyone still able to commit", async () => {
  const { sim, who } = await startedCircle();
  await contributeAll(sim, who);
  await sim.commitDraw(who.ada, draws.ada);
  await assert.rejects(sim.revealDraw(who.ada, draws.ada), /can still commit/);
  await sim.commitDraw(who.bo, draws.bo);
  sim.advance(DRAW_WINDOW_SECONDS - 1);
  await assert.rejects(sim.revealDraw(who.ada, draws.ada), /can still commit/);
  // Once the window is over, an absent member no longer blocks the draw.
  sim.advance(1);
  await sim.revealDraw(who.ada, draws.ada);
  await assert.rejects(sim.commitDraw(who.cy, draws.cy), /commits are closed/);
  await sim.revealDraw(who.bo, draws.bo);
  await sim.draw();
});

test("a caller cannot run the draw early to cut a member off", async () => {
  const { sim, who, slots } = await startedCircle();
  await contributeAll(sim, who);
  await assert.rejects(sim.draw(), /No revealed draw/);
  for (const name of all) await sim.commitDraw(who[name], draws[name]);
  await assert.rejects(sim.draw(), /No revealed draw/);
  // The commit window's age does not matter: the reveal window starts now.
  sim.advance(DRAW_WINDOW_SECONDS * 5);
  await sim.revealDraw(who.ada, draws.ada);
  await assert.rejects(sim.draw(), /can still reveal/);
  await sim.revealDraw(who.bo, draws.bo);
  sim.advance(DRAW_WINDOW_SECONDS - 1);
  await assert.rejects(sim.draw(), /can still reveal/);
  // Cy never reveals: the slot is forfeited and the draw still finishes.
  sim.advance(1);
  await sim.draw();
  assert.equal(sim.ledger().forfeitedDraws.member(drawKey(1n, BigInt(slots.cy))), true);
  const winner = expectedWinner(sim, 1, ["ada", "bo"], slots);
  assert.equal(sim.ledger().receiverByRound.lookup(1n), BigInt(slots[winner]));
});

test("the member who opens a window cannot shorten or stretch it with a wrong time", async () => {
  const { sim, who } = await startedCircle();
  await contributeAll(sim, who);
  await assert.rejects(sim.commitDraw(who.ada, draws.ada, sim.now() + 1), /in the future/);
  await assert.rejects(sim.commitDraw(who.ada, draws.ada, sim.now() - 600), /ten minutes old/);
  await assert.rejects(sim.commitDraw(who.ada, draws.ada, 10n ** 12n), /out of range/);
  await sim.commitDraw(who.ada, draws.ada, sim.now() - 599);
  assert.equal(sim.ledger().commitsCloseAt.lookup(1n), BigInt(sim.now() - 599 + DRAW_WINDOW_SECONDS));
});

test("draw openings must match their commitments, and commits are once per round", async () => {
  const { sim, who, slots } = await startedCircle();
  await contributeAll(sim, who);
  await sim.commitDraw(who.ada, draws.ada);
  await assert.rejects(sim.commitDraw(who.ada, draws.ada), /already committed/);
  // The same number and salt give a different commitment for every slot,
  // round and circle, so a commitment cannot be copied or replayed.
  const key = drawKey(1n, BigInt(slots.ada));
  const posted = sim.ledger().drawCommitments.lookup(key);
  const make = (circle, drawKeyBytes) => drawCommitment(circle, drawKeyBytes, 30n, draws.ada.salt);
  assert.deepEqual(posted, make(circleId, key));
  for (const other of [
    make(circleId, drawKey(1n, BigInt(slots.bo))),
    make(circleId, drawKey(2n, BigInt(slots.ada))),
    make(bytes(8), key),
  ]) assert.notDeepEqual(other, posted);
  for (const name of ["bo", "cy"]) await sim.commitDraw(who[name], draws[name]);
  await assert.rejects(
    sim.revealDraw(who.ada, { seed: 99, salt: draws.ada.salt }),
    /does not match its commitment/,
  );
  await sim.revealDraw(who.ada, draws.ada);
  await assert.rejects(sim.revealDraw(who.ada, draws.ada), /already revealed/);
});

test("a member who missed a round cannot enter the draw, so whoever is drawn can claim", async () => {
  const { sim, who, slots } = await startedCircle();
  const first = await playRound(sim, who, slots, all);
  await sim.claim(who[first]);

  const [payer, misser] = all.filter((name) => name !== first);
  await sim.contribute(who[first], UNITS);
  await sim.contribute(who[payer], UNITS);
  await assert.rejects(sim.commitDraw(who[misser], draws[misser]), /missed a round/);
  await sim.commitDraw(who[payer], draws[payer]);
  sim.advance(DRAW_WINDOW_SECONDS);
  await sim.revealDraw(who[payer], draws[payer]);
  await sim.draw();
  await sim.claim(who[payer]);
  // The short round pays a smaller pot: only the two contributions made.
  assert.equal(sim.ledger().totalPaidOut, 50n);
  // Paying in a later round does not make up for the missed one.
  await sim.contribute(who[misser], UNITS);
  await assert.rejects(sim.commitDraw(who[misser], draws[misser]), /missed a round/);
});

// Only Ada pays in round 1, so Ada receives it and both unpaid members owe for
// it. Round 2 is then paid in full.
async function stalledCircle() {
  const ctx = await startedCircle();
  const { sim, who, slots } = ctx;
  await sim.contribute(who.ada, UNITS);
  await sim.commitDraw(who.ada, draws.ada);
  sim.advance(DRAW_WINDOW_SECONDS);
  await sim.revealDraw(who.ada, draws.ada);
  await sim.draw();
  await sim.claim(who.ada);
  assert.equal(sim.ledger().receiverByRound.lookup(1n), BigInt(slots.ada));
  await contributeAll(sim, who);
  return ctx;
}

test("a circle where every unpaid member missed a round recovers when they pay late", async () => {
  const { sim, who } = await stalledCircle();
  // Nobody can enter: Ada has been paid, and Bo and Cy both owe for round 1.
  await assert.rejects(sim.commitDraw(who.ada, draws.ada), /already been paid/);
  for (const name of ["bo", "cy"]) await assert.rejects(sim.commitDraw(who[name], draws[name]), /missed a round/);

  assert.equal(sim.ledger().totalPaidOut, 10n);
  await sim.payMissedRound(who.bo, 1, UNITS);
  // The late units belong to round 1, whose receiver got a short pot.
  assert.equal(sim.ledger().totalPaidOut, 20n);
  assert.equal(sim.ledger().roundContributions.lookup(1n), 2n);
  assert.equal(sim.ledger().roundContributions.lookup(2n), 3n);
  // Bo's payment does not let Cy in.
  await assert.rejects(sim.commitDraw(who.cy, draws.cy), /missed a round/);

  await sim.commitDraw(who.bo, draws.bo);
  sim.advance(DRAW_WINDOW_SECONDS);
  await sim.revealDraw(who.bo, draws.bo);
  await sim.draw();
  await sim.claim(who.bo);
  assert.equal(sim.ledger().totalPaidOut, 50n);

  await contributeAll(sim, who);
  await sim.payMissedRound(who.cy, 1, UNITS);
  await sim.commitDraw(who.cy, draws.cy);
  await sim.revealDraw(who.cy, draws.cy);
  await sim.draw();
  await sim.claim(who.cy);
  assert.equal(sim.ledger().completed, true);
  // Three members, three rounds: everything paid in was paid out.
  assert.equal(sim.ledger().totalPaidOut, 90n);
  await assert.rejects(sim.payMissedRound(who.bo, 1, UNITS), /not in a contribution round/);
});

test("a late payment is only for an earlier round, once, in full, and from a member", async () => {
  const { sim, who } = await stalledCircle();
  for (const round of [0, 2, 3, 2n ** 64n - 1n]) {
    await assert.rejects(sim.payMissedRound(who.bo, round, UNITS), /Only an earlier round/, String(round));
  }
  await assert.rejects(sim.payMissedRound(who.bo, 1, UNITS - 1), /fixed circle amount/);
  await assert.rejects(sim.payMissedRound(sim.member(bytes(7), 1), 1, UNITS), /does not belong to this circle/);
  await assert.rejects(sim.payMissedRound(who.ada, 1, UNITS), /already paid for that round/);
  await sim.payMissedRound(who.bo, 1, UNITS);
  await assert.rejects(sim.payMissedRound(who.bo, 1, UNITS), /already paid for that round/);
});

test("a late payment shows the round, not which member paid", async () => {
  const { sim, who } = await stalledCircle();
  const [bo, cy] = await Promise.all(["bo", "cy"].map((name) => publicData(sim, "payMissedRound", who[name], 1n, BigInt(UNITS))));
  const differing = bo.flatMap((op, index) => (op === cy[index] ? [] : [index]));
  assert.equal(bo.length, cy.length);
  assert.equal(differing.length, 3);
  const code = Buffer.from(contributionNullifier(1n, secrets.bo)).toString("hex");
  assert.equal(differing.filter((index) => bo[index].includes(code)).length, 2);
});

test("a stuck circle can be closed after a full window, and this round's payments go back once each", async () => {
  const { sim, who } = await stalledCircle();
  await assert.rejects(sim.closeCircle(), /No notice to close/);
  await assert.rejects(sim.takeRefund(who.bo), /not been closed early/);
  await assert.rejects(sim.giveCloseNotice(sim.member(bytes(7), 1)), /does not belong to this circle/);
  await assert.rejects(sim.giveCloseNotice(who.bo, sim.now() - 600), /ten minutes old/);
  await assert.rejects(sim.giveCloseNotice(who.bo, sim.now() + 1), /in the future/);
  await sim.giveCloseNotice(who.bo);
  await assert.rejects(sim.giveCloseNotice(who.cy), /already been given/);
  sim.advance(DRAW_WINDOW_SECONDS - 1);
  await assert.rejects(sim.closeCircle(), /still have time/);
  sim.advance(1);
  await sim.closeCircle();

  assert.equal(sim.ledger().closedEarly, true);
  await assert.rejects(sim.closeCircle(), /not in a contribution round/);
  await assert.rejects(sim.contribute(who.ada, UNITS), /not in a contribution round/);
  await assert.rejects(sim.payMissedRound(who.bo, 1, UNITS), /not in a contribution round/);
  await assert.rejects(sim.commitDraw(who.bo, draws.bo), /not in a contribution round/);
  await assert.rejects(sim.takeRefund(sim.member(bytes(7), 1)), /does not belong to this circle/);
  for (const name of all) {
    await sim.takeRefund(who[name]);
    await assert.rejects(sim.takeRefund(who[name]), /already taken this payment back/);
  }
  // Four payments were made: one was paid out in round 1, three came back.
  assert.equal(sim.ledger().totalPaidOut, 10n);
  assert.equal(sim.ledger().totalRefunded, 30n);
});

test("only a member who paid for the closed round gets a refund", async () => {
  const { sim, who } = await startedCircle();
  await sim.contribute(who.ada, UNITS);
  await sim.giveCloseNotice(who.cy);
  // Paying while the notice runs is still refundable, but does not cancel it.
  await sim.contribute(who.bo, UNITS);
  sim.advance(DRAW_WINDOW_SECONDS);
  await sim.closeCircle();
  await assert.rejects(sim.takeRefund(who.cy), /made no payment/);
  await sim.takeRefund(who.ada);
  await sim.takeRefund(who.bo);
  assert.equal(sim.ledger().totalRefunded, 20n);
});

test("paying up and entering the draw cancels the notice, and the circle carries on", async () => {
  const { sim, who } = await stalledCircle();
  await sim.giveCloseNotice(who.ada);
  sim.advance(DRAW_WINDOW_SECONDS);
  // Even after the time is up, entering first beats closing.
  await sim.payMissedRound(who.bo, 1, UNITS);
  await sim.commitDraw(who.bo, draws.bo);
  await assert.rejects(sim.closeCircle(), /No notice to close/);
  // Members who can still enter get their whole commit window.
  await assert.rejects(sim.giveCloseNotice(who.ada), /can still commit/);
  sim.advance(DRAW_WINDOW_SECONDS);
  await sim.giveCloseNotice(who.ada);
  await sim.revealDraw(who.bo, draws.bo);
  sim.advance(DRAW_WINDOW_SECONDS);
  await assert.rejects(sim.closeCircle(), /No notice to close/);
  await assert.rejects(sim.giveCloseNotice(who.ada), /Reveals have started/);
  await sim.draw();
  await assert.rejects(sim.giveCloseNotice(who.ada), /Reveals have started/);
  await sim.claim(who.bo);
  assert.equal(sim.ledger().round, 3n);
  assert.equal(sim.ledger().closedEarly, false);
});

test("a draw that members entered but nobody reveals can be closed too", async () => {
  const { sim, who } = await startedCircle();
  await contributeAll(sim, who);
  for (const name of all) await sim.commitDraw(who[name], draws[name]);
  sim.advance(DRAW_WINDOW_SECONDS);
  await sim.giveCloseNotice(who.ada);
  sim.advance(DRAW_WINDOW_SECONDS);
  await sim.closeCircle();
  await assert.rejects(sim.revealDraw(who.ada, draws.ada), /not in a contribution round/);
  for (const name of all) await sim.takeRefund(who[name]);
  assert.equal(sim.ledger().totalRefunded, 30n);
});

test("a notice hides who gave it, and a refund shows only which payment went back", async () => {
  const { sim, who } = await stalledCircle();
  const notices = await Promise.all(["bo", "cy"].map((name) => publicData(sim, "giveCloseNotice", who[name], BigInt(sim.now()))));
  assert.deepEqual(notices[0], notices[1]);
  await sim.giveCloseNotice(who.ada);
  sim.advance(DRAW_WINDOW_SECONDS);
  await sim.closeCircle();
  const [bo, cy] = await Promise.all(["bo", "cy"].map((name) => publicData(sim, "takeRefund", who[name])));
  const code = (name) => Buffer.from(contributionNullifier(2n, secrets[name])).toString("hex");
  assert.deepEqual(bo.map((op) => op.replaceAll(code("bo"), "code")), cy.map((op) => op.replaceAll(code("cy"), "code")));
  assert.ok(bo.join().includes(code("bo")));
});

// Everyone paid round 1 except those named, and Ada, the only one to enter the
// draw, has been drawn and has not claimed.
async function unclaimedCircle(owing = []) {
  const ctx = await startedCircle();
  const { sim, who } = ctx;
  for (const name of all.filter((name) => !owing.includes(name))) await sim.contribute(who[name], UNITS);
  await sim.commitDraw(who.ada, draws.ada);
  sim.advance(DRAW_WINDOW_SECONDS);
  await sim.revealDraw(who.ada, draws.ada);
  await sim.draw();
  return ctx;
}

test("a receiver who never claims does not block the circle, and their pot waits for them", async () => {
  const { sim, who, slots } = await unclaimedCircle();
  sim.advance(DRAW_WINDOW_SECONDS);
  await sim.setPotAside();
  assert.equal(sim.ledger().round, 2n);
  assert.equal(sim.ledger().totalPaidOut, 0n);
  await assert.rejects(sim.setPotAside(), /not been drawn yet/);

  // Ada is gone. Bo and Cy finish the circle without them.
  for (const name of ["bo", "cy"]) await sim.contribute(who[name], UNITS);
  await assert.rejects(sim.commitDraw(who.ada, draws.ada), /already been paid/);
  for (const name of ["bo", "cy"]) await sim.commitDraw(who[name], draws[name]);
  for (const name of ["bo", "cy"]) await sim.revealDraw(who[name], draws[name]);
  await sim.draw();
  const second = expectedWinner(sim, 2, ["bo", "cy"], slots);
  await sim.claim(who[second]);
  const last = second === "bo" ? "cy" : "bo";
  for (const name of ["bo", "cy"]) await sim.contribute(who[name], UNITS);
  await sim.commitDraw(who[last], draws[last]);
  await sim.revealDraw(who[last], draws[last]);
  await sim.draw();
  await sim.claim(who[last]);
  assert.equal(sim.ledger().completed, true);
  assert.equal(sim.ledger().totalPaidOut, 40n);

  // Long after the end, only Ada can collect, and only once.
  sim.advance(DRAW_WINDOW_SECONDS * 1000);
  await assert.rejects(sim.claimSetAsidePot(who.bo, 1), /Only that round's drawn receiver/);
  await assert.rejects(sim.claimSetAsidePot(sim.member(bytes(7), slots.ada), 1), /does not match this slot/);
  await assert.rejects(sim.claimSetAsidePot(who.ada, 2), /No pot was set aside/);
  await sim.claimSetAsidePot(who.ada, 1);
  assert.equal(sim.ledger().totalPaidOut, 70n);
  await assert.rejects(sim.claimSetAsidePot(who.ada, 1), /already been claimed/);
});

test("the receiver gets a full window before their pot can be set aside", async () => {
  const { sim, who } = await startedCircle();
  await contributeAll(sim, who);
  await assert.rejects(sim.setPotAside(), /not been drawn yet/);
  for (const name of all) await sim.commitDraw(who[name], draws[name]);
  for (const name of all) await sim.revealDraw(who[name], draws[name]);
  // Whoever runs the draw cannot shorten or stretch the receiver's time.
  await assert.rejects(sim.draw(sim.now() - 600), /ten minutes old/);
  await assert.rejects(sim.draw(sim.now() + 1), /in the future/);
  await sim.draw();
  sim.advance(DRAW_WINDOW_SECONDS - 1);
  await assert.rejects(sim.setPotAside(), /still has time to claim/);
  sim.advance(1);
  // Being late does not cost the receiver anything until someone moves on.
  const { receiverByRound } = sim.ledger();
  const receiver = all[Number(receiverByRound.lookup(1n))];
  await assert.rejects(sim.claimSetAsidePot(who[receiver], 1), /No pot was set aside/);
  await sim.claim(who[receiver]);
  assert.equal(sim.ledger().totalPaidOut, 30n);
  await assert.rejects(sim.claimSetAsidePot(who[receiver], 1), /No pot was set aside/);
  await assert.rejects(sim.setPotAside(), /not been drawn yet/);
});

test("a late payment joins a pot that is set aside, and is counted once", async () => {
  const { sim, who } = await unclaimedCircle(["bo", "cy"]);
  sim.advance(DRAW_WINDOW_SECONDS);
  await sim.setPotAside();
  await sim.payMissedRound(who.bo, 1, UNITS);
  assert.equal(sim.ledger().totalPaidOut, 0n);
  await sim.claimSetAsidePot(who.ada, 1);
  assert.equal(sim.ledger().totalPaidOut, 20n);
  await sim.payMissedRound(who.cy, 1, UNITS);
  assert.equal(sim.ledger().totalPaidOut, 30n);
});

test("a pot set aside survives an early close, separate from the refunds", async () => {
  const { sim, who } = await unclaimedCircle();
  sim.advance(DRAW_WINDOW_SECONDS);
  await sim.setPotAside();
  await sim.contribute(who.bo, UNITS);
  await sim.giveCloseNotice(who.bo);
  sim.advance(DRAW_WINDOW_SECONDS);
  await sim.closeCircle();
  await sim.takeRefund(who.bo);
  await sim.claimSetAsidePot(who.ada, 1);
  // Four payments were made: three were paid out, one came back.
  assert.equal(sim.ledger().totalPaidOut, 30n);
  assert.equal(sim.ledger().totalRefunded, 10n);
});

test("the last pot can be set aside too, which completes the circle", async () => {
  const { sim, who, slots } = await startedCircle();
  let unpaid = all;
  for (let round = 1; round < 3; round += 1) {
    const winner = await playRound(sim, who, slots, unpaid);
    await sim.claim(who[winner]);
    unpaid = unpaid.filter((name) => name !== winner);
  }
  const [last] = unpaid;
  await contributeAll(sim, who);
  await sim.commitDraw(who[last], draws[last]);
  await sim.revealDraw(who[last], draws[last]);
  await sim.draw();
  sim.advance(DRAW_WINDOW_SECONDS);
  await sim.setPotAside();
  assert.equal(sim.ledger().completed, true);
  await assert.rejects(sim.setPotAside(), /not in a payout round/);
  await sim.claimSetAsidePot(who[last], 3);
  assert.equal(sim.ledger().totalPaidOut, 90n);
});
