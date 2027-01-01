import assert from "node:assert/strict";
import { createHash, createPublicKey, generateKeyPairSync, sign, verify } from "node:crypto";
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

// ---- Emails as real shops send them ------------------------------------------

const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const SERVICE = `DKIM-Signature: v=1; a=rsa-sha256; c=relaxed/relaxed; d=mail-service.example; s=x; h=from; bh=AAAA; b=${"A".repeat(342)}==\r\n`;

/** Signs an email without using any code from the app. `body` must already be in its signed form. */
function shopEmail({ body, form = "relaxed/relaxed", from = "orders@shop.example", name = "Shop" }) {
  const bh = createHash("sha256").update(body).digest("base64");
  const stamp = `v=1; a=rsa-sha256; c=${form}; d=shop.example; s=k; h=from:subject; bh=${bh}; b=`;
  const signed = Buffer.concat([Buffer.from("from:"), Buffer.from(name), Buffer.from(` <${from}>\r\nsubject:Your order\r\ndkim-signature:${stamp}`)]);
  const b = sign("RSA-SHA256", signed, privateKey).toString("base64");
  return Buffer.concat([Buffer.from(`DKIM-Signature: ${stamp}${b}\r\nFrom: `), Buffer.from(name), Buffer.from(` <${from}>\r\nSubject: Your order\r\n\r\n`), Buffer.from(body)]);
}
const genuine = ({ signedHeaders, signature }) => verify("RSA-SHA256", signedHeaders, privateKey, signature);

test("the shop's own signature is used, not the mail service's or one that can't be checked", async () => {
  const raw = shopEmail({ body: "Total 5\r\n" }).toString();
  const modern = "DKIM-Signature: v=1; a=ed25519-sha256; c=relaxed/relaxed; d=shop.example; s=e; h=from; bh=AAAA; b=AAAA\r\n";
  const small = modern.replace("ed25519-sha256", "rsa-sha256").replace("b=AAAA\r", `b=${"A".repeat(171)}=\r`);
  for (const before of ["", SERVICE, modern, small, SERVICE + modern]) {
    const email = await readEmail(before + raw);
    assert.equal(email.shop, "shop.example");
    assert.ok(genuine(email) && email.bodyMatches);
  }
  await assert.rejects(readEmail(small + raw.replace(/^DKIM-Signature.*\r\n/, "")), /1024-bit key/);
  const subdomain = await readEmail(shopEmail({ body: "Total 5\r\n", from: "orders@news.shop.example" }));
  assert.equal(subdomain.shop, "shop.example");
  const unsigned = raw.replace(/^DKIM-Signature.*\r\n/, "");
  await assert.rejects(readEmail(SERVICE + unsigned), /from shop\.example, but it was signed by mail-service\.example/);
  await assert.rejects(readEmail(raw.replaceAll("<orders@shop.example>", "<orders@notshop.example>")), /own signature/);
});

test("untouched emails match whatever their letters and signing form", async () => {
  const latin = Buffer.concat([Buffer.from("Caf"), Buffer.from([0xe9]), Buffer.from(" 5,00 "), Buffer.from([0x80, 0xa0]), Buffer.from("\r\n")]);
  const long = Buffer.from(`${"é€".repeat(20_000)}\r\n`);
  for (const body of [latin, long]) assert.ok((await readEmail(shopEmail({ body }))).bodyMatches);
  for (const form of ["relaxed", "relaxed/simple"]) {
    const email = await readEmail(shopEmail({ body: "Two  spaces  \r\n", form }));
    assert.ok(genuine(email) && email.bodyMatches);
  }
  // "à" ends in a byte that JavaScript's trim() takes for a space.
  const accented = await readEmail(shopEmail({ body: "x\r\n", name: "Voilà" }));
  assert.ok(genuine(accented));
  const changed = Buffer.from(shopEmail({ body: latin }));
  changed[changed.length - 4] = 0x81;
  assert.equal((await readEmail(changed)).bodyMatches, false);
});
