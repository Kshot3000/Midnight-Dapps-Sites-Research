import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// GROK-43: guards for research/payroll-qa.md. Values come from the project
// brief and the payroll contract, independently of the brief file.
const root = fileURLToPath(new URL("../", import.meta.url));
const briefPath = "research/payroll-qa.md";
const guidePath = "research/README.md";
const addresses = {
  cardano: "addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
  midnight: "mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
};
const affiliation = "Independent builder — not affiliated with the Midnight Foundation or IOG.";
const read = (path) => readFileSync(join(root, path), "utf8");
const brief = () => read(briefPath);
const exact = (address) => new RegExp("(?<![\\w-])" + address + "(?![\\w-])");
const contract = () => read("apps/payroll/contract/payroll.compact");

test("the Payroll QA brief exists and has exactly one row in the research reading guide and the launch audit", () => {
  assert.ok(existsSync(join(root, briefPath)), briefPath + " is missing");
  const rows = [...read(guidePath).matchAll(/^\| \[`payroll-qa\.md`\]\(payroll-qa\.md\) \(GROK-43\)/gm)];
  assert.equal(rows.length, 1);
  const audit = [...read("research/launch-audit.md").matchAll(/^\| `research\/payroll-qa\.md` \(GROK-43\) \|/gm)];
  assert.equal(audit.length, 1);
});

test("the Payroll QA brief ends with the byte-exact footer, says Tip and has no personal info", () => {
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

test("the brief names every exported circuit and witness, and both facts stay witnesses", () => {
  const content = brief();
  const source = contract();
  const impure = [...source.matchAll(/^export circuit (\w+)/gm)].map((m) => m[1]);
  const pure = [...source.matchAll(/^export pure circuit (\w+)/gm)].map((m) => m[1]);
  const witnesses = [...source.matchAll(/^witness (\w+)/gm)].map((m) => m[1]);
  assert.deepEqual(impure, ["issue", "revoke", "advanceEpoch", "presentCompensation", "presentTenure"]);
  assert.deepEqual(pure, ["issuerKey", "holderKey", "credentialCommitment", "credentialLeaf", "salaryRequestKey", "tenureRequestKey"]);
  for (const name of [...impure, ...pure, ...witnesses]) assert.ok(content.includes("`" + name + "`"), name + " missing from brief");
  assert.ok(content.includes("5 impure circuits"));
  for (const fact of ["holderSalary", "holderTenureMonths"]) assert.ok(witnesses.includes(fact), fact + " must be a witness");
  for (const circuit of ["presentCompensation", "presentTenure"]) {
    const signature = source.match(new RegExp("^export circuit " + circuit + "\\(([^)]*)\\)", "m"))[1];
    assert.doesNotMatch(signature, /\bsalary\b|\btenureMonths\b/, "a fact must not be a circuit argument of " + circuit);
  }
  const ledgerLines = source.split("\n").filter((l) => /^export (sealed )?ledger /.test(l));
  assert.ok(!ledgerLines.some((l) => /salary|tenure|employer/i.test(l)), "no fact or employer field on the ledger");
  for (const tag of ["payroll:issuer:v1", "payroll:holder:v1", "payroll:credential:v2", "payroll:leaf:v1", "payroll:request:salary:v1", "payroll:request:tenure:v1"]) {
    assert.ok(source.includes('"' + tag + '"'), tag + " domain tag");
    assert.ok(content.includes(tag));
  }
});

test("the fixed simulated setup in the brief matches the browser simulator", () => {
  const content = brief();
  const sim = read("apps/payroll/src/browser-simulator.js");
  assert.match(sim, /const MIN_SALARY = 50000n;/);
  assert.match(sim, /const MIN_TENURE_MONTHS = 24n;/);
  assert.match(sim, /const EXPIRES_AT_EPOCH = 3n;/);
  assert.match(sim, /alice: \{ \.\.\.createHolderCredential\(\), salary: 85000n, tenureMonths: 30n \}/);
  assert.match(sim, /bob: \{ \.\.\.createHolderCredential\(\), salary: 42000n, tenureMonths: 8n \}/);
  assert.ok(content.includes("Alice attested salary 85000 / tenure 30 months, Bob 42000 / 8 months, public policies salary >= 50000 and tenure >= 24 months, credentials expiring at epoch 3"));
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

test("the Payroll QA brief is proposal-only, numbers findings and fixes, and has a NOT verified section", () => {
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

test("the payroll surfaces still carry the lines the brief cites, byte-exact footers, and F1/F5 stay honest", () => {
  const readme = read("apps/payroll/README.md");
  const page = read("apps/payroll/index.html");
  for (const [name, content] of Object.entries({ readme, page })) {
    for (const address of Object.values(addresses)) assert.match(content, exact(address), name + " footer address");
    assert.match(content, /@kshot9000\b/, name + " tag");
    assert.ok(content.includes(affiliation), name + " independence line");
    assert.doesNotMatch(content, /\bDonate\b/, name);
    assert.match(content, /no passive employer feed/, name + " holder-mediated line");
  }
  assert.ok(readme.includes("**Holder-mediated disclosure only.**"));
  assert.ok(readme.includes("**The boolean is the whole answer.**"));
  assert.ok(readme.includes("**Attestation is not verification.**"));
  assert.ok(readme.includes("**Who can honestly issue.**"));
  assert.ok(readme.includes("Preview and Preprod are testnets"));
  assert.ok(readme.includes("The current contract was [verified on Preview (testnet)](RUNBOOK-LIVE-PREVIEW.md#latest-run)"));
  assert.ok(page.includes("This browser runs a simulated contract."));
  const content = brief();
  // F1 stays open while no ledger field records the threshold and challenges are a plain Set.
  const ledgerLines = contract().split("\n").filter((l) => /^export (sealed )?ledger /.test(l));
  const f1Open = !ledgerLines.some((l) => /threshold/i.test(l)) && ledgerLines.some((l) => /acceptedChallenges: Set</.test(l));
  assert.equal(/^\| F1 \| High \| `apps\/payroll\/contract\/payroll\.compact:42, 132-154`/m.test(content), f1Open);
  // The fix holds only while each recorded key comes from the threshold that circuit compares.
  for (const [circuit, fact, minimum, key] of [
    ["presentCompensation", "holderSalary", "minSalary", "salaryRequestKey"],
    ["presentTenure", "holderTenureMonths", "minTenureMonths", "tenureRequestKey"],
  ]) {
    const body = contract().split("export circuit " + circuit + "(")[1].split("\n}")[0];
    assert.ok(body.includes(fact + "() >= " + minimum), circuit + " comparison");
    assert.ok(body.includes("recordAnswer(" + key + "(verifierId, " + minimum + ", nonce))"), circuit + " key");
  }
  // F5 stays open while the README still calls the Eligibility widget "in review".
  const f5Open = readme.includes("CLAUDE-ELIG-1, in review");
  assert.equal(/^\| F5 \| Low \| `apps\/payroll\/README\.md:61`/m.test(content), f5Open);
});
