import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// GROK-51: guards for research/idea-lab-qa.md. Values come from the project
// brief, the Ideas Lab README, projects data, page copy and the board, independently of the brief file.
const root = fileURLToPath(new URL("../", import.meta.url));
const briefPath = "research/idea-lab-qa.md";
const guidePath = "research/README.md";
const app = "apps/idea-lab/";
const addresses = {
  cardano: "addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
  midnight: "mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
};
const affiliation = "Independent builder — not affiliated with the Midnight Foundation or IOG.";
const read = (path) => readFileSync(join(root, path), "utf8");
const brief = () => read(briefPath);
const exact = (address) => new RegExp("(?<![\\w-])" + address + "(?![\\w-])");

test("the Ideas Lab QA brief exists and has exactly one row in the research reading guide and the launch audit", () => {
  assert.ok(existsSync(join(root, briefPath)), briefPath + " is missing");
  const rows = [...read(guidePath).matchAll(/^\| \[`idea-lab-qa\.md`\]\(idea-lab-qa\.md\) \(GROK-51\)/gm)];
  assert.equal(rows.length, 1);
  const audit = [...read("research/launch-audit.md").matchAll(/^\| `research\/idea-lab-qa\.md` \(GROK-51\) \|/gm)];
  assert.equal(audit.length, 1);
});

test("the Ideas Lab QA brief ends with the byte-exact footer, says Tip and has no personal info", () => {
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
  assert.ok(content.includes("The deterministic-scenario honesty boundary is held exactly."));
});

test("the Ideas Lab QA brief is proposal-only, numbers findings and fixes, and has a NOT verified section", () => {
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

test("the Ideas Lab surfaces still carry the honesty lines the brief cites, with byte-exact footers", () => {
  const readme = read(app + "README.md");
  const page = read(app + "index.html");
  for (const [name, content] of Object.entries({ readme, page })) {
    for (const address of Object.values(addresses)) assert.match(content, exact(address), name + " footer address");
    assert.match(content, /@kshot9000\b/, name + " tag");
    assert.ok(content.includes(affiliation), name + " independence line");
    assert.doesNotMatch(content, /\bDonate\b/, name);
    assert.doesNotMatch(content, /:6300\b/, name);
  }
  assert.ok(readme.includes("The scenarios run deterministic application rules in the browser."));
  assert.ok(readme.includes("They generate no proofs, store no credentials, handle no actual funds and make no network requests during evaluation."));
  assert.ok(readme.includes("The proposed public outputs and private data are design targets for each project."));
  assert.ok(page.includes("They do not create zero-knowledge proofs, connect wallets or submit transactions."));
  assert.ok(page.includes("Proposed public output") && page.includes("Proposed private data"));
  assert.ok(!existsSync(join(root, app + "RUNBOOK-LIVE-PREVIEW.md")), "a live runbook now exists: update the brief's live status");
});

test("F1-F3 stay honest: listed while the lab copy predates the verified Preview (testnet) runs", () => {
  const content = brief();
  const readme = read(app + "README.md");
  const data = read(app + "projects.mjs");
  const board = read("council/board.md");
  const verified = (id) => new RegExp("^\\| " + id + " \\|[^\\n]*\\| DONE 2026-11-29 — \\*\\*VERIFIED end to end on Preview \\(testnet\\)\\*\\*", "m").test(board);
  const f1Open = verified("CLAUDE-LIVE-2") && readme.includes("The next evidence is a Preview (testnet) proof run.");
  assert.equal(/^\| F1 \| Medium \| `apps\/idea-lab\/README\.md:20`/m.test(content), f1Open);
  const f2Open = verified("CLAUDE-LIVE-1") && data.includes("Verify the NightPass expiry flow on Preview (testnet).");
  assert.equal(/^\| F2 \| Medium \| `apps\/idea-lab\/projects\.mjs:12-13`/m.test(content), f2Open);
  const f3Open = ["CLAUDE-LIVE-3", "CLAUDE-LIVE-4", "CLAUDE-LIVE-5"].every(verified) &&
    data.includes("Specify who can confirm delivery") && !/apps\/(escrow|eligibility|nightward)\//.test(data);
  assert.equal(/^\| F3 \| Medium \| `apps\/idea-lab\/projects\.mjs:58-96, 229-246`/m.test(content), f3Open);
});

test("the brief never calls the in-progress Payroll run live", () => {
  const content = brief();
  assert.ok(content.includes("CLAUDE-LIVE-6 claimed, draft PR #275, **not verified**"));
  assert.doesNotMatch(content, /Payroll[^\n|]*VERIFIED/);
});
