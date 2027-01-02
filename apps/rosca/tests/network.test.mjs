// The page's own sender, with real proofs, against a small network in this
// process that runs the ledger's own code. Needs `npm run keys`.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { rawTokenType } from "@midnightntwrk/ledger-v9";
import { readContract } from "../src/chain.mjs";
import { pureCircuits, realCircle, testDollars } from "../src/contracts.mjs";
import { openProver } from "../src/prover.mjs";
import { call, deploy } from "../src/send.mjs";
import { choose, makeSeat, nameNumber, places, quotient, readCircle, receiptsOf, sealNumber, secretNumber, titleBytes } from "../src/seats.mjs";
import { listen, random } from "./circle-on.mjs";
import { nodeWorker } from "./node-worker.mjs";
import { smallNetwork } from "./small-network.mjs";

const keys = new URL("../public/keys/", import.meta.url), fromHex = (hex) => Uint8Array.from(Buffer.from(hex, "hex"));

test("two people save together with real proofs, and one of them proves it to a lender", { skip: !existsSync(keys) && "needs npm run keys", timeout: 900_000 }, async (t) => {
  const prover = openProver({ start: nodeWorker, from: keys.href, most: 3 }), network = smallNetwork();
  t.after(() => prover.close());
  listen(t, network);
  const person = (name, number) => ({ name, number, secret: random(), draw: secretNumber(), wallet: network.wallet(prover) });
  const ada = person("Ada Moon", 0), bo = person("Bo Night", 1), key = { link: secretNumber(), amount: 750n }, seconds = () => BigInt(Math.floor(network.time() / 1000));
  const send = (who, contract, address, options) => call({ api: who.wallet.api, network: "preview", contract, address, prover, pause: 50, ...options });

  // The free test dollars, from a contract of our own here.
  const dollars = await deploy({ api: ada.wallet.api, network: "preview", contract: testDollars, prover, onAddress() {}, args: [] });
  const color = rawTokenType(Uint8Array.from({ length: 32 }, (_, i) => "test-dollars".charCodeAt(i) || 0), dollars);
  await send(bo, testDollars, dollars, { calls: [{ circuit: "take", args: [], privateState: { freshNonce: random(), payTo: { bytes: fromHex(bo.wallet.keys.coinPublicKey) } } }], payees: [bo.wallet.keys], landed: () => bo.wallet.holds(color) > 0n });
  assert.equal(bo.wallet.holds(color), 10_000n);

  const seat = (who) => makeSeat({ name: who.name, secret: who.secret, number: who.number, link: key.link, wallet: who.wallet.keys });
  const first = await seat(ada);
  const address = await deploy({ api: ada.wallet.api, network: "preview", contract: realCircle, prover, onAddress() {}, args: [fromHex(color), titleBytes("Sunday Savers"), pureCircuits.termsKey(key.amount, key.link), 2n, 3600n, pureCircuits.seatKey(first.seat), first.note, sealNumber(ada.draw, 0)] });
  const read = async () => (await readContract("preview", address)).ledger, view = async () => readCircle(await read(), key);
  const second = await seat(bo);
  await send(bo, realCircle, address, { calls: [{ circuit: "join", args: [second.note], privateState: { ...key, memberSecret: bo.secret, mySeat: second.seat, myNumber: bo.draw } }], landed: ({ ledger }) => ledger.joined === 2n });
  // Both at the same moment. One of them lands first, and the other has to work the draw out again.
  const steps = [];
  await Promise.all([ada, bo].map((who) => send(who, realCircle, address, {
    calls: ({ ledger }) => [{ circuit: "show", args: [BigInt(who.number), seconds()], privateState: { myNumber: who.draw, quotient: quotient(ledger, who.draw) } }],
    landed: ({ ledger }) => ledger.shown.member(BigInt(who.number)), onStep: (step) => steps.push(step),
  })));
  assert.ok(steps.includes("again"));
  assert.deepEqual(network.refused, []);

  const now = await view(), round = now.rounds.find(({ receiver }) => receiver === 0), [me, them] = [now.seats[1], now.seats[0]];
  await send(bo, realCircle, address, {
    calls: ({ ledger }) => [{ circuit: "pay", args: [BigInt(round.round), seconds()], privateState: { ...key, memberSecret: bo.secret, mySeat: me.seat, seatPath: ledger.seatTree.findPathForLeaf(me.leaf), theirSeat: them.seat, coinNonce: random() } }],
    payees: [them], landed: ({ ledger }) => ledger.paid.member(round.payments[0].tag),
  });
  assert.deepEqual([ada, bo].map(({ wallet }) => wallet.holds(color)), [750n, 9_250n]);

  const question = { name: "bo night", minimum: 700n, since: 0n, nonce: random() }, asked = [nameNumber(question.name), question.minimum, question.since, question.nonce];
  const picked = choose(receiptsOf(await view(), await read(), me), question);
  await send(bo, realCircle, address, {
    calls: ({ ledger }) => [{ circuit: "prove", args: asked, privateState: { memberSecret: bo.secret, chosen: places(ledger, picked) } }],
    landed: ({ ledger }) => ledger.answers.member(pureCircuits.questionKey(...asked)),
  });
  assert.deepEqual(network.refused, []);

  const everything = network.landed.map((transaction) => transaction.toString(false)).join("\n") + Buffer.from((await readContract("preview", address)).bytes).toString("hex");
  for (const hidden of [ada.secret, bo.secret, question.nonce, fromHex(key.link.toString(16).padStart(62, "0"))]) assert.ok(!everything.includes(Buffer.from(hidden).toString("hex")));
});

test("a question the test network leaves unanswered is asked once more", async () => {
  let asked = 0;
  const silent = async () => { asked++; throw new DOMException("signal timed out", "TimeoutError"); };
  await assert.rejects(readContract("preview", "00", silent), /isn’t answering/);
  assert.equal(asked, 2);
  asked = 0;
  const late = async () => (asked ? Response.json({ data: { contract: null } }) : silent());
  await assert.rejects(readContract("preview", "00", late), /no contract at this address/);
});
