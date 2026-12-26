import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// GROK-34: guards for research/blackbox-app-qa.md. Values come
// from the project brief, independently of the brief file.
const root = fileURLToPath(new URL("../", import.meta.url));
const briefPath = "research/blackbox-app-qa.md";
const guidePath = "research/README.md";
const addresses = {
  cardano: "addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
  midnight: "mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
};
const affiliation = "Independent builder — not affiliated with the Midnight Foundation or IOG.";
const read = (path) => readFileSync(join(root, path), "utf8");
const brief = () => read(briefPath);
const exact = (address) => new RegExp("(?<![\\w-])" + address + "(?![\\w-])");

test("the BlackBox app QA brief exists and has exactly one row in the research reading guide", () => {
  assert.ok(existsSync(join(root, briefPath)), briefPath + " is missing");
  const rows = [...read(guidePath).matchAll(/^\| \[`blackbox-app-qa\.md`\]\(blackbox-app-qa\.md\) \(GROK-34\)/gm)];
  assert.equal(rows.length, 1);
});

test("the BlackBox app QA brief carries both exact addresses, @kshot9000, the independence line, says Tip and has no personal info", () => {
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

test("the BlackBox app QA brief pins the current stack, labels testnets and uses proof-server port 6301 only", () => {
  const content = brief();
  for (const pin of ["0.36.1", "0.28.0", "0.21.0", "5.0.1", "2.0.1", "4.1.0", "9.0.2", "4.4.101", "ledger 9"]) {
    assert.ok(content.includes(pin), "missing pin " + pin);
  }
  assert.match(content, /Preview and Preprod are \*\*testnets\*\*/);
  assert.match(content, /:6301/);
  assert.doesNotMatch(content, /6300/);
  assert.doesNotMatch(content, /\bmainnet\b/i);
});

test("the BlackBox app QA brief is proposal-only, numbers its fixes 1..n and has a NOT verified section", () => {
  const content = brief();
  assert.match(content, /proposals? only/i);
  assert.match(content, /^## 7\. Fix list/m);
  const fixes = [...content.matchAll(/^(\d+)\. \*\*File:\*\*/gm)].map((m) => Number(m[1]));
  assert.ok(fixes.length >= 8);
  assert.deepEqual(fixes, fixes.map((_, i) => i + 1));
  assert.match(content, /PR #184/);
  assert.match(content, /d38d44d/);
  assert.match(content, /PR #190/);
  const notVerified = content.match(/^## NOT verified\n([\s\S]*?)(?=^## |^---$)/m);
  assert.ok(notVerified, "needs a NOT verified section");
  for (const topic of [/emit/, /browser/i, /wallet/i, /GROK-37/]) assert.match(notVerified[1], topic);
});

test("the BlackBox app QA findings table is numbered F1..Fn with a severity and the summary count matches it", () => {
  const content = brief();
  const findings = [...content.matchAll(/^\| F(\d+) \| (High|Medium|Low) \|/gm)];
  assert.ok(findings.length >= 1);
  assert.deepEqual(findings.map((m) => Number(m[1])), findings.map((_, i) => i + 1));
  const count = (level) => findings.filter((m) => m[2] === level).length;
  const summary = findings.length + " findings: " + count("High") + " High, " + count("Medium") + " Medium, " + count("Low") + " Low.";
  assert.ok(content.includes(summary), "summary must read: " + summary);
});

test("the BlackBox app surfaces still carry the lines the brief cites and their byte-exact footers", () => {
  const readme = read("apps/blackbox/README.md");
  const ui = read("apps/blackbox/ui/index.html");
  const design = read("apps/blackbox/design/README.md");
  const contract = read("apps/blackbox/contract/threshold-escrow.compact");
  const testsFile = read("apps/blackbox/tests/blackbox.test.mjs");
  for (const [name, content] of Object.entries({ readme, ui, design })) {
    for (const address of Object.values(addresses)) assert.match(content, exact(address), name + " footer address");
    assert.match(content, /@kshot9000\b/, name + " tag");
    assert.ok(content.includes(affiliation), name + " independence line");
    assert.doesNotMatch(content, /\bDonate\b/, name);
  }
  assert.ok(readme.includes("policy, not cryptography"));
  assert.match(readme, /distinct secrets, not proven distinct\s+people/);
  assert.match(readme, /Preview testnet/);
  assert.match(readme, /completed a \[live run on Preview \(testnet\)\]\(RUNBOOK-LIVE-PREVIEW\.md\)/);
  // An organization that holds its insiders' secrets can work out who reported.
  for (const [name, content] of Object.entries({ readme, ui, design, spec: read("research/blackbox-spec.md") })) {
    assert.doesNotMatch(content, /administrator issues|admin issues|distinct issued secrets/, name);
  }
  assert.match(readme, /parse error:\s*found "ThresholdReached" looking for "\("/);
  const source = contract.split("\n").filter((line) => !line.trimStart().startsWith("//")).join("\n");
  assert.doesNotMatch(source, /ownPublicKey/);
  assert.match(source, /export circuit submitReport\(/);
  assert.doesNotMatch(source.match(/export circuit submitReport\(([^)]*)\)/)[1], /threshold/i);
  assert.ok(ui.includes("Simulated demo"));
  assert.ok(ui.includes("Preview testnet"));
  assert.ok(ui.includes("Single-investigator-key mode · policy-enforced"));
  // F1 stays open while the intro or hero still promises independent insiders.
  const f1Open = readme.includes("`T` **independent** insiders") || /Independent insiders corroborate/.test(ui);
  assert.equal(/^\| F1 \| Medium \| `apps\/blackbox\/README\.md:13`/m.test(brief()), f1Open);
  // F3 stays open while the test name claims a cross-org case the body does not set up.
  const f3Open = testsFile.includes("a member of one org cannot report into another")
    && !/otherOrgId|another org|second org/.test(
      testsFile.split('test("a non-member cannot report')[1]?.split('test("')[0] ?? "",
    );
  assert.equal(/^\| F3 \| Low \| `apps\/blackbox\/tests\/blackbox\.test\.mjs:102-109`/m.test(brief()), f3Open);
});
