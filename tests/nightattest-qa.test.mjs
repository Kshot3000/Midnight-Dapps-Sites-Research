import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// GROK-39: guards for research/nightattest-qa.md. Run values come from the
// committed results JSON; attribution values from the project brief.
const root = fileURLToPath(new URL("../", import.meta.url));
const briefPath = "research/nightattest-qa.md";
const addresses = {
  cardano: "addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
  midnight: "mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
};
const affiliation = "Independent builder — not affiliated with the Midnight Foundation or IOG.";
const read = (path) => readFileSync(join(root, path), "utf8");
const brief = () => read(briefPath);
const exact = (address) => new RegExp("(?<![\\w-])" + address + "(?![\\w-])");
const results = () => JSON.parse(read("apps/nightattest/live-run-results-2026-11-28.json"));

test("the NightAttest QA brief exists and has exactly one row in the research reading guide and the launch audit", () => {
  assert.ok(existsSync(join(root, briefPath)), briefPath + " is missing");
  const rows = [...read("research/README.md").matchAll(/^\| \[`nightattest-qa\.md`\]\(nightattest-qa\.md\) \(GROK-39\)/gm)];
  assert.equal(rows.length, 1);
  const audit = [...read("research/launch-audit.md").matchAll(/^\| `research\/nightattest-qa\.md` \(GROK-39\) \|/gm)];
  assert.equal(audit.length, 1);
});

test("the NightAttest QA brief ends with the byte-exact footer, says Tip and has no personal info", () => {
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
  assert.doesNotMatch(content, /[\w.+-]+@[\w-]+\.[a-z]{2,}/i, "no email address");
  assert.doesNotMatch(content, /\(?\b\d{3}\)?[-. ]\d{3}[-. ]\d{4}\b/, "no phone number");
  assert.doesNotMatch(content, /\bKyle\b/, "no personal names");
});

test("the NightAttest QA brief pins the current stack, labels testnets and uses proof-server port 6301 only", () => {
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
  const runbook = read("apps/nightattest/RUNBOOK-LIVE-PREVIEW.md");
  const board = read("council/board.md");
  const content = brief();
  const ids = ["contractAddress", "deployTxId", "issueTxId", "presentTxId", "challenge", "credentialCommitment"];
  for (const key of ids) {
    assert.match(r[key], /^[0-9a-f]{64,66}$/, key);
    assert.ok(runbook.includes(r[key]), "runbook " + key);
    assert.ok(content.includes(r[key]), "brief " + key);
  }
  for (const key of ["deployBlockHeight", "issueBlockHeight", "presentBlockHeight"]) {
    assert.ok(runbook.includes("| " + r[key] + " |"), "runbook " + key);
    assert.ok(board.includes(r[key]), "board " + key);
    assert.ok(content.includes(r[key]), "brief " + key);
  }
  assert.ok(board.includes(r.contractAddress), "board contract");
  for (const key of ["deployTxId", "issueTxId", "presentTxId", "challenge"]) {
    assert.ok(board.includes("`" + r[key].slice(0, 8) + "…`"), "board prefix " + key);
  }
  for (const ms of Object.values(r.steps)) {
    const shown = ms.toLocaleString("en-US") + " ms";
    assert.ok(runbook.includes(shown), "runbook timing " + shown);
    assert.ok(content.includes(shown), "brief timing " + shown);
  }
  for (const stamp of [r.startedAt, r.finishedAt]) {
    assert.ok(runbook.includes(stamp.slice(0, 19) + "Z"), "runbook " + stamp);
    assert.ok(content.includes(stamp.slice(0, 19) + "Z"), "brief " + stamp);
  }
  assert.equal(r.network, "preview (testnet)");
  assert.equal(r.verified, true);
  const rows = [...content.matchAll(/^\| C(\d+) \|.*\| PASS[^|]*\|$/gm)].map((m) => Number(m[1]));
  assert.deepEqual(rows, rows.map((_, i) => i + 1));
  assert.ok(content.includes(rows.length + " of " + rows.length + " values PASS"));
});

test("the indexer read is labelled own observation with its block height and raw evidence", () => {
  const content = brief();
  assert.match(content, /Own observation/);
  assert.match(content, /latest block at my read was \*\*326232\*\*/);
  const evidence = JSON.parse(read("research/evidence/grok-39/indexer-read-2026-11-29.json"));
  assert.equal(evidence.endpoint, "https://indexer.preview.midnight.network/api/v4/graphql");
  const r = results();
  const [state, ...txs] = evidence.queries.map((q) => q.response.data);
  assert.equal(state.block.height, 326232);
  assert.equal(state.contractAction.address, r.contractAddress);
  assert.ok(state.contractAction.state.includes(r.challenge), "challenge bytes in state");
  assert.equal(String(state.contractAction.transaction.block.height), r.presentBlockHeight);
  const heights = txs.map((t) => String(t.transactions[0].block.height));
  assert.deepEqual(heights, [r.deployBlockHeight, r.issueBlockHeight, r.presentBlockHeight]);
  assert.doesNotMatch(JSON.stringify(evidence), /seed|mnemonic|secret/i);
});

test("the NightAttest QA brief is proposal-only, numbers findings and fixes, keeps F1/F4 honest and has a NOT verified section", () => {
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
  for (const topic of [/deserializ/i, /wallet/i, /proof server/i, /timings/i]) assert.match(notVerified[1], topic);
  // F1 stays open while the hub card still says the testnet build is pending.
  const hubStale = read("sites/hub/index.html").includes("Testnet build pending");
  assert.equal(/^\| F1 \| Medium \| `sites\/hub\/index\.html/m.test(content), hubStale);
  // F4 stays open while the committed results keep an empty verify block.
  assert.equal(/^\| F4 \| Low \| `apps\/nightattest\/live-run-results-2026-11-28\.json:21`/m.test(content), results().verifiedAtBlockHeight === "");
  // The app itself keeps its simulated labels and footer.
  const page = read("apps/nightattest/index.html");
  assert.ok(page.includes("This browser runs a simulated contract."));
  for (const address of Object.values(addresses)) assert.match(page, exact(address));
  assert.ok(read("apps/nightattest/RUNBOOK-LIVE-PREVIEW.md").includes("What this proves — and what it does not"));
});
