import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// GROK-28: guards for research/eclipse-feasibility.md. Values come
// from the project brief, independently of the brief file.
const root = fileURLToPath(new URL("../", import.meta.url));
const briefPath = "research/eclipse-feasibility.md";
const guidePath = "research/README.md";
const addresses = {
  cardano: "addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
  midnight: "mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
};
const affiliation = "Independent builder — not affiliated with the Midnight Foundation or IOG.";
const brief = () => readFileSync(join(root, briefPath), "utf8");

test("the Eclipse brief exists and has exactly one row in the research reading guide", () => {
  assert.ok(existsSync(join(root, briefPath)), briefPath + " is missing");
  const rows = [...readFileSync(join(root, guidePath), "utf8").matchAll(/^\| \[`eclipse-feasibility\.md`\]\(eclipse-feasibility\.md\)/gm)];
  assert.equal(rows.length, 1);
});

test("the Eclipse brief carries both exact addresses, @kshot9000, the independence line and says Tip", () => {
  const content = brief();
  for (const [network, address] of Object.entries(addresses)) {
    assert.match(content, new RegExp("(?<![\\w-])" + address + "(?![\\w-])"), "the " + network + " address must be complete");
  }
  assert.match(content, /@kshot9000\b/);
  assert.ok(content.includes(affiliation));
  assert.match(content, /\bTip\b/);
  assert.doesNotMatch(content, /\bdonat/i);
  // No personal information: no other wallet strings, no emails, no street addresses.
  assert.equal((content.match(/(?<![\w-])addr1[0-9a-z]+/g) || []).length, 1);
  assert.doesNotMatch(content, /[\w.+-]+@[\w-]+\.[\w.]+/);
  assert.doesNotMatch(content, /\b\d{2,5} [A-Z][a-z]+ (Street|St|Avenue|Ave|Road|Rd|Drive|Dr)\b/);
});

test("the brief holds the honesty boundary: holder-mediated disclosure, no automatic or trustless reveal", () => {
  const content = brief();
  assert.match(content, /holder-mediated/);
  assert.match(content, /there are no passive viewing keys/);
  assert.match(content, /pre-committed disclosure mechanism/);
  assert.ok(content.includes("There is no automatic or trustless identity reveal"));
  assert.match(content, /cannot compel an opening/);
  assert.match(content, /cannot force repayment|Nothing on-chain forces repayment/);
  assert.ok(content.includes("A proof shows the issuer attested the fact, not that the underlying financial record was honest."));
  assert.match(content, /The arbitrator, from day one\./);
  // "automatic", "trustless" and "viewing key" appear only as things denied or not safe.
  for (const line of content.split("\n")) {
    if (!/automatic|trustless|viewing key/i.test(line)) continue;
    assert.match(line, /\bno\b|\bnot\b|never|cannot|Nobody|Not safe|"Automatic identity reveal,"/i, "an unqualified reveal claim: " + line.slice(0, 160));
  }
});

test("every disclosure mechanism and the repayment ledger are marked invented against HERMES-2 gaps", () => {
  const content = brief();
  for (const mechanism of ["M1 — Borrower-bound opening", "M2 — Arbitrator-held opening", "M2b — Sealed to the arbitrator's key", "M3 — Credit issuer as arbitrator", "M4 — Quorum opening"]) {
    const row = content.split("\n").find((line) => line.includes(mechanism));
    assert.ok(row, "missing mechanism " + mechanism);
    assert.match(row, /\*\*Invented\*\*/, mechanism + " must be marked invented");
  }
  assert.match(content, /\*\*Invented\*\*, fills HERMES-2 gap 5/);
  assert.match(content, /\*\*Invented\*\*, fills HERMES-2 gaps 7 and 10/);
  assert.match(content, /\*\*Invented\*\*, fills HERMES-2 gaps 9 and 12/);
});

test("the brief pins the current stack, labels testnets, uses proof-server port 6301 only and says what was not verified", () => {
  const content = brief();
  for (const pin of ["0.36.1", "0.28.0", "5.0.1", "2.0.1", "4.1.0", "9.0.2", "4.4.101", "ledger 9"]) {
    assert.ok(content.includes(pin), "missing pin " + pin);
  }
  assert.match(content, /Preview and Preprod are \*\*testnets\*\*/);
  assert.match(content, /:6301/);
  assert.doesNotMatch(content, /6300/);
  assert.doesNotMatch(content, /\bmainnet\b(?![^\n]*(Not safe|claim))/i);
  assert.match(content, /## What I did not verify/);
  assert.match(content, /\*\*Not opened\*\*/);
  assert.match(content, /fetched 2026-11-29/);
});

test("the brief cites the NightPass contract at real line numbers", () => {
  const content = brief();
  const nightpass = readFileSync(join(root, "apps/nightpass/contract/nightpass.compact"), "utf8").split("\n");
  for (const anchor of ["nightpass.compact:47-50", "nightpass.compact:52-54", "nightpass.compact:70-78", "nightpass.compact:80-83", "nightpass.compact:85-98"]) {
    assert.ok(content.includes(anchor), "missing source anchor " + anchor);
  }
  assert.match(nightpass[46], /^export pure circuit credentialLeaf\(/);
  assert.match(nightpass[51], /^circuit requireIssuer\(\)/);
  assert.match(nightpass[69], /^export circuit revoke\(/);
  assert.match(nightpass[79], /^export circuit advanceEpoch\(\)/);
  assert.match(nightpass[84], /^export circuit present\(/);
});
