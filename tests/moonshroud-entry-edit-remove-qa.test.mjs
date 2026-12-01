import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// GROK-72: guards for research/moonshroud-entry-edit-remove-qa.md. Values come
// from the project brief and the Moonshroud source, independently of the brief file.
const root = fileURLToPath(new URL("../", import.meta.url));
const briefPath = "research/moonshroud-entry-edit-remove-qa.md";
const addresses = {
  cardano: "addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
  midnight: "mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
};
const affiliation = "Independent builder — not affiliated with the Midnight Foundation or IOG.";
const read = (path) => readFileSync(join(root, path), "utf8");
const brief = () => read(briefPath);
const exact = (address) => new RegExp("(?<![\\w-])" + address + "(?![\\w-])");
const code = (path) => read(path).split("\n").filter((l) => !/^\s*\/\//.test(l)).join("\n");
// The body of a top-level function: from its declaration to the next top-level closing brace.
const fn = (src, decl) => {
  const from = src.indexOf(decl);
  assert.notEqual(from, -1, decl + " is missing");
  return src.slice(from, src.indexOf("\n}\n", from));
};
const page = "apps/moonshroud/vault-ui.js";
const popup = "apps/moonshroud/extension/popup-vault.js";
const browserTests = "apps/moonshroud/tests/surfaces.browser.mjs";

test("the Moonshroud entry edit + remove QA brief exists and has exactly one row in the research reading guide and the launch audit", () => {
  assert.ok(existsSync(join(root, briefPath)), briefPath + " is missing");
  const rows = [...read("research/README.md").matchAll(/^\| \[`moonshroud-entry-edit-remove-qa\.md`\]\(moonshroud-entry-edit-remove-qa\.md\) \(GROK-72\)/gm)];
  assert.equal(rows.length, 1);
  const audit = [...read("research/launch-audit.md").matchAll(/^\| `research\/moonshroud-entry-edit-remove-qa\.md` \(GROK-72\) \|/gm)];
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
  assert.doesNotMatch(content, /\bDonate\b/);
  assert.doesNotMatch(content, /\bKyle\b/, "no personal names");
  assert.doesNotMatch(content, /[\w.+-]+@[\w-]+\.[a-z]{2,}/i, "no email address");
  assert.doesNotMatch(content, /:6300\b/, "proof server is :6301 only");
});

test("every Preview or Preprod mention is labelled testnet, pins match, simulated is labelled, the slice is reported merged and no live run is claimed", () => {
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
  assert.match(content, /CLAUDE-SHROUD-31 is \*\*merged on `main`\*\* \(PR #373, merge 6b693c1\)/);
  // The storage failures behind F1 and C7 are simulated; the probes must say so.
  assert.match(content, /\*\*Page probe \([^)]*simulated `QuotaExceededError`\):\*\*/);
  assert.match(content, /\*\*Popup probe \([^)]*\(simulated\)/);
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
  for (const s of ["CLAUDE-SHROUD-32", "CLAUDE-SHROUD-33", "CLAUDE-SHROUD-36", "PR #378", "PR #381"]) assert.ok(content.includes(s), s);
  const notVerified = content.match(/^## NOT verified\n([\s\S]*?)(?=^## |^---$)/m);
  assert.ok(notVerified, "needs a NOT verified section");
  for (const topic of [/wallet/i, /proof server/i, /testnet/i, /browser/i, /real mediation/i, /audit/i, /Slices 32–36/, /unpacked/]) {
    assert.match(notVerified[1], topic);
  }
});

test("slice 31 still holds the boundaries the brief marks PASS", () => {
  for (const [f, panelId] of [[page, "vault-entry-panel"], [popup, "pv-panel"]]) {
    const src = code(f);
    const render = fn(src, "function renderEntries()");
    // C1: the Edit / Remove controls are built only after the locked early return.
    const lockedReturn = render.indexOf("return;");
    assert.ok(lockedReturn > 0 && render.indexOf('"Edit (simulated)"') > lockedReturn, f + " C1");
    // C2: Edit reads the secret through getEntry() inside its click handler.
    assert.match(render, /edit\.addEventListener\("click", \(\) => \{\s*const full = vault\.getEntry\(entry\.id\);\s*if \(full\) startEdit\(full\);/, f + " C2");
    // C5: Remove only arms; removeEntry is reachable from Confirm only.
    assert.match(render, /remove\.addEventListener\("click", \(\) => \{\s*removeConfirmId = entry\.id;\s*renderEntries\(\);\s*\}\);/, f + " C5");
    assert.equal([...render.matchAll(/removeEntry\(entry\.id\)/g)].length, 1, f + " C5");
    // C10: exactly two getEntry call sites, the flip stated in the guard.
    assert.equal([...src.matchAll(/vault\.getEntry\(/g)].length, 2, f + " C10");
    assert.ok(read("apps/moonshroud/" + (f === page ? "index.html" : "extension/popup.html")).includes(panelId));
  }
  assert.match(read("tests/moonshroud-vault-surface-qa.test.mjs"), /CLAUDE-SHROUD-31 flip/);
  // C7: both popup flush catches lock and state the stored vault is unchanged.
  const pv = code(popup);
  for (const decl of ["async function saveEdit()", "async function removeEntry(id)"]) {
    const body = fn(pv, decl);
    const flushCatch = body.slice(body.indexOf("await storage.flush?.()"));
    assert.match(flushCatch, /vault\.lock\(\);/, decl);
    assert.match(flushCatch, /the stored vault is unchanged/, decl);
  }
  assert.ok(read(browserTests).includes("popup: a failed-flush edit and a failed-flush remove lock the vault and the stored entry is unchanged (CLAUDE-SHROUD-31)"));
  // C11: every bundled module byte-identical to its source.
  for (const f of ["review.mjs", "samples.mjs", "mediate.mjs", "vault.mjs", "backup.mjs", "chrome-storage.mjs"]) {
    assert.equal(read("apps/moonshroud/extension/src/" + f), read("apps/moonshroud/src/" + f), f);
  }
  // C12: GROK-69 F3 RESOLVED holds — the history records slices 28 and 30.
  const keys = read("tests/moonshroud-cache-keys.test.mjs");
  assert.match(keys, /CLAUDE-SHROUD-28 changed popup-vault\.js with the key left at 5/);
  assert.match(keys, /CLAUDE-SHROUD-30 changed popup-vault\.js again -> key 7\./);
  assert.match(read("research/moonshroud-cache-validation-qa.md"), /^\| F3 \| Low \|.*RESOLVED in CLAUDE-SHROUD-31/m);
});

test("F1-F6 are marked RESOLVED exactly while the code no longer behaves as probed", () => {
  const content = brief();
  const resolved = (n) => new RegExp("^\\| F" + n + " \\| (High|Medium|Low) \\|.*RESOLVED", "m").test(content);
  // F1 was open while the core mutated entries before persisting and the page's edit catch did not lock.
  const core = code("apps/moonshroud/src/vault.mjs");
  const mutatesFirst = /entries\.set\(id, next\);\s*await persist\(\);/.test(core);
  const pageSave = fn(code(page), "async function saveEdit()");
  const f1Open = mutatesFirst && !/vault\.lock\(\)/.test(pageSave.slice(pageSave.indexOf("} catch (error) {")));
  assert.equal(resolved(1), !f1Open);
  // F2 was open while startEdit reset the armed remove without re-rendering.
  const f2Open = !/renderEntries\(\)/.test(fn(code(page), "function startEdit(full)"));
  assert.equal(resolved(2), !f2Open);
  // F3 was open while no browser test pressed Cancel edit on either surface.
  const b = read(browserTests);
  const f3Open = !/#(vault|pv)-entry-edit-cancel/.test(b);
  assert.equal(resolved(3), !f3Open);
  // F4 was open while the page forget pin matched lazily past the function's end.
  const f4Open = read("apps/moonshroud/tests/vault-ui.test.mjs").includes('function forget\\(\\) \\{[\\s\\S]*?editSecretInput');
  assert.equal(resolved(4), !f4Open);
  // F5 was open while no browser test made an invalid popup edit.
  const f5Open = !/#pv-entry-edit-label"\)\.fill\(""\)/.test(b);
  assert.equal(resolved(5), !f5Open);
  // F6 was open while the board row claimed a page failed-flush DOM case.
  const f6Open = read("council/board.md").includes("plus a failed-flush case on both surfaces");
  assert.equal(resolved(6), !f6Open);
});
