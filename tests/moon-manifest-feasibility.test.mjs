import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// GROK-29: guards for research/moon-manifest-feasibility.md. Values come
// from the project brief, independently of the brief file.
const root = fileURLToPath(new URL("../", import.meta.url));
const briefPath = "research/moon-manifest-feasibility.md";
const guidePath = "research/README.md";
const addresses = {
  cardano: "addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
  midnight: "mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
};
const affiliation = "Independent builder — not affiliated with the Midnight Foundation or IOG.";
const brief = () => readFileSync(join(root, briefPath), "utf8");

test("the MoonManifest brief exists and has exactly one row in the research reading guide", () => {
  assert.ok(existsSync(join(root, briefPath)), briefPath + " is missing");
  const rows = [...readFileSync(join(root, guidePath), "utf8").matchAll(/^\| \[`moon-manifest-feasibility\.md`\]\(moon-manifest-feasibility\.md\)/gm)];
  assert.equal(rows.length, 1);
});

test("the MoonManifest brief carries both exact addresses, @kshot9000, the independence line and says Tip", () => {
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

test("the brief holds the honesty boundary: no live settlement, no shielded cross-chain, holder-mediated disclosure", () => {
  const content = brief();
  assert.match(content, /design-and-simulator track until bridges open/);
  assert.match(content, /Live asset settlement and shielded cross-chain value are not available today/);
  assert.match(content, /OFF pending a separate governance action/);
  assert.match(content, /unshielded by design/);
  assert.match(content, /There is no shielded cross-chain transfer/);
  assert.match(content, /holder-mediated/);
  assert.match(content, /there are no passive viewing keys/);
  assert.match(content, /The auditor cannot pull/);
  assert.match(content, /unconditionally transferable bearer instruments/);
  assert.ok(content.includes("A proof checks the opening or the attestation, not the off-chain fact."));
  // "live asset settlement", "shielded cross-chain", "viewing key" appear only as things denied or not safe.
  for (const line of content.split("\n")) {
    if (!/live asset settlement|shielded cross-chain|viewing key/i.test(line)) continue;
    assert.match(
      line,
      /\bno\b|\bnot\b|never|cannot|Nobody|Not safe|are not available|Design-only|no live asset|or any shielded|"Regulator viewing keys,"|"Private cross-chain settlement,"|"shielded USDM,"/i,
      "an unqualified settlement or viewing-key claim: " + line.slice(0, 200),
    );
  }
});

test("invented lifecycle pieces and the compliance presentation are marked against HERMES-2 gaps", () => {
  const content = brief();
  assert.match(content, /Predicate over a trade manifest: \*\*Invented\*\*, fills HERMES-2 gap 12/);
  assert.match(content, /\*\*Invented\*\*, fills HERMES-2 gap 12/);
  assert.match(content, /HERMES-2 gap 8/);
  assert.match(content, /HERMES-2 gap 10/);
  for (const label of ["**Invented**", "**Design-only**"]) {
    assert.ok(content.includes(label), "missing label " + label);
  }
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

test("the brief cites Silent Gavel, NightPass and chips.compact at real line numbers", () => {
  const content = brief();
  const gavel = readFileSync(join(root, "apps/silent-gavel/contract/silent-gavel.compact"), "utf8").split("\n");
  const nightpass = readFileSync(join(root, "apps/nightpass/contract/nightpass.compact"), "utf8").split("\n");
  for (const anchor of ["silent-gavel.compact:135", "nightpass.compact:85-98"]) {
    assert.ok(content.includes(anchor), "missing source anchor " + anchor);
  }
  assert.match(gavel[134], /The contract has no token transfers/);
  assert.match(nightpass[84], /^export circuit present\(/);
  assert.match(content, /chips\.compact:345-346/);
  assert.match(content, /chips\.compact:352-355/);
});
