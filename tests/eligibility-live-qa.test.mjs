import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// GROK-52: guards for research/eligibility-live-qa.md. Run values come from the
// committed results JSON; attribution values from the project brief.
const root = fileURLToPath(new URL("../", import.meta.url));
const briefPath = "research/eligibility-live-qa.md";
const addresses = {
  cardano: "addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
  midnight: "mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
};
const affiliation = "Independent builder — not affiliated with the Midnight Foundation or IOG.";
const read = (path) => readFileSync(join(root, path), "utf8");
const brief = () => read(briefPath);
const exact = (address) => new RegExp("(?<![\\w-])" + address + "(?![\\w-])");
const results = () => JSON.parse(read("apps/eligibility/live-run-results-2026-11-29.json"));

test("the Eligibility live QA brief exists and has exactly one row in the research reading guide and the launch audit", () => {
  assert.ok(existsSync(join(root, briefPath)), briefPath + " is missing");
  const rows = [...read("research/README.md").matchAll(/^\| \[`eligibility-live-qa\.md`\]\(eligibility-live-qa\.md\) \(GROK-52\)/gm)];
  assert.equal(rows.length, 1);
  const audit = [...read("research/launch-audit.md").matchAll(/^\| `research\/eligibility-live-qa\.md` \(GROK-52\) \|/gm)];
  assert.equal(audit.length, 1);
});

