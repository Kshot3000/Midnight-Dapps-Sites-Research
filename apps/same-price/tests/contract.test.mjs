import assert from "node:assert/strict";
import test from "node:test";
import { barFor, claimId, comparisonId, proofInput, readLedger, sealEntry, shopId } from "../src/contract.mjs";
import { readEmail } from "../src/email.mjs";
import { reductions } from "../src/rsa.mjs";
import { witnesses } from "../src/contract.mjs";
import { Contract } from "../managed/same-price/contract/index.js";
import { demo, load, modulusOf, organiserSecret, questionFor, secret, start } from "./helpers.mjs";

const [market, hospital] = demo.shops;
const from = shopId(market.domain);

async function withReceipts(count) {
  const contract = await start();
  const people = await Promise.all([market.you, ...market.others.slice(0, count - 1)].map((raw, index) => load(raw, index + 1)));
  for (const person of people) await contract.call("addReceipt", person, from);
  const question = questionFor(market);
  const id = await contract.call("openComparison", {}, question);
  assert.deepEqual(id, comparisonId(question));
  return { contract, people, question, id };
}
const count = (contract, person, id, bar = barFor(person.details.cents, market)) => contract.call("countPrice", person, id, BigInt(bar));

test("receipts become a comparison, one anonymous count each", async () => {
  const { contract, people, id } = await withReceipts(5);
  for (const person of people) await count(contract, person, id);
  const seen = readLedger(contract.ledger());
  assert.equal(seen.receipts, 5);
  const expected = Array(20).fill(0);
  for (const { details } of people) expected[barFor(details.cents, market)] += 1;
  assert.deepEqual(seen.comparisons[0].counts, expected);
  assert.equal(seen.comparisons[0].shop, market.domain);
});

test("a receipt counts once, however it is sent", async () => {
  const { contract, people: [you], id } = await withReceipts(1);
  await assert.rejects(contract.call("addReceipt", you, from), /already been added/);
  await assert.rejects(contract.call("addReceipt", { ...you, secret: secret(99) }, from), /already been added/);
  await count(contract, you, id);
  await assert.rejects(count(contract, you, id), /already been used here/);
});

test("a changed price breaks the shop's signature", async () => {
  const contract = await start();
  const raw = market.you.replace("$0004.99", "$0009.99");
  await assert.rejects(contract.call("addReceipt", await load(raw, 1), from), /did not sign this email/);
  assert.equal(readLedger(contract.ledger()).receipts, 0);
});

test("another shop's signature, and unlisted shops, are refused", async () => {
  const contract = await start([market, hospital]);
  const bill = await load(hospital.you, 1);
  await assert.rejects(contract.call("addReceipt", bill, from), /did not sign this email/);
  await assert.rejects(contract.call("addReceipt", bill, shopId("unknown.example")), /not on the list/);
  await contract.call("removeShop", { organiserSecret }, shopId(hospital.domain));
  await assert.rejects(contract.call("addReceipt", bill, shopId(hospital.domain)), /not on the list/);
});

test("made-up arithmetic does not get past the contract", async () => {
  const you = await load(market.you, 1);
  const n = modulusOf(market);
  const honest = reductions(you.email.signature, n);
  const tryWith = async (steps) => {
    const contract = await start([market]);
    const original = witnesses.reductions;
    witnesses.reductions = ({ privateState }) => [privateState, steps];
    try { await contract.call("addReceipt", you, from); } finally { witnesses.reductions = original; }
  };
  await tryWith(honest);
  for (const field of ["quotient", "remainder", "carries"]) {
    for (const step of [0, 8, 16]) {
      const steps = structuredClone(honest);
      steps[step][field][3] ^= 1n;
      await assert.rejects(tryWith(steps), /does not add up/, `${field} of step ${step}`);
    }
  }
  // A last step for some other signature adds up, but not to this email.
  const other = await load(market.others[0], 2);
  await assert.rejects(tryWith(reductions(other.email.signature, n)), /does not add up/);
});

