import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// GROK-55: guards for research/payroll-live-qa.md. Run values come from the
// committed results JSON; attribution values from the project brief.
const root = fileURLToPath(new URL("../", import.meta.url));
const briefPath = "research/payroll-live-qa.md";
const footerLines = [
  "ADA: addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
  "Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
  "@kshot9000 — Independent builder — not affiliated with the Midnight Foundation or IOG.",
];
const read = (path) => readFileSync(join(root, path), "utf8");
const brief = () => read(briefPath);
const results = () => JSON.parse(read("apps/payroll/live-run-results-2026-11-30.json"));

test("the Payroll live QA brief exists and has exactly one row in the research reading guide and the launch audit", () => {
  assert.ok(existsSync(join(root, briefPath)), briefPath + " is missing");
  const rows = [...read("research/README.md").matchAll(/^\| \[`payroll-live-qa\.md`\]\(payroll-live-qa\.md\) \(GROK-55\)/gm)];
  assert.equal(rows.length, 1);
  const audit = [...read("research/launch-audit.md").matchAll(/^\| `research\/payroll-live-qa\.md` \(GROK-55\) \|/gm)];
  assert.equal(audit.length, 1);
});

test("the Payroll live QA brief ends with the byte-exact footer, says Tip and has no personal info", () => {
  const content = brief();
  const footer = content.slice(content.lastIndexOf("\n---\n"));
  const lines = footer.split("\n").filter((l) => l.trim() !== "");
  assert.deepEqual(lines.slice(-3), footerLines, "footer lines must be exact and last");
  assert.match(footer, /\bTip\b/);
  assert.doesNotMatch(content, /\bDonate\b/i);
  assert.doesNotMatch(content, /[\w.+-]+@[\w-]+\.[a-z]{2,}/i, "no email address");
  assert.doesNotMatch(content, /\(?\b\d{3}\)?[-. ]\d{3}[-. ]\d{4}\b/, "no phone number");
  assert.doesNotMatch(content, /\bKyle\b/, "no personal names");
  // The salary and tenure figures are labelled as test witnesses, not anyone's real data.
  assert.ok(content.includes("are **test witnesses** chosen by the runner and the simulator"));
  assert.match(content, /not any real person's pay or employment/);
});

test("the Payroll live QA brief pins the current stack, labels testnets and uses proof-server port 6301 only", () => {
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

test("every Payroll run value in the results JSON appears in the runbook and the brief, and the board agrees", () => {
  const r = results();
  const runbook = read("apps/payroll/RUNBOOK-LIVE-PREVIEW.md");
  const board = read("council/board.md");
  const content = brief();
  const ids = ["contractAddress", "deployTxId", "issueTxId", "presentTxId", "tenureTxId", "credentialCommitment"];
  for (const value of ids.map((k) => r[k])) {
    assert.match(value, /^[0-9a-f]{64,66}$/);
    assert.ok(runbook.includes(value), "runbook " + value);
    assert.ok(content.includes(value), "brief " + value);
  }
  for (const key of ["aboveThresholdChallenge", "challenge", "tenureChallenge", "expiredChallenge"]) {
    assert.ok(runbook.includes("`" + r[key].slice(0, 8) + "…`"), "runbook challenge prefix " + key);
    assert.ok(content.includes(r[key]), "brief challenge " + key);
  }
  for (const h of [r.deployBlockHeight, r.issueBlockHeight, r.presentBlockHeight, r.tenureBlockHeight]) {
    assert.ok(runbook.includes("block " + h), "runbook block " + h);
    assert.ok(board.includes("block " + h), "board block " + h);
    assert.ok(content.includes(h), "brief block " + h);
  }
  assert.ok(board.includes(r.contractAddress), "board contract");
  for (const key of ["deployTxId", "issueTxId", "presentTxId", "tenureTxId"]) assert.ok(board.includes("`" + r[key].slice(0, 8) + "…`"), "board prefix " + key);
  assert.equal(r.network, "preview (testnet)");
  assert.deepEqual([r.demoSalary, r.demoTenureMonths, r.expiresAtEpoch], ["85000", "36", "1"]);
  assert.deepEqual([r.aboveThreshold, r.compensationThreshold, r.tenureThresholdMonths], ["90000", "80000", "24"]);
  for (const t of ["(90000)", "(80000)", "(24 months)"]) assert.ok(board.includes(t), "board threshold " + t);
  assert.deepEqual([r.issuedCount, r.acceptedCount, r.epochAtVerify], ["1", "2", "2"]);
  assert.equal(r.verified, true);
  assert.equal(r.aboveThresholdRejected, true);
  assert.equal(r.expiredPresentRejected, true);
  assert.equal(r.verifiedAtBlockHeight, "");
  assert.equal(r.aboveThresholdError, "failed assert: Salary does not meet the threshold");
  assert.equal(r.expiredPresentError, "failed assert: Credential has expired");
  for (const err of [r.aboveThresholdError, r.expiredPresentError]) {
    for (const text of [runbook, content, board]) assert.ok(text.includes("`" + err + "`"), "rejection wording " + err);
  }
  const contract = read("apps/payroll/contract/payroll.compact");
  assert.ok(contract.includes('"Salary does not meet the threshold"') && contract.includes('"Credential has expired"'), "contract asserts");
  assert.ok(board.includes("issuedCount 1, acceptedCount 2, epoch 2"), "board counts");
  assert.ok(runbook.includes("epoch 0 → 2") && board.includes("epoch 0 → 2"), "epoch step described");
  assert.equal(r.walletUnshieldedAddress.startsWith("mn_addr_preview1"), true);
  assert.ok(content.includes(r.walletUnshieldedAddress));
  for (const ms of Object.values(r.steps)) {
    const shown = ms.toLocaleString("en-US");
    assert.ok(runbook.includes(shown + " ms"), "runbook timing " + shown);
    assert.ok(content.includes(shown), "brief timing " + shown);
  }
  assert.ok(content.includes(r.startedAt.slice(11, 19)) && content.includes(r.finishedAt.slice(11, 19)), "brief start/finish");
  // Cross-check rows are numbered C1..Cn; each ends PASS or DRIFT and the summary counts them.
  const rows = [...content.matchAll(/^\| C(\d+) \|.*\| (PASS|DRIFT)[^|]*\|$/gm)];
  assert.deepEqual(rows.map((m) => Number(m[1])), rows.map((_, i) => i + 1));
  assert.equal([...content.matchAll(/^\| C\d+ \|/gm)].length, rows.length, "every C row has a result");
  const pass = rows.filter((m) => m[2] === "PASS").length;
  const drift = rows.length - pass;
  assert.ok(content.includes(pass + " of " + rows.length + " values PASS, " + drift + " DRIFT"), "summary count");
  // F3 stays listed while the run record still carries no advanceEpoch tx ids.
  const unrecorded = !Object.keys(r).some((k) => /^advanceEpochTx/.test(k));
  assert.equal(/^\| F3 \| Low \| `apps\/payroll\/live\/run\.mjs:324-329`/m.test(content), unrecorded);
});

test("the Payroll indexer read is own observation with its block height, and the raw evidence shows each step of the run", () => {
  const content = brief();
  assert.match(content, /Own observation/);
  assert.match(content, /latest block at my read was \*\*335565\*\*/);
  const evidence = JSON.parse(read("research/evidence/grok-55/indexer-read-2026-11-30.json"));
  assert.equal(evidence.endpoint, "https://indexer.preview.midnight.network/api/v4/graphql");
  const r = results();
  const blocks = [333560, 333566, 333573, 333580, 333585, 333589];
  assert.deepEqual(evidence.actionBlocks, blocks);
  const [latest, ...rest] = evidence.queries.map((q) => q.response.data);
  const actions = rest.slice(0, 6).map((d) => d.contractAction);
  const txs = rest.slice(6);
  assert.equal(latest.block.height, 335565);
  assert.equal(latest.contractAction.address, r.contractAddress);
  assert.equal(latest.contractAction.transaction.block.height, 333589, "no contract action after the last epoch advance");
  assert.deepEqual(actions.map((a) => a.transaction.block.height), blocks);
  assert.deepEqual(actions.map((a) => a.__typename), ["ContractDeploy", ...Array(5).fill("ContractCall")]);
  assert.deepEqual(actions.slice(0, 4).map((a) => a.transaction.identifiers[1]), [r.deployTxId, r.issueTxId, r.presentTxId, r.tenureTxId]);
  for (const a of actions) assert.equal(a.address, r.contractAddress);
  assert.deepEqual(txs.map((t) => String(t.transactions[0].block.height)), [r.deployBlockHeight, r.issueBlockHeight, r.presentBlockHeight, r.tenureBlockHeight]);
  // The credential commitment lands with the issue; accepted challenges land; rejected challenges never land.
  assert.ok(!actions[0].state.includes(r.credentialCommitment) && actions.slice(1).every((a) => a.state.includes(r.credentialCommitment)), "credential commitment from the issue on");
  assert.ok(!actions[1].state.includes(r.challenge) && actions.slice(2).every((a) => a.state.includes(r.challenge)), "compensation challenge from 333573 on");
  assert.ok(!actions[2].state.includes(r.tenureChallenge) && actions.slice(3).every((a) => a.state.includes(r.tenureChallenge)), "tenure challenge from 333580 on");
  for (const a of actions) assert.ok(!a.state.includes(r.aboveThresholdChallenge) && !a.state.includes(r.expiredChallenge), "rejected challenges absent");
  for (const id of ["00f26f05", "00a1cf62"]) assert.ok(content.includes("`" + id + "…`"), "unrecorded advance " + id);
  assert.equal(actions[4].transaction.identifiers[1].slice(0, 8), "00f26f05");
  assert.equal(actions[5].transaction.identifiers[1].slice(0, 8), "00a1cf62");
  assert.doesNotMatch(JSON.stringify(evidence), /seed|mnemonic|secret/i);
});

test("the Payroll brief keeps the honesty lines exact, is proposal-only, and numbers findings and fixes", () => {
  const content = brief();
  assert.ok(content.includes("the attested salary (85000) and tenure (36 months) are witnesses and never land on the ledger"));
  assert.ok(content.includes("the only disclosed facts are the threshold comparison results"));
  assert.ok(content.includes("a proof shows the issuer ATTESTED the fact, not that the underlying payroll record was honest"));
  assert.ok(content.includes("disclosure is holder-mediated — no passive employer feed, no viewing key"));
  assert.ok(content.includes("the epoch is an issuer-advanced counter, an honest stand-in for a block-height clock, never described as wall-clock expiry"));
  assert.ok(content.includes("one shared wallet submitted every transaction and the issuer / holder identities are circuit-level witnesses, not wallets"));
  assert.match(content, /local circuit-execution failure with no transaction submitted/);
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
  // F1 stays listed while the README still lists the live run as Open.
  const f1Open = read("apps/payroll/README.md").includes("| Proving, live run | Open.");
  assert.equal(/^\| F1 \| Medium \| `apps\/payroll\/README\.md:1, 5, 47, 59`/m.test(content), f1Open);
  // F2 stays listed while the runner still writes the test witnesses to the results file.
  const f2Open = "demoSalary" in results();
  assert.equal(/^\| F2 \| Medium \| `apps\/payroll\/RUNBOOK-LIVE-PREVIEW\.md:18-19`/m.test(content), f2Open);
  // The salary and tenure never appear as a ledger field in the contract.
  const contract = read("apps/payroll/contract/payroll.compact");
  const ledgerLines = contract.split("\n").filter((l) => /^export (sealed )?ledger /.test(l));
  assert.equal(ledgerLines.length, 7);
  for (const l of ledgerLines) assert.doesNotMatch(l, /salary|tenure/i);
});
