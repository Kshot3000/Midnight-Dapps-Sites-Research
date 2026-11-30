import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// GROK-67: guards for research/moonshroud-ci-backup-fixes-qa.md. Values come
// from the project brief and the Moonshroud source, independently of the brief file.
// The workflow is only read here, never written.
const root = fileURLToPath(new URL("../", import.meta.url));
const briefPath = "research/moonshroud-ci-backup-fixes-qa.md";
const addresses = {
  cardano: "addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
  midnight: "mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
};
const affiliation = "Independent builder — not affiliated with the Midnight Foundation or IOG.";
const read = (path) => readFileSync(join(root, path), "utf8");
const brief = () => read(briefPath);
const exact = (address) => new RegExp("(?<![\\w-])" + address + "(?![\\w-])");
const code = (path) => read(path).split("\n").filter((l) => !/^\s*\/\//.test(l)).join("\n");
const workflow = ".github/workflows/moonshroud.yml";
const adapter = "apps/moonshroud/src/chrome-storage.mjs";
const popup = "apps/moonshroud/extension/popup-vault.js";
const restoreBody = () => {
  const ui = code(popup);
  return ui.slice(ui.indexOf("async function restoreBackup()"), ui.indexOf("async function forget()"));
};

test("the Moonshroud CI + backup-fixes QA brief exists and has exactly one row in the research reading guide and the launch audit", () => {
  assert.ok(existsSync(join(root, briefPath)), briefPath + " is missing");
  const rows = [...read("research/README.md").matchAll(/^\| \[`moonshroud-ci-backup-fixes-qa\.md`\]\(moonshroud-ci-backup-fixes-qa\.md\) \(GROK-67\)/gm)];
  assert.equal(rows.length, 1);
  const audit = [...read("research/launch-audit.md").matchAll(/^\| `research\/moonshroud-ci-backup-fixes-qa\.md` \(GROK-67\) \|/gm)];
  assert.equal(audit.length, 1);
});

test("the brief ends with the byte-exact footer, says Tip and has no personal info", () => {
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
  assert.doesNotMatch(content.replace("neither says Donate", ""), /\bDonate\b/);
  assert.doesNotMatch(content, /\bKyle\b/, "no personal names");
  assert.doesNotMatch(content, /[\w.+-]+@[\w-]+\.[a-z]{2,}/i, "no email address");
  assert.doesNotMatch(content, /:6300\b/, "proof server is :6301 only");
});

test("every Preview or Preprod mention is labelled testnet, pins match, simulated is labelled and no live run is claimed", () => {
  const content = brief();
  for (const line of content.split("\n").filter((l) => /Preview|Preprod/.test(l))) {
    assert.match(line, /testnet/i, "unlabelled network: " + line.slice(0, 80));
  }
  for (const pin of ["0.36.1", "0.28.0", "0.21.0", "5.0.1", "2.0.1", "4.1.0", "9.0.2", "4.4.101", "ledger 9"]) {
    assert.ok(content.includes(pin), pin);
  }
  assert.doesNotMatch(content, /Compact 0\.3[0-57-9]\b|DApp Connector (?!4\.1\.0)\d/);
  assert.ok(content.includes("No live Preview (testnet) run exists for it and none is claimed."));
  assert.match(content, /the vault is a \*\*simulated\*\* local-vault surface over invented sample entries/);
  assert.match(content, /\(\*\*simulated\*\* quota error\)/);
  // CLAUDE-SHROUD-22 merged before this sweep; the brief must say so, not call it in flight.
  assert.match(content, /it has since \*\*merged\*\* \(PR #345, merge 79470c9/);
});

test("the brief is proposal-only, numbers findings and fixes, notes later slices and has a NOT verified section", () => {
  const content = brief();
  assert.match(content, /proposals? only/i);
  assert.match(content, /^## 7\. Fix list/m);
  const fixes = [...content.matchAll(/^(\d+)\. \*\*File:\*\*/gm)].map((m) => Number(m[1]));
  assert.ok(fixes.length >= 3);
  assert.deepEqual(fixes, fixes.map((_, i) => i + 1));
  const findings = [...content.matchAll(/^\| F(\d+) \| (High|Medium|Low) \|/gm)];
  assert.ok(findings.length >= 1);
  assert.deepEqual(findings.map((m) => Number(m[1])), findings.map((_, i) => i + 1));
  const count = (level) => findings.filter((m) => m[2] === level).length;
  const summary = findings.length + " findings: " + count("High") + " High, " + count("Medium") + " Medium, " + count("Low") + " Low.";
  assert.ok(content.includes(summary), "summary must read: " + summary);
  // Later slices are named as out of scope, never failed silently.
  for (const s of ["CLAUDE-SHROUD-23", "CLAUDE-SHROUD-24", "CLAUDE-SHROUD-25", "CLAUDE-SHROUD-26", "CLAUDE-SHROUD-27"]) assert.ok(content.includes(s), s);
  // The workflow is flagged, never edited by this sweep.
  assert.match(content, /`\.github\/workflows\/`, which this sweep only flags/);
  const notVerified = content.match(/^## NOT verified\n([\s\S]*?)(?=^## |^---$)/m);
  assert.ok(notVerified, "needs a NOT verified section");
  for (const topic of [/wallet/i, /proof server/i, /testnet/i, /browser/i, /real mediation/i, /audit/i, /Slices 23–27/, /Workflow mutations on GitHub/]) {
    assert.match(notVerified[1], topic);
  }
});

test("slices 21-22 still hold the boundaries the brief marks PASS", () => {
  // C1-C4: the same three filters on both triggers; read-only; the steps in order.
  const wf = read(workflow);
  const pr = wf.slice(wf.indexOf("  pull_request:"), wf.indexOf("  push:"));
  const push = wf.slice(wf.indexOf("  push:"), wf.indexOf("permissions:"));
  for (const block of [pr, push]) {
    for (const f of ["'apps/moonshroud/**'", "'tests/moonshroud-*.test.mjs'", "'.github/workflows/moonshroud.yml'"]) assert.ok(block.includes(f), f);
  }
  assert.match(push, /branches: \[main\]/);
  assert.match(wf, /permissions:\n  contents: read/);
  const steps = ["- name: Moonshroud app suite\n        run: npm test\n        working-directory: apps/moonshroud",
    "git diff --exit-code -- apps/moonshroud/extension/src",
    "- name: Root guard suite (includes the Moonshroud QA guards)\n        run: npm test"].map((s) => wf.indexOf(s));
  assert.ok(steps.every((i) => i > 0), "a workflow step the brief verified is gone");
  assert.deepEqual([...steps].sort((a, b) => a - b), steps, "app suite, drift check, root guards in that order");
  // C7: the adapter rolls the cache back to the last persisted value before rethrowing.
  const core = code(adapter);
  assert.match(core, /persisted = landed;/);
  const flush = core.slice(core.indexOf("flush: async"), core.indexOf("refresh: async"));
  assert.ok(flush.indexOf("cache = persisted;") > -1 && flush.indexOf("cache = persisted;") < flush.indexOf("throw error;"));
  // C8: the popup restore reports a failed flush as a restore that did not land.
  assert.match(restoreBody(), /The restore did not land/);
  // C11 / C12: the wiring guards and the stated flip are still there.
  const popupTests = read("apps/moonshroud/tests/vault-popup.test.mjs");
  assert.match(popupTests, /restore must not unlock anything/);
  assert.match(popupTests, /the backup box is assigned only from exportSealedBackup\(storage\), or cleared/);
  assert.match(read("apps/moonshroud/tests/chrome-storage.test.mjs"), /a failed flush rolls the cache back to the persisted value/);
  assert.match(read("apps/moonshroud/README.md"), /One existing adapter test flipped/);
  // C13: the slice-15 section carries its slice-17 markers.
  assert.match(read("apps/moonshroud/README.md"), /\*\*\(until slice 17\)\*\*/);
  // C14: every bundled module byte-identical to its source.
  for (const f of ["review.mjs", "samples.mjs", "mediate.mjs", "vault.mjs", "backup.mjs", "chrome-storage.mjs"]) {
    assert.equal(read("apps/moonshroud/extension/src/" + f), read("apps/moonshroud/src/" + f), f);
  }
});

test("F1-F5 are marked RESOLVED exactly while the code no longer behaves as probed", () => {
  const content = brief();
  const resolved = (n) => new RegExp("^\\| F" + n + " \\| (High|Medium|Low) \\|.*RESOLVED", "m").test(content);
  // F1 was open while the restore's failure branch cleared storage unconditionally.
  const body = restoreBody();
  const failure = body.slice(body.indexOf("await storage.flush?.();"));
  const f1Open = /storage\.clear\(\);/.test(failure) && !/storage\.read\(\)/.test(failure);
  assert.equal(resolved(1), !f1Open);
  // F2 was open while the CI shape guard did not forbid a neutered step.
  const f2Open = !/\|\| true|continue-on-error/.test(read("tests/moonshroud-ci.test.mjs"));
  assert.equal(resolved(2), !f2Open);
  // F3 was open while the wiring guards did not forbid an appending write to the backup box.
  const f3Open = !/\+=/.test(read("apps/moonshroud/tests/vault-popup.test.mjs"));
  assert.equal(resolved(3), !f3Open);
  // F4 was open while the README said DOM-driving tests remain a gap with no slice-23 marker.
  const readme = read("apps/moonshroud/README.md");
  const f4Open = /DOM-driving (surface )?tests\s+remain/.test(readme) && !/until slice 23/.test(readme);
  assert.equal(resolved(4), !f4Open);
  // F5 was open while no app or browser test asserted the popup's failed-restore status.
  const tests = ["vault-popup.test.mjs", "surfaces.browser.mjs"].map((n) => read("apps/moonshroud/tests/" + n)).join("\n");
  const f5Open = !/restore did not land/i.test(tests);
  assert.equal(resolved(5), !f5Open);
});
