import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { DIRECTORY } from "../apps/privacy-score/src/directory.mjs";
import { scoreDirectory } from "../apps/privacy-score/src/score.mjs";

// GROK-46: guards for research/privacy-score-qa.md. Values come from the
// project brief and the scorer source, independently of the brief file.
const root = fileURLToPath(new URL("../", import.meta.url));
const briefPath = "research/privacy-score-qa.md";
const guidePath = "research/README.md";
const addresses = {
  cardano: "addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
  midnight: "mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
};
const affiliation = "Independent builder — not affiliated with the Midnight Foundation or IOG.";
const read = (path) => readFileSync(join(root, path), "utf8");
const brief = () => read(briefPath);
const exact = (address) => new RegExp("(?<![\\w-])" + address + "(?![\\w-])");
const entry = (id) => DIRECTORY.find((e) => e.id === id);

test("the Privacy Score QA brief exists and has exactly one row in the research reading guide and the launch audit", () => {
  assert.ok(existsSync(join(root, briefPath)), briefPath + " is missing");
  const rows = [...read(guidePath).matchAll(/^\| \[`privacy-score-qa\.md`\]\(privacy-score-qa\.md\) \(GROK-46\)/gm)];
  assert.equal(rows.length, 1);
  const audit = [...read("research/launch-audit.md").matchAll(/^\| `research\/privacy-score-qa\.md` \(GROK-46\) \|/gm)];
  assert.equal(audit.length, 1);
});

test("the Privacy Score QA brief ends with the byte-exact footer, says Tip and has no personal info", () => {
  const content = brief();
  for (const [network, address] of Object.entries(addresses)) {
    assert.match(content, exact(address), "the " + network + " address must be complete");
  }
  const footer = content.slice(content.lastIndexOf("\n---\n"));
  assert.ok(footer.includes("- **Cardano (ADA):** " + addresses.cardano + "\n"));
  assert.ok(footer.includes("- **Midnight (shielded):** " + addresses.midnight + "\n"));
  assert.match(footer, /@kshot9000\b/);
  assert.ok(footer.includes(affiliation));
  assert.match(footer, /\bTip\b/);
  assert.doesNotMatch(content, /\bDonate\b/);
  assert.doesNotMatch(content, /\bKyle\b/);
  assert.doesNotMatch(content, /:6300\b/);
  for (const pin of ["0.36.1", "0.28.0", "0.21.0", "5.0.1", "2.0.1", "4.1.0", "9.0.2", "4.4.101", "ledger 9"]) {
    assert.ok(content.includes(pin), pin);
  }
  assert.ok(content.includes("No live Preview (testnet) run exists for it and none is claimed."));
  assert.ok(content.includes("A score is an editorial summary of declared signals."));
});

test("the Privacy Score QA brief is proposal-only, numbers findings and fixes, and has a NOT verified section", () => {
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
  for (const topic of [/wallet/i, /proof server/i, /testnet/i, /rubric|heuristic/i]) assert.match(notVerified[1], topic);
});

test("the directory surfaces still carry the honesty lines the brief cites, with byte-exact footers", () => {
  const readme = read("apps/privacy-score/README.md");
  const page = read("apps/privacy-score/index.html");
  for (const [name, content] of Object.entries({ readme, page })) {
    for (const address of Object.values(addresses)) assert.match(content, exact(address), name + " footer address");
    assert.match(content, /@kshot9000\b/, name + " tag");
    assert.ok(content.includes(affiliation), name + " independence line");
    assert.doesNotMatch(content, /\bDonate\b/, name);
  }
  assert.ok(page.includes("Self-assessed from each app's README — not a third-party audit"));
  assert.ok(page.includes("No wallet, no network, no chain"));
  assert.ok(page.includes("not to pretend a single number is an audit"));
  assert.ok(readme.includes("Nothing here is a third-party audit."));
  for (const e of DIRECTORY) {
    if (/Preview|Preprod/.test(e.network)) assert.match(e.network, / testnet$/, e.id + " testnet label");
  }
});

test("F1 and F3 stay honest: they are listed exactly while the caveats are still unscored", () => {
  const content = brief();
  const scores = Object.fromEntries(scoreDirectory(DIRECTORY).map(({ result }) => [result.id, result.score]));
  // F1 is open while the README claims Proof Station's caveat is scored and the entry still costs nothing.
  const f1Open = /Proof\s+Station's\s+database\s+URI/.test(read("apps/privacy-score/README.md"))
    && entry("proof-station").collectsOffChain.length === 0 && scores["proof-station"] === 100;
  assert.equal(/^\| F1 \| High \| `apps\/privacy-score\/README\.md:48-51`/m.test(content), f1Open);
  // F3 is open while NightAttest's off-chain eligibility check is stated but unscored.
  const na = entry("nightattest");
  const f3Open = /eligibility check happens off-chain/.test(na.summary) && na.collectsOffChain.length === 0;
  assert.equal(/^\| F3 \| Medium \| `apps\/privacy-score\/src\/directory\.mjs:61, 68`/m.test(content), f3Open);
});
