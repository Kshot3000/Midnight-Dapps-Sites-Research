import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// GROK-48: guards for research/silent-gavel-qa.md. Values come from the
// project brief, the Silent Gavel contract and its live-run records, independently of the brief file.
const root = fileURLToPath(new URL("../", import.meta.url));
const briefPath = "research/silent-gavel-qa.md";
const guidePath = "research/README.md";
const addresses = {
  cardano: "addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
  midnight: "mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
};
const affiliation = "Independent builder — not affiliated with the Midnight Foundation or IOG.";
const read = (path) => readFileSync(join(root, path), "utf8");
const brief = () => read(briefPath);
const exact = (address) => new RegExp("(?<![\\w-])" + address + "(?![\\w-])");

test("the Silent Gavel QA brief exists and has exactly one row in the research reading guide and the launch audit", () => {
  assert.ok(existsSync(join(root, briefPath)), briefPath + " is missing");
  const rows = [...read(guidePath).matchAll(/^\| \[`silent-gavel-qa\.md`\]\(silent-gavel-qa\.md\) \(GROK-48\)/gm)];
  assert.equal(rows.length, 1);
  const audit = [...read("research/launch-audit.md").matchAll(/^\| `research\/silent-gavel-qa\.md` \(GROK-48\) \|/gm)];
  assert.equal(audit.length, 1);
});

test("the Silent Gavel QA brief ends with the byte-exact footer, says Tip and has no personal info", () => {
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
  assert.ok(content.includes("a live Preview (testnet) run exists for this app (CLAUDE-LIVE-2, verified 2026-11-29)"));
  assert.ok(content.includes("The honesty boundary is held on the simulator surfaces."));
});

test("the Silent Gavel QA brief is proposal-only, numbers findings and fixes, and has a NOT verified section", () => {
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

test("the Silent Gavel surfaces still carry the honesty lines the brief cites, with byte-exact footers", () => {
  const readme = read("apps/silent-gavel/README.md");
  const page = read("apps/silent-gavel/index.html");
  const runbook = read("apps/silent-gavel/RUNBOOK-LIVE-PREVIEW.md");
  for (const [name, content] of Object.entries({ readme, page, runbook })) {
    for (const address of Object.values(addresses)) assert.match(content, exact(address), name + " footer address");
    assert.match(content, /@kshot9000\b/, name + " tag");
    assert.ok(content.includes(affiliation), name + " independence line");
    assert.doesNotMatch(content, /\bDonate\b/, name);
  }
  assert.ok(readme.includes("It generates no proofs, connects to no wallet or network, and moves no assets."));
  assert.ok(readme.includes("The finalizer learns each opened bid off-chain to run the winner circuit."));
  assert.ok(readme.includes("Settlement and refunds require a separate funded contract design."));
  assert.ok(readme.includes("The quick demo picks a winner directly from sample bids."));
  assert.ok(readme.includes("The roles share memory in one tab."));
  assert.ok(page.includes("The simulator produces no proofs, moves no funds and connects to no network."));
  assert.ok(page.includes("Same-tab simulation"));
  assert.ok(runbook.includes("**The run verified.**"));
  assert.ok(runbook.includes("the UI slice remains a simulator, labelled as such"));
});

test("the live-run values the brief counts agree between the runbook and the results JSON", () => {
  const runbook = read("apps/silent-gavel/RUNBOOK-LIVE-PREVIEW.md");
  const results = JSON.parse(read("apps/silent-gavel/live-run-results-2026-11-29.json"));
  assert.equal(results.network, "preview (testnet)");
  assert.equal(results.verified, true);
  assert.equal(results.finalized, true);
  assert.equal(results.hasWinner, true);
  const values = [
    results.auctionId, results.contractAddress, results.deployTxId, results.deployBlockHeight,
    ...results.commits.flatMap((c) => [c.txId, c.blockHeight]),
    ...results.reveals.flatMap((r) => [r.txId, r.blockHeight]),
    results.finalizeTxId, results.finalizeBlockHeight, results.expectedWinningCommitment,
  ];
  for (const value of values) assert.ok(runbook.includes(value), value + " must appear in the runbook");
  assert.ok(runbook.includes("deposit\nceiling of " + results.depositUnits) || runbook.includes("ceiling of " + results.depositUnits));
  assert.ok(runbook.includes("reserve of " + results.reserveAmount));
  assert.ok(runbook.includes(results.bidAmounts.join(" and ")));
  assert.ok(runbook.includes("clearing price = " + results.clearingPrice));
  assert.ok(runbook.includes("`finalized` = true, `hasWinner` = true"));
  for (const [key, ms] of Object.entries(results.steps)) {
    assert.ok(runbook.includes(Number(ms).toLocaleString("en-US") + " ms"), key + " timing");
  }
  // network, verified, finalized, hasWinner + 15 ids/blocks + deposit, reserve, two bids, price = 24
  assert.equal(4 + values.length + 5, 24);
  assert.ok(brief().includes("24 of 24 run values PASS"));
});

test("F1 and F2 stay honest: they are listed exactly while the README and Ideas page still understate the live run", () => {
  const content = brief();
  const readme = read("apps/silent-gavel/README.md");
  const f1Open = !readme.includes("RUNBOOK-LIVE-PREVIEW.md") && readme.includes("A live Preview testnet run, proof transport, and token accounting are separate work.");
  assert.equal(/^\| F1 \| Medium \| `apps\/silent-gavel\/README\.md:1, 40-47`/m.test(content), f1Open);
  const projects = read("apps/idea-lab/projects.mjs");
  const f2Open = projects.includes("Verify the auction lifecycle on Preview (testnet).");
  assert.equal(/^\| F2 \| Medium \| `apps\/idea-lab\/projects\.mjs:43`/m.test(content), f2Open);
});
