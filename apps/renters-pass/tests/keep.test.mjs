import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanHomes, lockCopy, mergeHomes, openCopy } from "../src/keep.mjs";

const pass = (digit) => digit.repeat(64);
const renter = (digit) => ({ name: "Jordan Ellis", share: 1850, pass: pass(digit), household: pass("a"), jobs: [{ employer: "Harbor Clinic", monthly: 5700 }] });
const homes = { f00: { advert: "2B Alder Street", at: 5, landlord: "123", renter: { ...renter("1"), lastFiled: "2019-01-02" } } };

test("a copy opens with its password and nothing else", async () => {
  const file = await lockCopy(homes, "correct horse battery");
  assert.deepEqual(await openCopy(file, "correct horse battery"), homes);
  await assert.rejects(openCopy(file, "correct horse batterx"), /doesn’t open/);
  const changed = JSON.parse(file);
  changed.locked = `${changed.locked[0] === "A" ? "B" : "A"}${changed.locked.slice(1)}`;
  await assert.rejects(openCopy(JSON.stringify(changed), "correct horse battery"), /doesn’t open/);
  assert.notEqual(file, await lockCopy(homes, "correct horse battery"));
  await assert.rejects(lockCopy(homes, "short"), /at least 12/);
  for (const other of ["", "{}", "null", '{"kind":"renters-pass:copy:v1"}']) await assert.rejects(openCopy(other, "x"), /isn’t a copy/);
});

test("only entries this page would write are kept", () => {
  assert.deepEqual(cleanHomes({ "../x": homes.f00, a1: { landlord: "12; no" }, a2: { renter: { ...renter("1"), pass: "zz" } }, a3: null, a4: { landlord: "7", advert: 5, extra: 1 } }), { a4: { landlord: "7" } });
});

test("opening a copy never replaces a pass that has applied", () => {
  const here = { f00: { advert: "x", renter: renter("2") } };
  const only = (digit) => (_, { pass: each }) => each === pass(digit);
  assert.equal(mergeHomes(here, homes, only("2")).f00.renter.pass, pass("2"));
  assert.equal(mergeHomes(here, homes, only("9")).f00.renter.pass, pass("2"));
  assert.equal(mergeHomes(here, homes, only("1")).f00.renter.pass, pass("1"));
  assert.equal(mergeHomes(here, homes, only("2")).f00.landlord, "123");
  assert.deepEqual(mergeHomes({}, homes, only("1")), homes);
});
