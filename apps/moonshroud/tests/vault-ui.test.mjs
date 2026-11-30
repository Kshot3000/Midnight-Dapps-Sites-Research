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
  assert.match(html, /src="\.\/vault-ui\.js\?v=8"/);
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
  assert.match(html, /id="vault-new-passphrase"/);
  assert.match(html, /id="vault-change-passphrase"/);
  assert.match(html, /id="vault-change-row"/);
});

test("slice 29: the page surface wires changePassphrase, unlocked-only, field cleared on every attempt", async () => {
  const ui = await read("../vault-ui.js");
  assert.match(ui, /document\.querySelector\("#vault-new-passphrase"\)/);
  assert.match(ui, /document\.querySelector\("#vault-change-passphrase"\)/);
  assert.match(ui, /await vault\.changePassphrase\(newPassphraseInput\.value\);/);
  assert.match(ui, /changePassphraseButton\.addEventListener\("click", changePassphrase\);/);
  // The row and button follow the Lock button's visibility: hidden
  // while locked, shown while unlocked.
  assert.match(ui, /changeRow\.hidden = true;\s*changePassphraseButton\.hidden = true;/);
  assert.match(ui, /changeRow\.hidden = false;\s*changePassphraseButton\.hidden = false;/);
  // The new-passphrase field is cleared in the change attempt's
  // finally block, and on lock.
  assert.match(ui, /async function changePassphrase\(\) \{\s*if \(!vault \|\| !vault\.isUnlocked\(\)\) return;[\s\S]*?\} finally \{\s*newPassphraseInput\.value = "";/);
  assert.match(ui, /function lock\(\) \{\s*if \(vault\) vault\.lock\(\);\s*passphraseInput\.value = "";\s*newPassphraseInput\.value = "";/);
  // The page states the no-recovery honesty line next to the field.
  const html = await read("../index.html");
  assert.match(html, /there is no recovery if you forget the new one/);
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
  assert.match(ui, /function backupStorage\(\) \{\n  return persistCheckbox\.checked/);
  assert.doesNotMatch(ui.slice(ui.indexOf("async function exportBackup"), ui.indexOf("createButton.addEventListener")), /pickStorage\(\)/);
  assert.match(ui, /exportSealedBackup\(backupStorage\(\)\)/);
  assert.match(ui, /importSealedBackup\(target, backupText\.value\)/);
  assert.match(ui, /createMemoryStorage/);
  assert.match(ui, /createWebStorage\(\{ backend: window\.localStorage \}\)/);
  assert.match(ui, /function getWebStorage\(\)/);
  assert.match(ui, /persistCheckbox\.checked \? \(getWebStorage\(\) \?\? memoryStorage\) : memoryStorage/);
  assert.match(ui, /webStorage\.clear\(\);/);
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

test("slice 14: the surface clears secrets on failure and locks the old vault (GROK-60 F2-F5)", async () => {
  const ui = await read("../vault-ui.js");
  const popup = await read("../extension/popup-vault.js");
  for (const src of [ui, popup]) {
    // F2: passphrase cleared in finally blocks (create + open = 2)
    assert.equal((src.match(/} finally \{\s*passphraseInput\.value = "";/g) || []).length, 2);
    // F4: previous vault locked before the new one takes its place
    assert.match(src, /if \(vault\) vault\.lock\(\);\s*vault = next;/);
    // F3: failed add clears the revealed secret and the typed secret
    assert.match(src, /catch \(error\) \{\s*clearRevealed\(\);\s*secretInput\.value = "";/);
  }
  // F5: no module-load read of window.localStorage; lazy + guarded
  assert.doesNotMatch(ui, /^const webStorage = createWebStorage/m);
  assert.match(ui, /webStorageDenied = true/);
  assert.match(ui, /persistCheckbox\.disabled = true/);
  // F1: the stale in-memory-only honesty line is gone from the page
  const html = await read("../index.html");
  assert.doesNotMatch(html, /in-memory adapter only: no real storage backend/);
  assert.match(html, /in-memory adapter by default/);
});

test("slice 20: create/open bind storage only on success, storage probed at load (GROK-63 F1/F3)", async () => {
  const ui = await read("../vault-ui.js");
  const codeOnly = ui.split("\n").filter((l) => !/^\s*\/\//.test(l)).join("\n");
  // F1: no pickStorage() remains; create/open compute a candidate and
  // assign activeStorage only after the vault call succeeds.
  assert.doesNotMatch(codeOnly, /pickStorage/);
  assert.match(codeOnly, /const target = backupStorage\(\);\s*const next = await createVault\(\{ passphrase: passphraseInput\.value, storage: target \}\);/);
  assert.match(codeOnly, /const target = backupStorage\(\);\s*const next = await openVault\(\{ passphrase: passphraseInput\.value, storage: target \}\);/);
  assert.equal((codeOnly.match(/vault = next;\s*activeStorage = target;/g) || []).length, 2);
  // F3: storage is probed once at load; the denial note is shared and
  // re-attached by setStatus; Forget branches on a missing backend.
  assert.match(codeOnly, /getWebStorage\(\);\s*createButton\.addEventListener/);
  assert.match(ui, /const DENIAL_NOTE =/);
  assert.match(codeOnly, /Nothing is stored on this device to forget/);
  // GROK-66 F2 (fixed in CLAUDE-SHROUD-26): Forget reads the stored
  // blob before clearing and does not claim a removal when storage
  // was empty.
  assert.match(codeOnly, /const hadStoredBlob = webStorage\.read\(\) !== null;/);
  assert.match(codeOnly, /Nothing was stored on this device, so nothing was removed/);
});
