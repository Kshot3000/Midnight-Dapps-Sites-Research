import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// GROK-64: guards for research/moonshroud-popup-backup-qa.md. Values come
// from the project brief and the Moonshroud source, independently of the brief file.
const root = fileURLToPath(new URL("../", import.meta.url));
const briefPath = "research/moonshroud-popup-backup-qa.md";
const addresses = {
  cardano: "addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
  midnight: "mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
};
const affiliation = "Independent builder — not affiliated with the Midnight Foundation or IOG.";
const read = (path) => readFileSync(join(root, path), "utf8");
const brief = () => read(briefPath);
const exact = (address) => new RegExp("(?<![\\w-])" + address + "(?![\\w-])");
const code = (path) => read(path).split("\n").filter((l) => !/^\s*\/\//.test(l)).join("\n");
const popup = "apps/moonshroud/extension/popup-vault.js";

test("the Moonshroud popup backup QA brief exists and has exactly one row in the research reading guide and the launch audit", () => {
  assert.ok(existsSync(join(root, briefPath)), briefPath + " is missing");
  const rows = [...read("research/README.md").matchAll(/^\| \[`moonshroud-popup-backup-qa\.md`\]\(moonshroud-popup-backup-qa\.md\) \(GROK-64\)/gm)];
  assert.equal(rows.length, 1);
  const audit = [...read("research/launch-audit.md").matchAll(/^\| `research\/moonshroud-popup-backup-qa\.md` \(GROK-64\) \|/gm)];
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
  // Slice 17 superseded the slice-15 manifest / memory claims; the brief must say so, not fail them silently.
  assert.match(content, /superseded by CLAUDE-SHROUD-17/);
  assert.match(content, /Slices 16–21/);
  const notVerified = content.match(/^## NOT verified\n([\s\S]*?)(?=^## |^---$)/m);
  assert.ok(notVerified, "needs a NOT verified section");
  for (const topic of [/wallet/i, /proof server/i, /testnet/i, /browser/i, /real mediation/i, /audit/i, /Slices 16–21/]) assert.match(notVerified[1], topic);
});

test("the popup backup surface still holds the boundaries the brief marks PASS", () => {
  const ui = code(popup);
  // C1: the box is filled from the sealed-blob export only.
  assert.match(ui, /backupText\.value = await exportSealedBackup\(storage\);/);
  // C3 / C4: restore goes through the refusing importer and never touches the vault object.
  const restore = ui.slice(ui.indexOf("async function restoreBackup"), ui.indexOf("async function forget"));
  assert.match(restore, /await importSealedBackup\(storage, backupText\.value\);/);
  assert.doesNotMatch(restore, /openVault|vault\s*=/);
  // C6 / C7: backup.mjs is synced and drift-guarded.
  assert.match(read("apps/moonshroud/scripts/sync-extension-src.mjs"), /"backup\.mjs"/);
  assert.equal(read("apps/moonshroud/extension/src/backup.mjs"), read("apps/moonshroud/src/backup.mjs"));
  // C8 / C9: no network, no download or clipboard path; manifest has no host access.
  assert.doesNotMatch(ui, /\bfetch\s*\(|XMLHttpRequest|WebSocket|clipboard|createObjectURL/);
  const manifest = JSON.parse(read("apps/moonshroud/extension/manifest.json"));
  assert.equal(manifest.host_permissions, undefined);
  assert.equal(manifest.content_scripts, undefined);
});

test("F1-F3 are marked RESOLVED exactly while the code no longer behaves as probed", () => {
  const content = brief();
  const ui = code(popup);
  const restore = ui.slice(ui.indexOf("async function restoreBackup"), ui.indexOf("async function forget"));
  const resolved = (n) => new RegExp("^\\| F" + n + " \\| (High|Medium|Low) \\|.*RESOLVED", "m").test(content);
  // F1 was open while a failed flush after import left the blob in the cache without rollback or a matching status.
  // CLAUDE-SHROUD-28 (GROK-67 F1): the popup's explicit storage.clear()
  // was itself the defect once slice 24 let another window's vault be
  // the persisted value — F1 now rests on the ADAPTER's rollback
  // (cache = persisted in src/chrome-storage.mjs) plus the surface's
  // "did not land" status, and the restore catch must NOT clear.
  const adapter = read("apps/moonshroud/src/chrome-storage.mjs");
  const restoreCatch = restore.slice(restore.indexOf("await storage.flush"));
  // CLAUDE-SHROUD-35 (GROK-70 F7): key the F1 check on the FLUSH
  // body, not the whole adapter file — the adapter has
  // `cache = persisted` twice (flush and refresh), so deleting
  // the flush rollback that restore relies on used to leave this
  // check green.
  const flushBody = adapter.slice(adapter.indexOf("flush: async"), adapter.indexOf("refresh: async"));
  const f1Open = !/cache = persisted/.test(flushBody)
    || !/did not land/.test(restoreCatch)
    || /storage\.clear\(\)/.test(restoreCatch);
  assert.equal(resolved(1), !f1Open);
  // F2 was open while the popup backup tests never ran through the chrome-storage cache.
  const appTest = read("apps/moonshroud/tests/vault-popup.test.mjs");
  const backupSection = appTest.slice(appTest.indexOf("Slice 15 (CLAUDE-SHROUD-15)"), appTest.indexOf("Slice 17 (CLAUDE-SHROUD-17)"));
  const f2Open = !/createChromeStorageCache/.test(backupSection);
  assert.equal(resolved(2), !f2Open);
  // F3 was open while the README slice-15 section said the manifest is "still no permissions" with no slice-17 marker.
  const readme = read("apps/moonshroud/README.md");
  const s15 = readme.slice(readme.indexOf("## Sealed-blob backup in the extension popup (slice 15)"), readme.indexOf("## Mediation and review fixes (slice 16)"));
  const f3Open = /still no permissions/.test(s15) && !/slice 17/.test(s15);
  assert.equal(resolved(3), !f3Open);
});
