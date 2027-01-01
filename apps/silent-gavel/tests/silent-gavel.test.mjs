import assert from "node:assert/strict";
import { test } from "node:test";
import {
  BID_CAPACITY, bidCommitment, handoffKey, openSimulator, randomScalar, readOpenings, reserveCommitment,
} from "../src/simulator.mjs";

const bytes = (fill) => new Uint8Array(32).fill(fill);
const bid = (amount, tag) => ({ amount: BigInt(amount), nonce: bytes(tag) });
const auctionId = bytes(1);
const reserve = bid(70, 2);
const low = bid(76, 3);
const high = bid(92, 4);
const heldBack = bid(100, 5);
const commitEnd = 100;
const revealEnd = 200;
const finalizeEnd = 300;
const secret = 1234567n;
const options = {
  auctionId,
  commitDeadline: BigInt(commitEnd),
  revealDeadline: BigInt(revealEnd),
  finalizeDeadline: BigInt(finalizeEnd),
  auctioneerKey: handoffKey(secret),
  depositUnits: 100n,
  reserveDigest: reserveCommitment(auctionId, reserve.amount, reserve.nonce),
};

const digest = ({ amount, nonce }) => bidCommitment(auctionId, amount, nonce);

async function atReveal(...bids) {
  const sim = await openSimulator(options);
  for (const opening of bids) await sim.commit(opening);
  sim.advanceTo(commitEnd);
  return sim;
}

test("deployment seals the deadlines and uses distinct bid, reserve and auction domains", async () => {
  await assert.rejects(openSimulator({ ...options, revealDeadline: 100n }), /ordered/);
  await assert.rejects(openSimulator({ ...options, finalizeDeadline: BigInt(revealEnd) }), /ordered/);
  await assert.rejects(openSimulator({ ...options, auctioneerKey: handoffKey(0n) }), /identity point/);
  await assert.rejects(openSimulator({ ...options, depositUnits: 0n }), /positive/);
  await assert.rejects(openSimulator({ ...options, reserveDigest: bytes(0) }), /nonzero/);
  const sim = await openSimulator(options);
  assert.equal(sim.ledger().depositUnits, 100n);
  assert.notDeepEqual(digest(reserve), options.reserveDigest);
  assert.notDeepEqual(bidCommitment(bytes(9), low.amount, low.nonce), digest(low));
});

test("admission enforces the fixed ceiling, unique commitments, and capacity", async () => {
  const sim = await openSimulator(options);
  await assert.rejects(sim.commit(bid(0, 1)), /fixed deposit ceiling/);
  await assert.rejects(sim.commit(bid(101, 1)), /fixed deposit ceiling/);
  await assert.rejects(sim.commit(bid(80, 0)), /nonce must be nonzero/);
  assert.equal(sim.ledger().bidCount, 0n);

  for (let i = 0; i < BID_CAPACITY; i++) await sim.commit(bid(80, i + 1));
  await assert.rejects(sim.commit(bid(80, 9)), /bid capacity/);
  assert.equal(sim.ledger().bidCount, BigInt(BID_CAPACITY));

  const duplicate = await openSimulator(options);
  await duplicate.commit(low);
  await assert.rejects(duplicate.commit(low), /already accepted/);
  assert.equal(duplicate.ledger().bidCount, 1n);
});

test("compiled circuit enforces both exact deadline boundaries with the runtime clock", async () => {
  const sim = await openSimulator(options);
  sim.advanceTo(commitEnd - 1);
  await sim.commit(low);
  await sim.commit(high);
  await assert.rejects(sim.reveal(0n, low), /Reveal window is closed/);

  sim.advanceTo(commitEnd);
  await assert.rejects(sim.commit(heldBack), /Commit window is closed/);
  await sim.reveal(0n, low);
  sim.advanceTo(revealEnd - 1);
  await sim.reveal(1n, high);
  await assert.rejects(sim.finalize(reserve, readOpenings(sim.ledger(), secret)), /Reveal window has not ended/);

  sim.advanceTo(revealEnd);
  await assert.rejects(sim.reveal(1n, high), /Reveal window is closed/);
  await sim.finalize(reserve, readOpenings(sim.ledger(), secret));
  assert.equal(sim.ledger().clearingPrice, 92n);
  assert.equal(sim.ledger().finalized, true);
  await assert.rejects(sim.finalize(reserve, readOpenings(sim.ledger(), secret)), /already finalized/);
});

