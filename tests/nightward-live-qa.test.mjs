import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// GROK-54: guards for research/nightward-live-qa.md. Run values come from the
// committed results JSON; attribution values from the project brief.
const root = fileURLToPath(new URL("../", import.meta.url));
const briefPath = "research/nightward-live-qa.md";
const footerLines = [
  "ADA: addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
  "Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
  "@kshot9000 — Independent builder — not affiliated with the Midnight Foundation or IOG.",
];
const read = (path) => readFileSync(join(root, path), "utf8");
const brief = () => read(briefPath);
const results = () => JSON.parse(read("apps/nightward/live-run-results-2026-11-29.json"));

test("the NightWard live QA brief exists and has exactly one row in the research reading guide and the launch audit", () => {
  assert.ok(existsSync(join(root, briefPath)), briefPath + " is missing");
  const rows = [...read("research/README.md").matchAll(/^\| \[`nightward-live-qa\.md`\]\(nightward-live-qa\.md\) \(GROK-54\)/gm)];
  assert.equal(rows.length, 1);
  const audit = [...read("research/launch-audit.md").matchAll(/^\| `research\/nightward-live-qa\.md` \(GROK-54\) \|/gm)];
  assert.equal(audit.length, 1);
});

test("the NightWard live QA brief ends with the byte-exact footer, says Tip and has no personal info", () => {
  const content = brief();
  const footer = content.slice(content.lastIndexOf("\n---\n"));
  const lines = footer.split("\n").filter((l) => l.trim() !== "");
  assert.deepEqual(lines.slice(-3), footerLines, "footer lines must be exact and last");
  assert.match(footer, /\bTip\b/);
  assert.doesNotMatch(content, /\bDonate\b/i);
  assert.doesNotMatch(content, /[\w.+-]+@[\w-]+\.[a-z]{2,}/i, "no email address");
  assert.doesNotMatch(content, /\(?\b\d{3}\)?[-. ]\d{3}[-. ]\d{4}\b/, "no phone number");
  assert.doesNotMatch(content, /\bKyle\b/, "no personal names");
});

test("the NightWard live QA brief pins the current stack, labels testnets and uses proof-server port 6301 only", () => {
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
  const runbook = read("apps/nightward/RUNBOOK-LIVE-PREVIEW.md");
  const board = read("council/board.md");
  const content = brief();
  const ids = ["contractAddress", "deployTxId", "grantTxId", "presentTxId", "licenceTxId", "auditTxId", "consentCommitment", "licenceId"];
  for (const value of ids.map((k) => r[k])) {
    assert.match(value, /^[0-9a-f]{64,66}$/);
    assert.ok(runbook.includes(value), "runbook " + value);
    assert.ok(content.includes(value), "brief " + value);
  }
  for (const key of ["outOfScopeChallenge", "challenge", "auditChallenge", "expiredChallenge"]) {
    assert.ok(runbook.includes("`" + r[key].slice(0, 8) + "…`"), "runbook challenge prefix " + key);
    assert.ok(content.includes(r[key]), "brief challenge " + key);
  }
  assert.ok(content.includes(r.licenceChallenge), "brief licence challenge");
  for (const h of [r.deployBlockHeight, r.grantBlockHeight, r.presentBlockHeight, r.licenceBlockHeight, r.auditBlockHeight]) {
    assert.ok(runbook.includes("block " + h), "runbook block " + h);
    assert.ok(board.includes("block " + h), "board block " + h);
    assert.ok(content.includes(h), "brief block " + h);
  }
  assert.ok(board.includes(r.contractAddress), "board contract");
  for (const key of ["deployTxId", "grantTxId", "presentTxId", "licenceTxId", "auditTxId"]) assert.ok(board.includes("`" + r[key].slice(0, 8) + "…`"), "board prefix " + key);
  assert.ok(board.includes("`" + r.licenceId.slice(0, 8) + "…`"), "board licence prefix");
  assert.equal(r.network, "preview (testnet)");
  assert.deepEqual([r.demoPurpose, r.demoCriteriaClass, r.expiresAtEpoch, r.demoPayment], ["1", "1", "3", "250"]);
  assert.deepEqual([r.grantedCount, r.presentationCount, r.licenceCount, r.auditCount, r.epochAtVerify], ["1", "2", "1", "1", "4"]);
  assert.equal(r.verified, true);
  assert.equal(r.outOfScopeRejected, true);
  assert.equal(r.expiredPresentRejected, true);
  assert.equal(r.verifiedAtBlockHeight, "");
  assert.equal(r.outOfScopeError, "failed assert: Consent purpose does not cover the asked purpose");
  assert.equal(r.expiredPresentError, "failed assert: Consent has expired");
  for (const err of [r.outOfScopeError, r.expiredPresentError]) {
    for (const text of [runbook, content, board]) assert.ok(text.includes("`" + err + "`"), "rejection wording " + err);
  }
  const contract = read("apps/nightward/contract/nightward.compact");
  assert.ok(contract.includes('"Consent purpose does not cover the asked purpose"') && contract.includes('"Consent has expired"'), "contract asserts");
  assert.ok(board.includes("granted 1, presentations 2, licences 1, audits 1, epoch 4"), "board counts");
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
  // The DRIFT stays while the run record still carries no advanceEpoch tx ids.
  assert.equal(drift > 0, !Object.keys(r).some((k) => /^advanceEpochTx/.test(k)));
});

