import assert from "node:assert/strict";
import { test } from "node:test";
import { digestOf, readBids, sealed } from "../src/bids.mjs";
import { openBook } from "../src/book.mjs";
import { OUTCOME } from "../src/contracts.mjs";
import { publicKey } from "../src/keys.mjs";
import { clock, dueTo, phaseOf, seatsOf } from "../src/rules.mjs";
import { randomScalar } from "../src/simulator.mjs";
import { START, newBid, openAuction, random } from "./auction-on.mjs";

const hex = (bytes) => Buffer.from(bytes).toString("hex"), hexed = ({ nonce, color, value }) => ({ nonce: hex(nonce), type: hex(color), value });

test("the page only offers what the contract would accept, from opening to the last coin", async () => {
  const auction = await openAuction(), bids = [320n, 450n, 700n].map(newBid), own = [digestOf(auction.auctionId, bids[1])];
  const at = (time) => { auction.wait(time); return phaseOf(auction.now(), time); }, seats = () => seatsOf(auction.now(), own);

  let phase = at(START);
  assert.deepEqual(phase, { name: "bidding", until: START + 300 });
  assert.equal(auction.now().lot, "A watch");
  at(phase.until - 1);
  for (const bid of bids) {
    const { outputs: [{ coinInfo, recipient }], inputs } = await auction.bid(bid);
    assert.deepEqual([coinInfo, recipient.is_left, inputs], [hexed(auction.coin(bid)), false, []]);
  }
  assert.deepEqual(seats().map(({ state, mine }) => `${state}${mine >= 0 ? "*" : ""}`).slice(0, 4), ["sealed", "sealed*", "sealed", "empty"]);

  phase = at(at(phase.until).until);
  assert.equal(phase.name, "opening");
  at(phase.until - 1);
  for (const slot of [0, 1]) await auction.open(slot, bids[slot]);
  assert.deepEqual(readBids(auction.now(), auction.secret), new Map([[0, sealed(bids[0])], [1, sealed(bids[1])]]));
  phase = at(at(phase.until).until);
  assert.equal(phase.name, "closing");
  at(phase.until - 1);
  assert.deepEqual(dueTo(auction.now(), seats(), true), []);
  await auction.close();
  assert.equal(phaseOf(auction.now(), phase.until).name, "done");
  assert.deepEqual([auction.now().outcome, auction.now().clearingPrice, auction.now().winningSlot], [OUTCOME.SOLD, 450n, 1n]);
  assert.deepEqual(seats().map(({ state }) => state).slice(0, 4), ["opened", "won", "lost", "empty"]);

  // The winner has nothing to collect. The host gets that coin, the others their own.
  const due = (hosting, bid) => dueTo(auction.now(), seatsOf(auction.now(), bid ? [digestOf(auction.auctionId, bid)] : []), hosting).map(({ index }) => index);
  assert.deepEqual([due(true), due(false, bids[0]), due(false, bids[1]), due(false, bids[2])], [[1], [0], [], [2]]);
  const paid = await auction.collect(1);
  assert.deepEqual([paid.inputs.map(({ nonce, value }) => [nonce, value]), paid.outputs.map(({ coinInfo, recipient }) => [coinInfo.value, recipient.is_left])], [[[hexed(auction.coin(bids[1])).nonce, 450n]], [[450n, true]]]);
  for (const slot of [0, 2]) assert.equal((await auction.takeBack(slot, bids[slot])).outputs[0].coinInfo.value, bids[slot].amount);
  assert.deepEqual([due(true), due(false, bids[0]), due(false, bids[2]), auction.now().collected.size()], [[], [], [], 3n]);
});

