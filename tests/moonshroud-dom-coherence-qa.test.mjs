import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// GROK-68: guards for research/moonshroud-dom-coherence-qa.md. Values come
// from the project brief and the Moonshroud source, independently of the brief file.
// The workflow is only read here, never written.
const root = fileURLToPath(new URL("../", import.meta.url));
const briefPath = "research/moonshroud-dom-coherence-qa.md";
const addresses = {
  cardano: "addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
  midnight: "mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
};
const affiliation = "Independent builder — not affiliated with the Midnight Foundation or IOG.";
const read = (path) => readFileSync(join(root, path), "utf8");
const brief = () => read(briefPath);
const exact = (address) => new RegExp("(?<![\\w-])" + address + "(?![\\w-])");
const code = (path) => read(path).split("\n").filter((l) => !/^\s*\/\//.test(l)).join("\n");
const adapter = "apps/moonshroud/src/chrome-storage.mjs";
const popup = "apps/moonshroud/extension/popup-vault.js";
const body = (src, start) => {
  const from = src.indexOf(start);
  const rest = src.slice(from + start.length);
  const next = rest.search(/\n(async )?function /);
  return src.slice(from, next < 0 ? undefined : from + start.length + next);
};

test("the Moonshroud DOM + coherence QA brief exists and has exactly one row in the research reading guide and the launch audit", () => {
  assert.ok(existsSync(join(root, briefPath)), briefPath + " is missing");
  const rows = [...read("research/README.md").matchAll(/^\| \[`moonshroud-dom-coherence-qa\.md`\]\(moonshroud-dom-coherence-qa\.md\) \(GROK-68\)/gm)];
  assert.equal(rows.length, 1);
  const audit = [...read("research/launch-audit.md").matchAll(/^\| `research\/moonshroud-dom-coherence-qa\.md` \(GROK-68\) \|/gm)];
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
  // Both slices merged before this sweep; the brief must say so, not call slice 24 in flight.
  assert.match(content, /both are \*\*merged on `main`\*\*/);
  assert.match(content, /PR #348 \(merge be57aed\)/);
  assert.match(content, /it has since \*\*merged\*\* \(PR #352, merge ffdebd3/);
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
  for (const s of ["CLAUDE-SHROUD-25", "CLAUDE-SHROUD-26", "CLAUDE-SHROUD-27", "CLAUDE-SHROUD-28", "CLAUDE-SHROUD-29"]) assert.ok(content.includes(s), s);
  // Two real popup instances were the packet's ask; the brief must report them as own observation.
  assert.match(content, /\*\*two popup instances over one profile\*\*/);
  const notVerified = content.match(/^## NOT verified\n([\s\S]*?)(?=^## |^---$)/m);
  assert.ok(notVerified, "needs a NOT verified section");
  for (const topic of [/wallet/i, /proof server/i, /testnet/i, /browser/i, /real mediation/i, /audit/i, /Slices 25–29/, /Workflow mutations on GitHub/]) {
    assert.match(notVerified[1], topic);
  }
});

test("slices 23-24 still hold the boundaries the brief marks PASS", () => {
  // C1, C5, C7: the browser tests serve the pages over local http and assert no-throw / same-origin.
  const browser = read("apps/moonshroud/tests/surfaces.browser.mjs");
  assert.match(browser, /chromium\.launch/);
  assert.match(browser, /popupUrl = `http:\/\/127\.0\.0\.1:/);
  assert.match(browser, /assert\.deepEqual\(errors, \[\], "page must not throw"\)/);
  assert.match(browser, /requests\.every\(\(r\) => r\.startsWith\(origin\)\)/);
  assert.match(browser, /the passphrase field must be cleared after a failed open/);
  assert.match(browser, /Extension storage is unavailable here/);
  // C6: the browser step exists in the workflow, after the app suite.
  const wf = read(".github/workflows/moonshroud.yml");
  const app = wf.indexOf("- name: Moonshroud app suite");
  const dom = wf.indexOf("- name: Moonshroud DOM browser tests\n        run: npm run test:browser");
  assert.ok(app > 0 && dom > app, "the browser step runs after the app suite");
  // C8, C9: the adapter follows onChanged and refresh() re-reads the area.
  const core = code(adapter);
  assert.match(core, /onChanged\.addListener\(/);
  const refresh = core.slice(core.indexOf("refresh: async"));
  assert.match(refresh, /await area\.get\(key\)/);
  // C10-C12: the popup locks on an external change, re-reads before guarded actions, flushes before adopting.
  const ui = code(popup);
  const external = ui.slice(ui.indexOf("onExternalChange:"), ui.indexOf("persistent = true;"));
  assert.match(external, /vault\.lock\(\)/);
  assert.match(external, /vault = null;/);
  for (const fn of ["async function create()", "async function open()", "async function restoreBackup()"]) {
    assert.match(body(ui, fn), /await storage\.refresh\?\.\(\)/, fn);
  }
  const create = body(ui, "async function create()");
  assert.ok(create.indexOf("await storage.flush?.()") < create.indexOf("vault = next;"));
  assert.match(create, /next\.lock\(\)/);
  assert.match(body(ui, "async function addEntry()"), /vault\.lock\(\);\n\s*setStatus\(`Could not add the entry: saving it failed/);
  // C13: the mediator's label read is guarded.
  assert.match(code("apps/moonshroud/src/mediate.mjs"), /let methodLabel = "\(unreadable\)";\n\s*try \{/);
  // C16: every bundled module byte-identical to its source.
  for (const f of ["review.mjs", "samples.mjs", "mediate.mjs", "vault.mjs", "backup.mjs", "chrome-storage.mjs"]) {
    assert.equal(read("apps/moonshroud/extension/src/" + f), read("apps/moonshroud/src/" + f), f);
  }
});

test("F1-F6 are marked RESOLVED exactly while the code no longer behaves as probed", () => {
  const content = brief();
  const resolved = (n) => new RegExp("^\\| F" + n + " \\| (High|Medium|Low) \\|.*RESOLVED", "m").test(content);
  const popupTests = read("apps/moonshroud/tests/vault-popup.test.mjs");
  const browser = read("apps/moonshroud/tests/surfaces.browser.mjs");
  // F1 was open while no browser test fired a working onChanged listener at the popup.
  const f1Open = !/__fireChange|onChanged: \{ addListener: \((fn|l|listener)\) =>/.test(browser);
  assert.equal(resolved(1), !f1Open);
  // F2 was open while the Add-flush wiring guard sliced addEntry up to exportBackup across changePassphrase.
  const ui = read(popup);
  const f2Open = /ui\.indexOf\("async function addEntry\(\)"\), ui\.indexOf\("async function exportBackup\(\)"\)/.test(popupTests)
    && ui.indexOf("async function changePassphrase()") > ui.indexOf("async function addEntry()")
    && ui.indexOf("async function changePassphrase()") < ui.indexOf("async function exportBackup()");
  assert.equal(resolved(2), !f2Open);
  // F3 was open while the adapter recognised its own echoes only by equality with the cache.
  const f3Open = /if \(next === cache\) return;/.test(code(adapter)) && !/pending/i.test(code(adapter));
  assert.equal(resolved(3), !f3Open);
  // F4 was open while the external-change status always claimed a locked copy.
  const f4Open = (ui.match(/this window's copy was locked and dropped/g) ?? []).length === 1
    && !/if \(!vault\)|vault \?/.test(ui.slice(ui.indexOf("onExternalChange:"), ui.indexOf("persistent = true;")));
  assert.equal(resolved(4), !f4Open);
  // F5 was open while the CI shape guard did not compare step positions.
  const f5Open = !/indexOf\([^)]*app suite[^)]*\)\s*<|order/i.test(read("tests/moonshroud-ci.test.mjs"));
  assert.equal(resolved(5), !f5Open);
  // F6 was open while no popup DOM test read #pv-passphrase after a failed open.
  const f6Open = !/#pv-passphrase"\)\.inputValue\(\)/.test(browser);
  assert.equal(resolved(6), !f6Open);
});
