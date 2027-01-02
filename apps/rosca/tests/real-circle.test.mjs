// The rules of a real circle, on the ledger's own code. Needs `npm run keys`.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { after, before, test } from "node:test";
import { readContract, readFirst } from "../src/chain.mjs";
import { pureCircuits, realCircle, startedWith } from "../src/contracts.mjs";
import { answerLink, askLink, circleLink, readLink } from "../src/links.mjs";
import { openProver } from "../src/prover.mjs";
import { checkStart, inspect } from "../src/send.mjs";
import { choose, isFresh, nameNumber, readCircle, secretNumber, seatFor } from "../src/seats.mjs";
import * as ledger9 from "@midnightntwrk/ledger-v9";
import { circleOn, random } from "./circle-on.mjs";
import { nodeWorker } from "./node-worker.mjs";
import { smallNetwork } from "./small-network.mjs";

const keys = new URL("../public/keys/", import.meta.url), options = { skip: !existsSync(keys) && "needs npm run keys" };
let prover;
before(() => { prover = openProver({ start: nodeWorker, from: keys.href, most: 1 }); });
after(() => prover.close());

test("everybody gets a turn, and everybody pays whoever's turn it is", options, async (t) => {
  const network = smallNetwork(), circle = await circleOn(t, network, prover), [ada, bo, cy] = circle.people;
  let now = await circle.view();
  assert.deepEqual([now.title, now.size, now.seats.map(({ name }) => name), now.ready], ["Sunday Savers", 3, ["Ada Moon"], false]);
  assert.ok(isFresh(await circle.read()));
  await assert.rejects(circle.show(ada), /Not everybody has joined/);
  await assert.rejects(circle.pay(ada, 1), /hasn't started/);
  await assert.rejects(circle.join(bo, { number: 2 }), /just taken this seat/);
  await assert.rejects(circle.join(bo, { amount: 51n }), /invitation is for another circle/);
  await assert.rejects(circle.join(bo, { memberSecret: cy.secret }), /just taken this seat/);
  await circle.join(bo);
  await circle.join(cy);
  assert.ok(isFresh(await circle.read()));
  await assert.rejects(circle.join({ ...cy, secret: random() }, { number: 3 }), /full/);

  await circle.show(ada);
  await assert.rejects(circle.show(ada), /already been shown/);
  await assert.rejects(circle.show(bo, { number: secretNumber() }), /isn't the number this seat sealed/);
  await circle.show(cy);
  await assert.rejects(circle.show(bo, { at: circle.stamp() - 1200n }), /more than fifteen minutes ago/);
  await circle.show(bo);
  now = await circle.view();
  const order = now.rounds.map(({ receiver }) => receiver);
  assert.deepEqual([...order].sort(), [0, 1, 2]);
  assert.deepEqual(order, [0, 1, 2].map((i) => (order[0] + i) % 3));

  const [first, second, third] = order.map((number) => circle.people[number]);
  await assert.rejects(circle.pay(first, 1), /your turn, so you don't pay/);
  await assert.rejects(circle.pay(second, 1, { to: third.number }), /isn't their turn/);
  await assert.rejects(circle.pay(second, 1, { amount: 1n }), /isn't what this circle agreed on/);
  await assert.rejects(circle.pay(second, 1, { as: third }), /don't have a seat/);
  await assert.rejects(circle.pay(second, 4, { to: third.number }), /no such round/);
  await circle.pay(second, 1);
  await assert.rejects(circle.pay(second, 1), /already paid for this round/);
  await circle.pay(second, 3); // Early is fine.
  network.advance(3_601_000);
  await circle.pay(third, 1);
  now = await circle.view();
  assert.deepEqual(now.rounds[0].payments.map(({ from, late }) => [from, late]), [second.number, third.number].sort().map((from) => [from, from === third.number]));

  // Only payments that were on time count for the record.
  assert.equal((await circle.receipts(second)).length, 2);
  assert.equal((await circle.receipts(third)).length, 0);
});

test("payments on time add up to a yes, and every shortcut is refused", options, async (t) => {
  const network = smallNetwork(), circle = await circleOn(t, network, prover);
  await circle.start();
  const order = (await circle.view()).rounds.map(({ receiver }) => circle.people[receiver]), [me, friend, other] = order;
  await circle.pay(me, 2);
  await circle.pay(me, 3);
  await circle.pay(friend, 1);
  const since = circle.stamp() - 86_400n, ask = (minimum, more = {}) => ({ name: me.name.toUpperCase(), minimum, since, nonce: random(), ...more });
  const mine = await circle.receipts(me), theirs = await circle.receipts(friend), question = ask(100n);
  assert.deepEqual([mine.length, theirs.length], [2, 1]);
  assert.equal(choose(mine, ask(101n)), undefined);
  await assert.rejects(circle.prove(me, ask(101n), { picked: mine }), /don't add up/);
  await assert.rejects(circle.prove(me, question, { picked: [mine[0], mine[0]] }), /counts only once/);
  await assert.rejects(circle.prove(me, question, { picked: [mine[0], theirs[0]] }), /isn't yours/);
  await assert.rejects(circle.prove(me, question, { picked: [{ ...mine[0], amount: 100n }] }), /isn't yours/);
  await assert.rejects(circle.prove(me, question, { as: other }), /isn't yours/);
  await assert.rejects(circle.prove(friend, ask(50n), { picked: theirs }), /isn't yours/); // His payment, my name.
  await assert.rejects(circle.prove(me, ask(100n, { since: circle.stamp() + 60n }), { picked: mine }), /too old/);
  await circle.prove(me, question);
  await assert.rejects(circle.prove(me, question), /already been answered/);
  const { answers } = await circle.read(), key = ({ name, minimum, since: from, nonce }) => pureCircuits.questionKey(nameNumber(name), minimum, from, nonce);
  assert.ok(answers.member(key(question)) && !answers.member(key({ ...question, minimum: 99n })));
  // A circle that had this yes in it from the start is no good, because nobody paid for it.
  const ours = { contract: realCircle, prover, args: startedWith };
  await checkStart(await readFirst("preview", circle.address), ours);
  await assert.rejects(checkStart(await readContract("preview", circle.address), ours), /isn’t a circle from this page/);
});

test("two to eight people fit, at a sensible pace", options, async (t) => {
  const network = smallNetwork(), eight = await circleOn(t, network, prover, { names: Array.from({ length: 8 }, (_, i) => `Person ${i + 1}`) });
  await eight.start();
  const { rounds } = await eight.view();
  assert.deepEqual(rounds.map(({ receiver }) => receiver).sort(), [0, 1, 2, 3, 4, 5, 6, 7]);
  const payer = eight.people[rounds[0].receiver];
  for (let round = 2; round <= 8; round++) await eight.pay(payer, round);
  const receipts = await eight.receipts(payer);
  assert.equal(receipts.length, 7);
  await eight.prove(payer, { name: payer.name, minimum: 300n, since: 0n, nonce: random() }); // Six at a time.
  assert.equal(choose(receipts, { minimum: 301n, since: 0n }), undefined);
  await assert.rejects(circleOn(t, network, prover, { names: ["Just me"] }), /two to eight people/);
  await assert.rejects(circleOn(t, network, prover, { pace: 60n }), /half an hour/);
});

test("only the link opens a circle, and a doctored one is spotted", options, async (t) => {
  const network = smallNetwork(), circle = await circleOn(t, network, prover), [ada] = circle.people, { bytes } = await readContract("preview", circle.address);
  const record = await circle.read();
  assert.equal(seatFor(await circle.view(), ada.secret).name, "Ada Moon");
  assert.equal(seatFor(await circle.view(), random()), undefined);
  await assert.rejects(readCircle(record, { ...circle.key, link: secretNumber() }), /doesn’t belong to this circle/);
  await assert.rejects(readCircle(record, { ...circle.key, amount: 5n }), /doesn’t belong to this circle/);
  // No name and no amount is public.
  assert.ok(!Buffer.from(bytes).includes("Ada Moon") && Buffer.from(bytes).includes("Sunday Savers"));

  // Whoever opens a circle writes its first record, so that gets a look too.
  const fakes = {
    payment: { paid: { ...record.paid, isEmpty: () => false } }, receipt: { receipts: { ...record.receipts, firstFree: () => 1n } }, start: { startedAt: 5n }, number: { total: 9n },
    // The locked note says Ada's wallet, and the contract would pay another.
    wallet: { seats: { lookup: () => 5n } },
  };
  for (const [name, change] of Object.entries(fakes)) await assert.rejects(readCircle({ ...copy(record), ...change }, circle.key), /doesn’t add up/, name);

  const looksAt = (change = () => {}) => {
    const state = ledger9.ContractState.deserialize(bytes);
    change(state);
    return inspect({ bytes: state.serialize() }, { contract: realCircle, prover });
  };
  await looksAt();
  const held = (committee, threshold) => (state) => { state.maintenanceAuthority = new ledger9.ContractMaintenanceAuthority(committee, threshold, 0n); };
  await assert.rejects(looksAt(held([ledger9.signatureVerifyingKey(ledger9.sampleSigningKey())], 1)), /isn’t a circle/);
  await assert.rejects(looksAt(held([], 0)), /isn’t a circle/); // Nobody holds a key, but anyone could change it.
  await assert.rejects(looksAt((state) => {
    const other = new ledger9.ContractOperation();
    other.verifierKey = state.operation("join").verifierKey;
    state.setOperation("pay", other);
  }), /isn’t a circle/);
});
/** The record as a plain object, so a test can change a part of it. */
const copy = (record) => Object.fromEntries(Object.keys(record).map((key) => [key, record[key]]));

test("links survive the trip, and damaged ones say so", () => {
  const key = { link: secretNumber(), amount: 250n }, address = "ab".repeat(32), question = { name: "Zoë Ngũgĩ", minimum: 500n, since: 1_790_000_000n, nonce: random() };
  const hash = (link) => new URL(link).hash;
  assert.deepEqual(readLink(hash(circleLink("http://x/", address, key))), { address, key });
  assert.deepEqual(readLink(hash(askLink("http://x/", question))), { question });
  assert.deepEqual(readLink(hash(answerLink("http://x/", address, question))), { address, question });
  // The link to an answer doesn't open the circle.
  assert.ok(!answerLink("http://x/", address, question).includes("key="));
  assert.equal(readLink("#try"), undefined);
  for (const broken of [`#circle=${address}`, `#circle=${address.slice(4)}&key=abc`, hash(circleLink("http://x/", address, key)).slice(0, -5), hash(askLink("http://x/", question)).slice(0, -9)]) assert.deepEqual(readLink(broken), { broken: true });
});
