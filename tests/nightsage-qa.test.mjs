import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// GROK-32: guards for research/nightsage-qa.md. Values come
// from the project brief, independently of the brief file.
const root = fileURLToPath(new URL("../", import.meta.url));
const briefPath = "research/nightsage-qa.md";
const guidePath = "research/README.md";
const addresses = {
  cardano: "addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
  midnight: "mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
};
const affiliation = "Independent builder — not affiliated with the Midnight Foundation or IOG.";
const read = (path) => readFileSync(join(root, path), "utf8");
const brief = () => read(briefPath);
const exact = (address) => new RegExp("(?<![\\w-])" + address + "(?![\\w-])");

test("the QA brief exists and has exactly one row in the research reading guide", () => {
  assert.ok(existsSync(join(root, briefPath)), briefPath + " is missing");
  const rows = [...read(guidePath).matchAll(/^\| \[`nightsage-qa\.md`\]\(nightsage-qa\.md\) \(GROK-32\)/gm)];
  assert.equal(rows.length, 1);
});

test("the QA brief carries both exact addresses, @kshot9000, the independence line, says Tip and has no personal info", () => {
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
});

test("the QA brief pins the current stack, labels testnets and uses proof-server port 6301 only", () => {
  const content = brief();
  for (const pin of ["0.36.1", "0.28.0", "0.21.0", "5.0.1", "2.0.1", "4.1.0", "9.0.2", "4.4.101", "ledger 9"]) {
    assert.ok(content.includes(pin), "missing pin " + pin);
  }
  assert.match(content, /Preview and Preprod are \*\*testnets\*\*/);
  assert.match(content, /:6301/);
  assert.doesNotMatch(content, /6300/);
  assert.doesNotMatch(content, /\bmainnet\b/i);
});

test("the QA brief is proposal-only, numbers its fixes 1..n, scopes out SOL-SAGE-2 and has a NOT verified section", () => {
  const content = brief();
  assert.match(content, /proposals? only/i);
  assert.match(content, /^## 8\. Fix list/m);
  const fixes = [...content.matchAll(/^(\d+)\. \*\*File:\*\*/gm)].map((m) => Number(m[1]));
  assert.ok(fixes.length >= 8);
  assert.deepEqual(fixes, fixes.map((_, i) => i + 1));
  assert.match(content, /\*\*SOL-SAGE-2 — noted, not swept\.\*\*/);
  assert.match(content, /PR #177/);
  assert.match(content, /PR #191/);
  const notVerified = content.match(/^## NOT verified\n([\s\S]*?)(?=^## |^---$)/m);
  assert.ok(notVerified, "needs a NOT verified section");
  for (const topic of [/Cloud Studio/, /contrast/i, /wallet/i, /model provider/i]) assert.match(notVerified[1], topic);
});

test("the findings table is numbered F1..Fn with a severity and the summary count matches it", () => {
  const content = brief();
  const findings = [...content.matchAll(/^\| F(\d+) \| (High|Medium|Low) \|/gm)];
  assert.deepEqual(findings.map((m) => Number(m[1])), findings.map((_, i) => i + 1));
  const count = (level) => findings.filter((m) => m[2] === level).length;
  const summary = findings.length + " findings: " + count("High") + " High, " + count("Medium") + " Medium, " + count("Low") + " Low.";
  assert.ok(content.includes(summary), "summary must read: " + summary);
});

test("the NightSage surfaces the brief passes still carry the labels and byte-exact footers it cites", async () => {
  const site = read("sites/nightsage/index.html");
  const studio = read("apps/nightsage/design/index.html");
  const readme = read("apps/nightsage/design/README.md");
  for (const [name, content] of Object.entries({ site, studio, readme })) {
    for (const address of Object.values(addresses)) assert.match(content, exact(address), name + " footer address");
    assert.match(content, /@kshot9000\b/, name + " tag");
    assert.ok(content.includes(affiliation), name + " independence line");
    assert.doesNotMatch(content, /\bDonate\b/, name);
  }
  assert.ok(site.includes("Prices and availability are undecided."));
  assert.ok(site.includes("Inference runs off-chain"));
  assert.match(studio, /<span class="badge">Simulated session<\/span>/);
  assert.ok(studio.includes("Replies are canned and this demo makes no inference or network requests."));
  assert.ok(readme.includes("No wallet, inference provider, payment rail, chain or relay is connected."));
  assert.doesNotMatch(read("apps/nightsage/design/studio.mjs"), /\bfetch\(|XMLHttpRequest|WebSocket|localStorage/);
  const { projects } = await import("../apps/idea-lab/projects.mjs");
  const sage = projects.find((p) => p.slug === "nightsage");
  assert.match(sage.summary, /Inference stays off-chain\./);
  // F1 is open while the scenario still says every non-local mode promises zero retention.
  const f1Open = String(sage.evaluate).includes("This tier promises zero retention");
  assert.equal(/^\| F1 \| Medium \| `apps\/idea-lab\/projects\.mjs:284`/m.test(brief()), f1Open);
});
