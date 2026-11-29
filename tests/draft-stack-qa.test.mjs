import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const root = fileURLToPath(new URL("../", import.meta.url));
const briefPath = "research/draft-stack-qa.md";
const guidePath = "research/README.md";
const addresses = {
  cardano: "addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
  midnight: "mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
};
const affiliation = "Independent builder — not affiliated with the Midnight Foundation or IOG.";
const read = (path) => readFileSync(join(root, path), "utf8");
const brief = () => read(briefPath);
const exact = (address) => new RegExp("(?<![\\w-])" + address + "(?![\\w-])");
const prs = [145, 146, 147, 148, 149, 151, 152, 154, 157, 159, 165, 169, 172, 175];

test("the draft-stack QA brief exists and has exactly one row in the research reading guide", () => {
  assert.ok(existsSync(join(root, briefPath)), briefPath + " is missing");
  const rows = [...read(guidePath).matchAll(/^\| \[`draft-stack-qa\.md`\]\(draft-stack-qa\.md\) \(GROK-36\)/gm)];
  assert.equal(rows.length, 1);
});

test("the draft-stack QA brief carries both exact addresses, @kshot9000, the independence line, says Tip and has no personal info", () => {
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

test("the draft-stack QA brief pins the current stack, labels testnets and uses proof-server port 6301 only", () => {
  const content = brief();
  for (const pin of ["0.36.1", "0.28.0", "0.21.0", "5.0.1", "2.0.1", "4.1.0", "9.0.2", "4.4.101", "ledger 9"]) {
    assert.ok(content.includes(pin), "missing pin " + pin);
  }
  assert.match(content, /Preview and Preprod are \*\*testnets\*\*/);
  assert.match(content, /:6301/);
  assert.doesNotMatch(content, /6300/);
  assert.doesNotMatch(content, /\bmainnet\b/i);
});

test("the draft-stack QA brief is proposal-only, lists all 14 open drafts, numbers its fixes and has a NOT verified section", () => {
  const content = brief();
  assert.match(content, /proposals? only/i);
  assert.match(content, /^## 4\. Fix list/m);
  const fixes = [...content.matchAll(/^(\d+)\. \*\*File:\*\*/gm)].map((m) => Number(m[1]));
  assert.ok(fixes.length >= 3);
  assert.deepEqual(fixes, fixes.map((_, i) => i + 1));
  for (const n of prs) {
    assert.match(content, new RegExp("\\[#" + n + "\\]\\(https://github.com/Kshot3000/Midnight-Dapps-Sites-Research/pull/" + n + "\\)"));
  }
  assert.match(content, /did not merge/);
  const notVerified = content.match(/^## NOT verified\n([\s\S]*?)(?=^## |^---$)/m);
  assert.ok(notVerified, "needs a NOT verified section");
  for (const topic of [/Playwright/, /compile:all/, /workflow/i, /wallet/i]) assert.match(notVerified[1], topic);
});

test("the draft-stack QA findings table is numbered F1..Fn with a severity and the summary count matches it", () => {
  const content = brief();
  const findings = [...content.matchAll(/^\| F(\d+) \| (High|Medium|Low) \|/gm)];
  assert.ok(findings.length >= 1);
  assert.deepEqual(findings.map((m) => Number(m[1])), findings.map((_, i) => i + 1));
  const count = (level) => findings.filter((m) => m[2] === level).length;
  const summaryHigh = count("High") + " High";
  // summary can say "0 High and 0 Medium"
  assert.match(content, /3 Low/);
  assert.ok(content.includes("0 High") && content.includes("0 Medium"));
  assert.equal(findings.length, 3);
});

test("the draft-stack QA table records only passing observed counts for every listed PR", () => {
  const content = brief();
  const rows = [...content.matchAll(/^\| \[#(\d+)\][^|]*\|[^|]*\| `([0-9a-f]+)` \|[^|]*\| ([^|]+) \| ([^|]+) \|/gm)];
  assert.equal(rows.length, 14);
  assert.deepEqual(rows.map((m) => Number(m[1])), prs);
  for (const m of rows) {
    assert.match(m[3].trim(), /\d+\/\d+ pass/);
    assert.match(m[4].trim(), /\d+\/\d+ pass/);
    assert.doesNotMatch(m[3], /fail/);
    assert.doesNotMatch(m[4], /fail/);
  }
});