test("the Eligibility live QA brief ends with the byte-exact footer, says Tip and has no personal info", () => {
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

test("the Eligibility live QA brief pins the current stack, labels testnets and uses proof-server port 6301 only", () => {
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
  const runbook = read("apps/eligibility/RUNBOOK-LIVE-PREVIEW.md");
  const board = read("council/board.md");
  const content = brief();
  const ids = ["contractAddress", "deployTxId", "issueTxId", "presentTxId", "credentialCommitment", "challenge", "highThresholdChallenge", "expiredChallenge"];
  for (const value of ids.map((k) => r[k])) {
    assert.match(value, /^[0-9a-f]{64,66}$/);
    assert.ok(runbook.includes(value), "runbook " + value);
    assert.ok(content.includes(value), "brief " + value);
  }
  for (const h of [r.deployBlockHeight, r.issueBlockHeight, r.presentBlockHeight]) {
    assert.ok(runbook.includes("block " + h), "runbook block " + h);
    assert.ok(board.includes(h), "board block " + h);
    assert.ok(content.includes(h), "brief block " + h);
  }
  assert.ok(board.includes(r.contractAddress), "board contract");
  for (const key of ["deployTxId", "issueTxId", "presentTxId"]) assert.ok(board.includes("`" + r[key].slice(0, 8) + "…`"), "board prefix " + key);
  // Thresholds, epochs, counts and the rejection wording, character for character.
  assert.equal(r.network, "preview (testnet)");
  assert.equal(r.attestedAttribute, "30");
  assert.equal(r.thresholdPass, "21");
  assert.equal(r.thresholdFail, "31");
  assert.equal(r.expiresAtEpoch, "1");
  assert.equal(r.issuedCount, "1");
  assert.equal(r.acceptedCount, "1");
  assert.equal(r.epochAtVerify, "2");
  assert.equal(r.verified, true);
  assert.equal(r.highThresholdRejected, true);
  assert.equal(r.expiredPresentRejected, true);
  assert.equal(r.verifiedAtBlockHeight, "");
  assert.equal(r.highThresholdError, "failed assert: Attribute does not meet the threshold");
  assert.equal(r.expiredPresentError, "failed assert: Credential has expired");
  const contract = read("apps/eligibility/contract/eligibility.compact");
  for (const error of [r.highThresholdError, r.expiredPresentError]) {
    for (const text of [runbook, content, board]) assert.ok(text.includes("`" + error + "`"), "wording " + error);
    assert.ok(contract.includes('"' + error.replace("failed assert: ", "") + '"'), "contract assert " + error);
  }
  assert.ok(board.includes("attested attribute 30, expiry epoch 1"));
  assert.ok(board.includes("issuedCount 1, acceptedCount 1, epoch 2"));
  for (const ms of Object.values(r.steps)) {
    const shown = ms.toLocaleString("en-US");
    assert.ok(runbook.includes(shown + " ms"), "runbook timing " + shown);
    assert.ok(content.includes(shown), "brief timing " + shown);
  }
  assert.ok(content.includes(r.startedAt.slice(11, 19)) && content.includes(r.finishedAt.slice(11, 19)), "brief start/finish");
  const rows = [...content.matchAll(/^\| C(\d+) \|.*\| PASS[^|]*\|$/gm)].map((m) => Number(m[1]));
  assert.deepEqual(rows, rows.map((_, i) => i + 1));
  assert.ok(content.includes(rows.length + " of " + rows.length + " values PASS"));
});

test("the indexer read is own observation with its block height, and the raw evidence shows each step of the run", () => {
  const content = brief();
  assert.match(content, /Own observation/);
  assert.match(content, /latest block at my read was \*\*333854\*\*/);
  const evidence = JSON.parse(read("research/evidence/grok-52/indexer-read-2026-11-30.json"));
  assert.equal(evidence.endpoint, "https://indexer.preview.midnight.network/api/v4/graphql");
  const r = results();
  const [latest, ...rest] = evidence.queries.map((q) => q.response.data);
  const actions = rest.slice(0, 5).map((d) => d.contractAction);
  const txs = rest.slice(5);
  assert.equal(latest.block.height, 333854);
  assert.equal(latest.contractAction.address, r.contractAddress);
  assert.equal(latest.contractAction.transaction.block.height, 330913, "no contract action after the second epoch advance");
  assert.deepEqual(actions.map((a) => a.transaction.block.height), [330865, 330871, 330882, 330895, 330913]);
  assert.deepEqual(actions.map((a) => a.__typename), ["ContractDeploy", "ContractCall", "ContractCall", "ContractCall", "ContractCall"]);
  const ids = actions.map((a) => a.transaction.identifiers[1]);
  assert.deepEqual(ids.slice(0, 3), [r.deployTxId, r.issueTxId, r.presentTxId]);
  for (const id of ids.slice(3)) assert.ok(content.includes(id), "advanceEpoch tx " + id + " in the brief");
  for (const a of actions) assert.equal(a.address, r.contractAddress);
  assert.deepEqual(txs.map((t) => String(t.transactions[0].block.height)), [r.deployBlockHeight, r.issueBlockHeight, r.presentBlockHeight]);
  assert.ok(latest.contractAction.state.includes(r.credentialCommitment), "commitment bytes in final state");
  assert.ok(latest.contractAction.state.includes(r.challenge), "accepted challenge bytes in final state");
  for (const key of ["highThresholdChallenge", "expiredChallenge"]) {
    assert.ok(!latest.contractAction.state.includes(r[key]), key + " must be absent from final state");
  }
  assert.ok(content.includes("epoch **0 → 0 → 0 → 1 → 2**") && content.includes("`acceptedCount` **0 → 0 → 1 → 1 → 1**"));
  assert.doesNotMatch(JSON.stringify(evidence), /seed|mnemonic|secret/i);
});

test("the brief keeps the honesty lines exact, is proposal-only, and numbers findings and fixes", () => {
  const content = brief();
  assert.ok(content.includes("the attested attribute is a witness and never lands on the ledger"));
  assert.ok(content.includes("does not verify the issuer's document check"));
  assert.ok(content.includes("holder-mediated disclosure only, no passive viewing key and no silent background check"));
  assert.ok(content.includes("the epoch is an issuer-advanced counter"));
  assert.ok(content.includes("one shared wallet paid every transaction"));
  assert.match(content, /local circuit-execution failures with no transaction submitted/);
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
  const f1Open = read("apps/eligibility/README.md").includes("| Proving, live run | Open.");
  assert.equal(/^\| F1 \| Medium \| `apps\/eligibility\/README\.md:5, 46, 57`/m.test(content), f1Open);
  // F2 stays listed while the runner still writes the attribute to the results file.
  const f2Open = "attestedAttribute" in results();
  assert.equal(/^\| F2 \| Medium \| `apps\/eligibility\/RUNBOOK-LIVE-PREVIEW\.md:16-18`/m.test(content), f2Open);
});
