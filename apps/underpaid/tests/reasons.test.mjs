import assert from "node:assert/strict";
import { before, mock, test } from "node:test";
import { openProver } from "../src/prover.mjs";
import { Expected, WalletFailure, explain } from "../src/reasons.mjs";
import { connectWallet } from "../src/midnight-wallet.mjs";
import { addFee } from "../src/send.mjs";

const coded = (code, message = "No") => Object.assign(new Error(message), { code });
before(() => mock.method(console, "warn", () => {}));
const said = (step, cause) => explain(new WalletFailure(step, cause));

test("each way a wallet can stop a transaction is told apart", () => {
  const PENDING = new Error("A transaction is already pending. Wait for it to confirm or expire before requesting another.");
  for (const [cause, words] of [
    [PENDING, /still finishing your last transaction, so nothing was sent/],
    [new Error("Insufficient Funds: could not balance dust"), /too little test DUST/],
    [new Error("Transaction rejected: insufficient dust"), /too little test DUST/],
    [coded("Rejected"), /did not go ahead, so nothing was sent/],
    [new Error("User declined"), /did not go ahead, so nothing was sent/],
    [coded("Disconnected"), /disconnected, so nothing was sent\. Connect it again/],
    [coded("InternalError", "r is undefined"), /could not add the fee, so nothing was sent/],
    [undefined, /could not add the fee/],
  ]) assert.match(said("fee", cause), words);
});

test("once a transaction may have left, the page never says that nothing was sent", () => {
  for (const cause of [new Error("The node rejected it"), new Error("Failed to fetch"), coded("Disconnected"), undefined]) {
    assert.doesNotMatch(said("send", cause), /nothing was sent/);
    assert.match(said("send", cause), /within a few minutes/);
  }
  assert.match(said("send", coded("Rejected")), /did not go ahead/);
});

test("a wallet that won't connect, or is on another network, says so", async () => {
  const connecting = async (connect) => explain(await connectWallet({ connect }).then(() => assert.fail("connected"), (error) => error));
  assert.match(await connecting(async () => { throw coded("Rejected"); }), /Allow this page in the wallet/);
  assert.match(await connecting(async () => { throw new Error("x is not a function"); }), /Check that it is unlocked/);
  assert.match(await connecting(async () => ({ getConfiguration: async () => ({ networkId: "mainnet" }) })), /on mainnet\. Switch it to Preview/);
});

test("the contract's refusals, and words written for the reader, come out plainly", () => {
  assert.match(explain(new Error("failed assert: This group is closed to new people")), /closed before you could join/);
  assert.equal(explain(new Error("failed assert: A group needs at least three people")), "A group needs at least three people.");
  assert.equal(explain(new Expected("Pick the file you saved.")), "Pick the file you saved.");
});

test("a wallet still busy with the last transaction is asked again, and any other refusal ends at once", async () => {
  let asked = 0;
  const steps = [], quick = { pause: 1 };
  const busy = { async balanceUnsealedTransaction(tx) { assert.equal(this, busy); if ((asked += 1) < 3) throw new Error("A transaction is already pending."); return { tx: `${tx}+fee` }; } };
  assert.deepEqual(await addFee(busy, "00", (step) => steps.push(step), quick), { tx: "00+fee" });
  assert.deepEqual([asked, steps], [3, ["waiting", "waiting"]]);
  asked = 0;
  assert.equal(await addFee(busy, "00", () => {}, { ...quick, holds: async () => false }), undefined);
  assert.equal(asked, 1, "nobody approves a transaction that can't land any more");
  asked = 0;
  await assert.rejects(addFee({ balanceUnsealedTransaction: async () => { asked += 1; throw new Error("No"); } }, "00", () => {}, quick), WalletFailure);
  assert.equal(asked, 1);
});

/** A worker that answers each job with what `answer` returns. */
function fakeWorker(answer) {
  const target = new EventTarget();
  const tell = (data) => target.dispatchEvent(Object.assign(new Event("message"), { data }));
  const worker = {
    addEventListener: target.addEventListener.bind(target),
    postMessage({ id, job }) { queueMicrotask(() => { const reply = answer(job); if (reply === "crash") target.dispatchEvent(new Event("error")); else tell({ id, ...reply }); }); },
    terminate() { worker.ended = true; },
  };
  queueMicrotask(() => tell({ ready: true }));
  return worker;
}

test("a prover that breaks says so and the next try gets a new one", async () => {
  const answers = [() => "crash", () => ({ error: "unreachable" }), () => ({ error: "Failed to fetch" }), () => ({ value: "proof" })];
  const workers = [];
  const prover = openProver({ from: "", start: () => { const worker = fakeWorker(answers[workers.length]); workers.push(worker); return worker; } });
  // Two jobs at once: neither may be left waiting for a worker that is gone.
  const both = await Promise.allSettled([prover.prove(), prover.check()]);
  for (const { reason } of both) assert.match(reason.message, /could not make the proof, so nothing was sent/);
  await assert.rejects(prover.prove(), /could not make the proof/);
  await assert.rejects(prover.lookupKey("join"), /files for making the proof could not be loaded/);
  assert.equal(await prover.prove(), "proof");
  assert.equal(await prover.prove(), "proof");
  assert.deepEqual(workers.map(({ ended }) => Boolean(ended)), [true, true, true, false]);
});

test("a wallet with a request still open says so", () => {
  assert.match(explain(new WalletFailure("connect", new Error("Connection request already pending — please wait"))), /already has a request open/);
});
