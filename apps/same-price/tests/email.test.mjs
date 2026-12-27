import assert from "node:assert/strict";
import { createPublicKey, verify } from "node:crypto";
import test from "node:test";
import { EmailError, SIGNED_BYTES, readEmail, readReceipt } from "../src/email.mjs";
import { emailDigest, shopId } from "../src/contract.mjs";
import { fromLimbs, reductions, toBig } from "../src/rsa.mjs";
import { pureCircuits } from "../managed/same-price/contract/index.js";
import { demo } from "./helpers.mjs";

const market = demo.shops[0];

test("every demo receipt is signed by its shop and has the fixed layout", async () => {
  for (const shop of demo.shops) {
    const key = createPublicKey({ key: Buffer.from(shop.dns.split("p=")[1], "base64"), format: "der", type: "spki" });
    for (const raw of [shop.you, ...shop.others]) {
      const email = await readEmail(raw);
      assert.equal(email.shop, shop.domain);
      assert.equal(email.signedHeaders.length, SIGNED_BYTES);
      assert.ok(email.bodyMatches);
      assert.ok(verify("RSA-SHA256", email.signedHeaders, key, email.signature));
      assert.equal(readReceipt(email).item, shop.item);
    }
  }
});

test("the contract reads the same receipt from the signed bytes as the page does", async () => {
  const email = await readEmail(market.you);
  const inside = pureCircuits.readDetails(shopId(market.domain), email.signedHeaders);
  const outside = readReceipt(email);
  assert.equal(inside.cents, BigInt(outside.cents));
  assert.equal(Buffer.from(inside.item).toString(), outside.item);
  assert.equal(Buffer.from(inside.month).toString(), outside.month);
});

test("the contract's email hash is plain SHA-256", async () => {
  const { signedHeaders } = await readEmail(market.you);
  const expected = await crypto.subtle.digest("SHA-256", signedHeaders);
  assert.deepEqual(Buffer.from(emailDigest(signedHeaders)), Buffer.from(expected));
});

test("the arithmetic steps are the real signature check", async () => {
  const { signature } = await readEmail(market.you);
  const [s, n] = [toBig(signature), toBig(Buffer.from(market.modulus, "base64"))];
  let expected = fromLimbs(s.limbs);
  const [start, modulus] = [expected, fromLimbs(n.limbs)];
  for (let i = 0; i < 16; i += 1) expected = expected * expected % modulus;
  expected = expected * start % modulus;
  const steps = reductions(s, n);
  assert.equal(steps.length, 17);
  assert.equal(fromLimbs(steps[16].remainder), expected);
  assert.match(expected.toString(16), /^1f{404}00/);
});

test("mail programs may fold headers and change line endings", async () => {
  const original = await readEmail(market.you);
  const refolded = await readEmail(market.you.replaceAll("\r\n", "\n").replace("Subject: Receipt", "SUBJECT:   Receipt"));
  assert.deepEqual(refolded.signedHeaders, original.signedHeaders);
});

test("other emails are turned away with a reason", async () => {
  await assert.rejects(readEmail("hello"), EmailError);
  await assert.rejects(readEmail("Subject: hi\r\n\r\nhello"), /no signature/);
  await assert.rejects(readEmail(market.you.replace("rsa-sha256", "ed25519-sha256")), /can't check/);
  await assert.rejects(readEmail(market.you.replace("v=1;", "v=1; l=5;")), /only part/);
  const other = await readEmail(market.you.replace("Receipt ", "Your order "));
  assert.throws(() => readReceipt(other), /layout/);
  assert.equal((await readEmail(market.you.replace("$4.99", "$1.99"))).bodyMatches, false);
});
