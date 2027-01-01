import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { borrowedSecret, currentRound, practiceReceipts, whatIsLeft } from "../src/borrow.mjs";
import { comparisonOf, organiserKey, proofInput, shopId } from "../src/contract.mjs";
import { readEmail } from "../src/email.mjs";
import { toBig } from "../src/rsa.mjs";
import { openSimulator } from "../src/simulator.mjs";
import { demo } from "./helpers.mjs";

const round = { lowCents: 2_000, stepCents: 2_500, overCents: 20_000, needed: 2 };
const open = { shop: "st-elm-hospital.example", seed: "ab".repeat(32), rounds: [{ ...round, stepCents: 9_999 }, round] };

test("a borrowed receipt compares once and joins once, and a new round frees it again", async () => {
  const shop = demo.shops.find(({ domain }) => domain === open.shop), organiserSecret = new Uint8Array(32).fill(7);
  const contract = await openSimulator(organiserKey(organiserSecret));
  await contract.call("setShop", { organiserSecret }, shopId(shop.domain), toBig(Uint8Array.from(Buffer.from(shop.modulus, "base64"))));
  const now = currentRound(open, demo), ask = ({ lowCents, stepCents }) => comparisonOf({ ...shop, shop: shop.domain, month: demo.month, lowCents, stepCents });
  assert.deepEqual(await contract.call("openComparison", {}, ask(round)), now.comparison);
  assert.deepEqual(await contract.call("openClaim", {}, { comparison: now.comparison, overCents: 20_000n, needed: 2n }), now.claim);

  const all = await practiceReceipts(open, demo), [dear] = all, cheap = all.find(({ receipt }) => receipt.cents === 3_800);
  assert.equal(all.length, shop.others.length + 1);
  const left = (receipt, asked = now) => { const { added, counted, joined, canJoin } = whatIsLeft(receipt, asked, contract.ledger()); return { added, counted, joined, canJoin }; };
  assert.deepEqual(left(dear), { added: false, counted: false, joined: false, canJoin: true });
  for (const person of [dear, cheap]) await contract.call("addReceipt", { email: proofInput(await readEmail(person.raw)), secret: person.secret, details: person.details }, shopId(shop.domain));
  assert.deepEqual(left(cheap), { added: true, counted: false, joined: false, canJoin: false });

  const { bar } = whatIsLeft(dear, now, contract.ledger());
  await contract.call("countPrice", dear, now.comparison, BigInt(bar));
  await contract.call("joinClaim", dear, now.claim);
  assert.deepEqual(left(dear), { added: true, counted: true, joined: true, canJoin: true });
  await assert.rejects(contract.call("countPrice", dear, now.comparison, BigInt(bar)), /already been used here/);
  await assert.rejects(contract.call("joinClaim", cheap, now.claim), /did not pay more/);
  const next = currentRound({ ...open, rounds: [round, { ...round, stepCents: 2_400 }] }, demo);
  assert.deepEqual(left(dear, next), { added: true, counted: false, joined: false, canJoin: true });
});

test("every borrowed receipt has a secret of its own", async () => {
  const seen = new Set(await Promise.all(Array.from({ length: 30 }, async (_, index) => Buffer.from(await borrowedSecret(open.seed, index)).toString("hex"))));
  assert.equal(seen.size, 30);
  assert.ok(!seen.has(Buffer.from(await borrowedSecret("cd".repeat(32), 0)).toString("hex")));
});

test("the open contract's round is one the page can answer", async () => {
  const live = JSON.parse(await readFile(new URL("../data/open-comparison.json", import.meta.url), "utf8"));
  assert.equal(live.network, "preview");
  assert.match(live.address, /^[0-9a-f]{64}$/);
  const { overCents, needed } = live.rounds.at(-1), joiners = (await practiceReceipts(live, demo)).filter(({ receipt }) => receipt.cents > overCents);
  assert.ok(joiners.length >= needed, "the claim needs more people than there are receipts");
});
