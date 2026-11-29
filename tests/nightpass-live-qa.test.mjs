import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// GROK-40: guards for research/nightpass-live-qa.md. Run values come from the
// committed results JSON; attribution values from the project brief.
const root = fileURLToPath(new URL("../", import.meta.url));
const briefPath = "research/nightpass-live-qa.md";
const addresses = {
  cardano: "addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
  midnight: "mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
};
const affiliation = "Independent builder — not affiliated with the Midnight Foundation or IOG.";
const read = (path) => readFileSync(join(root, path), "utf8");
const brief = () => read(briefPath);
const exact = (address) => new RegExp("(?<![\\w-])" + address + "(?![\\w-])");
const results = () => JSON.parse(read("apps/nightpass/live-run-results-2026-11-29.json"));

test("the NightPass live QA brief exists and has exactly one row in the research reading guide and the launch audit", () => {
  assert.ok(existsSync(join(root, briefPath)), briefPath + " is missing");
  const rows = [...read("research/README.md").matchAll(/^\| \[`nightpass-live-qa\.md`\]\(nightpass-live-qa\.md\) \(GROK-40\)/gm)];
  assert.equal(rows.length, 1);
  const audit = [...read("research/launch-audit.md").matchAll(/^\| `research\/nightpass-live-qa\.md` \(GROK-40\) \|/gm)];
  assert.equal(audit.length, 1);
});

test("the NightPass live QA brief ends with the byte-exact footer, says Tip and has no personal info", () => {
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

test("the NightPass live QA brief pins the current stack, labels testnets and uses proof-server port 6301 only", () => {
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
  const runbook = read("apps/nightpass/RUNBOOK-LIVE-PREVIEW.md");
  const board = read("council/board.md");
  const content = brief();
  const ids = ["contractAddress", "deployTxId", "issueTxId", "presentTxId", "challenge", "expiredChallenge", "credentialCommitment"];
  for (const key of ids) {
    assert.match(r[key], /^[0-9a-f]{64,66}$/, key);
    assert.ok(runbook.includes(r[key]), "runbook " + key);
    assert.ok(content.includes(r[key]), "brief " + key);
  }
  for (const key of ["deployBlockHeight", "issueBlockHeight", "presentBlockHeight"]) {
    assert.ok(runbook.includes("block " + r[key]), "runbook " + key);
    assert.ok(board.includes(r[key]), "board " + key);
    assert.ok(content.includes(r[key]), "brief " + key);
  }
  assert.ok(board.includes(r.contractAddress), "board contract");
  for (const key of ["deployTxId", "issueTxId", "presentTxId"]) {
    assert.ok(board.includes("`" + r[key].slice(0, 8) + "…`"), "board prefix " + key);
  }
  // Expiry epochs and the rejection wording, character for character.
  assert.equal(r.expiresAtEpoch, "1");
  assert.equal(r.epochAtVerify, "2");
  assert.equal(r.issuedCount, "1");
  assert.equal(r.expiredPresentRejected, true);
  assert.equal(r.expiredPresentError, "failed assert: Credential has expired");
  for (const text of [runbook, board, content]) assert.ok(text.includes("`" + r.expiredPresentError + "`"), "rejection wording");
  assert.ok(read("apps/nightpass/contract/nightpass.compact").includes('"Credential has expired"'));
  assert.ok(board.includes("expiry epoch 1") && board.includes("epoch 0 → 2"), "board epochs");
  for (const ms of Object.values(r.steps)) {
    const shown = ms.toLocaleString("en-US") + " ms";
    assert.ok(runbook.includes(shown), "runbook timing " + shown);
    assert.ok(content.includes(shown), "brief timing " + shown);
  }
  assert.ok(content.includes(r.startedAt) && content.includes(r.finishedAt.slice(0, 19) + "Z"), "brief start/finish");
  assert.equal(r.network, "preview (testnet)");
  assert.equal(r.verified, true);
  const rows = [...content.matchAll(/^\| C(\d+) \|.*\| PASS[^|]*\|$/gm)].map((m) => Number(m[1]));
  assert.deepEqual(rows, rows.map((_, i) => i + 1));
  assert.ok(content.includes(rows.length + " of " + rows.length + " values PASS"));
});

test("the indexer read is labelled own observation with its block height and raw evidence that matches the run", () => {
  const content = brief();
  assert.match(content, /Own observation/);
  assert.match(content, /latest block at my read was \*\*326770\*\*/);
  const evidence = JSON.parse(read("research/evidence/grok-40/indexer-read-2026-11-29.json"));
  assert.equal(evidence.endpoint, "https://indexer.preview.midnight.network/api/v4/graphql");
  const r = results();
  const data = evidence.queries.map((q) => q.response.data);
  const [latest, ...rest] = data;
  const actions = rest.slice(0, 5).map((d) => d.contractAction);
  const txs = rest.slice(5);
  assert.equal(latest.block.height, 326770);
  assert.equal(latest.contractAction.address, r.contractAddress);
  assert.equal(latest.contractAction.transaction.block.height, 325112);
  assert.deepEqual(actions.map((a) => a.transaction.block.height), [325090, 325096, 325102, 325107, 325112]);
  assert.deepEqual(actions.map((a) => a.__typename), ["ContractDeploy", "ContractCall", "ContractCall", "ContractCall", "ContractCall"]);
  assert.deepEqual(actions.slice(0, 3).map((a) => a.transaction.identifiers[1]), [r.deployTxId, r.issueTxId, r.presentTxId]);
  for (const a of actions) assert.equal(a.address, r.contractAddress);
  // The commitment and the accepted challenge sit in the final state; the expired challenge does not.
  assert.ok(latest.contractAction.state.includes(r.credentialCommitment), "commitment bytes in state");
  assert.ok(latest.contractAction.state.includes(r.challenge), "challenge bytes in state");
  assert.ok(!latest.contractAction.state.includes(r.expiredChallenge), "expired challenge absent");
  const heights = txs.map((t) => String(t.transactions[0].block.height));
  assert.deepEqual(heights, [r.deployBlockHeight, r.issueBlockHeight, r.presentBlockHeight]);
  for (const a of actions.slice(3)) assert.ok(content.includes(a.transaction.identifiers[1]), "advanceEpoch tx id in brief");
  assert.doesNotMatch(JSON.stringify(evidence), /seed|mnemonic|secret/i);
});

test("the NightPass live QA brief is proposal-only, numbers findings and fixes, keeps F1/F6 honest and has a NOT verified section", () => {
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
  // F1 stays open while the app README still calls the NightPass live run a later slice.
  const readmeStale = read("apps/nightpass/README.md").includes("a NightPass live run is a later slice");
  assert.equal(/^\| F1 \| Medium \| `apps\/nightpass\/README\.md/m.test(content), readmeStale);
  // F6 stays open while the live runner keeps the stray "0" dependency.
  const stray = JSON.parse(read("apps/nightpass/live/package.json")).dependencies["0"] !== undefined;
  assert.equal(/^\| F6 \| Low \| `apps\/nightpass\/live\/package\.json/m.test(content), stray);
  // The app itself keeps its simulated labels, expiry wording and footer.
  const page = read("apps/nightpass/index.html");
  assert.ok(page.includes("This browser runs a simulated contract."));
  assert.ok(page.includes("not the chain’s real block height"));
  for (const address of Object.values(addresses)) assert.match(page, exact(address));
});
