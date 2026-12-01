import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// GROK-70: guards for research/moonshroud-boundary-ci-fixes-qa.md. Values come
// from the project brief and the Moonshroud source, independently of the brief file.
const root = fileURLToPath(new URL("../", import.meta.url));
const briefPath = "research/moonshroud-boundary-ci-fixes-qa.md";
const addresses = {
  cardano: "addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
  midnight: "mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
};
const affiliation = "Independent builder — not affiliated with the Midnight Foundation or IOG.";
const read = (path) => readFileSync(join(root, path), "utf8");
const brief = () => read(briefPath);
const exact = (address) => new RegExp("(?<![\\w-])" + address + "(?![\\w-])");
const code = (path) => read(path).split("\n").filter((l) => !/^\s*\/\//.test(l)).join("\n");
const readme = () => read("apps/moonshroud/README.md");
const boundary = () => {
  const r = readme();
  return r.slice(r.indexOf("## The honesty boundary"), r.indexOf("## Run it"));
};
const section = (src, heading) => {
  const from = src.indexOf(heading);
  const next = src.indexOf("\n## ", from + heading.length);
  return src.slice(from, next < 0 ? undefined : next);
};
const popup = "apps/moonshroud/extension/popup-vault.js";
const browserTests = "apps/moonshroud/tests/surfaces.browser.mjs";

test("the Moonshroud boundary + CI-fixes QA brief exists and has exactly one row in the research reading guide and the launch audit", () => {
  assert.ok(existsSync(join(root, briefPath)), briefPath + " is missing");
  const rows = [...read("research/README.md").matchAll(/^\| \[`moonshroud-boundary-ci-fixes-qa\.md`\]\(moonshroud-boundary-ci-fixes-qa\.md\) \(GROK-70\)/gm)];
  assert.equal(rows.length, 1);
  const audit = [...read("research/launch-audit.md").matchAll(/^\| `research\/moonshroud-boundary-ci-fixes-qa\.md` \(GROK-70\) \|/gm)];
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

test("every Preview or Preprod mention is labelled testnet, pins match, simulated is labelled, both slices are reported merged and no live run is claimed", () => {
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
  assert.match(content, /^\*\*Checked:\*\* 2026-11-30, about \d{2}:\d{2}–\d{2}:\d{2} CT \(America\/Chicago, UTC-6\)\.$/m);
  assert.match(content, /both are \*\*merged on `main`\*\*/);
  assert.match(content, /PR #361 \(merge 9b417ae\)/);
  assert.match(content, /it has since \*\*merged\*\* \(PR #364, merge 831418b/);
  // The R1 re-run is a simulated two-instance probe; it must be labelled so.
  assert.match(content, /\*\*R1 — GROK-67's two-window probe re-run[^\n]*simulated/);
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
  for (const s of ["CLAUDE-SHROUD-29", "CLAUDE-SHROUD-30", "CLAUDE-SHROUD-31", "CLAUDE-SHROUD-32", "PR #378"]) assert.ok(content.includes(s), s);
  const notVerified = content.match(/^## NOT verified\n([\s\S]*?)(?=^## |^---$)/m);
  assert.ok(notVerified, "needs a NOT verified section");
  for (const topic of [/wallet/i, /proof server/i, /testnet/i, /browser/i, /real mediation/i, /audit/i, /Slices 29–32/, /Workflow mutations on GitHub/]) {
    assert.match(notVerified[1], topic);
  }
});

test("slices 27-28 still hold the boundaries the brief marks PASS", () => {
  // C1-C3: the boundary drops "persists nothing" and the manifest takes storage only.
  assert.doesNotMatch(boundary(), /persists nothing/);
  assert.match(boundary(), /since slice 11 the review page can persist/);
  assert.deepEqual(JSON.parse(read("apps/moonshroud/extension/manifest.json")).permissions, ["storage"]);
  // C7: the restore catch makes no storage call of its own.
  const ui = code(popup);
  const restore = ui.slice(ui.indexOf("async function restoreBackup()"), ui.indexOf("async function forget()"));
  const restoreCatch = restore.slice(restore.indexOf("await storage.flush"));
  assert.match(restoreCatch, /The restore did not land/);
  assert.doesNotMatch(restoreCatch, /storage\s*(\.|\[)\s*["']?(clear|write)/);
  // C8: the guard pins triggers and semantics; the drift step checks untracked copies.
  const ci = read("tests/moonshroud-ci.test.mjs");
  assert.match(ci, /both pull_request and push triggers must be present/);
  assert.match(ci, /assert\.doesNotMatch\(workflow, \/continue-on-error\//);
  assert.match(read(".github/workflows/moonshroud.yml"), /git status --porcelain -- apps\/moonshroud\/extension\/src/);
  // C9: the G1b / G2b wiring guards.
  const wiring = read("apps/moonshroud/tests/vault-popup.test.mjs");
  assert.ok(wiring.includes("(?:open|create)\\s*\\("));
  assert.ok(wiring.includes("backupText\\.value\\s*\\+="));
  // C10: the slice-21 drift-scope sentence and the slice-23 markers.
  assert.ok((readme().match(/\(until slice 23\)/g) || []).length >= 3);
  // C11: the browser restore-failure test asserts all four outcomes.
  const b = read(browserTests);
  const t = b.slice(b.indexOf("popup: a restore whose storage write fails"));
  for (const s of ["The restore did not land", "__vaultArea.size), 0", "\"no vault\"", "\"Backup restored\""]) assert.ok(t.includes(s), s);
  // C14: every bundled module byte-identical to its source.
  for (const f of ["review.mjs", "samples.mjs", "mediate.mjs", "vault.mjs", "backup.mjs", "chrome-storage.mjs"]) {
    assert.equal(read("apps/moonshroud/extension/src/" + f), read("apps/moonshroud/src/" + f), f);
  }
});

test("F1-F7 are marked RESOLVED exactly while the code no longer behaves as probed", () => {
  const content = brief();
  const resolved = (n) => new RegExp("^\\| F" + n + " \\| (High|Medium|Low) \\|.*RESOLVED", "m").test(content);
  const bd = boundary().replace(/\s+/g, " ");
  // F1 was open while the boundary said in-memory by default and the popup "does the same" as the opt-in page.
  const f1Open = /in-memory adapter by default/.test(bd) && /popup does the same/.test(bd);
  assert.equal(resolved(1), !f1Open);
  // F2 was open while the slice-8 section said memory-only with no slice-17 marker or note.
  const s8 = section(readme(), "## The vault surface in the extension popup (slice 8)");
  const f2Open = /in-memory storage adapter only/.test(s8) && !/slice 17/.test(s8);
  assert.equal(resolved(2), !f2Open);
  // F3 was open while the boundary pin checked only its two phrases (nothing about memory-only or host-access wording).
  const pin = read("apps/moonshroud/tests/readme-boundary.test.mjs");
  const f3Open = !/memory only|never writes|host access/i.test(pin);
  assert.equal(resolved(3), !f3Open);
  // F4 was open while the slice-28 section said popup-vault.js loads unversioned.
  const f4Open = /which the extension loads unversioned/.test(readme());
  assert.equal(resolved(4), !f4Open);
  // F5 was open while the CI guard did not require the drift step's failing test -z.
  const f5Open = !/test -z/.test(read("tests/moonshroud-ci.test.mjs"));
  assert.equal(resolved(5), !f5Open);
  // F6 was open while the browser restore-failure test ran with a no-op onChanged (no second window).
  const b = read(browserTests);
  const from = b.indexOf("popup: a restore whose storage write fails");
  const next = b.indexOf("\ntest(", from);
  const f6Open = b.slice(from, next < 0 ? undefined : next).includes("onChanged: { addListener: () => {} }");
  assert.equal(resolved(6), !f6Open);
  // F7 was open while the GROK-64 F1 check matched cache = persisted anywhere in the adapter file.
  const f7Open = /!\/cache = persisted\/\.test\(adapter\)/.test(read("tests/moonshroud-popup-backup-qa.test.mjs"));
  assert.equal(resolved(7), !f7Open);
});
