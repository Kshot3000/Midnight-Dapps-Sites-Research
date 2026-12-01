import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// GROK-73: guards for research/moonshroud-filter-confirm-qa.md. Values come
// from the project brief and the Moonshroud source, independently of the brief file.
const root = fileURLToPath(new URL("../", import.meta.url));
const briefPath = "research/moonshroud-filter-confirm-qa.md";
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

test("the Moonshroud filter + confirmation QA brief exists and has exactly one row in the research reading guide and the launch audit", () => {
  assert.ok(existsSync(join(root, briefPath)), briefPath + " is missing");
  const rows = [...read("research/README.md").matchAll(/^\| \[`moonshroud-filter-confirm-qa\.md`\]\(moonshroud-filter-confirm-qa\.md\) \(GROK-73\)/gm)];
  assert.equal(rows.length, 1);
  const audit = [...read("research/launch-audit.md").matchAll(/^\| `research\/moonshroud-filter-confirm-qa\.md` \(GROK-73\) \|/gm)];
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
  assert.match(content, /CLAUDE-SHROUD-32 is \*\*merged on `main`\*\* \(PR #378, merge 9be1453\)/);
  assert.match(content, /CLAUDE-SHROUD-33 is \*\*merged on `main`\*\* \(PR #381, merge 7766ebd\)/);
  // The popup storage is a fake area; the probe must say so.
  assert.match(content, /\*\*Popup probe \(fake `chrome\.storage\.local`/);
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
  for (const s of ["CLAUDE-SHROUD-34", "CLAUDE-SHROUD-35", "CLAUDE-SHROUD-36", "PR #383", "PR #387"]) assert.ok(content.includes(s), s);
  const notVerified = content.match(/^## NOT verified\n([\s\S]*?)(?=^## |^---$)/m);
  assert.ok(notVerified, "needs a NOT verified section");
  for (const topic of [/wallet/i, /proof server/i, /testnet/i, /browser/i, /real mediation/i, /audit/i, /Slices 34–38/, /unpacked/]) {
    assert.match(notVerified[1], topic);
  }
});

test("slices 32 and 33 still hold the boundaries the brief marks PASS", () => {
  for (const f of [page, popup]) {
    const src = code(f);
    // C1: the matcher reads listEntries() metadata only and never calls getEntry().
    const matcher = fn(src, "function entryMatchesFilter(entry)");
    for (const field of ["entry.label", "entry.kind", "entry.origin"]) assert.ok(matcher.includes(field), f + " C1 " + field);
    assert.doesNotMatch(matcher, /getEntry|secret|\bvault\b/, f + " C1");
    // C2: the count line is hidden unless a filter is typed and states the never-secrets rule.
    const render = fn(src, "function renderEntries()");
    assert.match(render, /const visible = entries\.filter\(entryMatchesFilter\);\s*filterCount\.hidden = filterInput\.value\.trim\(\) === "";/, f + " C2");
    assert.ok(render.includes("never secrets."), f + " C2");
    // C7 / C10: each compare exists as a guard statement and precedes its core call.
    const create = fn(src, "async function create()");
    const compare = create.search(/if \(passphraseConfirmInput\.value !== passphraseInput\.value\) \{/);
    assert.ok(compare >= 0 && compare < create.indexOf("createVault("), f + " C7 create");
    const change = fn(src, "async function changePassphrase()");
    const cmp = change.search(/if \(newPassphraseConfirmInput\.value !== newPassphraseInput\.value\) \{/);
    assert.ok(cmp >= 0 && cmp < change.indexOf("await vault.changePassphrase("), f + " C7 change");
    // C8: Open only clears the confirmation; it never compares against it.
    const open = fn(src, "async function open()");
    assert.deepEqual([...open.matchAll(/ConfirmInput\.value[^\n]*/g)].map((m) => m[0]), ['ConfirmInput.value = "";'], f + " C8");
  }
  // C11: the cache-key history records both slices; bundled modules are byte-identical.
  const keys = read("tests/moonshroud-cache-keys.test.mjs");
  assert.match(keys, /CLAUDE-SHROUD-32 changed vault-ui\.js and popup-vault\.js again\n\/\/ \(entry filter surfaces\) -> keys 10 and 9\./);
  assert.match(keys, /CLAUDE-SHROUD-33 changed vault-ui\.js and popup-vault\.js again\n\/\/ \(passphrase confirmation\) -> keys 11 and 10\./);
  for (const f of ["review.mjs", "samples.mjs", "mediate.mjs", "vault.mjs", "backup.mjs", "chrome-storage.mjs"]) {
    assert.equal(read("apps/moonshroud/extension/src/" + f), read("apps/moonshroud/src/" + f), f);
  }
  assert.ok(read(browserTests).includes("page vault: a mismatched confirmation creates nothing and changes nothing (CLAUDE-SHROUD-33)"));
  assert.ok(read(browserTests).includes("popup: a mismatched confirmation creates nothing and changes nothing (CLAUDE-SHROUD-33)"));
});

test("F1-F5 are marked RESOLVED exactly while the tests no longer behave as probed", () => {
  const content = brief();
  const resolved = (n) => new RegExp("^\\| F" + n + " \\| (High|Medium|Low) \\|.*RESOLVED", "m").test(content);
  const uiTest = read("apps/moonshroud/tests/vault-ui.test.mjs");
  const popupTest = read("apps/moonshroud/tests/vault-popup.test.mjs");
  const b = read(browserTests);
  // F1 was open while the confirmation-clear pins matched lazily past the function's end.
  const f1Open = uiTest.includes('function forget\\(\\) \\{[\\s\\S]*?passphraseConfirmInput') ||
    popupTest.includes('onExternalChange: \\(next\\) => \\{[\\s\\S]*?passphraseConfirmInput');
  assert.equal(resolved(1), !f1Open);
  // F2 was open while the compare guards were raw-text indexOf checks.
  const f2Open = uiTest.includes('cBody.indexOf("passphraseConfirmInput.value !== passphraseInput.value") >= 0');
  assert.equal(resolved(2), !f2Open);
  // F3 was open while the page kind case "note" also matched the label "Beta notes".
  const f3Open = b.includes('add("Beta notes", "note"') && b.includes('#vault-entry-filter").fill("note")');
  assert.equal(resolved(3), !f3Open);
  // F4 was open while the popup filter test never waited for its count line to hide.
  const f4Open = !b.includes('#pv-filter-count").waitFor({ state: "hidden" })');
  assert.equal(resolved(4), !f4Open);
  // F5 was open while the page forget filter pin matched lazily into lock().
  const f5Open = uiTest.includes('function forget\\(\\) \\{[\\s\\S]*?filterInput');
  assert.equal(resolved(5), !f5Open);
});
