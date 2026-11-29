import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// GROK-30: guards for research/nightward-feasibility.md. Values come
// from the project brief, independently of the brief file.
const root = fileURLToPath(new URL("../", import.meta.url));
const briefPath = "research/nightward-feasibility.md";
const guidePath = "research/README.md";
const addresses = {
  cardano: "addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
  midnight: "mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
};
const affiliation = "Independent builder — not affiliated with the Midnight Foundation or IOG.";
const brief = () => readFileSync(join(root, briefPath), "utf8");

test("the NightWard brief exists and has exactly one row in the research reading guide", () => {
  assert.ok(existsSync(join(root, briefPath)), briefPath + " is missing");
  const rows = [...readFileSync(join(root, guidePath), "utf8").matchAll(/^\| \[`nightward-feasibility\.md`\]\(nightward-feasibility\.md\)/gm)];
  assert.equal(rows.length, 1);
});

test("the NightWard brief carries both exact addresses, @kshot9000, the independence line and says Tip", () => {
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
});

test("the brief holds the honesty boundary: proofs are not legal compliance, revocation cannot claw back, records stay off-chain", () => {
  const content = brief();
  assert.match(content, /on-chain consent proof is not legal compliance|On-chain consent proofs must never be presented as legal compliance/);
  assert.match(content, /revocation cannot claw it back|cannot claw back delivered|does not claw back delivered/i);
  assert.match(content, /Records stay off-chain|records stay off-chain|The records, and the donor's identity, stay off-chain/);
  assert.match(content, /holder-mediated/);
  assert.match(content, /there are no passive viewing keys|There are no passive viewing keys/);
  assert.ok(content.includes("A proof shows the issuer attested the fact, not that the underlying record or consent form was honest."));
  assert.match(content, /The proof can't see inside `enc`/);
  assert.match(content, /no real health records, no real research datasets, and no named patients/i);
  for (const line of content.split("\n")) {
    if (!/legal compliance|claw back|clawback|viewing key|HIPAA|GDPR/i.test(line)) continue;
    assert.match(
      line,
      /\bno\b|\bnot\b|never|cannot|Not safe|"HIPAA on Midnight,"|"GDPR-compliant sharing,"|"viewing keys for health audit,"|"Regulators can inspect|"Revoke and the data is gone,"|is not legal compliance|must never be presented/i,
      "an unqualified compliance or clawback claim: " + line.slice(0, 200),
    );
  }
});

test("invented lifecycle pieces and delivery channels are marked against HERMES-2 gaps", () => {
  const content = brief();
  assert.match(content, /Binding scope into the leaf: \*\*Invented\*\*, gap 5/);
  assert.match(content, /Predicate over a consent\/dataset commitment: \*\*Invented\*\*, fills HERMES-2 gap 12/);
  for (const channel of ["D1 — Holder-to-buyer, out of band", "D2 — Content-addressed ciphertext", "D3 — Honest broker / data room"]) {
    assert.ok(content.includes(channel), "missing channel " + channel);
  }
  assert.match(content, /Clawback of delivered data is not available/);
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
  assert.match(content, /fetched 2026-11-29/);
});

test("the brief cites NightPass and voting.compact at real line numbers", () => {
  const content = brief();
  const nightpass = readFileSync(join(root, "apps/nightpass/contract/nightpass.compact"), "utf8").split("\n");
  for (const anchor of [
    "nightpass.compact:41-43",
    "nightpass.compact:47-50",
    "nightpass.compact:52-54",
    "nightpass.compact:56-68",
    "nightpass.compact:70-78",
    "nightpass.compact:85-98",
    "voting.compact:119-123",
    "voting.compact:122-123",
  ]) {
    assert.ok(content.includes(anchor), "missing source anchor " + anchor);
  }
  assert.match(nightpass[40], /^export pure circuit credentialCommitment\(/);
  assert.match(nightpass[46], /^export pure circuit credentialLeaf\(/);
  assert.match(nightpass[51], /^circuit requireIssuer\(\)/);
  assert.match(nightpass[55], /^export circuit issue\(/);
  assert.match(nightpass[69], /^export circuit revoke\(/);
  assert.match(nightpass[84], /^export circuit present\(/);
});
