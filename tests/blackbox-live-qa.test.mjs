import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// GROK-44: guards for research/blackbox-live-qa.md. Run values come from the
// committed results JSON; attribution values from the project brief.
const root = fileURLToPath(new URL("../", import.meta.url));
const briefPath = "research/blackbox-live-qa.md";
const addresses = {
  cardano: "addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
  midnight: "mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
};
const affiliation = "Independent builder — not affiliated with the Midnight Foundation or IOG.";
const read = (path) => readFileSync(join(root, path), "utf8");
const brief = () => read(briefPath);
const exact = (address) => new RegExp("(?<![\\w-])" + address + "(?![\\w-])");
const results = () => JSON.parse(read("apps/blackbox/live-run-results-2026-11-29.json"));

test("the BlackBox live QA brief exists and has exactly one row in the research reading guide and the launch audit", () => {
  assert.ok(existsSync(join(root, briefPath)), briefPath + " is missing");
  const rows = [...read("research/README.md").matchAll(/^\| \[`blackbox-live-qa\.md`\]\(blackbox-live-qa\.md\) \(GROK-44\)/gm)];
  assert.equal(rows.length, 1);
  const audit = [...read("research/launch-audit.md").matchAll(/^\| `research\/blackbox-live-qa\.md` \(GROK-44\) \|/gm)];
  assert.equal(audit.length, 1);
});

test("the BlackBox live QA brief ends with the byte-exact footer, says Tip and has no personal info", () => {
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
  assert.doesNotMatch(content, /[\w.+-]+@[\w-]+\.[a-z]{2,}/i, "no email address");
  assert.doesNotMatch(content, /\(?\b\d{3}\)?[-. ]\d{3}[-. ]\d{4}\b/, "no phone number");
  assert.doesNotMatch(content, /\bKyle\b/, "no personal names");
});

test("the BlackBox live QA brief pins the current stack, labels testnets and uses proof-server port 6301 only", () => {
  const content = brief();
  for (const pin of ["0.36.1", "0.28.0", "0.21.0", "5.0.1", "2.0.1", "4.1.0", "9.0.2", "4.4.101", "ledger 9"]) {
    assert.ok(content.includes(pin), "missing pin " + pin);
  }
  assert.match(content, /Preview and Preprod are \*\*testnets\*\*/);
  assert.match(content, /Preview \(testnet\)/);
  assert.match(content, /\*\*simulated\*\*/);
  assert.match(content, /:6301/);
  assert.doesNotMatch(content, /6300/);
  assert.doesNotMatch(content, /mainnet (run|deploy|verified)/i);
});

test("every run value in the results JSON appears in the runbook and the brief, and the board agrees", () => {
  const r = results();
  const runbook = read("apps/blackbox/RUNBOOK-LIVE-PREVIEW.md");
  const board = read("council/board.md");
  const content = brief();
  const ids = ["contractAddress", "deployTxId", "registerTxId", "orgId", "incidentTag"];
  const reportIds = r.reports.map((x) => x.txId);
  for (const value of [...ids.map((k) => r[k]), ...reportIds]) {
    assert.match(value, /^[0-9a-f]{64,66}$/);
    assert.ok(runbook.includes(value), "runbook " + value);
    assert.ok(content.includes(value), "brief " + value);
  }
  for (const h of [r.deployBlockHeight, r.registerBlockHeight, ...r.reports.map((x) => x.blockHeight)]) {
    assert.ok(runbook.includes("block " + h), "runbook block " + h);
    assert.ok(board.includes(h), "board block " + h);
    assert.ok(content.includes(h), "brief block " + h);
  }
  assert.ok(board.includes(r.contractAddress), "board contract");
  for (const key of ["deployTxId", "registerTxId"]) assert.ok(board.includes("`" + r[key].slice(0, 8) + "…`"), "board prefix " + key);
  // Threshold, final state and the rejection wording, character for character.
  assert.equal(r.threshold, "3");
  assert.equal(r.incidentThreshold, "3");
  assert.equal(r.reportCount, "3");
  assert.equal(r.unlocked, true);
  assert.equal(r.verified, true);
  assert.equal(r.network, "preview (testnet)");
  assert.equal(r.verifiedAtBlockHeight, "");
  assert.equal(r.duplicateError, "failed assert: This insider has already reported this incident");
  assert.equal(r.nonMemberError, "Error executing circuit 'submitReport'");
  for (const text of [runbook, content]) {
    assert.ok(text.includes("`" + r.duplicateError + "`"), "duplicate wording");
    assert.ok(text.includes("`" + r.nonMemberError + "`"), "non-member wording");
  }
  assert.ok(board.includes("`This insider has already reported this incident`"));
  assert.ok(read("apps/blackbox/contract/threshold-escrow.compact").includes('"This insider has already reported this incident"'));
  assert.ok(board.includes("reportCount=3") && board.includes("unlocked=true"));
  for (const ms of Object.values(r.steps)) {
    const shown = ms.toLocaleString("en-US");
    assert.ok(runbook.includes(shown + " ms"), "runbook timing " + shown);
    assert.ok(content.includes(shown), "brief timing " + shown);
  }
  assert.ok(content.includes(r.startedAt.slice(11)) && content.includes(r.finishedAt.slice(11)), "brief start/finish");
  const rows = [...content.matchAll(/^\| C(\d+) \|.*\| PASS[^|]*\|$/gm)].map((m) => Number(m[1]));
  assert.deepEqual(rows, rows.map((_, i) => i + 1));
  assert.ok(content.includes(rows.length + " of " + rows.length + " values PASS"));
});

