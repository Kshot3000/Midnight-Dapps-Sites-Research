import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// GROK-42: guards for research/eligibility-qa.md. Values come from the project
// brief and the eligibility contract, independently of the brief file.
const root = fileURLToPath(new URL("../", import.meta.url));
const briefPath = "research/eligibility-qa.md";
const guidePath = "research/README.md";
const addresses = {
  cardano: "addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
  midnight: "mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
};
const affiliation = "Independent builder — not affiliated with the Midnight Foundation or IOG.";
const read = (path) => readFileSync(join(root, path), "utf8");
const brief = () => read(briefPath);
const exact = (address) => new RegExp("(?<![\\w-])" + address + "(?![\\w-])");
const contract = () => read("apps/eligibility/contract/eligibility.compact");

test("the Eligibility QA brief exists and has exactly one row in the research reading guide and the launch audit", () => {
  assert.ok(existsSync(join(root, briefPath)), briefPath + " is missing");
  const rows = [...read(guidePath).matchAll(/^\| \[`eligibility-qa\.md`\]\(eligibility-qa\.md\) \(GROK-42\)/gm)];
  assert.equal(rows.length, 1);
  const audit = [...read("research/launch-audit.md").matchAll(/^\| `research\/eligibility-qa\.md` \(GROK-42\) \|/gm)];
  assert.equal(audit.length, 1);
});

test("the Eligibility QA brief ends with the byte-exact footer, says Tip and has no personal info", () => {
  const content = brief();
  for (const [network, address] of Object.entries(addresses)) {
    assert.match(content, exact(address), "the " + network + " address must be complete");
  }
  const footer = content.slice(content.lastIndexOf("\n---\n"));
  assert.ok(footer.includes("- **Cardano (ADA):** " + addresses.cardano + "\n"));
  assert.ok(footer.includes("- **Midnight (shielded):** " + addresses.midnight + "\n"));
  assert.match(footer, /@kshot9000\b/);
  assert.ok(footer.includes(affiliation));
  assert.match(content, /\bTip\b/);
  assert.doesNotMatch(content, /\bDonate\b/);
  assert.doesNotMatch(content, /\bKyle\b/, "no personal names");
  assert.doesNotMatch(content, /:6300\b/, "proof server is :6301 only");
});

test("the brief names every exported circuit and witness, and the attribute stays a witness", () => {
  const content = brief();
  const source = contract();
  const impure = [...source.matchAll(/^export circuit (\w+)/gm)].map((m) => m[1]);
  const pure = [...source.matchAll(/^export pure circuit (\w+)/gm)].map((m) => m[1]);
  const witnesses = [...source.matchAll(/^witness (\w+)/gm)].map((m) => m[1]);
  assert.deepEqual(impure, ["issue", "revoke", "advanceEpoch", "presentEligibility"]);
  assert.deepEqual(pure, ["issuerKey", "holderKey", "credentialCommitment", "credentialLeaf", "requestKey"]);
  for (const name of [...impure, ...pure, ...witnesses]) assert.ok(content.includes("`" + name + "`"), name + " missing from brief");
  assert.ok(content.includes("4 impure circuits"));
  assert.ok(witnesses.includes("holderAttribute"));
  const signature = source.match(/^export circuit presentEligibility\(([^)]*)\)/m)[1];
  assert.doesNotMatch(signature, /attribute/i, "the attribute must not be a circuit argument");
  for (const tag of ["eligibility:issuer:v1", "eligibility:holder:v1", "eligibility:credential:v2", "eligibility:leaf:v1", "eligibility:request:v1"]) {
    assert.ok(source.includes('"' + tag + '"'), tag + " domain tag");
    assert.ok(content.includes(tag));
  }
});