test("the price range has to be the true one", async () => {
  const { contract, people: [you], id } = await withReceipts(1);
  const bar = barFor(499, market);
  await assert.rejects(count(contract, you, id, bar + 1), /below that range/);
  await assert.rejects(count(contract, you, id, bar - 1), /above that range/);
  await assert.rejects(count(contract, you, id, 20), /twenty price ranges/);
  await assert.rejects(count(contract, { ...you, details: { ...you.details, cents: 400n } }, id, barFor(400, market)), /not been added/);
});

test("the end ranges hold everything cheaper and dearer", async () => {
  const { contract, people: [you] } = await withReceipts(1);
  const high = { ...questionFor(market), lowCents: 600n };
  const low = { ...questionFor(market), lowCents: 100n, stepCents: 1n };
  await contract.call("countPrice", you, await contract.call("openComparison", {}, high), 0n);
  await contract.call("countPrice", you, await contract.call("openComparison", {}, low), 19n);
});

test("a receipt answers only for its own shop, item and month", async () => {
  const { contract, people: [you] } = await withReceipts(1);
  const ids = [];
  for (const change of [{ shop: shopId(hospital.domain) }, { item: new TextEncoder().encode("SOY-MILK-32Z") }, { month: new TextEncoder().encode("2026-11") }]) {
    ids.push(await contract.call("openComparison", {}, { ...questionFor(market), ...change }));
  }
  for (const id of ids) await assert.rejects(count(contract, you, id), /something else/);
});

test("overcharged people make a claim together", async () => {
  const { contract, people, id } = await withReceipts(6);
  const claim = { comparison: id, overCents: 398n, needed: 3n };
  const claimKey = await contract.call("openClaim", {}, claim);
  assert.deepEqual(claimKey, claimId(claim));
  for (const person of people.slice(0, 3)) await contract.call("joinClaim", person, claimKey);
  await assert.rejects(contract.call("joinClaim", people[0], claimKey), /already been used here/);
  assert.deepEqual(readLedger(contract.ledger()).claims.map(({ supporters, needed }) => [supporters, needed]), [[3, 3]]);

  const strict = await contract.call("openClaim", {}, { ...claim, overCents: 499n });
  await assert.rejects(contract.call("joinClaim", people[0], strict), /did not pay more/);
  await assert.rejects(contract.call("openClaim", {}, claim), /already open/);
  await assert.rejects(contract.call("openClaim", {}, { ...claim, needed: 1n }), /at least two/);
});

test("only the organiser changes the shop list", async () => {
  const contract = await start([market]);
  await assert.rejects(contract.call("setShop", { organiserSecret: secret(1) }, shopId(hospital.domain), modulusOf(hospital)), /Only the organiser/);
  await assert.rejects(contract.call("removeShop", { organiserSecret: secret(1) }, from), /Only the organiser/);
});

test("nothing public ties an answer to a receipt or shows a price", async () => {
  const { contract, people: [you], id } = await withReceipts(1);
  const before = new Set([...contract.ledger().usedReceipts].map((value) => Buffer.from(value).toString("hex")));
  await count(contract, you, id);
  const state = contract.ledger();
  const [tag] = [...state.usedAnswers].map((value) => Buffer.from(value).toString("hex"));
  const entry = Buffer.from(sealEntry(you.secret, you.details)).toString("hex");
  assert.ok(!before.has(tag) && tag !== entry);
  // The seal depends on the secret, so guessing the price does not open it.
  assert.notEqual(Buffer.from(sealEntry(secret(77), you.details)).toString("hex"), entry);
});

test("the contract asks for exactly the private inputs the app supplies", async () => {
  assert.doesNotThrow(() => new Contract(witnesses));
  assert.ok(proofInput(await readEmail(market.you)).signature.limbs.length === 18);
});
