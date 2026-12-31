import assert from "node:assert/strict";
import { test } from "node:test";
import { numberFor, reporterState } from "../src/contract.mjs";
import { openCompany } from "../src/company.mjs";
import { placeNumber, readEmail, SIZES, subjectLength, subjectOf } from "../src/email.mjs";
import { toBig } from "../src/rsa.mjs";
import { keyOf, mailbox, openWith } from "../src/seal.mjs";
import { boxes, company, DOMAIN, find, hex, home, LEDGER, me, nameId, OFFICE, open, organiserSecret, readerSecrets, report, reporter, seal, secret, start, state } from "./helpers.mjs";

const dana = await reporter(1);

test("a report shows the company, the reader and nothing about the email", async () => {
  const contract = await start();
  const tag = await report(contract, dana);
  const found = find(contract, tag);
  assert.equal(found.company, DOMAIN);
  assert.equal(found.reader, LEDGER);
  assert.equal((await open(found.messages[0].letter, boxes[LEDGER])).text, "The cold room has been broken since May.");
  // Neither the sender, the number, the signature nor any hash of the email is in the public state.
  const email = readEmail(dana.raw);
  const seen = JSON.stringify(state(contract), (key, value) => value instanceof Uint8Array ? hex(value) : value);
  const digest = hex(new Uint8Array(await crypto.subtle.digest("SHA-256", email.signed)));
  for (const secretThing of ["dana", "mail.example", numberFor(dana.secret), digest, hex(dana.secret), hex(email.signature.slice(0, 16))]) {
    assert.ok(!seen.includes(secretThing), secretThing);
  }
});

test("every size works, and one byte more or less does not", async () => {
  const contract = await start();
  for (const [index, size] of SIZES.entries()) {
    const mine = secret(10 + index);
    const number = numberFor(mine);
    const base = readEmail(await company.send({ from: me, to: home, subject: subjectOf(number, 30) })).signed.length;
    if (size - base + 30 < 26) continue;
    const send = (length) => company.send({ from: me, to: home, subject: subjectOf(number, length) });
    const fits = readEmail(await send(size - base + 30));
    assert.equal(fits.signed.length, size);
    await report(contract, { secret: mine, state: reporterState(mine, fits) });
    // The same check without the page's own refusal: the contract itself says no.
    const off = readEmail(await send(size - base + 29));
    const forced = placeNumber({ signature: toBig(off.signature), signed: [...off.signed, 32] }, number);
    await assert.rejects(report(contract, { secret: mine, state: { reporterSecret: mine, email: forced } }, { reader: OFFICE }), /did not sign this email/);
  }
  assert.ok(state(contract).reports.length >= 5);
});

test("somebody outside can't use an email the company sent them", async () => {
  const contract = await start();
  const customer = secret(20);
  const raw = await company.sendNumber({ from: me, to: "customer@mail.example", number: "12345678901234567890" });
  const email = placeNumber({ ...readEmail(raw), signature: toBig(readEmail(raw).signature) }, "12345678901234567890");
  await assert.rejects(report(contract, { secret: customer, state: { reporterSecret: customer, email } }), /belongs to somebody else/);
});

test("an answer to an outsider's email doesn't count, because of what comes before the number", async () => {
  const contract = await start();
  const outsider = secret(21);
  const number = numberFor(outsider);
  for (const start of ["Re: Order ", "AW: ", "[Ticket] ", "Automatic reply: ", "Case 5512 "]) {
    const subject = `${start}${number}`;
    const earlier = readEmail(await company.send({ from: me, to: "x@mail.example", subject }));
    const raw = await company.send({ from: me, to: "x@mail.example", subject: subject.padEnd(subjectLength(earlier, subject.length), ".") });
    const email = readEmail(raw);
    assert.throws(() => reporterState(outsider, email), /before the number/);
    // And without the page's check.
    const at = `\r\n${new TextDecoder().decode(email.signed)}`.indexOf("\r\nsubject:");
    const bits = (value, length) => Array.from({ length }, (_, index) => Boolean(value >> index & 1));
    const forced = {
      signed: [...Array.from(email.signed, BigInt), ...Array(887 - email.signed.length).fill(0n)], size: BigInt(SIZES.indexOf(email.signed.length)),
      signature: toBig(email.signature), subjectAt: bits(at, 10), numberAt: bits(start.length, 4),
    };
    const refusal = start.length > 15 ? /That number belongs|twenty digits/ : /Only letters and spaces/;
    await assert.rejects(report(contract, { secret: outsider, state: { reporterSecret: outsider, email: forced } }), refusal);
    // Pointing at a later "subject:" that isn't a header doesn't help either.
    await assert.rejects(report(contract, { secret: outsider, state: { reporterSecret: outsider, email: { ...forced, subjectAt: bits(at + 4, 10), numberAt: bits(0, 4) } } }), /not the subject line/);
  }
});

