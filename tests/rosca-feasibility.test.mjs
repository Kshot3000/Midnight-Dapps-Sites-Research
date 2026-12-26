import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// GROK-27: guards for research/rosca-feasibility.md. Values come
// from the project brief, independently of the brief file.
const root = fileURLToPath(new URL("../", import.meta.url));
const briefPath = "research/rosca-feasibility.md";
const guidePath = "research/README.md";
const addresses = {
  cardano: "addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
  midnight: "mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
};
const affiliation = "Independent builder — not affiliated with the Midnight Foundation or IOG.";
const brief = () => readFileSync(join(root, briefPath), "utf8");

test("the ROSCA brief exists and has exactly one row in the research reading guide", () => {
  assert.ok(existsSync(join(root, briefPath)), briefPath + " is missing");
  const rows = [...readFileSync(join(root, guidePath), "utf8").matchAll(/^\| \[`rosca-feasibility\.md`\]\(rosca-feasibility\.md\)/gm)];
  assert.equal(rows.length, 1);
});

test("the ROSCA brief carries both exact addresses, @kshot9000, the independence line and says Tip", () => {
  const content = brief();
  for (const [network, address] of Object.entries(addresses)) {
    assert.match(content, new RegExp("(?<![\\w-])" + address + "(?![\\w-])"), "the " + network + " address must be complete");
  }
  assert.match(content, /@kshot9000\b/);
  assert.ok(content.includes(affiliation));
  assert.match(content, /\bTip\b/);
  assert.doesNotMatch(content, /\bdonat/i);
});

test("the brief marks the draw and the contribution ledger invented and states the honest limits", () => {
  const content = brief();
  assert.match(content, /\*\*Invented\*\*, fills HERMES-2 gap 6/);
  assert.match(content, /\*\*Invented\*\*, fills HERMES-2 gap 7/);
  assert.ok(content.includes("The draw is only as fair as the commit-reveal inputs."));
  assert.match(content, /no trustless on-chain randomness/i);
  assert.match(content, /Last-revealer bias/);
  assert.match(content, /cannot make a member contribute next round/);
  assert.match(content, /A ROSCA is a trust circle, not a bank\./);
  assert.match(content, /public transaction/);
  // Yield, interest and guaranteed payouts appear only as things not promised.
  for (const line of content.split("\n")) {
    if (!/\byield\b|\binterest\b|guaranteed/i.test(line)) continue;
    assert.match(line, /no |not |never|cannot|Not safe|"Guaranteed payout,"/i, "an unqualified yield/guarantee claim: " + line.slice(0, 160));
  }
});

test("the brief pins the current stack, labels testnets, uses proof-server port 6301 only and says what was not verified", () => {
  const content = brief();
  for (const pin of ["0.36.1", "0.28", "5.0.1", "2.0.1", "4.1.0", "9.0.2", "4.4.101", "ledger 9"]) {
    assert.ok(content.includes(pin), "missing pin " + pin);
  }
  assert.match(content, /Preview and Preprod are \*\*testnets\*\*/);
  assert.match(content, /:6301/);
  assert.doesNotMatch(content, /6300/);
  assert.doesNotMatch(content, /\bmainnet\b(?![^\n]*(Not safe|claim))/i);
  assert.match(content, /## What I did not verify/);
  assert.match(content, /\*\*Not opened\*\*/);
});

test("the brief cites the Silent Gavel contract at real line numbers", () => {
  const content = brief();
  const gavel = readFileSync(join(root, "apps/silent-gavel/contract/silent-gavel.compact"), "utf8").split("\n");
  for (const anchor of [
    "silent-gavel.compact:133-148",
    "silent-gavel.compact:153-173",
    "silent-gavel.compact:179-182",
    "silent-gavel.compact:193-218",
  ]) {
    assert.ok(content.includes(anchor), "missing source anchor " + anchor);
  }
  // The cited lines still hold what the brief says they hold on main.
  assert.match(gavel[132], /^export circuit commitBid\(\)/);
  assert.match(gavel[152], /^export circuit revealBid\(/);
  assert.match(gavel[179], /forfeited\.insert\(slot\)/);
  assert.match(gavel[192], /^export circuit finalize\(\)/);
});
