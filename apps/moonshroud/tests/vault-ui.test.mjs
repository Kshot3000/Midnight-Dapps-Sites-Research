import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

import { createMemoryStorage, createVault, openVault } from "../src/vault.mjs";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

// The surface flow, exercised through the real core in exactly the
// order vault-ui.js drives it: create -> add -> list (metadata only)
// -> explicit reveal -> lock (everything throws / clears) -> wrong
// passphrase opens nothing -> right passphrase reopens.
test("the vault surface flow works end to end through the real core", async () => {
  const storage = createMemoryStorage();
  const vault = await createVault({ passphrase: "invented surface passphrase", storage, iterations: 1_000 });
  const added = await vault.addEntry({
    kind: "sign-in",
    label: "Invented surface entry",
    secret: "invented surface secret",
    origin: "https://example.invalid",
  });
  const [listed] = vault.listEntries();
  assert.deepEqual(Object.keys(listed).sort(), ["id", "kind", "label", "origin"]);
  assert.equal(vault.getEntry(added.id).secret, "invented surface secret");
  vault.lock();
  assert.equal(vault.isUnlocked(), false);
  assert.throws(() => vault.listEntries(), /locked/);
  await assert.rejects(
    () => openVault({ passphrase: "wrong invented passphrase", storage }),
    /wrong passphrase/,
  );
  const reopened = await openVault({ passphrase: "invented surface passphrase", storage });
  assert.equal(reopened.listEntries().length, 1);
});

test("the page loads the vault surface as a local module with cache-bust keys", async () => {
  const html = await read("../index.html");
  assert.match(html, /src="\.\/vault-ui\.js\?v=3"/);
  assert.match(html, /href="\.\/shroud\.css\?v=2"/);
  assert.match(html, /id="vault"/);
  assert.match(html, /id="vault-passphrase"/);
  assert.match(html, /id="vault-create"/);
  assert.match(html, /id="vault-open"/);
  assert.match(html, /id="vault-lock"/);
  assert.match(html, /id="vault-persist"/);
  assert.match(html, /id="vault-forget"/);
  assert.match(html, /id="vault-backup-export"/);
  assert.match(html, /id="vault-backup-restore"/);
  assert.match(html, /id="vault-backup-text"/);
  assert.match(html, /id="vault-entries"/);
  assert.match(html, /id="vault-add"/);
});

test("the page states the vault surface honesty boundary in plain text", async () => {
  const html = await read("../index.html");
  assert.match(html, /Local vault \(simulated surface\)/);
  assert.match(html, /in this tab's memory only/);
  assert.match(html, /only the sealed ciphertext is kept in this browser's local storage/);
  assert.match(html, /the passphrase is never stored/);
  assert.match(html, /anyone who can read this browser profile can copy the blob/);
  assert.match(html, /Never type a real credential into this simulator/);
  assert.match(html, /invented sample entries only/);
  assert.match(html, /not an audited password manager/);
  assert.match(html, /metadata only/);
});

test("the vault surface wires the real core, memory by default and persistent only on opt-in, textContent only", async () => {
  const ui = await read("../vault-ui.js");
  assert.match(ui, /from "\.\/src\/vault\.mjs"/);
  assert.match(ui, /from "\.\/src\/storage\.mjs"/);
  assert.match(ui, /from "\.\/src\/backup\.mjs"/);
  assert.match(ui, /exportSealedBackup\(pickStorage\(\)\)/);
  assert.match(ui, /importSealedBackup\(pickStorage\(\), backupText\.value\)/);
  assert.match(ui, /createMemoryStorage/);
  assert.match(ui, /createWebStorage\(\{ backend: window\.localStorage \}\)/);
  assert.match(ui, /persistCheckbox\.checked \? webStorage : memoryStorage/);
  assert.match(ui, /webStorage\.clear\(\)/);
  assert.match(ui, /createVault/);
  assert.match(ui, /openVault/);
  assert.match(ui, /listEntries\(\)/);
  assert.match(ui, /getEntry\(entry\.id\)/);
  assert.match(ui, /\.lock\(\)/);
  assert.match(ui, /textContent/);
  assert.doesNotMatch(ui, /innerHTML/);
  assert.doesNotMatch(ui, /\bfetch\s*\(/);
  assert.doesNotMatch(ui, /sessionStorage|indexedDB/);
  assert.doesNotMatch(ui, /XMLHttpRequest|WebSocket/);
});
