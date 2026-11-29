import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// GROK-22: guards for research/escrow-feasibility.md. Values come from the
// project brief, independently of the brief file.
const root = fileURLToPath(new URL("../", import.meta.url));
const briefPath = "research/escrow-feasibility.md";
const guidePath = "research/README.md";
const addresses = {
  cardano: "addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
  midnight: "mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
};
const affiliation = "Independent builder — not affiliated with the Midnight Foundation or IOG.";
const brief = () => readFileSync(join(root, briefPath), "utf8");

test("the escrow brief exists and has exactly one row in the research reading guide", () => {
  assert.ok(existsSync(join(root, briefPath)), briefPath + " is missing");
  const rows = [...readFileSync(join(root, guidePath), "utf8").matchAll(/^\| \[`escrow-feasibility\.md`\]\(escrow-feasibility\.md\)/gm)];
  assert.equal(rows.length, 1);
});

test("the escrow brief carries both exact addresses, @kshot9000 and the independence line", () => {
  const content = brief();
  for (const [network, address] of Object.entries(addresses)) {
    assert.match(content, new RegExp("(?<![\\w-])" + address + "(?![\\w-])"), "the " + network + " address must be complete");
  }
  assert.match(content, /@kshot9000\b/);
  assert.ok(content.includes(affiliation));
});

test("the brief states there is no official full lifecycle and never claims a viewing key", () => {
  const content = brief();
  assert.match(content, /no example has a time-locked refund, a dispute path, or partial refunds/i);
  assert.match(content, /delivery proven/i);
  assert.match(content, /Invented/);
  assert.match(content, /holder-mediated/);
  assert.match(content, /no passive viewing key/i);
  assert.match(content, /The true claim is "funds are proven locked under public rules/);
  for (const line of content.split("\n")) {
    if (!/viewing key/i.test(line)) continue;
    assert.match(
      line,
      /no |not |cannot|can't|Not safe|ahead of the platform|There is no viewing key|any mention of a viewing key/i,
      "an unqualified viewing-key claim: " + line.slice(0, 160)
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

test("the brief cites the official examples at their real commit and real line numbers", () => {
  const content = brief();
  assert.ok(content.includes("953f864"));
  for (const anchor of [
    "private-tip-jar.compact:91-116",
    "roulette.compact:152-177",
    "roulette.compact:119-125",
    "roulette.compact:200-234",
    "silent-auction.compact:38",
    "chips.compact:282-288",
    "token-transfers.compact:48-50",
  ]) {
    assert.ok(content.includes(anchor), "missing source anchor " + anchor);
  }
});
