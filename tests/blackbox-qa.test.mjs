import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// GROK-33: guards for research/blackbox-qa.md. Values come
// from the project brief, independently of the brief file.
const root = fileURLToPath(new URL("../", import.meta.url));
const briefPath = "research/blackbox-qa.md";
const guidePath = "research/README.md";
const addresses = {
  cardano: "addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
  midnight: "mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
};
const affiliation = "Independent builder — not affiliated with the Midnight Foundation or IOG.";
const read = (path) => readFileSync(join(root, path), "utf8");
const brief = () => read(briefPath);
const exact = (address) => new RegExp("(?<![\\w-])" + address + "(?![\\w-])");

test("the BlackBox QA brief exists and has exactly one row in the research reading guide", () => {
  assert.ok(existsSync(join(root, briefPath)), briefPath + " is missing");
  const rows = [...read(guidePath).matchAll(/^\| \[`blackbox-qa\.md`\]\(blackbox-qa\.md\) \(GROK-33\)/gm)];
  assert.equal(rows.length, 1);
});

test("the BlackBox QA brief carries both exact addresses, @kshot9000, the independence line, says Tip and has no personal info", () => {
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

test("the BlackBox QA brief pins the current stack, labels testnets and uses proof-server port 6301 only", () => {
  const content = brief();
  for (const pin of ["0.36.1", "0.28.0", "0.21.0", "5.0.1", "2.0.1", "4.1.0", "9.0.2", "4.4.101", "ledger 9"]) {
    assert.ok(content.includes(pin), "missing pin " + pin);
  }
  assert.match(content, /Preview and Preprod are \*\*testnets\*\*/);
  assert.match(content, /:6301/);
  assert.doesNotMatch(content, /6300/);
  assert.doesNotMatch(content, /\bmainnet\b/i);
});

test("the BlackBox QA brief is proposal-only, numbers its fixes 1..n, notes the PR #184 merge and has a NOT verified section", () => {
  const content = brief();
  assert.match(content, /proposals? only/i);
  assert.match(content, /^## 7\. Fix list/m);
  const fixes = [...content.matchAll(/^(\d+)\. \*\*File:\*\*/gm)].map((m) => Number(m[1]));
  assert.ok(fixes.length >= 8);
  assert.deepEqual(fixes, fixes.map((_, i) => i + 1));
  assert.match(content, /\*\*The surface changed after the packet was written — noted, not assumed\.\*\*/);
  for (const pr of [/PR #184/, /d38d44d/, /PR #190/]) assert.match(content, pr);
  const notVerified = content.match(/^## NOT verified\n([\s\S]*?)(?=^## |^---$)/m);
  assert.ok(notVerified, "needs a NOT verified section");
  for (const topic of [/emit/, /DUST sponsorship/, /wallet/i, /GROK-34/]) assert.match(notVerified[1], topic);
});

test("the BlackBox QA findings table is numbered F1..Fn with a severity and the summary count matches it", () => {
  const content = brief();
  const findings = [...content.matchAll(/^\| F(\d+) \| (High|Medium|Low) \|/gm)];
  assert.ok(findings.length >= 1);
  assert.deepEqual(findings.map((m) => Number(m[1])), findings.map((_, i) => i + 1));
  const count = (level) => findings.filter((m) => m[2] === level).length;
  const summary = findings.length + " findings: " + count("High") + " High, " + count("Medium") + " Medium, " + count("Low") + " Low.";
  assert.ok(content.includes(summary), "summary must read: " + summary);
});

test("the BlackBox spec still carries the lines the brief cites and its byte-exact footer", () => {
  const spec = read("research/blackbox-spec.md");
  for (const address of Object.values(addresses)) assert.match(spec, exact(address), "spec footer address");
  assert.match(spec, /@kshot9000\b/);
  assert.ok(spec.includes(affiliation));
  assert.doesNotMatch(spec, /\bDonate\b/);
  assert.match(spec, /\*\*Preview testnet\*\* \(Ledger 9\)/);
  assert.ok(spec.includes("portal policy, not cryptography"));
  assert.ok(spec.includes("corroboration means distinct secrets, not proven distinct humans"));
  assert.ok(spec.includes("never supplied by a reporter"));
  // The pin sheet lists Compact JS 3.0.2; F1 stays open while the spec calls it off-matrix.
  assert.match(read("research/stack-versions.md"), /^\| Compact JS \| \*\*3\.0\.2\*\*/m);
  const f1Open = spec.includes("is not in this project's verified matrix");
  assert.equal(/^\| F1 \| Medium \| `research\/blackbox-spec\.md:16`/m.test(brief()), f1Open);
  // F2 stays open while the purpose paragraph promises independent insiders.
  const f2Open = spec.includes("`T` **independent** insiders");
  assert.equal(/^\| F2 \| Medium \| `research\/blackbox-spec\.md:8,99`/m.test(brief()), f2Open);
});
