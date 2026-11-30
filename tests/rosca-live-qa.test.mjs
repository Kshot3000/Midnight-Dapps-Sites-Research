import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// GROK-56: guards for research/rosca-live-qa.md. Run values come from the
// committed results JSON; attribution values from the project brief.
const root = fileURLToPath(new URL("../", import.meta.url));
const briefPath = "research/rosca-live-qa.md";
const footerLines = [
  "ADA: addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
  "Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
  "@kshot9000 — Independent builder — not affiliated with the Midnight Foundation or IOG.",
];
const read = (path) => readFileSync(join(root, path), "utf8");
const brief = () => read(briefPath);
const results = () => JSON.parse(read("apps/rosca/live-run-results-2026-11-30.json"));
const boardRows = () => read("council/board.md").split("\n").filter((l) => l.includes("CLAUDE-LIVE-7") && l.includes("025080cd705b5a77")).join("\n");

test("the ROSCA live QA brief exists and has exactly one row in the research reading guide and the launch audit", () => {
  assert.ok(existsSync(join(root, briefPath)), briefPath + " is missing");
  const rows = [...read("research/README.md").matchAll(/^\| \[`rosca-live-qa\.md`\]\(rosca-live-qa\.md\) \(GROK-56\)/gm)];
  assert.equal(rows.length, 1);
  const audit = [...read("research/launch-audit.md").matchAll(/^\| `research\/rosca-live-qa\.md` \(GROK-56\) \|/gm)];
  assert.equal(audit.length, 1);
});

