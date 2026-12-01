import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// GROK-71: guards for research/moonshroud-passphrase-grok68-fixes-qa.md. Values come
// from the project brief and the Moonshroud source, independently of the brief file.
const root = fileURLToPath(new URL("../", import.meta.url));
const briefPath = "research/moonshroud-passphrase-grok68-fixes-qa.md";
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
const adapter = "apps/moonshroud/src/chrome-storage.mjs";
const browserTests = "apps/moonshroud/tests/surfaces.browser.mjs";

test("the Moonshroud passphrase + GROK-68-fixes QA brief exists and has exactly one row in the research reading guide and the launch audit", () => {
  assert.ok(existsSync(join(root, briefPath)), briefPath + " is missing");
  const rows = [...read("research/README.md").matchAll(/^\| \[`moonshroud-passphrase-grok68-fixes-qa\.md`\]\(moonshroud-passphrase-grok68-fixes-qa\.md\) \(GROK-71\)/gm)];
  assert.equal(rows.length, 1);
  const audit = [...read("research/launch-audit.md").matchAll(/^\| `research\/moonshroud-passphrase-grok68-fixes-qa\.md` \(GROK-71\) \|/gm)];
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
  assert.match(content, /PR #367 \(merge a85bbdb\)/);
  assert.match(content, /it has since \*\*merged\*\* \(PR #370, merge 9e39e3f/);
  // The storage failures behind F1 / F2 / C5 are simulated; the probes must say so.
  assert.match(content, /\*\*N_ghost \(same harness, simulated\):\*\*/);
  assert.match(content, /\*\*F — failed re-seal \(simulated\):\*\*/);
  assert.match(content, /\*\*Page probe \([^)]*simulated `QuotaExceededError`/);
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
  for (const s of ["CLAUDE-SHROUD-31", "CLAUDE-SHROUD-32", "CLAUDE-SHROUD-33", "PR #381"]) assert.ok(content.includes(s), s);
  const notVerified = content.match(/^## NOT verified\n([\s\S]*?)(?=^## |^---$)/m);
  assert.ok(notVerified, "needs a NOT verified section");
  for (const topic of [/wallet/i, /proof server/i, /testnet/i, /browser/i, /real mediation/i, /audit/i, /Slices 31–33/, /Workflow mutations on GitHub/]) {
    assert.match(notVerified[1], topic);
  }
});

test("slices 29-30 still hold the boundaries the brief marks PASS", () => {
  // C1: the page change row and button hide with the panel while locked.
  const ui = code(page);
  assert.match(fn(ui, "function renderEntries()"), /changeRow\.hidden = true;\s*changePassphraseButton\.hidden = true;/);
  // C2: the popup change controls live inside the unlocked-only panel.
  const html = read("apps/moonshroud/extension/popup.html");
  const panelStart = html.indexOf('<div id="pv-panel" hidden>');
  assert.ok(panelStart >= 0 && html.indexOf('id="pv-change-passphrase"') > panelStart);
  // C5: a failed re-seal flush locks the popup and names the old passphrase.
  const pv = code(popup);
  const change = fn(pv, "async function changePassphrase()");
  const flushCatch = change.slice(change.indexOf("await storage.flush?.()"));
  assert.match(flushCatch, /vault\.lock\(\);/);
  assert.match(flushCatch, /the stored vault still opens with the old passphrase/);
  // C6: both surfaces state the no-recovery line next to the field.
  assert.match(read("apps/moonshroud/index.html"), /there is no recovery if you forget the new one/);
  assert.match(html.replace(/\s+/g, " "), /there is no recovery if you forget the new one/);
  // C9: own echoes are matched against a multiset of unechoed writes.
  assert.match(code(adapter), /const own = pendingEchoes\.indexOf\(next\);/);
  // C10: the nothing-open branch never claims a lock.
  assert.match(pv, /if \(!vault\) \{[\s\S]*?Nothing was open in this window, so nothing was locked/);
  // C11, C12, C14: the slice-30 DOM tests.
  const b = read(browserTests);
  for (const title of [
    "popup: a change fired from another window locks and drops the open vault (CLAUDE-SHROUD-30)",
    "popup: a failed open clears the passphrase field (CLAUDE-SHROUD-30)",
    "popup: an add whose storage write fails locks the vault and the entry never lands (CLAUDE-SHROUD-30)",
  ]) assert.ok(b.includes(title), title);
  // C12: the Add-flush guard ends at the next top-level function.
  assert.ok(read("apps/moonshroud/tests/vault-popup.test.mjs").includes('ui.indexOf("\\nasync function ", addStart + 1)'));
  // C13: the root CI guard pins the step order by index.
  assert.match(read("tests/moonshroud-ci.test.mjs"), /workflow step out of order/);
  // C15: every bundled module byte-identical to its source.
  for (const f of ["review.mjs", "samples.mjs", "mediate.mjs", "vault.mjs", "backup.mjs", "chrome-storage.mjs"]) {
    assert.equal(read("apps/moonshroud/extension/src/" + f), read("apps/moonshroud/src/" + f), f);
  }
});

test("F1-F5 are marked RESOLVED exactly while the code no longer behaves as probed", () => {
  const content = brief();
  const resolved = (n) => new RegExp("^\\| F" + n + " \\| (High|Medium|Low) \\|.*RESOLVED", "m").test(content);
  // F1 was open while the core swapped its key before persisting and the page's change catch did not lock.
  const core = fn(code("apps/moonshroud/src/vault.mjs"), "    async changePassphrase(nextPassphrase)".trim());
  const coreBody = core.slice(0, core.indexOf("await persist();") + 16);
  const swapsFirst = /\n\s*key = await deriveKey\(nextPassphrase/.test(coreBody) && !/catch/.test(coreBody);
  const pageChange = fn(code(page), "async function changePassphrase()");
  const pageCatch = pageChange.slice(pageChange.indexOf("} catch (error) {"), pageChange.indexOf("} finally {"));
  const f1Open = swapsFirst && !/vault\.lock\(\)/.test(pageCatch);
  assert.equal(resolved(1), !f1Open);
  // F2 was open while every write queued an expected echo unconditionally.
  const f2Open = /write: \(next\) => \{\s*cache = next;\s*pendingEchoes\.push\(next\);/.test(code(adapter));
  assert.equal(resolved(2), !f2Open);
  // F3 was open while the popup's Forget cleared without reading what was stored.
  const f3Open = !/storage\.read\(\)/.test(fn(code(popup), "async function forget()"));
  assert.equal(resolved(3), !f3Open);
  // F4 was open while no browser test drove a failed popup change.
  const f4Open = !/re-sealed vault failed|still opens with the old passphrase/.test(read(browserTests));
  assert.equal(resolved(4), !f4Open);
  // F5 was open while no popup wiring pin tied the new-passphrase clear to lock() or forget().
  const popupTests = read("apps/moonshroud/tests/vault-popup.test.mjs").split("\n");
  const f5Open = !popupTests.some((l) => /function (lock|forget)/.test(l) && /newPassphraseInput/.test(l));
  assert.equal(resolved(5), !f5Open);
});
