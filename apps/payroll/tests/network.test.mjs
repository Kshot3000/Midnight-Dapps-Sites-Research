// The page's own sender, with real proofs, against a small network in this
// process that runs the ledger's own code. Needs `npm run keys`.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import * as ledger9 from "@midnightntwrk/ledger-v9";
import { fromHex, readContract, readFirst } from "../src/chain.mjs";
import { employerKey, holderKey, payday, questionKey, startedWith, testDollars } from "../src/contracts.mjs";
import { openProver } from "../src/prover.mjs";
import { call, checkStart, deploy, inspect } from "../src/send.mjs";
import { choose, findSlips, lockSlip, nameNumber, places, publicBox } from "../src/slips.mjs";
import { nodeWorker } from "./node-worker.mjs";
import { smallNetwork } from "./small-network.mjs";

const keys = new URL("../public/keys/", import.meta.url);
const random = () => crypto.getRandomValues(new Uint8Array(32));
const hex = (bytes) => Buffer.from(bytes).toString("hex");
const salt = () => BigInt(`0x${hex(random().slice(1))}`);

test("one approval pays three people, and one of them proves it to a landlord", { skip: !existsSync(keys) && "needs npm run keys", timeout: 600_000 }, async (t) => {
  const prover = openProver({ start: nodeWorker, from: keys.href, most: 4 });
  t.after(() => prover.close());
  const network = smallNetwork();
  const ask = async (_, { body }) => Response.json(network.answer(JSON.parse(body).variables.address)), read = (address) => readContract("preview", address, ask);
  const boss = network.wallet(prover);
  const send = (who, contract, address, options) => call({ api: who.api, network: "preview", contract, address, prover, read, pause: 20, patience: 5000, ...options });

  const bank = await deploy({ api: boss.api, network: "preview", contract: testDollars, args: [], prover, onAddress() {} });
  const color = ledger9.rawTokenType(Uint8Array.from({ length: 32 }, (_, i) => "test-dollars".charCodeAt(i) || 0), bank);
  await send(boss, testDollars, bank, { calls: [{ circuit: "take", privateState: { freshNonce: random(), payTo: { bytes: fromHex(boss.keys.coinPublicKey) } } }], payees: [boss.keys], landed: () => boss.holds(color) > 0n });

  const secret = random(), title = new Uint8Array(64);
  title.set(new TextEncoder().encode("Moonrise Bakery"));
  const address = await deploy({ api: boss.api, network: "preview", contract: payday, prover, onAddress() {}, args: [fromHex(color), employerKey(secret), title] });

  // What a landlord's page looks at before it believes an answer.
  const fresh = await read(address);
  const looksAt = (change = () => {}) => {
    const state = ledger9.ContractState.deserialize(fresh.bytes);
    change(state);
    return inspect({ ...fresh, bytes: state.serialize() }, { contract: payday, prover });
  };
  await looksAt();
  const held = (committee, threshold) => (state) => { state.maintenanceAuthority = new ledger9.ContractMaintenanceAuthority(committee, threshold, 0n); };
  await assert.rejects(looksAt(held([ledger9.signatureVerifyingKey(ledger9.sampleSigningKey())], 1)), /isn’t a payroll/);
  // Nobody holds a key, but no signature is asked for either, so anyone could change the rules.
  await assert.rejects(looksAt(held([], 0)), /isn’t a payroll/);
  await assert.rejects(looksAt((state) => {
    const other = new ledger9.ContractOperation();
    other.verifierKey = state.operation("pay").verifierKey;
    state.setOperation("prove", other);
  }), /isn’t a payroll/);

  const team = await Promise.all([["Sam Rivera", 4200n], ["Ada Moon", 3100n], ["Bo Night", 900n]].map(async ([name, amount]) => {
    const own = { name, secret: random(), box: random() };
    return { ...own, amount, wallet: network.wallet(prover), salt: salt(), nonce: random(), openBox: await publicBox(own.box) };
  }));
  const payments = async (people) => Promise.all(people.map(async (each) => ({
    locked: await lockSlip(each.openBox, { amount: each.amount, salt: each.salt, memo: "January" }),
    payment: { to: { bytes: fromHex(each.wallet.keys.coinPublicKey) }, holder: holderKey(each.secret), name: nameNumber(each.name), amount: each.amount, nonce: each.nonce, salt: each.salt },
  })));
  const pays = await payments(team);
  await send(boss, payday, address, {
    calls: ({ block }) => pays.map(({ payment, locked }) => ({ circuit: "pay", privateState: { employerSecret: secret, payment }, args: [BigInt(Math.floor(Math.min(block.timestamp, network.time()) / 1000)), locked] })),
    payees: team.map(({ wallet }) => wallet.keys), landed: ({ ledger }) => ledger.count === 3n,
  });
  assert.deepEqual(team.map(({ wallet }) => wallet.holds(color)), [4200n, 3100n, 900n]);
  assert.equal(boss.holds(color), 1800n);

  const { ledger } = await read(address), [sam] = team;
  const slips = await findSlips(ledger, sam);
  assert.deepEqual(slips.map(({ amount, memo }) => [amount, memo]), [[4200n, "January"]]);
  const asked = { name: "sam  rivera", minimum: 4000n, since: slips[0].paidAt - 10n, nonce: random() }, key = questionKey(nameNumber(asked.name), asked.minimum, asked.since, asked.nonce);
  await send(sam.wallet, payday, address, {
    calls: ({ ledger: now }) => [{ circuit: "prove", privateState: { holderSecret: sam.secret, chosen: places(now, choose(slips, asked)) }, args: [nameNumber(asked.name), asked.minimum, asked.since, asked.nonce] }],
    landed: ({ ledger: now }) => now.answers.member(key),
  });
  assert.deepEqual(network.refused, []);
  // A payroll that had this yes in it from the start is no good, because nobody was paid.
  const ours = { contract: payday, prover, args: startedWith };
  await checkStart(await readFirst("preview", address, ask), ours);
  await assert.rejects(checkStart(await read(address), ours), /isn’t a payroll from this page/);

  const everything = network.landed.map((transaction) => transaction.toString(false)).join("\n") + hex((await read(address)).bytes);
  for (const hidden of [secret, sam.secret, sam.box, sam.nonce, asked.nonce]) assert.ok(!everything.includes(hex(hidden)));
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