test("the indexer read is own observation with its block height, and the raw evidence shows the unlock step at the third report", () => {
  const content = brief();
  assert.match(content, /Own observation/);
  assert.match(content, /latest block at my read was \*\*329020\*\*/);
  const evidence = JSON.parse(read("research/evidence/grok-44/indexer-read-2026-11-29.json"));
  assert.equal(evidence.endpoint, "https://indexer.preview.midnight.network/api/v4/graphql");
  const r = results();
  const [latest, ...rest] = evidence.queries.map((q) => q.response.data);
  const actions = rest.slice(0, 5).map((d) => d.contractAction);
  const txs = rest.slice(5);
  assert.equal(latest.block.height, 329020);
  assert.equal(latest.contractAction.address, r.contractAddress);
  assert.equal(latest.contractAction.transaction.block.height, 327616, "no contract action after report 3");
  assert.deepEqual(actions.map((a) => a.transaction.block.height), [327584, 327592, 327602, 327609, 327616]);
  assert.deepEqual(actions.map((a) => a.__typename), ["ContractDeploy", "ContractCall", "ContractCall", "ContractCall", "ContractCall"]);
  assert.deepEqual(actions.map((a) => a.transaction.identifiers[1]), [r.deployTxId, r.registerTxId, ...r.reports.map((x) => x.txId)]);
  for (const a of actions) assert.equal(a.address, r.contractAddress);
  assert.deepEqual(txs.map((t) => String(t.transactions[0].block.height)), [r.deployBlockHeight, r.registerBlockHeight, ...r.reports.map((x) => x.blockHeight)]);
  assert.ok(latest.contractAction.state.includes(r.orgId), "org id bytes in final state");
  assert.ok(latest.contractAction.state.includes(r.incidentTag), "incident tag bytes in final state");
  assert.ok(content.includes("reportCount **1 → 2 → 3**") && content.includes("`unlocked` **false → false → true**"));
  assert.doesNotMatch(JSON.stringify(evidence), /seed|mnemonic|secret/i);
});

test("the brief keeps the honesty lines exact, is proposal-only, and numbers findings and fixes", () => {
  const content = brief();
  assert.ok(content.includes("three distinct insider **secrets** (distinct nullifiers), never three proven people"));
  assert.ok(content.includes("one shared wallet submitted every transaction"));
  assert.ok(content.includes("evidence never goes on-chain"));
  assert.ok(content.includes("policy-enforced"));
  assert.match(content, /failed locally during circuit execution, before any proof or transaction/);
  assert.doesNotMatch(content, /rejected on[- ]chain/i);
  assert.match(content, /proposals? only/i);
  assert.match(content, /^## 6\. Fix list/m);
  assert.match(content, /^## NOT verified/m);
  const fixes = [...content.matchAll(/^(\d+)\. `/gm)].map((m) => Number(m[1]));
  assert.deepEqual(fixes, fixes.map((_, i) => i + 1));
  assert.ok(fixes.length >= 5);
  const findings = [...content.matchAll(/^\| F(\d+) \| (High|Medium|Low) \|/gm)];
  assert.deepEqual(findings.map((m) => Number(m[1])), findings.map((_, i) => i + 1));
  const count = (level) => findings.filter((m) => m[2] === level).length;
  const summary = findings.length + " findings: " + count("High") + " High, " + count("Medium") + " Medium, " + count("Low") + " Low.";
  assert.ok(content.includes(summary), "summary must read: " + summary);
  // F1 stays listed while the README still says nothing is deployed.
  const f1Open = read("apps/blackbox/README.md").includes("Nothing is deployed");
  assert.equal(/^\| F1 \| Medium \| `apps\/blackbox\/README\.md:3-7`/m.test(content), f1Open);
});