test("the indexer read is own observation with its block height, and the raw evidence shows each step of the run", () => {
  const content = brief();
  assert.match(content, /Own observation/);
  assert.match(content, /latest block at my read was \*\*335035\*\*/);
  const evidence = JSON.parse(read("research/evidence/grok-54/indexer-read-2026-11-30.json"));
  assert.equal(evidence.endpoint, "https://indexer.preview.midnight.network/api/v4/graphql");
  const r = results();
  const blocks = [332343, 332356, 332365, 332375, 332382, 332389, 332393, 332400, 332405];
  assert.deepEqual(evidence.actionBlocks, blocks);
  const [latest, ...rest] = evidence.queries.map((q) => q.response.data);
  const actions = rest.slice(0, 9).map((d) => d.contractAction);
  const txs = rest.slice(9);
  assert.equal(latest.block.height, 335035);
  assert.equal(latest.contractAction.address, r.contractAddress);
  assert.equal(latest.contractAction.transaction.block.height, 332405, "no contract action after the last epoch advance");
  assert.deepEqual(actions.map((a) => a.transaction.block.height), blocks);
  assert.deepEqual(actions.map((a) => a.__typename), ["ContractDeploy", ...Array(8).fill("ContractCall")]);
  assert.deepEqual(actions.slice(0, 5).map((a) => a.transaction.identifiers[1]), [r.deployTxId, r.grantTxId, r.presentTxId, r.licenceTxId, r.auditTxId]);
  for (const a of actions) assert.equal(a.address, r.contractAddress);
  assert.deepEqual(txs.map((t) => String(t.transactions[0].block.height)), [r.deployBlockHeight, r.grantBlockHeight, r.presentBlockHeight, r.licenceBlockHeight, r.auditBlockHeight]);
  // The consent commitment lands with the grant; the licence id with the licence; rejected challenges never land.
  assert.ok(!actions[0].state.includes(r.consentCommitment) && actions.slice(1).every((a) => a.state.includes(r.consentCommitment)), "consent commitment from the grant on");
  assert.ok(!actions[2].state.includes(r.licenceId) && actions.slice(3).every((a) => a.state.includes(r.licenceId)), "licence id from the licence on");
  assert.ok(actions[2].state.includes(r.challenge) && actions[3].state.includes(r.licenceChallenge) && actions[4].state.includes(r.auditChallenge), "accepted challenges land");
  for (const a of actions) assert.ok(!a.state.includes(r.outOfScopeChallenge) && !a.state.includes(r.expiredChallenge), "rejected challenges absent");
  for (const id of ["008b650a", "00e706d8", "009fa723", "00199479"]) assert.ok(content.includes("`" + id + "…`"), "unrecorded advance " + id);
  assert.doesNotMatch(JSON.stringify(evidence), /seed|mnemonic|secret/i);
});

test("the brief keeps the honesty lines exact, is proposal-only, and numbers findings and fixes", () => {
  const content = brief();
  assert.ok(content.includes("the holder's purpose / criteria-class scope values are witnesses and never land on the ledger"));
  assert.ok(content.includes("a consent proof is NOT legal compliance"));
  assert.ok(content.includes("records never enter the contract and delivery is off-chain"));
  assert.ok(content.includes("the licence payment (250) is a disclosed public value and NO tokens move"));
  assert.ok(content.includes("revocation stops new licences and presentations but cannot claw back delivered subsets or erase recorded licences"));
  assert.ok(content.includes("one shared wallet submitted every transaction and the role identities are circuit-level witnesses, not wallets"));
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
  const f1Open = read("apps/nightward/README.md").includes("| Delivery, proving, live run | Open.");
  assert.equal(/^\| F1 \| Medium \| `apps\/nightward\/README\.md:1, 5, 62`/m.test(content), f1Open);
  // F2 stays listed while the runner still writes the scope values to the results file.
  const f2Open = "demoPurpose" in results();
  assert.equal(/^\| F2 \| Medium \| `apps\/nightward\/RUNBOOK-LIVE-PREVIEW\.md:17-20`/m.test(content), f2Open);
});