test("only a matching opening changes the public slot state", async () => {
  const sim = await atReveal(low, high);
  await assert.rejects(sim.reveal(2n, high), /Unknown bid slot/);
  await assert.rejects(sim.reveal(0n, high), /does not match/);
  await assert.rejects(sim.reveal(0n, { ...low, amount: 79n }), /does not match/);
  assert.equal(sim.ledger().opened.size(), 0n);
  const checked = await sim.evaluate("revealBid", { bid: low, scalar: 5n }, 0n);
  const [record] = checked.context.callProofDataTrace;
  assert.deepEqual(checked.result, []);
  assert.equal(record.publicTranscript.length > 0, true);
  await sim.reveal(0n, low);
  await assert.rejects(sim.reveal(0n, low), /already open/);
  const publicState = sim.ledger();
  assert.equal(publicState.opened.member(0n), true);
  assert.deepEqual(publicState.bids.lookup(0n), digest(low));
  assert.notDeepEqual(publicState.bids.lookup(0n), low.nonce);
  assert.equal(publicState.clearingPrice, 0n);
});

test("highest opened bid wins and unopened bids forfeit even if they were higher", async () => {
  const sim = await atReveal(low, high, heldBack);
  await sim.reveal(0n, low);
  await sim.reveal(1n, high);
  sim.advanceTo(revealEnd);
  await sim.finalize(reserve, readOpenings(sim.ledger(), secret));
  const result = sim.ledger();
  assert.equal(result.finalized, true);
  assert.equal(result.hasWinner, true);
  assert.equal(result.clearingPrice, high.amount);
  assert.deepEqual(result.winningCommitment, digest(high));
  assert.deepEqual([...result.forfeited], [2n]);
  assert.deepEqual(result.bids.lookup(0n), digest(low));
  assert.deepEqual(result.bids.lookup(2n), digest(heldBack));
  assert.equal(result.opened.member(2n), false);
});

test("equal bids use commit order even when opening order is reversed", async () => {
  const first = bid(92, 8);
  const sim = await atReveal(first, high);
  await sim.reveal(1n, high);
  await sim.reveal(0n, first);
  sim.advanceTo(revealEnd);
  await sim.finalize(reserve, readOpenings(sim.ledger(), secret));
  assert.deepEqual(sim.ledger().winningCommitment, digest(first));
});

test("compiled finalization rejects omitted, swapped, or modified admitted openings atomically", async () => {
  const sim = await atReveal(heldBack, low, high);
  await sim.reveal(1n, low);
  await sim.reveal(2n, high);
  sim.advanceTo(revealEnd);
  const [, first, second] = readOpenings(sim.ledger(), secret);
  const invalid = [[, first], [, second, first], [, first, { ...second, amount: 50n }], [, { ...first, nonce: 1n }, second]];
  for (const openings of invalid) {
    await assert.rejects(sim.finalize(reserve, openings), /every accepted opening/);
    assert.equal(sim.ledger().finalized, false);
    assert.equal(sim.ledger().forfeited.size(), 0n);
    assert.equal(sim.ledger().clearingPrice, 0n);
  }
  await sim.finalize(reserve, readOpenings(sim.ledger(), secret));
  assert.deepEqual(sim.ledger().winningCommitment, digest(high));
  assert.deepEqual([...sim.ledger().forfeited], [0n]);
});

test("reserve commitment pins the threshold and the threshold itself qualifies", async () => {
  const exact = bid(70, 7);
  const sim = await atReveal(exact);
  await sim.reveal(0n, exact);
  sim.advanceTo(revealEnd);
  await assert.rejects(sim.finalize({ ...reserve, amount: 50n }, readOpenings(sim.ledger(), secret)), /Reserve opening/);
  await assert.rejects(sim.finalize({ ...reserve, nonce: bytes(9) }, readOpenings(sim.ledger(), secret)), /Reserve opening/);
  await sim.finalize(reserve, readOpenings(sim.ledger(), secret));
  assert.equal(sim.ledger().clearingPrice, 70n);
});

