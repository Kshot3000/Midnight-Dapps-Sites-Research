import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// CLAUDE-SHROUD-7 guards, updated for CLAUDE-SHROUD-11: the
// Moonshroud vault surface exists on the review page and wires the
// real slice-6 core — in-memory by default, with slice 11's opt-in
// persistent adapter (sealed blob only) behind an explicit checkbox —
// renders metadata only until an explicit reveal, and the README
// states the slices and their honesty boundary exactly. The
// extension popup stays in-memory only (slice 8, unchanged).
const root = fileURLToPath(new URL("../", import.meta.url));
const app = "apps/moonshroud/";
const read = (path) => readFileSync(join(root, path), "utf8");

test("the Moonshroud vault surface files exist", () => {
  for (const f of ["vault-ui.js", "tests/vault-ui.test.mjs"]) {
    assert.ok(existsSync(join(root, app + f)), app + f + " is missing");
  }
});

test("the vault surface wires the core: memory by default, persistent only on explicit opt-in, no network", () => {
  const ui = read(app + "vault-ui.js");
  assert.match(ui, /createMemoryStorage/);
  assert.match(ui, /createWebStorage/);
  assert.match(ui, /persistCheckbox\.checked \? \(getWebStorage\(\) \?\? memoryStorage\) : memoryStorage/);
  assert.match(ui, /listEntries\(\)/);
  assert.match(ui, /getEntry\(entry\.id\)/);
  assert.doesNotMatch(ui, /sessionStorage|indexedDB/);
  assert.doesNotMatch(ui, /\bfetch\s*\(/);
  assert.doesNotMatch(ui, /innerHTML/);
  const html = read(app + "index.html");
  assert.match(html, /vault-ui.js\?v=39/);
  assert.match(html, /Local vault \(simulated surface\)/);
  assert.match(html, /id="vault-persist"/);
  assert.match(html, /id="vault-forget"/);
  // Slice 13 (CLAUDE-SHROUD-13): sealed-blob backup + restore surface.
  assert.match(html, /id="vault-backup-export"/);
  assert.match(html, /id="vault-backup-restore"/);
  assert.match(html, /id="vault-backup-text"/);
  assert.match(ui, /from ".\/src\/backup\.mjs\?v=6"/);
  assert.match(ui, /exportSealedBackup/);
  assert.match(ui, /importSealedBackup/);
  assert.match(html, /Never type a real credential into this simulator/);
  // The extension popup is NOT part of slice 11: still in-memory only.
  const popup = read(app + "extension/popup-vault.js");
  assert.match(popup, /createMemoryStorage/);
  assert.doesNotMatch(popup, /localStorage|createWebStorage/);
});

test("the README states the vault surface slice and its honesty boundary", () => {
  const content = read(app + "README.md");
  assert.match(content, /vault surface \(slice 7\)/);
  assert.match(content, /in-memory storage adapter only/);
  assert.match(content, /metadata only/);
  assert.match(content, /not an audited password manager/);
  // Slice 11 (CLAUDE-SHROUD-11): the persistent backend + its limits.
  assert.match(content, /persistent vault backend \(slice 11\)/);
  assert.match(content, /moonshroud\.vault\.v1/);
  assert.match(content, /anyone who can read this browser profile can copy the blob/);
  assert.match(content, /popup does \*\*not\*\* persist in\s+this slice/);
});
