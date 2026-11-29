import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// GROK-31: guards for research/moonshroud-feasibility.md. Values come
// from the project brief, independently of the brief file.
const root = fileURLToPath(new URL("../", import.meta.url));
const briefPath = "research/moonshroud-feasibility.md";
const guidePath = "research/README.md";
const addresses = {
  cardano: "addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
  midnight: "mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
};
const affiliation = "Independent builder — not affiliated with the Midnight Foundation or IOG.";
const brief = () => readFileSync(join(root, briefPath), "utf8");

test("the Moonshroud brief exists and has exactly one row in the research reading guide", () => {
  assert.ok(existsSync(join(root, briefPath)), briefPath + " is missing");
  const rows = [...readFileSync(join(root, guidePath), "utf8").matchAll(/^\| \[`moonshroud-feasibility\.md`\]\(moonshroud-feasibility\.md\)/gm)];
  assert.equal(rows.length, 1);
});

test("the Moonshroud brief carries both exact addresses, @kshot9000, the independence line and says Tip", () => {
  const content = brief();
  for (const [network, address] of Object.entries(addresses)) {
    assert.match(content, new RegExp("(?<![\\w-])" + address + "(?![\\w-])"), "the " + network + " address must be complete");
  }
  assert.match(content, /@kshot9000\b/);
  assert.ok(content.includes(affiliation));
  assert.match(content, /\bTip\b/);
  assert.doesNotMatch(content, /\bdonat/i);
  assert.equal((content.match(/(?<![\w-])addr1[0-9a-z]+/g) || []).length, 1);
  assert.doesNotMatch(content, /[\w.+-]+@[\w-]+\.[\w.]+/);
  assert.doesNotMatch(content, /\b\d{2,5} [A-Z][a-z]+ (Street|St|Avenue|Ave|Road|Rd|Drive|Dr)\b/);
  assert.doesNotMatch(content, /\bKyle\b/);
});

test("the brief holds the honesty boundary: local vault is not on-chain privacy, the browser cannot block what the user pastes", () => {
  const content = brief();
  assert.ok(content.includes("A local vault is a local security claim, not a Midnight claim."));
  assert.match(content, /A browser cannot block what the user pastes or submits outside the mediated flow/);
  assert.match(content, /the vault stays off-chain by the backlog's own definition/);
  assert.match(content, /holder-mediated only/);
  assert.match(content, /no passive viewing keys/);
  assert.match(content, /no real credentials, no real browsing data, and no saved sign-ins/i);
  for (const line of content.split("\n")) {
    if (!/on-chain privacy|on-chain private|zero-knowledge (browsing|vault)|Midnight-encrypted|blocks? what/i.test(line)) continue;
    assert.match(
      line,
      /\bnot\b|\bno\b|never|cannot|none of those|Not safe|"Midnight-encrypted browsing,"|"Sites can't see your data,"/i,
      "an unqualified vault-privacy or blocking claim: " + line.slice(0, 200),
    );
  }
});

test("invented pieces are marked against the HERMES-2 gap list and the connector gaps are named", () => {
  const content = brief();
  assert.match(content, /Origin binding: \*\*Invented\*\*, fills the leftover part of HERMES-2 gap 1/);
  for (const gap of ["HERMES-2 gap 5", "HERMES-2 gap 8", "HERMES-2 gap 11", "HERMES-2 gap 12"]) {
    assert.ok(content.includes(gap), "missing " + gap);
  }
  assert.match(content, /\*\*Invented\*\*, and outside the HERMES-2 gap list/);
  assert.match(content, /does not have is a credential-presentation method, an origin field/);
  assert.match(content, /\*\*No method exists\*\*/);
  assert.match(content, /HERMES-10/);
});

test("the brief says Windows is feasible first, pins the stack, labels testnets and uses port 6301 only", () => {
  const content = brief();
  assert.match(content, /\*\*Verdict: Windows is feasible first\.\*\*/);
  assert.match(content, /^## Windows vs Android$/m);
  for (const pin of ["0.36.1", "0.28.0", "5.0.1", "2.0.1", "4.1.0", "9.0.2", "4.4.101", "ledger 9"]) {
    assert.ok(content.includes(pin), "missing pin " + pin);
  }
  assert.match(content, /Preview and Preprod are \*\*testnets\*\*/);
  assert.match(content, /:6301/);
  assert.doesNotMatch(content, /6300/);
  assert.doesNotMatch(content, /\bmainnet\b(?![^\n]*(Not safe|claim))/i);
  assert.match(content, /## What I did not verify/);
  assert.match(content, /fetched 2026-11-29/);
  for (const url of [
    "https://registry.npmjs.org/@midnight-ntwrk/dapp-connector-api/-/dapp-connector-api-4.1.0.tgz",
    "https://docs.midnight.network/guides/browser-dapp",
    "https://developer.android.com/privacy-and-security/keystore",
    "https://learn.microsoft.com/en-gb/deployedge/microsoft-edge-security-password-manager-security",
  ]) {
    assert.ok(content.includes("(" + url + ")"), "missing primary source " + url);
  }
});

test("the brief cites NightPass at real line numbers", () => {
  const content = brief();
  const nightpass = readFileSync(join(root, "apps/nightpass/contract/nightpass.compact"), "utf8").split("\n");
  for (const anchor of [
    "nightpass.compact:25",
    "nightpass.compact:41-43",
    "nightpass.compact:47-50",
    "nightpass.compact:85-98",
    "nightpass.compact:97",
  ]) {
    assert.ok(content.includes(anchor), "missing source anchor " + anchor);
  }
  assert.match(nightpass[24], /^export ledger acceptedChallenges: Set<Bytes<32>>;/);
  assert.match(nightpass[40], /^export pure circuit credentialCommitment\(/);
  assert.match(nightpass[46], /^export pure circuit credentialLeaf\(/);
  assert.match(nightpass[84], /^export circuit present\(/);
  assert.match(nightpass[96], /acceptedChallenges\.insert\(nonce\)/);
});