test("a below-reserve auction finalizes without a winner and does not forfeit opened bids", async () => {
  const below = bid(69, 3);
  const sim = await atReveal(below);
  await sim.reveal(0n, below);
  sim.advanceTo(revealEnd);
  await sim.finalize(reserve, readOpenings(sim.ledger(), secret));
  assert.equal(sim.ledger().finalized, true);
  assert.equal(sim.ledger().hasWinner, false);
  assert.deepEqual(sim.ledger().winningCommitment, bytes(0));
  assert.equal(sim.ledger().clearingPrice, 0n);
  assert.equal(sim.ledger().forfeited.size(), 0n);
});

test("the auctioneer finalizes from the ledger and their key alone", async () => {
  const sim = await atReveal(low, high, heldBack);
  await sim.reveal(1n, high);
  await sim.reveal(0n, low);
  const openings = readOpenings(sim.ledger(), secret);
  assert.deepEqual(openings.map(({ amount }) => amount), [low.amount, high.amount]);
  // The bidder's own nonce is not what the auctioneer receives.
  assert.notDeepEqual(openings[0].nonce, low.nonce);
  sim.advanceTo(revealEnd);
  await sim.finalize(reserve, openings);
  assert.deepEqual(sim.ledger().winningCommitment, digest(high));
});

test("another key cannot read an opened bid, and equal bids look unrelated on the ledger", async () => {
  const twin = bid(76, 8);
  const sim = await atReveal(low, twin);
  await sim.reveal(0n, low);
  await sim.reveal(1n, twin);
  const state = sim.ledger();
  const [a, b] = [state.handoffs.lookup(0n), state.handoffs.lookup(1n)];
  assert.notEqual(a.maskedAmount, b.maskedAmount);
  assert.notDeepEqual(a.point, b.point);
  assert.notDeepEqual(a.digest, b.digest);
  assert.notEqual(a.maskedAmount, low.amount);
  assert.throws(() => readOpenings(state, secret + 1n));
  assert.throws(() => readOpenings(state, randomScalar()));
});

test("a bid cannot be marked opened without a usable handoff", async () => {
  const sim = await atReveal(low);
  await assert.rejects(sim.reveal(0n, low, 0n), /Handoff scalar must be nonzero/);
  assert.equal(sim.ledger().opened.size(), 0n);
  assert.equal(sim.ledger().handoffs.size(), 0n);
});

test("anyone can cancel an auction the auctioneer left unfinalized, exactly from the deadline", async () => {
  const sim = await atReveal(low, heldBack);
  await sim.reveal(0n, low);
  const openings = readOpenings(sim.ledger(), secret);
  await assert.rejects(sim.cancel(), /still has time/);
  sim.advanceTo(finalizeEnd - 1);
  await assert.rejects(sim.cancel(), /still has time/);
  sim.advanceTo(finalizeEnd);
  await assert.rejects(sim.finalize(reserve, openings), /Too late to finalize/);
  await sim.cancel();
  const state = sim.ledger();
  assert.equal(state.cancelled, true);
  assert.equal(state.finalized, false);
  assert.equal(state.hasWinner, false);
  assert.equal(state.forfeited.size(), 0n);
  await assert.rejects(sim.cancel(), /already cancelled/);
});

test("a finalized auction cannot be cancelled, and the last moment to finalize works", async () => {
  const sim = await atReveal(high);
  await sim.reveal(0n, high);
  sim.advanceTo(finalizeEnd - 1);
  await sim.finalize(reserve, readOpenings(sim.ledger(), secret));
  sim.advanceTo(finalizeEnd);
  await assert.rejects(sim.cancel(), /already finalized/);
  assert.equal(sim.ledger().clearingPrice, high.amount);
});

test("a reserve above the ceiling no longer traps the auction", async () => {
  const tooHigh = bid(150, 2);
  const sim = await openSimulator({
    ...options, reserveDigest: reserveCommitment(auctionId, tooHigh.amount, tooHigh.nonce),
  });
  sim.advanceTo(revealEnd);
  await assert.rejects(sim.finalize(tooHigh, []), /Reserve opening/);
  sim.advanceTo(finalizeEnd);
  await sim.cancel();
  assert.equal(sim.ledger().cancelled, true);
});
