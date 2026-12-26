import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// GROK-24: guards for research/eligibility-widget-feasibility.md. Values come
// from the project brief, independently of the brief file.
const root = fileURLToPath(new URL("../", import.meta.url));
const briefPath = "research/eligibility-widget-feasibility.md";
const guidePath = "research/README.md";
const addresses = {
  cardano: "addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
  midnight: "mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
};
const affiliation = "Independent builder — not affiliated with the Midnight Foundation or IOG.";
const brief = () => readFileSync(join(root, briefPath), "utf8");

test("the eligibility brief exists and has exactly one row in the research reading guide", () => {
  assert.ok(existsSync(join(root, briefPath)), briefPath + " is missing");
  const rows = [...readFileSync(join(root, guidePath), "utf8").matchAll(/^\| \[`eligibility-widget-feasibility\.md`\]\(eligibility-widget-feasibility\.md\)/gm)];
  assert.equal(rows.length, 1);
});

test("the eligibility brief carries both exact addresses, @kshot9000, the independence line and says Tip", () => {
  const content = brief();
  for (const [network, address] of Object.entries(addresses)) {
    assert.match(content, new RegExp("(?<![\\w-])" + address + "(?![\\w-])"), "the " + network + " address must be complete");
  }
  assert.match(content, /@kshot9000\b/);
  assert.ok(content.includes(affiliation));
  assert.match(content, /\bTip\b/);
  assert.doesNotMatch(content, /\bdonat/i);
});

test("the brief keeps disclosure holder-mediated and never promises a viewing key or background check", () => {
  const content = brief();
  assert.match(content, /holder-mediated/);
  assert.match(content, /no passive viewing key/i);
  assert.match(content, /no silent background check/i);
  assert.match(content, /The true claim is "the site learns the boolean only, and only when the holder chooses to prove it\."/);
  assert.match(content, /cannot promise[\s\S]*the person at the keyboard is the holder/);
  assert.match(content, /\*\*Invented\*\*, fills HERMES-2 gap 5/);
  for (const line of content.split("\n")) {
    if (!/viewing key/i.test(line)) continue;
    assert.match(
      line,
      /no |not |cannot|Not safe|ahead of the platform|there is none|There is no viewing key|no method that hands/i,
      "an unqualified viewing-key claim: " + line.slice(0, 160)
    );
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
  assert.match(content, /## What I did not verify/);
  assert.match(content, /\*\*Not opened\*\*/);
});

test("the brief cites the NightPass/NightAttest contracts and the DApp Connector 4.1.0 typings at real line numbers", () => {
  const content = brief();
  const nightpass = readFileSync(join(root, "apps/nightpass/contract/nightpass.compact"), "utf8").split("\n");
  const nightattest = readFileSync(join(root, "apps/nightattest/contract/nightattest.compact"), "utf8").split("\n");
  for (const anchor of [
    "nightpass.compact:85-98",
    "nightpass.compact:56-68",
    "nightpass.compact:47-50",
    "nightattest.compact:60-71",
    "api.d.ts:37",
    "api.d.ts:161",
    "api.d.ts:289",
  ]) {
    assert.ok(content.includes(anchor), "missing source anchor " + anchor);
  }
  // The cited lines still hold what the brief says they hold on main.
  assert.match(nightpass[84], /^export circuit present\(challenge: Bytes<32>, expiresAtEpoch: Uint<64>, verifierId: Bytes<32>\)/);
  assert.match(nightpass[87], /acceptedChallenges\.member\(key\)/);
  assert.match(nightpass[95], /activeCredentials\.checkRoot/);
  assert.match(nightpass[55], /^export circuit issue\(/);
  assert.match(nightattest[59], /^export circuit present\(challenge: Bytes<32>, verifierId: Bytes<32>\)/);
});
