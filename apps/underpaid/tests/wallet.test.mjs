import assert from "node:assert/strict";
import { test } from "node:test";
import { ProviderFailedError } from "@midnightntwrk/midnight-js-contracts";
import { WalletFailure, patient } from "../src/patience.mjs";
import { Expected, explain } from "../src/reasons.mjs";

const PENDING = "A transaction is already pending. Wait for it to confirm or expire before requesting another.";
const quick = { pause: 1 };
// Midnight.js hides a wallet's answer behind its own error, without the code.
const throughMidnightJs = (method, work) => work().catch((error) => { throw new ProviderFailedError(method, "join", new Error(`Error: ${error.message}`)); });
const said = async (t, work) => {
  t.mock.method(console, "warn", () => {});
  return explain(await work().then(() => assert.fail("nothing failed"), (error) => error));
};
const failing = (method, error, name = "balanceUnsealedTransaction") => {
  const { wallet, run } = patient({ [name]: async () => { throw error; } }, { ...quick, patience: 0 });
  return () => run(() => throughMidnightJs(method, () => wallet[name]("00")));
};

test("a wallet still busy with the last transaction is asked again", async () => {
  let asked = 0, waited = 0;
  const api = { async balanceUnsealedTransaction(tx) { assert.equal(this, api); if ((asked += 1) < 3) throw new Error(PENDING); return { tx: `${tx}+fee` }; } };
  const { wallet, run } = patient(api, { ...quick, onWait: () => { waited += 1; } });
  assert.deepEqual(await run(() => wallet.balanceUnsealedTransaction("00")), { tx: "00+fee" });
  assert.deepEqual([asked, waited], [3, 2]);
});

test("any other refusal ends at once, and a busy wallet is not asked forever", async (t) => {
  let asked = 0;
  const { wallet, run } = patient({ balanceUnsealedTransaction: async () => { asked += 1; throw new Error("No"); } }, quick);
  await assert.rejects(run(() => wallet.balanceUnsealedTransaction("00")), WalletFailure);
  assert.equal(asked, 1);
  assert.match(await said(t, failing("balanceTx", new Error(PENDING))), /still finishing your last transaction/);
  assert.match(await said(t, failing("balanceTx", new Error("Your DUST isn't spendable yet"))), /still finishing your last transaction/);
});

test("each way a wallet can fail is told apart", async (t) => {
  assert.match(await said(t, failing("balanceTx", new Error("Insufficient funds"))), /too little test DUST/);
  assert.match(await said(t, failing("balanceTx", Object.assign(new Error("No"), { code: "Rejected" }))), /did not go ahead/);
  assert.match(await said(t, failing("balanceTx", new Error("User declined"))), /did not go ahead/);
  assert.match(await said(t, failing("balanceTx", new Error("Locked"))), /couldn’t add the fee/);
  // The network may be the one that refused, so nothing is promised.
  assert.match(await said(t, failing("submitTx", new Error("The node rejected it"), "submitTransaction")), /didn’t go through/);
  assert.match(await said(t, failing("submitTx", Object.assign(new Error("No"), { code: "Rejected" }), "submitTransaction")), /did not go ahead/);
});

test("a wallet that can't make the proof is not taken for a person who said no", async (t) => {
  const { wallet, run } = patient({ getProvingProvider: async () => ({ check: async () => [], prove: async () => { throw new Error("out of memory"); } }) });
  const prover = await wallet.getProvingProvider({});
  assert.deepEqual(await prover.check(), []);
  assert.match(await said(t, () => run(() => throughMidnightJs("proveTx", () => prover.prove()))), /couldn’t make the proof/);
  // An earlier failure is not blamed for the next one.
  assert.match(await said(t, () => run(async () => { throw new Error("failed assert: This group is closed to new people"); })), /closed before you could join/);
});

test("words written for the reader are kept", () => assert.equal(explain(new Expected("Pick the file you saved.")), "Pick the file you saved."));
