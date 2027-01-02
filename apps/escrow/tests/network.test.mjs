// The page's own sender, with real proofs, against a small network in this
// process that runs the ledger's own code. Needs `npm run keys`.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import * as ledger9 from "@midnightntwrk/ledger-v9";
import { fromHex, readContract, readFirst } from "../src/chain.mjs";
import { amountCommitment, clientKey, escrow, freelancerKey, inviteKey, startedWith, testDollars } from "../src/contracts.mjs";
import { dueTo, lockedCoin } from "../src/job.mjs";
import { openProver } from "../src/prover.mjs";
import { call, checkStart, deploy, inspect } from "../src/send.mjs";
import { nodeWorker } from "./node-worker.mjs";
import { smallNetwork } from "./small-network.mjs";

const keys = new URL("../public/keys/", import.meta.url);
const random = () => crypto.getRandomValues(new Uint8Array(32));
const hex = (bytes) => Buffer.from(bytes).toString("hex");

test("the locked money is real: it comes out of one wallet and goes into the others", { skip: !existsSync(keys) && "needs npm run keys", timeout: 600_000 }, async (t) => {
  const prover = openProver({ start: nodeWorker, from: keys.href, most: 4 });
  t.after(() => prover.close());
  const network = smallNetwork();
  const ask = async (_, { body }) => Response.json(network.answer(JSON.parse(body).variables.address)), read = (address) => readContract("preview", address, ask);
  const client = network.wallet(prover), freelancer = network.wallet(prover);
  const step = async (who, contract, address, circuit, options) => { await call({ api: who.api, network: "preview", contract, address, circuit, prover, read, pause: 20, patience: 5000, ...options }); };

  const bank = await deploy({ api: client.api, network: "preview", contract: testDollars, args: [], prover, onAddress() {} });
  const color = ledger9.rawTokenType(Uint8Array.from({ length: 32 }, (_, i) => "test-dollars".charCodeAt(i) || 0), bank);
  await step(client, testDollars, bank, "take", { privateState: { freshNonce: random() }, payee: client.keys, landed: () => client.holds(color) > 0n });
  assert.equal(client.holds(color), 10_000n);

  // Everything the wallet has, so that it needs no change.
  const job = { amount: 10_000n, nonce: random() }, id = random(), [mine, theirs, invite] = [random(), random(), random()];
  const now = BigInt(Math.floor(network.time() / 1000));
  const address = await deploy({
    api: client.api, network: "preview", contract: escrow, prover, onAddress() {},
    args: [id, fromHex(color), clientKey(mine), inviteKey(invite), 0n, amountCommitment(id, job.amount, job.nonce), now + 3600n, now + 7200n, now + 9000n],
  });
  const at = async () => (await read(address)).ledger;
  const pays = { amountOpening: job, clientSecret: mine }, takes = { amountOpening: job, freelancerSecret: theirs };
  await step(client, escrow, address, "fund", { privateState: pays, landed: ({ ledger }) => ledger.phase === 1n });
  assert.equal(client.holds(color), 0n);

  // What the freelancer's page looks at before it offers the job.
  const funded = await read(address);
  const looksAt = (change = () => {}) => {
    const state = ledger9.ContractState.deserialize(funded.bytes);
    change(state);
    return inspect({ ...funded, bytes: state.serialize() }, { contract: escrow, address, coin: lockedCoin(job, fromHex(color)), color: fromHex(color), prover });
  };
  await looksAt();
  const held = (committee, threshold) => (state) => { state.maintenanceAuthority = new ledger9.ContractMaintenanceAuthority(committee, threshold, 0n); };
  await assert.rejects(looksAt(held([ledger9.signatureVerifyingKey(ledger9.sampleSigningKey())], 1)), /untouched escrow/);
  // Nobody holds a key, but no signature is asked for either, so anyone could change the rules.
  await assert.rejects(looksAt(held([], 0)), /untouched escrow/);
  await assert.rejects(looksAt((state) => {
    const other = new ledger9.ContractOperation();
    other.verifierKey = state.operation("endEarly").verifierKey;
    state.setOperation("collect", other);
  }), /untouched escrow/);
  // One that said "funded" from the start is no good either, because nobody locked any money.
  const ours = { contract: escrow, prover, args: startedWith };
  await checkStart(await readFirst("preview", address, ask), ours);
  await assert.rejects(checkStart(funded, ours), /untouched escrow/);

  await step(freelancer, escrow, address, "join", { privateState: { ...takes, inviteSecret: invite }, landed: ({ ledger }) => ledger.freelancerDigest !== 0n });
  await step(client, escrow, address, "offerSplit", { privateState: { ...pays, splitShare: 7_000n }, args: [false], landed: ({ ledger }) => ledger.splitFrom === 1n });
  await step(freelancer, escrow, address, "acceptSplit", { privateState: { ...takes, splitShare: 7_000n }, landed: ({ ledger }) => ledger.phase === 6n });
  assert.deepEqual([dueTo(job, await at(), true), dueTo(job, await at(), false)], [7_000n, 3_000n]);

  await step(freelancer, escrow, address, "collect", { privateState: takes, args: [true], coin: lockedCoin(job, fromHex(color)), payee: freelancer.keys, landed: ({ ledger }) => ledger.freelancerCollected });
  assert.equal(freelancer.holds(color), 7_000n);
  await step(client, escrow, address, "collect", { privateState: pays, args: [false], coin: lockedCoin(job, fromHex(color), 3_000n), payee: client.keys, landed: ({ ledger }) => ledger.clientCollected });
  assert.equal(client.holds(color), 3_000n);
  assert.deepEqual(network.refused, []);

  // Anybody can read the whole record of this job, and its amounts are not in it.
  const everything = network.landed.map((transaction) => transaction.toString(false)).join("\n") + hex((await read(address)).bytes);
  for (const secret of [job.nonce, mine, theirs, invite]) assert.ok(!everything.includes(hex(secret)));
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