test("every Preview or Preprod mention in the brief is labelled testnet and the pins match the matrix", () => {
  const content = brief();
  for (const line of content.split("\n").filter((l) => /Preview|Preprod/.test(l))) {
    assert.match(line, /testnet/i, "unlabelled network: " + line.slice(0, 80));
  }
  for (const pin of ["0.36.1", "0.28.0", "0.21.0", "5.0.1", "2.0.1", "4.1.0", "9.0.2", "4.4.101", "ledger 9"]) {
    assert.ok(content.includes(pin), pin);
  }
  assert.doesNotMatch(content, /Compact 0\.3[0-57-9]\b|compact compile \+0\.(?!36\.1)/);
});

test("the Eligibility QA brief is proposal-only, numbers findings and fixes, and has a NOT verified section", () => {
  const content = brief();
  assert.match(content, /proposals? only/i);
  assert.match(content, /^## 6\. Fix list/m);
  const fixes = [...content.matchAll(/^(\d+)\. \*\*File:\*\*/gm)].map((m) => Number(m[1]));
  assert.ok(fixes.length >= 5);
  assert.deepEqual(fixes, fixes.map((_, i) => i + 1));
  const findings = [...content.matchAll(/^\| F(\d+) \| (High|Medium|Low) \|/gm)];
  assert.ok(findings.length >= 1);
  assert.deepEqual(findings.map((m) => Number(m[1])), findings.map((_, i) => i + 1));
  const count = (level) => findings.filter((m) => m[2] === level).length;
  const summary = findings.length + " findings: " + count("High") + " High, " + count("Medium") + " Medium, " + count("Low") + " Low.";
  assert.ok(content.includes(summary), "summary must read: " + summary);
  const notVerified = content.match(/^## NOT verified\n([\s\S]*?)(?=^## |^---$)/m);
  assert.ok(notVerified, "needs a NOT verified section");
  for (const topic of [/wallet/i, /proof server/i, /testnet/i, /threshold/i]) assert.match(notVerified[1], topic);
});

test("the eligibility surfaces still carry the lines the brief cites, byte-exact footers, and F1/F3 stay honest", () => {
  const readme = read("apps/eligibility/README.md");
  const page = read("apps/eligibility/index.html");
  for (const [name, content] of Object.entries({ readme, page })) {
    for (const address of Object.values(addresses)) assert.match(content, exact(address), name + " footer address");
    assert.match(content, /@kshot9000\b/, name + " tag");
    assert.ok(content.includes(affiliation), name + " independence line");
    assert.doesNotMatch(content, /\bDonate\b/, name);
    assert.match(content, /no passive viewing key/, name + " holder-mediated line");
  }
  assert.ok(readme.includes("**The boolean is the whole answer.**"));
  assert.ok(readme.includes("**Attestation is not verification.**"));
  assert.ok(readme.includes("Preview and Preprod are testnets"));
  assert.ok(page.includes("This browser runs a simulated contract."));
  const content = brief();
  // F1 stays open while no ledger field records the threshold and challenges are a plain Set.
  const ledgerLines = contract().split("\n").filter((l) => /^export (sealed )?ledger /.test(l));
  const f1Open = !ledgerLines.some((l) => /threshold/i.test(l)) && ledgerLines.some((l) => /acceptedChallenges: Set</.test(l));
  assert.equal(/^\| F1 \| High \| `apps\/eligibility\/contract\/eligibility\.compact:35, 106-124`/m.test(content), f1Open);
  // F3 stays open while the README still calls GROK-24 "still queued".
  const f3Open = readme.includes("still queued");
  // The fix holds only while the recorded key comes from the threshold the circuit compares.
  const present = contract().slice(contract().indexOf("export circuit presentEligibility("));
  assert.match(present, /disclose\(requestKey\(siteId, threshold, nonce\)\)/);
  assert.match(present, /attribute >= threshold/);
  assert.match(present, /acceptedRequests\.insert\(request\)/);
  assert.equal(/^\| F3 \| Low \| `apps\/eligibility\/README\.md:7, 59`/m.test(content), f3Open);
});