test("nobody can bluff, peek, leave somebody out or take money that isn't theirs", async () => {
  const auction = await openAuction({ lowest: 250n }), [ann, ben, cleo] = [300n, 300n, 900n].map(newBid), record = auction.now();
  await assert.rejects(auction.bid(newBid(0n)), /more than nothing/);
  for (const bid of [ann, ben, cleo]) await auction.bid(bid);
  for (const taken of [() => auction.takeBack(0, ann), () => auction.collect(0)]) await assert.rejects(taken(), /locked until the auction is over/);
  await assert.rejects(auction.open(0, ann), /can't be opened now/);

  auction.wait(record.commitDeadline);
  await assert.rejects(auction.bid(newBid(5n)), /Bidding is closed/);
  await assert.rejects(auction.open(0, { ...ann, amount: 301n }), /isn't the bid that was sealed/);
  await assert.rejects(auction.open(5, ann), /no bid in this place/);
  for (const [slot, bid] of [ann, ben, cleo].entries()) await auction.open(slot, bid);
  await assert.rejects(auction.open(0, ann), /already open/);
  assert.throws(() => readBids(auction.now(), randomScalar()), "Another key reads nothing.");
  await assert.rejects(auction.close(), /still have time/);

  auction.wait(record.revealDeadline);
  const read = readBids(auction.now(), auction.secret), honest = [0, 1, 2].map((slot) => read.get(slot)), none = { amount: 0n, seal: 0n }, eight = (...bids) => Array.from({ length: 8 }, (_, i) => bids[i] ?? none);
  for (const openedBids of [eight(honest[0], honest[1]), eight(honest[0], honest[1], { ...honest[2], amount: 1n }), eight(honest[1], honest[0], honest[2])]) await assert.rejects(auction.close({ openedBids }), /count every opened bid/);
  await assert.rejects(auction.close({ reserve: { ...auction.reserve, amount: 1n } }), /isn't the lowest price/);
  await auction.close();
  assert.deepEqual([auction.now().clearingPrice, auction.now().winningSlot], [900n, 2n]);
  await assert.rejects(auction.close(), /already over/);
  await assert.rejects(auction.abandon(), /already over/);

  // The host has read the losing bids, and still can't touch their money. The winner can't take theirs back.
  await assert.rejects(auction.collect(0), /goes back to its bidder/);
  await assert.rejects(auction.takeBack(0, honest[0], { bidSecret: random() }), /Only its bidder/);
  await assert.rejects(auction.takeBack(0, ben), /isn't the bid that was sealed/);
  await assert.rejects(auction.takeBack(2, cleo), /goes to the host/);
  await assert.rejects(auction.collect(2, { hostSecret: randomScalar() }), /Only the host/);
  await assert.rejects(auction.collect(2, { theBid: { ...honest[2], amount: 901n } }), /isn't the bid that was sealed/);
  await assert.rejects(auction.takeBack(7, ann), /no bid in this place/);
  await auction.collect(2);
  await assert.rejects(auction.collect(2), /already been collected/);
  await auction.takeBack(0, ann);
  await assert.rejects(auction.takeBack(0, ann), /already been collected/);
});

test("no call gives a losing amount away, or the secret behind it", async () => {
  // Amounts that no other number in the record looks like.
  const auction = await openAuction({ lowest: 0x10203040n }), [lower, best] = [0x2a3b4c5dn, 0x3a4b5c6dn].map(newBid), said = [];
  const heard = async (call) => { said.push((await call).publicTranscript); };
  for (const bid of [lower, best]) await heard(auction.bid(bid));
  auction.wait(auction.now().commitDeadline);
  for (const [slot, bid] of [lower, best].entries()) await heard(auction.open(slot, bid));
  auction.wait(auction.now().revealDeadline);
  await heard(auction.close());
  await heard(auction.collect(1));
  await heard(auction.takeBack(0, lower));
  // The ledger writes numbers with the lowest byte first.
  const bytes = (number, length) => Uint8Array.from({ length }, (_, i) => Number((number >> BigInt(8 * i)) & 255n));
  const every = JSON.stringify(said, (_, value) => value instanceof Uint8Array ? hex(value) : typeof value === "bigint" ? String(value) : value);
  const shows = (number, length = 4) => every.includes(hex(bytes(number, length))) || every.includes(String(number));
  assert.equal(said.length, 7);
  assert.ok(shows(best.amount), "The winning price is public.");
  for (const secret of [lower.amount, auction.reserve.amount]) assert.ok(!shows(secret));
  for (const secret of [sealed(lower).seal, sealed(best).seal, auction.reserve.seal, lower.scalar, auction.secret]) assert.ok(!shows(secret, 32));
  for (const { secret } of [lower, best]) assert.ok(!every.includes(hex(secret)));
});

test("the earlier bid wins a tie, and below the lowest price everybody gets their money back", async () => {
  for (const [lowest, outcome, price] of [[300n, OUTCOME.SOLD, 300n], [301n, OUTCOME.UNSOLD, 0n]]) {
    const auction = await openAuction({ lowest }), bids = [newBid(300n), newBid(300n)];
    for (const bid of bids) await auction.bid(bid);
    auction.wait(auction.now().commitDeadline);
    for (const slot of [1, 0]) await auction.open(slot, bids[slot]);
    auction.wait(auction.now().revealDeadline);
    await auction.close();
    assert.deepEqual([auction.now().outcome, auction.now().clearingPrice, auction.now().winningSlot], [outcome, price, 0n]);
    if (outcome === OUTCOME.UNSOLD) { await assert.rejects(auction.collect(0), /goes back to its bidder/); await auction.takeBack(0, bids[0]); }
    await auction.takeBack(1, bids[1]);
  }
});

test("eight bids fit and a ninth doesn't", async () => {
  const auction = await openAuction(), bids = Array.from({ length: 8 }, (_, i) => newBid(BigInt(200 + i)));
  for (const bid of bids) await auction.bid(bid);
  await assert.rejects(auction.bid(newBid(999n)), /eight places are taken/);
  auction.wait(auction.now().commitDeadline);
  for (const [slot, bid] of bids.entries()) await auction.open(slot, bid);
  auction.wait(auction.now().revealDeadline);
  await auction.close();
  assert.deepEqual([auction.now().clearingPrice, auction.now().winningSlot], [207n, 7n]);
});

test("an auction the host leaves can be ended by anyone, not before, and frees every coin", async () => {
  const auction = await openAuction({ minutes: 1440 }), bid = newBid(500n), { finalizeDeadline } = auction.now();
  await auction.bid(bid);
  auction.wait(finalizeDeadline - 1n);
  assert.equal(phaseOf(auction.now(), auction.time()).name, "pause");
  await assert.rejects(auction.abandon(), /still has time/);
  const late = phaseOf(auction.now(), Number(finalizeDeadline)).until;
  auction.wait(late);
  assert.equal(phaseOf(auction.now(), late).name, "abandoned");
  await assert.rejects(auction.close(), /time to close this auction is over/);
  await auction.abandon();
  assert.equal(phaseOf(auction.now(), late).name, "cancelled");
  await assert.rejects(auction.collect(0), /goes back to its bidder/);
  await auction.takeBack(0, bid);
});

test("the browser's own notes come back as they were, and a browser that can't keep them says so", () => {
  const kept = new Map(), storage = { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value) };
  const reserve = { amount: 100n, seal: 2n ** 250n }, bid = newBid(7n);
  openBook(storage).host("aa", { lot: "A watch", secret: 2n ** 251n, reserve });
  openBook(storage).bid("aa", "A watch", bid);
  openBook(storage).bid("bb", "A ring", bid);
  assert.deepEqual(openBook(storage).of("aa"), { lot: "A watch", host: { secret: 2n ** 251n, reserve }, bids: [bid] });
  assert.deepEqual(openBook(storage).all().map(({ address, lot }) => [address, lot]), [["aa", "A watch"], ["bb", "A ring"]]);
  openBook(storage).forget("aa");
  assert.deepEqual(openBook(storage).of("aa"), { bids: [] });
  assert.throws(() => openBook({ getItem: () => null, setItem: () => { throw new Error("full"); } }).bid("aa", "A watch", bid), /full/);
});

test("a wallet's address is read whole or not at all", () => {
  assert.equal(publicKey("ab".repeat(32)), "ab".repeat(32));
  assert.throws(() => publicKey("mn_shield-cpk_preview1qqqq"), /can’t read/);
});

test("the clock reads well at every length", () => {
  assert.deepEqual([0, 61, 3599, 3600, 86399, 172800].map(clock), ["0:00", "1:01", "59:59", "1:00:00", "23:59:59", "2 days"]);
});
