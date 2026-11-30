import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

import { createMemoryStorage, createVault, openVault } from "../src/vault.mjs";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

// The popup surface flow, exercised through the real core in exactly
// the order popup-vault.js drives it: create -> add -> list (metadata
// only) -> explicit reveal -> lock (everything throws / clears) ->
// wrong passphrase opens nothing -> right passphrase reopens. The
// popup holds the blob in popup memory only, so the storage adapter
// here is a fresh in-memory one, as in the surface.
test("the popup vault surface flow works end to end through the real core", async () => {
  const storage = createMemoryStorage();
  const vault = await createVault({ passphrase: "invented popup passphrase", storage, iterations: 1_000 });
  const added = await vault.addEntry({
    kind: "sign-in",
    label: "Invented popup entry",
    secret: "invented popup secret",
    origin: "https://example.invalid",
  });
  const [listed] = vault.listEntries();
  assert.deepEqual(Object.keys(listed).sort(), ["id", "kind", "label", "origin"]);
  assert.equal(vault.getEntry(added.id).secret, "invented popup secret");
  vault.lock();
  assert.equal(vault.isUnlocked(), false);
  assert.throws(() => vault.listEntries(), /locked/);
  await assert.rejects(
    () => openVault({ passphrase: "wrong invented passphrase", storage }),
    /wrong passphrase/,
  );
  const reopened = await openVault({ passphrase: "invented popup passphrase", storage });
  assert.equal(reopened.listEntries().length, 1);
});

test("the popup loads the vault surface as a local module with a cache-bust key", async () => {
  const html = await read("../extension/popup.html");
  assert.match(html, /src="\.\/popup-vault\.js\?v=1"/);
  assert.match(html, /src="\.\/popup\.js\?v=2"/);
  assert.match(html, /id="pv-passphrase"/);
  assert.match(html, /id="pv-create"/);
  assert.match(html, /id="pv-open"/);
  assert.match(html, /id="pv-lock"/);
  assert.match(html, /id="pv-entries"/);
  assert.match(html, /id="pv-add"/);
});

test("the popup states the vault surface honesty boundary in plain text", async () => {
  const html = await read("../extension/popup.html");
  assert.match(html, /Local vault \(simulated surface\)/);
  assert.match(html, /in this popup's memory only/);
  assert.match(html, /closing the popup destroys it/);
  assert.match(html, /Never type a real credential into this simulator/);
  assert.match(html, /invented sample entries only/);
  assert.match(html, /not an audited password manager/);
  assert.match(html, /metadata only/);
  assert.match(html, /local security claim, not on-chain privacy/);
});

test("the popup vault surface wires the real core over the in-memory adapter only, textContent only", async () => {
  const ui = await read("../extension/popup-vault.js");
  assert.match(ui, /from "\.\.\/src\/vault\.mjs"/);
  assert.match(ui, /createMemoryStorage/);
  assert.match(ui, /createVault/);
  assert.match(ui, /openVault/);
  assert.match(ui, /listEntries\(\)/);
  assert.match(ui, /getEntry\(entry\.id\)/);
  assert.match(ui, /\.lock\(\)/);
  assert.match(ui, /textContent/);
  assert.doesNotMatch(ui, /innerHTML/);
  assert.doesNotMatch(ui, /\bfetch\s*\(/);
  assert.doesNotMatch(ui, /chrome\.storage|localStorage|sessionStorage|indexedDB/);
  assert.doesNotMatch(ui, /XMLHttpRequest|WebSocket/);
  assert.doesNotMatch(ui, /window\.midnight/);
});
