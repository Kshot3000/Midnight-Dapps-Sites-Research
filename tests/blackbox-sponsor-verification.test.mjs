import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const root = fileURLToPath(new URL("../", import.meta.url));
const briefPath = "research/blackbox-sponsor-verification.md";
const guidePath = "research/README.md";
const addresses = {
  cardano: "addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
  midnight: "mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
};
const affiliation = "Independent builder — not affiliated with the Midnight Foundation or IOG.";
const read = (path) => readFileSync(join(root, path), "utf8");
const brief = () => read(briefPath);
const exact = (address) => new RegExp("(?<![\\w-])" + address + "(?![\\w-])");

test("the BlackBox sponsor-verification brief exists and has exactly one row in the research reading guide", () => {
  assert.ok(existsSync(join(root, briefPath)), briefPath + " is missing");
  const rows = [...read(guidePath).matchAll(/^\| \[`blackbox-sponsor-verification\.md`\]\(blackbox-sponsor-verification\.md\) \(GROK-37\)/gm)];
  assert.equal(rows.length, 1);
});

test("the BlackBox sponsor-verification brief carries both exact addresses, @kshot9000, the independence line, says Tip and has no personal info", () => {
  const content = brief();
  for (const [network, address] of Object.entries(addresses)) {
    assert.match(content, exact(address), "the " + network + " address must be complete");
  }
  assert.match(content, /@kshot9000\b/);
  assert.ok(content.includes(affiliation));
  assert.match(content, /\bTip\b/);
  assert.doesNotMatch(content, /\bDonate\b/);
  assert.doesNotMatch(content, /[\w.+-]+@[\w-]+\.[a-z]{2,}/i, "no email address");
  assert.doesNotMatch(content, /\(?\b\d{3}\)?[-. ]\d{3}[-. ]\d{4}\b/, "no phone number");
  assert.doesNotMatch(content, /\bKyle\b/, "no personal names");
});

test("the BlackBox sponsor-verification brief pins the current stack, labels testnets and uses proof-server port 6301 only", () => {
  const content = brief();
  for (const pin of ["0.36.1", "0.28.0", "0.21.0", "5.0.1", "2.0.1", "4.1.0", "9.0.2", "4.4.101", "ledger 9"]) {
    assert.ok(content.includes(pin), "missing pin " + pin);
  }
  assert.match(content, /Preview and Preprod are \*\*testnets\*\*/);
  assert.match(content, /:6301/);
  assert.doesNotMatch(content, /6300/);
  assert.doesNotMatch(content, /\bmainnet\b/i);
});

test("the brief reports VERIFIED, DIFFERENT or NOT FOUND for each named call, with typings evidence, and is proposal-only", () => {
  const content = brief();
  assert.match(content, /balanceUnboundTransaction[^\n]*\n(?:.*\n){0,3}.*\*\*VERIFIED\*\*/);
  assert.match(content, /balanceFinalizedTransaction[^\n]*\n(?:.*\n){0,3}.*\*\*VERIFIED\*\*/);
  assert.match(content, /tokenKindsToBalance/);
  assert.match(content, /\*\*NOT FOUND\*\*/);
  assert.match(content, /\*\*DIFFERENT\*\*/);
  assert.match(content, /wallet-sdk-facade@5\.0\.1/);
  assert.ok(content.includes("balanceUnboundTransaction(tx: UnboundTx, options: {"));
  assert.ok(content.includes("balanceFinalizedTransaction(tx: FinalizedTx, options: {"));
  assert.ok(content.includes("type TokenKindsToBalance = 'all' | TokenKind[]"));
  assert.match(content, /proposals? only/i);
  const fixes = [...content.matchAll(/^(\d+)\. \*\*File:\*\*/gm)].map((m) => Number(m[1]));
  assert.ok(fixes.length >= 3);
  assert.deepEqual(fixes, fixes.map((_, i) => i + 1));
});

test("the brief states what Phase 3 can and cannot build on, and has a NOT verified section", () => {
  const content = brief();
  assert.match(content, /What Phase 3 can build on/);
  assert.match(content, /Cannot build on/);
  assert.match(content, /NOT FOUND/);
  const notVerified = content.match(/^## NOT verified\n([\s\S]*?)(?=^## |^---$)/m);
  assert.ok(notVerified, "needs a NOT verified section");
  for (const topic of [/sponsorship/, /Preview \(testnet\)/, /proof-server/, /transaction/]) {
    assert.match(notVerified[1], topic);
  }
});

test("the brief is typings-and-docs only: it does not claim a live run or a transaction was signed", () => {
  const content = brief();
  assert.match(content, /No transaction was signed/);
  assert.match(content, /no Preview \(testnet\) or Preprod \(testnet\)/);
  assert.doesNotMatch(content, /I (submitted|signed|broadcast)/i);
});