test("an edited email and another company's email are refused", async () => {
  const contract = await start();
  const mine = secret(22);
  const edited = readEmail(dana.raw.replace(numberFor(dana.secret), numberFor(mine)));
  await assert.rejects(report(contract, { secret: mine, state: reporterState(mine, edited) }), /did not sign this email/);

  const other = await openCompany("rival.example");
  const raw = await other.sendNumber({ from: "Sam <sam@rival.example>", to: home, number: numberFor(mine) });
  const rival = { secret: mine, state: reporterState(mine, readEmail(raw)) };
  await assert.rejects(report(contract, rival), /did not sign this email/);
  await assert.rejects(report(contract, rival, { domain: "rival.example" }), /not on the list/);
});

test("one email makes one report per reader, and the two can't be linked", async () => {
  const contract = await start();
  const first = await report(contract, dana);
  const second = await report(contract, dana, { reader: OFFICE });
  assert.notEqual(hex(first), hex(second));
  await assert.rejects(report(contract, dana), /already written to this reader/);
});

test("the reporter and the reader can write back and forth", async () => {
  const contract = await start();
  const tag = await report(contract, dana);
  const mine = await mailbox(dana.secret, LEDGER);
  await contract.call("reply", { readerSecret: readerSecrets[LEDGER] }, tag, await seal({ text: "Which building?" }, mine.publicKey));
  await contract.call("followUp", { reporterSecret: dana.secret }, nameId(LEDGER), await seal({ text: "Dock 4." }, boxes[LEDGER].publicKey));
  const { messages } = find(contract, tag);
  assert.deepEqual(messages.map(({ fromReader }) => fromReader), [false, true, false]);
  assert.equal((await open(messages[1].letter, mine)).text, "Which building?");
  assert.equal((await open(messages[2].letter, boxes[LEDGER])).text, "Dock 4.");
  await assert.rejects(open(messages[1].letter, boxes[OFFICE]));

  await assert.rejects(contract.call("followUp", { reporterSecret: secret(9) }, nameId(LEDGER), "x"), /no report from you/);
  await assert.rejects(contract.call("reply", { readerSecret: readerSecrets[OFFICE] }, tag, "x"), /for another reader/);
  await assert.rejects(contract.call("reply", { readerSecret: readerSecrets[LEDGER] }, secret(1), "x"), /no such report/);
});

test("only a report whose writer allowed it can be published, by its reader, and anyone can check it", async () => {
  const contract = await start();
  const open1 = await report(contract, dana);
  const kept = await report(contract, dana, { reader: OFFICE, mayPublish: false });
  const as = (name) => ({ readerSecret: readerSecrets[name] });
  const key = await keyOf(find(contract, open1).messages[0].letter, boxes[LEDGER]);
  await assert.rejects(contract.call("publish", as(OFFICE), open1, key), /for another reader/);
  await assert.rejects(contract.call("publish", as(OFFICE), kept, key), /keep this private/);
  await contract.call("publish", as(LEDGER), open1, key);
  await assert.rejects(contract.call("publish", as(LEDGER), open1, key), /already public/);
  const seen = find(contract, open1);
  assert.equal((await openWith(seen.messages[0].letter, seen.key)).text, "The cold room has been broken since May.");
});

test("only the organiser changes the lists, and a reader can't be swapped", async () => {
  const contract = await start();
  const reader = { door: secret(1), sealKey: secret(2) };
  for (const [circuit, ...args] of [["setCompany", nameId("x.example"), toBig(company.modulus)], ["removeCompany", nameId(DOMAIN)], ["addReader", nameId("Somebody"), reader]]) {
    await assert.rejects(contract.call(circuit, { organiserSecret: secret(3) }, ...args), /Only the organiser/);
  }
  await assert.rejects(contract.call("addReader", { organiserSecret }, nameId(LEDGER), reader), /already a reader/);
  await contract.call("removeCompany", { organiserSecret }, nameId(DOMAIN));
  await assert.rejects(report(contract, dana), /not on the list/);
});
