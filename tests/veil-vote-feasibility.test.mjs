import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// GROK-21: guards for research/veil-vote-feasibility.md. Values come from the
// project brief, independently of the brief file.
const root = fileURLToPath(new URL("../", import.meta.url));
const briefPath = "research/veil-vote-feasibility.md";
const guidePath = "research/README.md";
const addresses = {
  cardano: "addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
  midnight: "mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
};
const affiliation = "Independent builder — not affiliated with the Midnight Foundation or IOG.";
const brief = () => readFileSync(join(root, briefPath), "utf8");

test("the VeilVote brief exists and has exactly one row in the research reading guide", () => {
  assert.ok(existsSync(join(root, briefPath)), briefPath + " is missing");
  const rows = [...readFileSync(join(root, guidePath), "utf8").matchAll(/^\| \[`veil-vote-feasibility\.md`\]\(veil-vote-feasibility\.md\)/gm)];
  assert.equal(rows.length, 1);
});

test("the VeilVote brief carries both exact addresses, @kshot9000 and the independence line", () => {
  const content = brief();
  for (const [network, address] of Object.entries(addresses)) {
    assert.match(content, new RegExp("(?<![\\w-])" + address + "(?![\\w-])"), "the " + network + " address must be complete");
  }
  assert.match(content, /@kshot9000\b/);
  assert.ok(content.includes(affiliation));
});

test("the brief states the honesty boundary and never claims coercion-resistance", () => {
  const content = brief();
  assert.match(content, /Coercion-resistance or receipt-freeness/);
  assert.match(content, /nobody can buy a vote they cannot verify/i);
  assert.match(content, /vote-buying is accepted for v1/);
  assert.match(content, /admin decrypts every ballot/i);
  // Every mention of coercion-resistant / receipt-free must sit in a negation or a "not safe" row.
  for (const line of content.split("\n")) {
    if (!/coercion-resistan|receipt-free/i.test(line)) continue;
    assert.match(
      line,
      /not |never|cannot|can't|no VeilVote copy|does not have|Not safe|research-grade|Not available|Coercion-resistant", "receipt-free"|honest|Coercion-resistance or receipt-freeness|SPEC/i,
      "an unqualified coercion-resistance claim: " + line.slice(0, 120)
    );
  }
});

test("the brief pins the current stack, labels testnets and says what was not verified", () => {
  const content = brief();
  for (const pin of ["0.36.1", "0.28", "5.0.1", "9.0.2", "4.4.101", "ledger 9"]) {
    assert.ok(content.includes(pin), "missing pin " + pin);
  }
  assert.match(content, /Preview and Preprod are \*\*testnets\*\*/);
  assert.match(content, /## What I did not verify/);
  assert.match(content, /\*\*Not opened\*\*/);
  assert.doesNotMatch(content, /\bdonat/i);
});

test("the brief cites the example at its real commit and its real line numbers", () => {
  const content = brief();
  assert.ok(content.includes("953f864"));
  // Line anchors the brief relies on (checked against voting.compact at 953f864 on 2026-11-28).
  for (const anchor of [":84-93", ":106-117", ":157-171", ":148-155", ":60-78", ":45-47"]) {
    assert.ok(content.includes(anchor), "missing source anchor " + anchor);
  }
});
