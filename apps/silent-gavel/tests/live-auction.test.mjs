import assert from "node:assert/strict";
import { test } from "node:test";
import { openBook } from "../src/book.mjs";
import { LIMIT, clock, phaseOf, seatsOf, timetable } from "../src/rules.mjs";
import { bidCommitment, handoffKey, openSimulator, randomScalar, readOpenings, reserveCommitment } from "../src/simulator.mjs";

const random = () => crypto.getRandomValues(new Uint8Array(32));

test("the page only offers what the contract would accept, from opening to the gavel", async () => {
  const START = 1_800_000_000, [commitDeadline, revealDeadline, finalizeDeadline] = timetable(5, START);
  const auctionId = random(), secret = randomScalar(), reserve = { amount: 100n, nonce: random() };
  const sim = await openSimulator({ lot: "A watch", auctionId, commitDeadline, revealDeadline, finalizeDeadline, auctioneerKey: handoffKey(secret), depositUnits: BigInt(LIMIT), reserveDigest: reserveCommitment(auctionId, reserve.amount, reserve.nonce) });
  const at = (time) => { sim.advanceTo(time); return phaseOf(sim.ledger(), time); };
  const bids = [320n, 450n, 700n].map((amount) => ({ amount, nonce: random() })), own = [bids[1]].map(({ amount, nonce }) => bidCommitment(auctionId, amount, nonce));

  let phase = at(START);
  assert.deepEqual(phase, { name: "bidding", until: START + 300 });
  assert.equal(sim.ledger().lot, "A watch");
  at(phase.until - 1);
  for (const bid of bids) await sim.commit(bid);
  assert.deepEqual(seatsOf(sim.ledger(), own).map(({ state, mine }) => `${state}${mine >= 0 ? "*" : ""}`).slice(0, 4), ["sealed", "sealed*", "sealed", "empty"]);

  phase = at(phase.until);
  assert.equal(phase.name, "pause");
  phase = at(phase.until);
  assert.equal(phase.name, "opening");
  at(phase.until - 1);
  for (const slot of [0, 1]) await sim.reveal(BigInt(slot), bids[slot]);
  phase = at(at(phase.until).until);
  assert.equal(phase.name, "closing");
  at(phase.until - 1);
  await sim.finalize(reserve, readOpenings(sim.ledger(), secret));
  assert.equal(phaseOf(sim.ledger(), phase.until).name, "done");
  assert.equal(sim.ledger().clearingPrice, 450n);
  assert.deepEqual(seatsOf(sim.ledger(), own).map(({ state }) => state).slice(0, 4), ["opened", "won", "lost", "empty"]);
});

test("an auction the host leaves can be ended by anyone, and not before", async () => {
  const START = 1_800_000_000, [commitDeadline, revealDeadline, finalizeDeadline] = timetable(1440, START), auctionId = random();
  const sim = await openSimulator({ auctionId, commitDeadline, revealDeadline, finalizeDeadline, auctioneerKey: handoffKey(5n), depositUnits: 10n, reserveDigest: random() });
  sim.advanceTo(Number(finalizeDeadline) - 1);
  assert.equal(phaseOf(sim.ledger(), Number(finalizeDeadline) - 1).name, "pause");
  await assert.rejects(sim.cancel(), /still has time/);
  const late = phaseOf(sim.ledger(), Number(finalizeDeadline)).until;
  sim.advanceTo(late);
  assert.equal(phaseOf(sim.ledger(), late).name, "abandoned");
  await sim.cancel();
  assert.equal(phaseOf(sim.ledger(), late).name, "cancelled");
});

test("the browser's own notes come back as they were, and a browser that can't keep them says so", () => {
  const kept = new Map(), storage = { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value) };
  const reserve = { amount: 100n, nonce: random() }, bid = { amount: 7n, nonce: random(), scalar: 2n ** 250n };
  openBook(storage).host("aa", { lot: "A watch", secret: 2n ** 251n, reserve });
  openBook(storage).bid("aa", "A watch", bid);
  openBook(storage).bid("bb", "A ring", bid);
  assert.deepEqual(openBook(storage).of("aa"), { lot: "A watch", host: { secret: 2n ** 251n, reserve }, bids: [bid] });
  assert.deepEqual(openBook(storage).all().map(({ address, lot }) => [address, lot]), [["aa", "A watch"], ["bb", "A ring"]]);
  openBook(storage).forget("aa");
  assert.deepEqual(openBook(storage).of("aa"), { bids: [] });
  assert.throws(() => openBook({ getItem: () => null, setItem: () => { throw new Error("full"); } }).bid("aa", "A watch", bid), /full/);
});

test("the clock reads well at every length", () => {
  assert.deepEqual([0, 61, 3599, 3600, 86399, 172800].map(clock), ["0:00", "1:01", "59:59", "1:00:00", "23:59:59", "2 days"]);
});
