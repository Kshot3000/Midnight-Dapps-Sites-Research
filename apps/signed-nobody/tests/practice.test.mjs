import assert from "node:assert/strict";
import { test } from "node:test";
import { openPractice } from "../src/practice.mjs";

test("the practice page's story works from start to end", async () => {
  const practice = await openPractice();
  assert.ok(practice.email.subject.includes(practice.number));
  await practice.send("It is too warm.", true);
  await practice.answer("Since when?");
  await practice.add("May.");
  assert.deepEqual(await practice.letters(), [
    { fromReader: false, text: "It is too warm." }, { fromReader: true, text: "Since when?" }, { fromReader: false, text: "May." },
  ]);
  assert.equal(await practice.published(), undefined);
  await practice.publish();
  assert.equal(await practice.published(), "It is too warm.");
});

test("the contract itself turns away everybody who doesn't work there", async () => {
  const practice = await openPractice();
  for (const [kind, reason] of [["customer", /belongs to somebody else/], ["answered", /Only letters and spaces/], ["edited", /did not sign/], ["rival", /did not sign/]]) {
    await assert.rejects(practice.cheat(kind), reason, kind);
  }
});
