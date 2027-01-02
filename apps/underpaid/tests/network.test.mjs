// The page's own sender, with real proofs, against a small network in this
// process. Needs `npm run keys`.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { gunzipSync } from "node:zlib";
import { createConstructorContext } from "@midnight-ntwrk/compact-runtime";
import * as ledger9 from "@midnightntwrk/ledger-v9";
import { check, prove } from "@midnightntwrk/zkir-v3";
import { Contract } from "../managed/underpaid/contract/index.js";
import { readChain } from "../src/chain.mjs";
import { witnesses } from "../src/contract.mjs";
import { Room } from "../src/room.mjs";
import { call } from "../src/send.mjs";
import { smallNetwork } from "./small-network.mjs";

const keys = new URL("../public/keys/", import.meta.url);
const file = async (name) => new Uint8Array(await readFile(new URL(name, keys)));
const material = {
  lookupKey: async (circuit) => ({ proverKey: new Uint8Array(gunzipSync(await file(`${circuit}.prover.packed`))), verifierKey: await file(`${circuit}.verifier`), ir: await file(`${circuit}.bzkir`) }),
  getParams: (k) => file(`params-${k}`),
};
const prover = { lookupKey: material.lookupKey, check: (input) => check(input, material), prove: (input, _circuit, binding) => prove(input, material, binding) };

async function world() {
  const network = smallNetwork();
  const { currentContractState: state } = await new Contract(witnesses).initialState(createConstructorContext({}, "00".repeat(32)));
  for (const circuit of state.operations()) {
    const operation = state.operation(circuit);
    operation.verifierKey = await file(`${circuit}.verifier`);
    state.setOperation(circuit, operation);
  }
  const made = new ledger9.ContractDeploy(ledger9.ContractState.deserialize(state.serialize()));
  network.submitUnproven(ledger9.Transaction.fromPartsRandomized("preview", undefined, undefined, ledger9.Intent.new(new Date(Date.now() + 600_000)).addDeploy(made)));

  const read = (address) => readChain(address, async (_, { body }) => Response.json(network.answer(JSON.parse(body).variables.address)));
  const asked = [], said = [];
  /** tell: whether the wallet hears that the network turned its transaction away. Real ones sometimes do. */
  const person = (name, { tell = false } = {}) => ({
    ledger: async () => (await read(made.address)).ledger,
    call: (circuit, privateState, args, landed) => call({
      api: {
        balanceUnsealedTransaction: async (tx) => { asked.push(name); return { tx }; },
        // Everybody's transaction reaches the next block together.
        submitTransaction: async (tx) => { await new Promise((resolve) => setTimeout(resolve, 200)); try { network.submit(tx); } catch (error) { if (tell) throw error; } },
      },
      network: "preview", address: made.address, circuit, privateState, args, landed, prover, read, pause: 50, patience: 20_000, onStep: (step) => said.push(`${name} ${step}`),
    }),
  });
  return { network, person, asked, said };
}

test("coworkers who press the button in the same second all get through", { skip: !existsSync(keys) && "needs npm run keys", timeout: 300_000 }, async () => {
  const { network, person, asked, said } = await world();
  const first = await Room.open(person("Ana"), { lowest: 20_000, highest: 200_000, currency: "USD" });
  const rooms = [first, ...[person("Ben", { tell: true }), person("Cho")].map((backend) => new Room(backend, { id: first.mine.id, invite: first.mine.invite, currency: "USD" }))];
  const all = async (work) => { await Promise.all(rooms.map(work)); await Promise.all(rooms.map((room) => room.refresh())); };
  await all((room, i) => room.join([48_000, 61_000, 77_000][i]));
  assert.deepEqual(rooms.map(({ number }) => number).sort(), [0, 1, 2]);
  await first.close();
  await all((room) => room.refresh());
  await all((room) => room.add());
  assert.equal(first.total, 186_000);
  // Two of them speak up together. Only one has to put the total on the network.
  await Promise.all([first.speakUp(0), rooms[1].speakUp(0)]);
  assert.equal((await first.refresh()).claims[0], 2);
  // Landed: the contract, the group, 3 seats, closing, 3 amounts, the total and 2 voices.
  assert.equal(network.landed.length, 12);
  assert.ok(network.refused.length, "nobody clashed, so this test shows nothing");
  assert.equal(asked.length, network.landed.length - 1 + network.refused.length);
  assert.ok(said.some((line) => line.endsWith("again")));
});

test("a step that already happened isn't sent twice, and one the contract refuses isn't sent at all", { skip: !existsSync(keys) && "needs npm run keys", timeout: 120_000 }, async () => {
  const { person, asked } = await world();
  const room = await Room.open(person("Ana"), { lowest: 20_000, highest: 200_000, currency: "USD" });
  await assert.rejects(room.close(), /at least three people/);
  await room.join(50_000);
  const before = asked.length;
  await room.join(50_000);
  assert.equal(asked.length, before);
});

test("a question the test network leaves unanswered is asked once more", async () => {
  let asked = 0;
  const silent = async () => { asked++; throw new DOMException("signal timed out", "TimeoutError"); };
  await assert.rejects(readChain("00", silent), /isn’t answering/);
  assert.equal(asked, 2);
  asked = 0;
  const late = async () => (asked ? Response.json({ data: { contract: null } }) : silent());
  await assert.rejects(readChain("00", late), /no contract at this address/);
});
