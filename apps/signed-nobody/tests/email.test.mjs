import assert from "node:assert/strict";
import { createPublicKey, createVerify } from "node:crypto";
import { test } from "node:test";
import { numberFor } from "../src/contract.mjs";
import { missing, placeNumber, readEmail, SIZES, subjectLength, subjectOf } from "../src/email.mjs";
import { seal, open, mailbox } from "../src/seal.mjs";
import { company, home, me, secret } from "./helpers.mjs";

const number = numberFor(secret(1));
const plain = await company.send({ from: me, to: home, subject: "Lunch?" });

test("the signed bytes are the ones the signature covers", () => {
  const email = readEmail(plain);
  const key = createPublicKey({ key: { kty: "RSA", e: "AQAB", n: Buffer.from(company.modulus).toString("base64url") }, format: "jwk" });
  assert.ok(createVerify("RSA-SHA256").update(email.signed).verify(key, email.signature));
  assert.equal(email.subject, "Lunch?");
  assert.equal(email.company, "harborfoods.example");
});

test("unix line endings, folded headers and signatures added on the way change nothing", () => {
  const { signed } = readEmail(plain);
  assert.deepEqual(readEmail(plain.replaceAll("\r\n", "\n")).signed, signed);
  assert.deepEqual(readEmail(plain.replace("Subject: Lunch?", "Subject:\r\n   Lunch?  ")).signed, signed);
  assert.deepEqual(readEmail(`DKIM-Signature: v=1; a=rsa-sha256; d=relay.example; h=from; b=AAAA\r\nReceived: x\r\n${plain}`).signed, signed);
});

test("a company that signs twice, or signs for its subdomains, is recognised", () => {
  const { signed } = readEmail(plain);
  const modern = "DKIM-Signature: v=1; a=ed25519-sha256; c=relaxed/relaxed; d=harborfoods.example; s=e; h=from:subject; b=AAAA\r\n";
  assert.deepEqual(readEmail(modern + plain).signed, signed);
  const small = modern.replace("ed25519-sha256", "rsa-sha256").replace("b=AAAA\r", `b=${"A".repeat(171)}=\r`);
  assert.deepEqual(readEmail(small + plain).signed, signed);
  assert.equal(readEmail(plain.replace("harborfoods.example>", "us.harborfoods.example>")).company, "harborfoods.example");
  assert.throws(() => readEmail(plain.replace("harborfoods.example>", "notharborfoods.example>")), /isn't who signed it\. The signature is from harborfoods\.example/);
});

test("emails that can't work say why", () => {
  assert.throws(() => readEmail("hello"), /not an email/);
  assert.throws(() => readEmail("From: a@b.example\r\n\r\nhi"), /no company signature/);
  assert.throws(() => readEmail(plain.replace("harborfoods.example>", "other.example>")), /isn't who signed it/);
  assert.throws(() => readEmail(plain.replace("a=rsa-sha256", "a=ed25519-sha256")), /RSA with SHA-256/);
  assert.throws(() => readEmail(plain.replace("c=relaxed/relaxed", "c=simple/simple")), /simple/);
  assert.throws(() => readEmail(plain.replace("to:subject:", "to:").replace("cc:subject\r\n", "cc\r\n")), /doesn't sign the subject/);
  assert.throws(() => readEmail(plain.replace(/b=[^;]*?\r\nMIME/, "b=QUJD\r\nMIME")), /24-bit key/);
  assert.throws(() => missing(888), /the most that fits/);
});

test("the suggested subject has the right length and makes the email fit", async () => {
  for (let round = 0; round < 30; round += 1) {
    const length = 28 + round * 3;
    const subject = subjectOf(number, length);
    assert.equal(subject.length, length);
    assert.match(subject, new RegExp(`^[A-Za-z]+ ${number}`));
  }
  const earlier = readEmail(plain);
  const fits = readEmail(await company.send({ from: me, to: home, subject: subjectOf(number, subjectLength(earlier)) }));
  assert.ok(SIZES.includes(fits.signed.length));
  placeNumber(fits, number);
  assert.throws(() => placeNumber(earlier, number), /letters longer/);
  assert.throws(() => placeNumber(fits, "00000000000000000000"), /not in the subject/);
});

test("numbers have twenty digits and differ", () => {
  const numbers = Array.from({ length: 50 }, (_, index) => numberFor(secret(index)));
  assert.ok(numbers.every((value) => /^\d{20}$/.test(value)));
  assert.equal(new Set(numbers).size, 50);
});

test("sealed letters open for their receiver only, and hide their length", async () => {
  const box = await mailbox(secret(1), "reader");
  const other = await mailbox(secret(2), "reader");
  const short = await seal({ text: "a" }, box.publicKey);
  const longer = await seal({ text: "Ünïcode 🙂 ".repeat(8) }, box.publicKey);
  assert.equal(short.length, longer.length);
  assert.equal((await open(longer, box)).text, "Ünïcode 🙂 ".repeat(8));
  await assert.rejects(open(short, other));
  await assert.rejects(open(`${short.slice(0, -8)}AAAAAAA=`, box));
  assert.notDeepEqual((await mailbox(secret(1), "a")).publicKey, (await mailbox(secret(1), "b")).publicKey);
});