test("the ROSCA live QA brief ends with the byte-exact footer, says Tip and has no personal info", () => {
  const content = brief();
  const footer = content.slice(content.lastIndexOf("\n---\n"));
  const lines = footer.split("\n").filter((l) => l.trim() !== "");
  assert.deepEqual(lines.slice(-3), footerLines, "footer lines must be exact and last");
  assert.match(footer, /\bTip\b/);
  assert.doesNotMatch(content, /\bDonate\b/i);
  assert.doesNotMatch(content, /[\w.+-]+@[\w-]+\.[a-z]{2,}/i, "no email address");
  assert.doesNotMatch(content, /\(?\b\d{3}\)?[-. ]\d{3}[-. ]\d{4}\b/, "no phone number");
  assert.doesNotMatch(content, /\bKyle\b/, "no personal names");
  // The circle shape, seeds and pots are labelled as test values, not anyone's real savings.
  assert.ok(content.includes("are **test values** chosen by the runner and the simulator"));
  assert.match(content, /not any real person's savings or circle membership/);
});

test("the ROSCA live QA brief pins the current stack, labels testnets and uses proof-server port 6301 only", () => {
  const content = brief();
  for (const pin of ["0.36.1", "0.28.0", "0.21.0", "5.0.1", "2.0.1", "4.1.0", "9.0.2", "4.4.101", "ledger 9"]) {
    assert.ok(content.includes(pin), "missing pin " + pin);
  }
  assert.match(content, /Preview and Preprod are \*\*testnets\*\*/);
  assert.match(content, /Preview \(testnet\)/);
  assert.match(content, /\*\*simulated\*\*/);
  assert.match(content, /:6301/);
  assert.doesNotMatch(content, /6300/);
  // The header gives a real check window: a start and an end time, end after start.
  const m = content.match(/^\*\*Checked:\*\* 2026-11-30, about (\d\d):(\d\d)–(\d\d):(\d\d) CT/m);
  assert.ok(m, "header check window");
  assert.ok(Number(m[3]) * 60 + Number(m[4]) > Number(m[1]) * 60 + Number(m[2]), "window end after start");
});

test("every ROSCA run value in the brief matches the runbook, the results JSON and the board", () => {
  const r = results();
  const runbook = read("apps/rosca/RUNBOOK-LIVE-PREVIEW.md");
  const board = boardRows();
  const content = brief();
  const full = [r.contractAddress, r.deployTxId, r.startTxId, ...r.joins.map((j) => j.txId), ...r.rounds.flatMap((x) => [x.drawTxId, x.claimTxId])];
  for (const value of full) {
    assert.match(value, /^[0-9a-f]{64,66}$/);
    assert.ok(runbook.includes(value), "runbook " + value);
    assert.ok(content.includes(value), "brief " + value);
  }
  assert.ok(board.includes(r.contractAddress), "board contract");
  for (const key of ["deployTxId", "startTxId"]) assert.ok(board.includes("`" + r[key].slice(0, 8) + "…`"), "board prefix " + key);
  const callBlocks = r.rounds.flatMap((x) => ["contributions", "commits", "reveals"].flatMap((k) => x[k].map((e) => e.blockHeight)));
  assert.equal(callBlocks.length, 27);
  for (const h of [r.deployBlockHeight, r.startBlockHeight, ...r.joins.map((j) => j.blockHeight), ...callBlocks]) {
    assert.ok(runbook.includes(h), "runbook block " + h);
    assert.ok(content.includes(h), "brief block " + h);
  }
  for (const x of r.rounds) {
    assert.ok(runbook.includes("block " + x.drawBlockHeight) && runbook.includes("block " + x.claimBlockHeight), "runbook round " + x.round);
    assert.ok(board.includes(x.drawBlockHeight) && board.includes(x.claimBlockHeight), "board round " + x.round);
    assert.equal(x.pot, "30");
  }
  assert.deepEqual(r.rounds.map((x) => x.winnerSlot), [1, 0, 2]);
  assert.ok(board.includes("slots 1, 0, 2") && board.includes("pot 30"), "board slots and pot");
  assert.ok(board.includes("blocks 334284/334289/334294"), "board join blocks");
  assert.equal(r.network, "preview (testnet)");
  assert.deepEqual([r.capacity, r.contributionUnits], ["3", "10"]);
  assert.ok(runbook.includes(r.circleId) && content.includes(r.circleId), "circle id");
  assert.equal(r.memberCommitments.length, 3);
  for (const c of r.memberCommitments) assert.ok(content.includes("`" + c.slice(0, 8) + "…`"), "brief commitment " + c.slice(0, 8));
  assert.deepEqual([r.memberCount, r.paidCount, r.totalPaidOut, r.completed, r.verified], ["3", "3", "90", true, true]);
  assert.ok(board.includes("memberCount 3, paidCount 3, totalPaidOut 90, completed true"), "board counts");
  assert.equal(r.duplicateContributeRejected, true);
  assert.equal(r.duplicateContributeError, "failed assert: Member has already contributed this round");
  for (const text of [runbook, content, board]) assert.ok(text.includes("`" + r.duplicateContributeError + "`"), "rejection wording");
  assert.ok(read("apps/rosca/contract/rosca.compact").includes('"Member has already contributed this round"'), "contract assert");
  assert.equal(r.verifiedAtBlockHeight, "");
  assert.ok(r.walletUnshieldedAddress.startsWith("mn_addr_preview1") && content.includes(r.walletUnshieldedAddress));
  assert.equal(Object.keys(r.steps).length, 41);
  for (const ms of Object.values(r.steps)) {
    assert.ok(runbook.includes(ms.toLocaleString("en-US") + " ms") || runbook.includes(ms.toLocaleString("en-US") + " /") || runbook.includes("/ " + ms.toLocaleString("en-US")), "runbook timing " + ms);
  }
  assert.ok(content.includes(r.startedAt.slice(11, 19)) && content.includes(r.finishedAt.slice(11, 19)), "brief start/finish");
  // Cross-check rows are numbered C1..Cn; each ends PASS or DRIFT and the summary counts them.
  const rows = [...content.matchAll(/^\| C(\d+) \|.*\| (PASS|DRIFT)[^|]*\|$/gm)];
  assert.deepEqual(rows.map((m) => Number(m[1])), rows.map((_, i) => i + 1));
  assert.equal([...content.matchAll(/^\| C\d+ \|/gm)].length, rows.length, "every C row has a result");
  const pass = rows.filter((m) => m[2] === "PASS").length;
  assert.ok(content.includes(pass + " of " + rows.length + " values PASS, " + (rows.length - pass) + " DRIFT"), "summary count");
  // F5 stays listed while the runner writes winnerSlot from its expected constants.
  const f5Open = read("apps/rosca/live/run.mjs").includes("roundResult.winnerSlot = EXPECTED_WINNERS[r];");
  assert.equal(/^\| F5 \| Low \| `apps\/rosca\/live\/run\.mjs:346, 356`/m.test(content), f5Open);
});

test("the ROSCA indexer read is own observation with its block height, and the raw evidence shows all 38 recorded transactions and the public seeds", () => {
  const content = brief();
  assert.match(content, /Own observation/);
  assert.match(content, /latest block at my read was \*\*336241\*\*/);
  const evidence = JSON.parse(read("research/evidence/grok-56/indexer-read-2026-11-30.json"));
  assert.equal(evidence.endpoint, "https://indexer.preview.midnight.network/api/v4/graphql");
  const r = results();
  const recorded = [[r.deployBlockHeight, r.deployTxId], ...r.joins.map((j) => [j.blockHeight, j.txId]), [r.startBlockHeight, r.startTxId]];
  for (const x of r.rounds) {
    for (const k of ["contributions", "commits", "reveals"]) recorded.push(...x[k].map((e) => [e.blockHeight, e.txId]));
    recorded.push([x.drawBlockHeight, x.drawTxId], [x.claimBlockHeight, x.claimTxId]);
  }
  assert.equal(recorded.length, 38);
  assert.deepEqual(evidence.actionBlocks, recorded.map(([h]) => Number(h)), "exactly the recorded blocks, none unrecorded");
  const [latest, ...rest] = evidence.queries.map((q) => q.response.data);
  const actions = rest.slice(0, 38).map((d) => d.contractAction);
  const txs = rest.slice(38);
  assert.equal(latest.block.height, 336241);
  assert.equal(latest.contractAction.address, r.contractAddress);
  assert.equal(latest.contractAction.transaction.block.height, 334531, "no contract action after the round-3 claim");
  assert.deepEqual(actions.map((a) => a.__typename), ["ContractDeploy", ...Array(37).fill("ContractCall")]);
  for (const [i, a] of actions.entries()) {
    assert.equal(a.address, r.contractAddress);
    assert.equal(a.transaction.block.height, Number(recorded[i][0]));
    assert.equal(a.transaction.identifiers[1], recorded[i][1], "tx id at " + recorded[i][0]);
  }
  assert.equal(txs.length, 11);
  const full = [r.deployBlockHeight, ...r.joins.map((j) => j.blockHeight), r.startBlockHeight, ...r.rounds.flatMap((x) => [x.drawBlockHeight, x.claimBlockHeight])];
  assert.deepEqual(txs.map((t) => String(t.transactions[0].block.height)), full);
  // The member commitments land with the joins; the nine revealed seeds are public, keyed by drawKey(round, slot).
  const kept = actions.filter((a) => a.state);
  assert.deepEqual(kept.map((a) => a.transaction.block.height), evidence.stateKeptAt);
  const finalState = latest.contractAction.state;
  for (const c of r.memberCommitments) assert.ok(finalState.includes(c), "commitment " + c.slice(0, 8));
  assert.ok(!actions[0].state.includes(r.memberCommitments[0]), "no commitment at deploy");
  const keys = ["d9f777da948d56fcb153b4fbeb0face6c1c1f8c183004ab2c1362f1b6799a3a7", "fd884dfa8d72500fe28e56ede734654081d298130fef4de24611c76bec82f36e", "666d46bba643bfb2181eefcfef692c25c445b853a75e26acfbdb088994c418b0"];
  for (const k of keys) {
    assert.ok(finalState.includes(k), "draw key " + k.slice(0, 8));
    assert.ok(content.includes(k), "brief draw key " + k.slice(0, 8));
  }
  assert.ok(!actions[0].state.includes(keys[0]), "no draw key at deploy");
  assert.ok(content.includes("round 1 → slot 0: 100, slot 1: 300, slot 2: 200; round 2 → 500, 999, 400; round 3 → 111, 222, 333 (test values"));
  assert.doesNotMatch(JSON.stringify(evidence), /mnemonic|secret/i);
});

test("the ROSCA brief keeps the honesty lines exact, is proposal-only, and numbers findings and fixes", () => {
  const content = brief();
  assert.ok(content.includes("the contract moves NO tokens — contributions and pots are unit records"));
  assert.ok(content.includes("the acting member's slot is disclosed by design per GROK-50 F1"));
  assert.ok(content.includes("last-revealer bias stands, named as such"));
  assert.ok(content.includes("a ROSCA is a trust circle, not a bank — no guaranteed payout, no yield"));
  assert.ok(content.includes("one shared wallet submitted every transaction and the organizer / member identities are circuit-level witnesses, not wallets"));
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
  // F1 stays listed while the runbook still says the draw seeds never land on the ledger.
  const f1Open = read("apps/rosca/RUNBOOK-LIVE-PREVIEW.md").includes("draw seeds/salts never land on the ledger");
  assert.equal(/^\| F1 \| High \| `apps\/rosca\/RUNBOOK-LIVE-PREVIEW\.md:18-19, 49-52, 170`/m.test(content), f1Open);
  // F2 stays listed while the README still claims the contribution source is hidden.
  const f2Open = read("apps/rosca/README.md").includes("never *which* member");
  assert.equal(/^\| F2 \| High \| `apps\/rosca\/README\.md:25, 33`/m.test(content), f2Open);
  // The contract still reveals seeds to the ledger and discloses the acting slot; it has no token operation.
  const contract = read("apps/rosca/contract/rosca.compact");
  assert.ok(contract.includes("revealedSeeds.insert(key, disclose(seed));"));
  assert.ok(contract.includes("const slot = disclose(memberSlot());"));
  assert.doesNotMatch(contract, /\b(send|receive|mint)\w*\(/i);
});
