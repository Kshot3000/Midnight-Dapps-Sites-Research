import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// GROK-49: guards for research/compact-playground-qa.md. Values come from the
// project brief, the Compact Playground catalogue, snippets and page copy, independently of the brief file.
const root = fileURLToPath(new URL("../", import.meta.url));
const briefPath = "research/compact-playground-qa.md";
const guidePath = "research/README.md";
const app = "apps/compact-playground/";
const addresses = {
  cardano: "addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
  midnight: "mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
};
const affiliation = "Independent builder — not affiliated with the Midnight Foundation or IOG.";
const read = (path) => readFileSync(join(root, path), "utf8");
const brief = () => read(briefPath);
const exact = (address) => new RegExp("(?<![\\w-])" + address + "(?![\\w-])");

test("the Compact Playground QA brief exists and has exactly one row in the research reading guide and the launch audit", () => {
  assert.ok(existsSync(join(root, briefPath)), briefPath + " is missing");
  const rows = [...read(guidePath).matchAll(/^\| \[`compact-playground-qa\.md`\]\(compact-playground-qa\.md\) \(GROK-49\)/gm)];
  assert.equal(rows.length, 1);
  const audit = [...read("research/launch-audit.md").matchAll(/^\| `research\/compact-playground-qa\.md` \(GROK-49\) \|/gm)];
  assert.equal(audit.length, 1);
});

test("the Compact Playground QA brief ends with the byte-exact footer, says Tip and has no personal info", () => {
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
  assert.ok(content.includes("no live Preview run exists for this app"));
  assert.ok(content.includes("not a testnet result and not an audit"));
  assert.ok(content.includes("The honesty boundary is held on the app surfaces."));
});

test("the Compact Playground QA brief is proposal-only, numbers findings and fixes, and has a NOT verified section", () => {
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
  for (const topic of [/wallet/i, /proof server/i, /testnet/i, /settlement/i, /legal/i]) assert.match(notVerified[1], topic);
});

test("the counts the brief cites agree across the cards, catalogue, snippets directory and copy", () => {
  const cards = readdirSync(join(root, "research/compact-patterns")).filter((f) => f.endsWith(".md") && f !== "README.md");
  const catalogue = JSON.parse(read(app + "catalogue.json"));
  const snippets = readdirSync(join(root, app + "snippets")).filter((f) => f.endsWith(".compact"));
  assert.equal(cards.length, 54);
  assert.equal(catalogue.cardCount, 54);
  assert.equal(catalogue.entries.length, 54);
  assert.equal(catalogue.snippetCount, 51);
  assert.equal(catalogue.entries.filter((e) => e.hasSnippet).length, 51);
  assert.equal(snippets.length, 51);
  assert.deepEqual(catalogue.entries.filter((e) => e.hasSnippet).map((e) => e.slug + ".compact").sort(), [...snippets].sort());
  const refOnly = catalogue.entries.filter((e) => !e.hasSnippet);
  assert.deepEqual(refOnly.map((e) => e.id), ["D4", "D5", "D9"]);
  for (const e of refOnly) assert.match(e.status, /^reference-only/);
  assert.deepEqual(catalogue.toolchain, { compactc: "0.36.1", language: "0.28.0" });
  const readme = read(app + "README.md");
  assert.ok(readme.includes("all 54 HERMES-6 wave-1 pattern"));
  assert.ok(readme.includes("(51 of 54 cards; the 3 reference-only cards — D4, D5, D9 — carry no"));
  assert.ok(read(app + "index.html").includes("The 3 reference-only cards (D4, D5, D9) carry prose only and no snippet."));
  const content = brief();
  assert.ok(content.includes("51/51"));
  assert.ok(content.includes("The counts agree everywhere (54 / 51 / 3)."));
});

test("the Compact Playground surfaces still carry the honesty lines the brief cites, with byte-exact footers", () => {
  const readme = read(app + "README.md");
  const page = read(app + "index.html");
  const ui = read(app + "playground-ui.js");
  for (const [name, content] of Object.entries({ readme, page })) {
    for (const address of Object.values(addresses)) assert.match(content, exact(address), name + " footer address");
    assert.match(content, /@kshot9000\b/, name + " tag");
    assert.ok(content.includes(affiliation), name + " independence line");
    assert.doesNotMatch(content, /\bDonate\b/, name);
  }
  for (const [name, content] of Object.entries({ readme, page, ui })) {
    assert.doesNotMatch(content, /production-ready/i, name);
    assert.doesNotMatch(content, /security audit|is audited|audit-ready/i, name);
  }
  assert.ok(readme.includes("**pattern cores trimmed to compile standalone**"));
  assert.ok(readme.includes("contracts, not audited production code"));
  assert.ok(page.includes("<strong>not deployed and not audited</strong>"));
  assert.ok(page.includes("Read-only browser — nothing is compiled or proven here"));
  assert.ok(page.includes("No wallet, no network, no chain"));
  assert.ok(ui.includes("A starting point — not a deployed or audited contract."));
  assert.doesNotMatch(ui, /\bfetch\(|innerHTML/);
  assert.ok(!existsSync(join(root, app + "RUNBOOK-LIVE-PREVIEW.md")), "a live runbook now exists: update the brief's live status");
});

test("F1 and F2 stay honest: they are listed exactly while the filter and hub card still have the gap", () => {
  const content = brief();
  const ui = read(app + "playground-ui.js");
  const f1Open = ui.includes('for (const letter of ["A", "B", "C", "D"])');
  assert.equal(/^\| F1 \| Medium \| `apps\/compact-playground\/playground-ui\.js:82-86`/m.test(content), f1Open);
  const hub = read("sites/hub/index.html");
  const f2Open = hub.includes("Learning tool concept · Examples pending");
  assert.equal(/^\| F2 \| Medium \| `sites\/hub\/index\.html:333-342`/m.test(content), f2Open);
});
