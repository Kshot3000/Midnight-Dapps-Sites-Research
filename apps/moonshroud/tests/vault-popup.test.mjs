import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

import { exportSealedBackup, importSealedBackup } from "../src/backup.mjs";
import { createChromeStorageCache, POPUP_VAULT_KEY } from "../src/chrome-storage.mjs";
import { createMemoryStorage, createVault, openVault } from "../src/vault.mjs";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

// CLAUDE-SHROUD-38 (GROK-72 F4): the body of a top-level function,
// sliced to its closing brace — the root guards' fn() pattern — so
// a pin can never be satisfied by a later function's code.
const fn = (src, decl) => {
  const from = src.indexOf(decl);
  assert.notEqual(from, -1, decl + " is missing");
  return src.slice(from, src.indexOf("\n}\n", from));
};

// The popup surface flow, exercised through the real core in exactly
// the order popup-vault.js drives it: create -> add -> list (metadata
// only) -> explicit reveal -> lock (everything throws / clears) ->
// wrong passphrase opens nothing -> right passphrase reopens. The
// This flow test drives the core over a fresh in-memory adapter;
// slice 17's persistent adapter is covered end to end in
// chrome-storage.test.mjs, and the popup wiring test below pins
// which adapter the surface actually uses.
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
  assert.match(html, /src="\.\/popup-vault.js\?v=53"/);
  assert.match(html, /src="\.\/popup\.js\?v=17"/);
  assert.match(html, /id="pv-passphrase"/);
  assert.match(html, /id="pv-create"/);
  assert.match(html, /id="pv-open"/);
  assert.match(html, /id="pv-lock"/);
  assert.match(html, /id="pv-entries"/);
  assert.match(html, /id="pv-add"/);
  assert.match(html, /id="pv-new-passphrase"/);
  assert.match(html, /id="pv-change-passphrase"/);
});

test("slice 29: the popup surface wires changePassphrase with a flush, and a failed flush locks and keeps the old passphrase", async () => {
  const ui = await read("../extension/popup-vault.js");
  const html = await read("../extension/popup.html");
  assert.match(ui, /document\.querySelector\("#pv-new-passphrase"\)/);
  assert.match(ui, /document\.querySelector\("#pv-change-passphrase"\)/);
  assert.match(ui, /await vault\.changePassphrase\(newPassphraseInput\.value\);/);
  assert.match(ui, /changePassphraseButton\.addEventListener\("click", changePassphrase\);/);
  // The change lives inside the unlocked-only panel, so it cannot
  // be reached while the vault is locked.
  const panel = html.slice(html.indexOf('id="pv-panel"'), html.indexOf('id="pv-backup-export"'));
  assert.match(panel, /id="pv-new-passphrase"/);
  assert.match(panel, /id="pv-change-passphrase"/);
  // The field is cleared in the change attempt's finally block.
  assert.match(ui, /async function changePassphrase\(\) \{\s*if \(!vault \|\| !vault\.isUnlocked\(\)\) return;[\s\S]*?\} finally \{\s*newPassphraseInput\.value = "";/);
  // A flush failure after the re-seal locks this window's copy and
  // states that the stored vault still opens with the old passphrase.
  assert.match(ui, /The change did not land — the stored vault still opens with the old passphrase/);
  // The popup states the no-recovery honesty line next to the field.
  assert.match(html, /there is\s+no recovery if you forget the new one/);
});

test("slice 31: the popup surface wires updateEntry/removeEntry with a flush, and a failed flush locks and keeps the stored vault", async () => {
  const ui = await read("../extension/popup-vault.js");
  const html = await read("../extension/popup.html");
  for (const id of ["pv-entry-edit-panel", "pv-entry-edit-label", "pv-entry-edit-kind",
    "pv-entry-edit-origin", "pv-entry-edit-secret", "pv-entry-edit-save", "pv-entry-edit-cancel"]) {
    assert.match(html, new RegExp(`id="${id}"`));
    assert.match(ui, new RegExp(`document\\.querySelector\\("#${id}"\\)`));
  }
  assert.match(ui, /editSaveButton\.addEventListener\("click", saveEdit\);/);
  assert.match(ui, /editCancelButton\.addEventListener\("click", cancelEdit\);/);
  // The edit controls live inside the unlocked-only panel.
  const panel = html.slice(html.indexOf('id="pv-panel"'), html.indexOf('id="pv-backup-export"'));
  assert.match(panel, /id="pv-entry-edit-panel"/);
  // Edit populates the form from an explicit getEntry() call made
  // inside the Edit button's click handler, like Reveal's.
  assert.match(ui, /edit\.addEventListener\("click", \(\) => \{\s*const full = vault\.getEntry\(entry\.id\);/);
  // Remove is two-step: the Remove button only arms the confirm.
  assert.match(ui, /removeConfirmId = entry\.id;\s*renderEntries\(\);/);
  assert.match(ui, /Confirm remove \(simulated\)/);
  // CLAUDE-SHROUD-51 (GROK-76 F3): the Confirm handler acts only for
  // the armed id — removing this guard passed every suite before.
  assert.ok(ui.includes("if (removeConfirmId === entry.id) removeEntry(entry.id);"),
    "Confirm remove must act only for the armed entry id");
  // Slice-30 F2 guard style: slice each function at the NEXT
  // top-level function so a neighbouring function's lock/flush
  // cannot satisfy these pins — deleting saveEdit's or
  // removeEntry's own vault.lock() or flush must fail this suite.
  const saveStart = ui.indexOf("async function saveEdit()");
  const saveBody = ui.slice(saveStart, ui.indexOf("\nasync function ", saveStart + 1));
  assert.match(saveBody, /await vault\.updateEntry\(editingId, \{/);
  assert.ok(saveBody.indexOf("await vault.updateEntry") < saveBody.indexOf("await storage.flush?.()"),
    "saveEdit flushes after the core mutation");
  assert.match(saveBody, /vault\.lock\(\)/, "a failed edit flush locks the vault so the unlanded edit drops with the key");
  assert.match(saveBody, /stored vault is unchanged/);
  assert.ok((saveBody.match(/Could not update the entry/g) || []).length >= 2,
    "validation failure and flush failure get distinct statuses — validation must not lock");
  const removeStart = ui.indexOf("async function removeEntry(id)");
  const removeBody = ui.slice(removeStart, ui.indexOf("\nasync function ", removeStart + 1));
  assert.match(removeBody, /await vault\.removeEntry\(id\);/);
  assert.ok(removeBody.indexOf("await vault.removeEntry") < removeBody.indexOf("await storage.flush?.()"),
    "removeEntry flushes after the core mutation");
  assert.match(removeBody, /vault\.lock\(\)/, "a failed remove flush locks the vault so the unlanded removal drops with the key");
  assert.match(removeBody, /stored vault is unchanged/);
  // The edit secret field is cleared on lock, like the add form's.
  // CLAUDE-SHROUD-38 (GROK-72 F4): each pin is matched inside that
  // function's own body, sliced to its closing brace, plus the two
  // clears the lazy pins never reached: the locked branch of
  // renderEntries, and the external-change handler.
  assert.match(fn(ui, "function lock(auto = false)"), /editSecretInput\.value = "";/);
  assert.match(fn(ui, "async function forget()"), /editSecretInput\.value = "";/);
  const renderBody38 = fn(ui, "function renderEntries()");
  const lockedBranch38 = renderBody38.slice(
    renderBody38.indexOf("if (!vault || !vault.isUnlocked()) {"),
    renderBody38.indexOf("return;"),
  );
  assert.match(lockedBranch38, /clearEditForm\(\)/);
  const extStart38 = ui.indexOf("onExternalChange:");
  const extBody38 = ui.slice(extStart38, ui.indexOf("persistent = true", extStart38));
  assert.match(extBody38, /editSecretInput\.value = "";/, "an external change must clear the edit secret field");
});


test("slice 32: the popup surface wires a metadata-only entry filter — no getEntry, cleared on lock", async () => {
  const ui = await read("../extension/popup-vault.js");
  const html = await read("../extension/popup.html");
  for (const id of ["pv-entry-filter", "pv-filter-count"]) {
    assert.match(html, new RegExp(`id="${id}"`));
    assert.match(ui, new RegExp(`document\\.querySelector\\("#${id}"\\)`));
  }
  assert.match(ui, /filterInput\.addEventListener\("input", renderEntries\);/);
  const mStart = ui.indexOf("function entryMatchesFilter(entry)");
  const mBody = ui.slice(mStart, ui.indexOf("\nfunction ", mStart + 1));
  assert.match(mBody, /entry\.label\.toLowerCase\(\)\.includes\(needle\)/);
  assert.match(mBody, /entry\.kind\.toLowerCase\(\)\.includes\(needle\)/);
  assert.ok(!mBody.includes("getEntry"), "the filter matcher must not call getEntry");
  assert.ok(!mBody.includes("secret"), "the filter matcher must not touch secrets");
  const rStart = ui.indexOf("function renderEntries()");
  const rBody = ui.slice(rStart, ui.indexOf("\nfunction ", rStart + 1));
  assert.match(rBody, /entries\.filter\(entryMatchesFilter\)/);
  assert.match(rBody, /Showing \$\{visible\.length\} of \$\{entries\.length\} entries/);
  assert.match(rBody, /No entries match your filter/);
  assert.match(ui, /function lock\(auto = false\) \{\s*cancelIdleAutoLock\(\);\s*if \(vault\) vault\.lock\(\);[\s\S]*?filterInput\.value = "";/);
  const panel = html.slice(html.indexOf('id="pv-panel"'), html.indexOf('id="pv-backup-export"'));
  assert.match(panel, /id="pv-entry-filter"/);
  assert.match(panel, /id="pv-filter-count"/);
});

test("the popup states the vault surface honesty boundary in plain text", async () => {
  const html = await read("../extension/popup.html");
  assert.match(html, /Local vault \(simulated surface\)/);
  assert.match(html, /sealed blob persists in the extension\s+storage area/);
  assert.match(html, /closing the popup no\s+longer destroys it/);
  assert.match(html, /Forget \(below\) removes it for good/);
  assert.match(html, /Never type a real credential into this simulator/);
  assert.match(html, /invented sample entries only/);
  assert.match(html, /not an audited password manager/);
  assert.match(html, /metadata only/);
  assert.match(html, /local security claim, not on-chain privacy/);
});

test("the popup vault surface wires the real core over the persistent adapter, textContent only (CLAUDE-SHROUD-17)", async () => {
  const ui = await read("../extension/popup-vault.js");
  assert.match(ui, /from "\.\/src\/vault.mjs\?v=24"/);
  assert.match(ui, /from "\.\/src\/chrome-storage.mjs\?v=10"/);
  assert.match(ui, /createChromeStorageCache/);
  assert.match(ui, /createMemoryStorage/);
  assert.match(ui, /createVault/);
  assert.match(ui, /openVault/);
  assert.match(ui, /listEntries\(\)/);
  assert.match(ui, /getEntry\(entry\.id\)/);
  assert.match(ui, /\.lock\(\)/);
  assert.match(ui, /textContent/);
  assert.doesNotMatch(ui, /innerHTML/);
  assert.doesNotMatch(ui, /\bfetch\s*\(/);
  assert.doesNotMatch(ui, /localStorage|sessionStorage|indexedDB/);
  assert.doesNotMatch(ui, /XMLHttpRequest|WebSocket/);
  assert.doesNotMatch(ui, /window\.midnight/);
});

// Slice 15 (CLAUDE-SHROUD-15): the popup gains the slice-13 backup
// surface. At slice 15 the popup's storage was in-memory only and a
// copied-out backup was the only way a popup vault survived the
// popup closing; since slice 17 (CLAUDE-SHROUD-17) the popup's
// storage is the persistent chrome-storage cache, with the
// in-memory adapter as its fallback, and the backup remains the
// user's copy outside the device profile. Exercised through the
// real cores in exactly the order popup-vault.js drives them.
test("the popup backup flow works end to end: export, restore into fresh popup memory, open", async () => {
  const source = createMemoryStorage();
  const vault = await createVault({ passphrase: "invented popup passphrase", storage: source, iterations: 1_000 });
  await vault.addEntry({ kind: "note", label: "Invented popup backup entry", secret: "invented popup backup secret", origin: null });
  vault.lock();
  const backup = await exportSealedBackup(source);
  for (const plain of ["invented popup passphrase", "Invented popup backup entry", "invented popup backup secret"]) {
    assert.ok(!backup.includes(plain), "backup must not contain: " + plain);
  }
  await assert.rejects(() => importSealedBackup(source, backup), /already holds a vault/);
  const target = createMemoryStorage();
  await importSealedBackup(target, backup);
  const reopened = await openVault({ passphrase: "invented popup passphrase", storage: target });
  assert.equal(reopened.listEntries().length, 1);
  await assert.rejects(() => exportSealedBackup(createMemoryStorage()), /no vault to back up/);
});

// GROK-64 F2 (CLAUDE-SHROUD-22): the backup flow must also run
// through the adapter the popup actually uses since slice 17 — the
// chrome-storage cache over a fake area — not memory only.
test("the popup backup flow works end to end through the chrome-storage cache (CLAUDE-SHROUD-22)", async () => {
  const { createChromeStorageCache, POPUP_VAULT_KEY } = await import("../src/chrome-storage.mjs");
  const fakeArea = () => {
    const map = new Map();
    return {
      map,
      get: async (k) => (map.has(k) ? { [k]: map.get(k) } : {}),
      set: async (obj) => { for (const [k, v] of Object.entries(obj)) map.set(k, v); },
      remove: async (k) => map.delete(k),
    };
  };
  const sourceArea = fakeArea();
  const source = await createChromeStorageCache({ area: sourceArea });
  const vault = await createVault({ passphrase: "invented popup passphrase", storage: source, iterations: 1_000 });
  await vault.addEntry({ kind: "note", label: "Invented cached backup entry", secret: "invented cached backup secret", origin: null });
  vault.lock();
  await source.flush();
  const backup = await exportSealedBackup(source);
  assert.equal(backup, sourceArea.map.get(POPUP_VAULT_KEY), "export reads exactly the persisted blob");

  const target = await createChromeStorageCache({ area: fakeArea() });
  await importSealedBackup(target, backup);
  await target.flush();
  const reopened = await openVault({ passphrase: "invented popup passphrase", storage: target });
  assert.equal(reopened.listEntries().length, 1);
});

// GROK-64 F1 (CLAUDE-SHROUD-22): a restore whose storage write fails
// must leave no phantom vault behind — the cache rolls back on the
// failed flush, so a retry is not refused and Open finds nothing
// until a restore actually lands.
test("a popup restore whose storage write fails leaves nothing behind and can be retried (CLAUDE-SHROUD-22)", async () => {
  const { createChromeStorageCache } = await import("../src/chrome-storage.mjs");
  const source = createMemoryStorage();
  const vault = await createVault({ passphrase: "invented popup passphrase", storage: source, iterations: 1_000 });
  vault.lock();
  const backup = await exportSealedBackup(source);

  const map = new Map();
  let failing = true;
  const area = {
    get: async (k) => (map.has(k) ? { [k]: map.get(k) } : {}),
    set: async (obj) => {
      if (failing) throw new Error("QUOTA_BYTES quota exceeded");
      for (const [k, v] of Object.entries(obj)) map.set(k, v);
    },
    remove: async (k) => map.delete(k),
  };
  const target = await createChromeStorageCache({ area });
  await importSealedBackup(target, backup);
  await assert.rejects(() => target.flush(), /QUOTA_BYTES/);
  assert.equal(target.read(), null, "the failed restore's blob is rolled back out of the cache");
  await assert.rejects(
    () => openVault({ passphrase: "invented popup passphrase", storage: target }),
    /no vault/,
  );
  failing = false;
  await importSealedBackup(target, backup);
  await target.flush();
  const reopened = await openVault({ passphrase: "invented popup passphrase", storage: target });
  assert.equal(reopened.isUnlocked(), true);
});

// GROK-64 F2 (CLAUDE-SHROUD-22): the wiring guards now pin the two
// mutations GROK-64 showed surviving — a restore that unlocks, and
// anything but the sealed backup reaching the backup box.
test("the popup restore never unlocks and the backup box only ever holds the sealed backup (CLAUDE-SHROUD-22)", async () => {
  const ui = await read("../extension/popup-vault.js");
  const restoreBody = ui.slice(ui.indexOf("async function restoreBackup()"), ui.indexOf("async function forget()"));
  assert.doesNotMatch(restoreBody, /\bvault\s*=/, "restore must not assign the surface vault");
  assert.doesNotMatch(restoreBody, /openVault|createVault/, "restore must not unlock anything");
  assert.doesNotMatch(restoreBody, /passphraseInput/, "restore must not read the passphrase field");
  // GROK-67 F3 (CLAUDE-SHROUD-28): GROK-64's G1b/G2b mutations passed
  // every suite — a restore that calls the surface's own open() after
  // restoring, and a backupText.value += that appends the passphrase.
  assert.doesNotMatch(restoreBody, /\b(?:open|create)\s*\(/, "restore must not call the surface's open()/create() either (GROK-67 G1b)");
  assert.doesNotMatch(ui, /backupText\.value\s*\+=/, "the backup box must never be appended to (GROK-67 G2b)");
  const assignments = [...ui.matchAll(/backupText\.value = ([^;]+);/g)].map((m) => m[1].trim());
  assert.deepEqual(
    assignments.sort(),
    ['""', "await exportSealedBackup(storage)"].sort(),
    "the backup box is assigned only from exportSealedBackup(storage), or cleared",
  );
});

test("the popup wires the sealed backup surface over the bundled backup core (CLAUDE-SHROUD-15)", async () => {
  const ui = await read("../extension/popup-vault.js");
  assert.match(ui, /from "\.\/src\/backup\.mjs\?v=6"/);
  assert.match(ui, /exportSealedBackup\(storage\)/);
  assert.match(ui, /importSealedBackup\(storage, backupText\.value\)/);
  assert.doesNotMatch(ui, /localStorage|sessionStorage|indexedDB/);
  assert.doesNotMatch(ui, /\bfetch\s*\(/);
  const html = await read("../extension/popup.html");
  assert.match(html, /id="pv-backup-export"/);
  assert.match(html, /id="pv-backup-restore"/);
  assert.match(html, /id="pv-backup-text"/);
  assert.match(html, /passphrase is never in a backup/);
  assert.match(html, /never\s+overwrites a vault already here/);
});

// Slice 17 (CLAUDE-SHROUD-17): the popup vault persists through the
// chrome-storage cache adapter, and Forget removes the stored blob.
test("the popup forget flow removes the persisted vault for good (CLAUDE-SHROUD-17)", async () => {
  const { createChromeStorageCache, POPUP_VAULT_KEY } = await import("../src/chrome-storage.mjs");
  const map = new Map();
  const area = {
    get: async (k) => (map.has(k) ? { [k]: map.get(k) } : {}),
    set: async (obj) => { for (const [k, v] of Object.entries(obj)) map.set(k, v); },
    remove: async (k) => map.delete(k),
  };
  const storage = await createChromeStorageCache({ area });
  await createVault({ passphrase: "invented popup passphrase", storage, iterations: 1_000 });
  await storage.flush();
  assert.ok(map.has(POPUP_VAULT_KEY));
  storage.clear();
  await storage.flush();
  assert.equal(map.size, 0);
  const ui = await read("../extension/popup-vault.js");
  assert.match(ui, /forgetButton\.addEventListener\("click", forget\)/);
  assert.match(ui, /storage\.clear\(\)/);
  const html = await read("../extension/popup.html");
  assert.match(html, /id="pv-forget"/);
});

// CLAUDE-SHROUD-24 (GROK-65 F1/F2/F4/F5): the popup wiring pins —
// guarded actions re-read the area, Create flushes before the new
// vault is adopted, a failed Add flush locks the vault, another
// window's change locks this window's copy, and the in-memory
// fallback is named in the load-time status, not only after Create.
test("the popup wiring holds the cross-instance and flush rules (CLAUDE-SHROUD-24)", async () => {
  const ui = await read("../extension/popup-vault.js");
  assert.match(ui, /onChanged: globalThis\.chrome\?\.storage\?\.onChanged/);
  assert.match(ui, /onExternalChange:/);
  assert.match(ui, /changed in another Moonshroud window/);
  const createBody = ui.slice(ui.indexOf("async function create()"), ui.indexOf("async function open()"));
  assert.match(createBody, /await storage\.refresh\?\.\(\)/, "create re-reads the area before judging it");
  assert.ok(
    createBody.indexOf("await storage.flush?.()") < createBody.indexOf("vault = next"),
    "create flushes before the new vault becomes the surface vault",
  );
  assert.match(createBody, /next\.lock\(\)/, "a failed create flush locks the unadopted vault");
  const openBody = ui.slice(ui.indexOf("async function open()"), ui.indexOf("function lock(auto = false)"));
  assert.match(openBody, /await storage\.refresh\?\.\(\)/, "open re-reads the area first");
  // GROK-68 F2 (CLAUDE-SHROUD-30): this slice used to end at
  // exportBackup(), but slice 29 inserted changePassphrase()
  // between addEntry() and exportBackup() — its own vault.lock()
  // and "did not land" then satisfied both assertions below, so
  // deleting Add's lock passed every suite. End the slice at the
  // NEXT top-level function, whatever it is.
  const addStart = ui.indexOf("async function addEntry()");
  const addBody = ui.slice(addStart, ui.indexOf("\nasync function ", addStart + 1));
  assert.match(addBody, /vault\.lock\(\)/, "a failed add flush locks the vault so the unsaved entry drops with the key");
  assert.match(addBody, /did not land/);
  const restoreBody = ui.slice(ui.indexOf("async function restoreBackup()"), ui.indexOf("async function forget()"));
  assert.match(restoreBody, /await storage\.refresh\?\.\(\)/, "restore re-reads the area before its never-overwrite check");
  assert.match(ui, /Extension storage is unavailable here, so a vault in this popup lives in this popup's memory only/,
    "the load-time fallback status names the unavailable storage (GROK-65 F4)");
});

// GROK-68 F4 (CLAUDE-SHROUD-30): the external-change status used to
// claim "this window's copy was locked and dropped" even in a
// window that had no vault open. The handler must branch on whether
// a vault was open, and the nothing-open wording must never claim
// a lock.
test("the popup's external-change status only claims a lock when a vault was open (CLAUDE-SHROUD-30)", async () => {
  const ui = await read("../extension/popup-vault.js");
  const handler = ui.slice(ui.indexOf("onExternalChange:"), ui.indexOf("persistent = true"));
  assert.match(handler, /if \(!vault\) \{/, "the handler branches on no vault being open before any lock is claimed");
  assert.ok(handler.indexOf("if (!vault)") < handler.indexOf("vault.lock()"),
    "the nothing-open branch returns before the lock runs");
  assert.match(handler, /Nothing was open in this window, so nothing was locked/,
    "the nothing-open wording states plainly that nothing was locked");
});

test("slice 33: the popup surface confirms the passphrase on create and on change — a mismatch calls no core function", async () => {
  const ui = await read("../extension/popup-vault.js");
  const html = await read("../extension/popup.html");
  for (const id of ["pv-passphrase-confirm", "pv-new-passphrase-confirm"]) {
    assert.match(html, new RegExp(`id="${id}"`));
    assert.match(ui, new RegExp(`document\\.querySelector\\("#${id}"\\)`));
  }
  const cStart = ui.indexOf("async function create()");
  const cBody = ui.slice(cStart, ui.indexOf("\nasync function ", cStart + 1));
  assert.ok(cBody.indexOf("passphraseConfirmInput.value !== passphraseInput.value") >= 0,
    "create must compare the confirmation field");
  assert.ok(cBody.indexOf("passphraseConfirmInput.value !== passphraseInput.value") < cBody.indexOf("createVault("),
    "create compares the confirmation before calling the core");
  assert.match(cBody, /do not match, so nothing was created/);
  assert.match(cBody, /passphraseConfirmInput\.value = "";/);
  const chStart = ui.indexOf("async function changePassphrase()");
  const chBody = ui.slice(chStart, ui.indexOf("\nasync function ", chStart + 1));
  assert.ok(chBody.indexOf("newPassphraseConfirmInput.value !== newPassphraseInput.value") >= 0,
    "change must compare the confirmation field");
  assert.ok(chBody.indexOf("newPassphraseConfirmInput.value !== newPassphraseInput.value") < chBody.indexOf("await vault.changePassphrase("),
    "change compares the confirmation before calling the core");
  assert.match(chBody, /do not match, so nothing was changed/);
  assert.match(chBody, /\} finally \{\s*newPassphraseInput\.value = "";\s*newPassphraseConfirmInput\.value = "";/);
  const oStart = ui.indexOf("async function open()");
  const oBody = ui.slice(oStart, ui.indexOf("\nfunction ", oStart + 1));
  assert.ok(!oBody.includes("ConfirmInput.value !=="), "open must not gate on the confirmation fields");
  // Cleared on lock, on forget, and by the external-change handler,
  // exactly where the fields they confirm are cleared.
  assert.match(ui, /function lock\(auto = false\) \{\s*cancelIdleAutoLock\(\);\s*if \(vault\) vault\.lock\(\);[\s\S]*?passphraseConfirmInput\.value = "";/);
  assert.match(ui, /function forget\(\) \{[\s\S]*?passphraseConfirmInput\.value = "";/);
  assert.match(ui, /onExternalChange: \(next\) => \{[\s\S]*?passphraseConfirmInput\.value = "";/);
  assert.match(ui, /onExternalChange: \(next\) => \{[\s\S]*?newPassphraseConfirmInput\.value = "";/);
  assert.match(html, /Create refuses unless both fields match/);
  const panel = html.slice(html.indexOf('id="pv-panel"'), html.indexOf('id="pv-backup-export"'));
  assert.match(panel, /id="pv-new-passphrase-confirm"/);
});

test("slice 35: the popup's lock() and forget() clear the new-passphrase field (CLAUDE-SHROUD-35, GROK-71 F5)", async () => {
  const ui = await read("../extension/popup-vault.js");
  const lockStart = ui.indexOf("function lock(auto = false)");
  const lockBody = ui.slice(lockStart, ui.indexOf("\nasync function ", lockStart + 1));
  assert.match(lockBody, /newPassphraseInput\.value = "";/, "lock() must clear the new-passphrase field");
  const forgetStart = ui.indexOf("async function forget()");
  const forgetBody = ui.slice(forgetStart, ui.indexOf("\ncreateButton.addEventListener", forgetStart + 1));
  assert.match(forgetBody, /newPassphraseInput\.value = "";/, "forget() must clear the new-passphrase field");
  assert.match(ui, /function lock\(auto = false\) \{\s*cancelIdleAutoLock\(\);[\s\S]*?newPassphraseInput\.value = "";/);
  assert.match(ui, /async function forget\(\) \{[\s\S]*?newPassphraseInput\.value = "";/);
});

test("slice 35: the popup's Forget reads what is stored before clearing and says so when nothing was stored (CLAUDE-SHROUD-35, GROK-71 F3)", async () => {
  const ui = await read("../extension/popup-vault.js");
  const forgetStart = ui.indexOf("async function forget()");
  const forgetBody = ui.slice(forgetStart, ui.indexOf("\ncreateButton.addEventListener", forgetStart + 1));
  assert.ok(forgetBody.indexOf("await storage.refresh?.()") < forgetBody.indexOf("storage.clear()"),
    "forget refreshes before judging what is stored");
  assert.ok(forgetBody.indexOf("storage.read()") > -1 && forgetBody.indexOf("storage.read()") < forgetBody.indexOf("storage.clear()"),
    "forget reads storage.read() before clearing");
  assert.match(forgetBody, /nothing was stored, so nothing was removed/,
    "with nothing stored, forget must say nothing was removed — mirroring the page's slice-26 fix");
  assert.match(forgetBody, /hadStoredBlob/, "the removal wording is chosen from the pre-clear read");
});

// GROK-70 F6 (CLAUDE-SHROUD-35): the GROK-67 F1 defect — the popup
// restore catch's explicit storage.clear() removing ANOTHER
// window's vault — was guarded by text only; the browser test ran
// on an empty area. This is GROK-67's R1 two-window probe as a
// behaviour test: two chrome-storage adapters share one area with
// a working onChanged fan-out; window A imports a backup while its
// set() throws (simulated), window B persists its own vault
// meanwhile, A's follower adopts B's blob, and A's restore flush
// fails. A's catch is a model of the shipped popup catch
// (status only, NO storage call; the adapter's rollback alone) —
// it must leave B's vault in the area, in both caches, and openable.
// Restoring the explicit clear in the model catch fails this test.
// CLAUDE-SHROUD-48 (GROK-74 F4): the SHIPPED popup restore is now
// also driven end to end in tests/surfaces.browser.mjs, where a
// second vault arriving through the onChanged fan-out while set()
// rejects must survive the shipped catch in the storage area.
test("a failed restore in one window leaves another window's vault intact (CLAUDE-SHROUD-35, GROK-70 F6 / R1)", async () => {
  const { createChromeStorageCache, POPUP_VAULT_KEY } = await import("../src/chrome-storage.mjs");
  // The backup A will try to restore: a vault sealed elsewhere.
  const backupSource = createMemoryStorage();
  const backupVault = await createVault({ passphrase: "invented backup passphrase", storage: backupSource, iterations: 1_000 });
  await backupVault.addEntry({ kind: "note", label: "Invented backup entry", secret: "invented backup secret", origin: null });
  backupVault.lock();
  const backup = await exportSealedBackup(backupSource);

  // One shared area, one onChanged fan-out, like two popup windows.
  const map = new Map();
  const listeners = [];
  const fire = (key) => {
    const change = { [key]: { newValue: map.has(key) ? map.get(key) : undefined } };
    for (const fn of listeners) fn(change, "local");
  };
  let aSetFails = false;
  const areaForA = {
    get: async (k) => (map.has(k) ? { [k]: map.get(k) } : {}),
    set: async (obj) => {
      if (aSetFails) throw new Error("QUOTA_BYTES quota exceeded (simulated)");
      for (const [k, v] of Object.entries(obj)) { map.set(k, v); fire(k); }
    },
    remove: async (k) => { map.delete(k); fire(k); },
  };
  const areaForB = {
    get: async (k) => (map.has(k) ? { [k]: map.get(k) } : {}),
    set: async (obj) => { for (const [k, v] of Object.entries(obj)) { map.set(k, v); fire(k); } },
    remove: async (k) => { map.delete(k); fire(k); },
  };
  const onChanged = { addListener: (fn) => listeners.push(fn) };
  const aExt = [];
  const bExt = [];
  const a = await createChromeStorageCache({ area: areaForA, onChanged, onExternalChange: (v) => aExt.push(v) });
  const b = await createChromeStorageCache({ area: areaForB, onChanged, onExternalChange: (v) => bExt.push(v) });

  // A begins the restore while its writes fail (simulated quota).
  aSetFails = true;
  await a.refresh();
  await importSealedBackup(a, backup);
  // Meanwhile B creates and persists its own vault.
  const bVault = await createVault({ passphrase: "invented window-b passphrase", storage: b, iterations: 1_000 });
  await bVault.addEntry({ kind: "note", label: "Invented window-b entry", secret: "invented window-b secret", origin: null });
  await b.flush();
  const bBlob = map.get(POPUP_VAULT_KEY);
  assert.equal(typeof bBlob, "string");
  // A's follower adopted B's blob as its persisted value.
  assert.equal(a.read(), bBlob, "A's cache follows B's vault while A's restore is in flight");
  // A's restore flush now fails; the popup's catch (as shipped
  // since slice 28) only sets the status — no storage call.
  let restoreStatus = "";
  try {
    await a.flush();
    restoreStatus = "Backup restored";
  } catch (error) {
    restoreStatus = `Could not restore the backup: saving it failed (${error.message}). The restore did not land — nothing was kept, and you can try again.`;
  }
  assert.match(restoreStatus, /The restore did not land/);
  assert.equal(map.get(POPUP_VAULT_KEY), bBlob, "the storage area still holds B's vault after A's failed restore");
  assert.equal(a.read(), bBlob, "A's cache still serves B's vault");
  assert.equal(b.read(), bBlob, "B's cache still serves its own vault");
  const reopened = await openVault({ passphrase: "invented window-b passphrase", storage: b });
  assert.equal(reopened.listEntries().length, 1, "B's vault still opens with its passphrase");
});

test("slice 34: the popup surface wires a Hide control for a revealed secret — clearRevealed only, vault untouched", async () => {
  const ui = await read("../extension/popup-vault.js");
  const html = await read("../extension/popup.html");
  assert.match(html, /id="pv-revealed-hide"/);
  assert.match(ui, /document\.querySelector\("#pv-revealed-hide"\)/);
  // CLAUDE-SHROUD-48 (GROK-74 F3): the slice ends at the box's OWN
  // closing </p>, not at the entry-label field — markup after the
  // box no longer counts, so moving the button out fails here.
  const boxStart = html.indexOf('id="pv-revealed"');
  const box = html.slice(boxStart, html.indexOf("</p>", boxStart) + "</p>".length);
  assert.match(box, /id="pv-revealed-hide"/);
  assert.ok(ui.includes('revealedHideButton.addEventListener("click", clearRevealed);'),
    "hide must be wired to clearRevealed");
  // CLAUDE-SHROUD-48 (GROK-74 F2): exactly ONE listener may sit on
  // the Hide button — an extra listener passed every suite before.
  assert.equal((ui.match(/revealedHideButton\.addEventListener\(/g) ?? []).length, 1,
    "exactly one listener may be wired on the Hide button");
  const crStart = ui.indexOf("function clearRevealed()");
  const crBody = ui.slice(crStart, ui.indexOf("\n}", crStart) + 2);
  assert.match(crBody, /revealedText\.textContent = "";/);
  assert.match(crBody, /revealedBox\.hidden = true;/);
  assert.ok(!crBody.includes(".lock()"), "hide must not lock the vault");
  assert.ok(!crBody.includes("renderEntries"), "hide must not re-render the entry list");
});

test("slice 36: the popup surface auto-hides a revealed secret after 30 seconds — per-reveal timer, cancelled by any clear", async () => {
  const ui = await read("../extension/popup-vault.js");
  const html = await read("../extension/popup.html");
  assert.match(ui, /const REVEAL_AUTO_HIDE_MS = 30_000;/);
  assert.ok(ui.includes("revealAutoHideTimer = setTimeout(clearRevealed, REVEAL_AUTO_HIDE_MS);"),
    "the auto-hide timer must fire clearRevealed");
  assert.ok(ui.includes("if (full) scheduleRevealAutoHide();"),
    "reveal must schedule the auto-hide");
  const crStart = ui.indexOf("function clearRevealed()");
  const crBody = ui.slice(crStart, ui.indexOf("\n}", crStart) + 2);
  assert.match(crBody, /cancelRevealAutoHide\(\);/);
  const scStart = ui.indexOf("function scheduleRevealAutoHide()");
  const scBody = ui.slice(scStart, ui.indexOf("\n}", scStart) + 2);
  assert.match(scBody, /cancelRevealAutoHide\(\);/);
  assert.match(scBody, /setTimeout\(clearRevealed, REVEAL_AUTO_HIDE_MS\)/);
  assert.match(html, /auto-hides after 30 seconds/);
});

test("slice 37: the popup surface auto-locks an unlocked vault after 1 idle minute — activity restarts it, every lock path cancels it", async () => {
  const ui = await read("../extension/popup-vault.js");
  const html = await read("../extension/popup.html");
  assert.match(ui, /const IDLE_AUTO_LOCK_MS = 60_000;/);
  assert.ok(ui.includes("idleAutoLockTimer = setTimeout(() => lock(true), IDLE_AUTO_LOCK_MS);"),
    "the idle timer must fire lock(true)");
  assert.ok(ui.includes("function lock(auto = false)"), "lock takes the auto flag");
  assert.match(ui, /Vault auto-locked after 1 minute without activity/);
  assert.ok(ui.includes('lockButton.addEventListener("click", () => lock());'),
    "the Lock button calls lock() with no argument");
  const scStart = ui.indexOf("function scheduleIdleAutoLock()");
  const scBody = ui.slice(scStart, ui.indexOf("\n}", scStart) + 2);
  assert.match(scBody, /cancelIdleAutoLock\(\);/);
  assert.match(scBody, /if \(!vault \|\| !vault\.isUnlocked\(\)\) return;/);
  // CLAUDE-SHROUD-51 (GROK-76 F2): Create and Open are each pinned
  // inside their OWN function body — the old shared string was
  // satisfied by Create's copy alone.
  assert.match(fn(ui, "async function create()"), /renderEntries\(\);\s*scheduleIdleAutoLock\(\);/,
    "create must arm the idle timer after rendering");
  assert.match(fn(ui, "async function open()"), /renderEntries\(\);\s*scheduleIdleAutoLock\(\);/,
    "open must arm the idle timer after rendering");
  const lockStart = ui.indexOf("function lock(auto = false)");
  const lockBody = ui.slice(lockStart, ui.indexOf("\n}", lockStart) + 2);
  assert.match(lockBody, /cancelIdleAutoLock\(\);/);
  const lockedBranch = ui.indexOf("if (!vault || !vault.isUnlocked()) {");
  assert.match(ui.slice(lockedBranch, lockedBranch + 120), /cancelIdleAutoLock\(\);/);
  assert.ok(ui.includes('document.addEventListener("pointerdown", noteVaultActivity);'));
  assert.ok(ui.includes('document.addEventListener("keydown", noteVaultActivity);'));
  const actStart = ui.indexOf("function noteVaultActivity()");
  const actBody = ui.slice(actStart, ui.indexOf("\n}", actStart) + 2);
  assert.match(actBody, /if \(vault && vault\.isUnlocked\(\)\) scheduleIdleAutoLock\(\);/);
  assert.match(html, /locks itself after 1 minute without activity/);
});

// CLAUDE-SHROUD-55 (GROK-80 F2/F4): the Forget re-entry guard and
// the external-drop write-handler guards are pinned behaviourally
// where the harness can reach them and by source where it cannot:
// a double Forget invocation in one task runs the body once (the
// guard returns before any second status/clear), and every
// flush-failure lock in the popup is vault-guarded so an external
// drop (vault = null) mid-write cannot throw a TypeError.
test("popup Forget re-entry + flush-failure guards hold (CLAUDE-SHROUD-55, GROK-80 F2/F4)", async () => {
  const ui = await read("../extension/popup-vault.js");
  const forgetBody = ui.slice(ui.indexOf("async function forget()"), ui.indexOf("createButton.addEventListener"));
  assert.match(forgetBody, /if \(forgetInFlight\) return;/);
  assert.ok(forgetBody.indexOf("if (forgetInFlight) return;") < forgetBody.indexOf("storage.clear()"),
    "the re-entry guard runs before any clear");
  assert.equal((ui.match(/[^ ]vault\.lock\(\);/g) || []).length, 0,
    "no unguarded vault.lock() remains in the popup — every call is if (vault)-guarded or on a local");
  for (const fn of ["async function addEntry()", "async function saveEdit()", "async function removeEntry(id)", "async function changePassphrase()"]) {
    const body = ui.slice(ui.indexOf(fn), ui.indexOf(fn) + 2600);
    assert.match(body, /if \(!vault\)/, `${fn} keeps the external-drop status`);
  }
});

// CLAUDE-SHROUD-77: the popup's Export was the one guarded action
// that never re-read the storage area first. Create / Open /
// Restore / Forget all call storage.refresh() before acting
// (CLAUDE-SHROUD-24: a guarded decision is never made from a cache
// known to be stale, even if a change event was missed), but
// exportBackup() went straight to exportSealedBackup(storage) —
// and over the chrome-storage adapter, whose read() is this
// instance's synchronous CACHE, slice 75's double re-read inside
// the export all read that same cache: a replacement another
// window committed whose onChanged event this instance missed
// was invisible to every one of them, and the export handed out
// a backup of the stale cached vault while the area held the
// replacement — the slice-75 harm, one layer up, through the
// one surface slice 75's fix could not reach.
test("the popup export re-reads the storage area before exporting (CLAUDE-SHROUD-77)", async () => {
  const ui = await read("../extension/popup-vault.js");
  const body = fn(ui, "async function exportBackup()");
  const refreshAt = body.indexOf("await storage.refresh?.();");
  const exportAt = body.indexOf("await exportSealedBackup(storage)");
  assert.notEqual(refreshAt, -1, "exportBackup must refresh the area before exporting");
  assert.notEqual(exportAt, -1, "exportBackup must still export through the backup core");
  assert.ok(refreshAt < exportAt, "the refresh must come before the export it guards");
});

test("a missed change event leaves the popup cache stale, and refresh-then-export backs up the stored vault (CLAUDE-SHROUD-77)", async () => {
  const map = new Map();
  const area = {
    map,
    get: async (k) => (map.has(k) ? { [k]: map.get(k) } : {}),
    set: async (obj) => { for (const [k, v] of Object.entries(obj)) map.set(k, v); },
    remove: async (k) => map.delete(k),
  };
  // No onChanged listener: the missed-event case refresh() exists
  // for. This instance creates and caches vault A.
  const storage = await createChromeStorageCache({ area });
  const vaultA = await createVault({ passphrase: "invented export-refresh passphrase A", storage, iterations: 1_000 });
  await vaultA.addEntry({ kind: "note", label: "Invented vault A entry", secret: "invented A secret", origin: null });
  await storage.flush();
  const blobA = map.get(POPUP_VAULT_KEY);
  // Another window replaces the stored vault with vault B; the
  // commit lands in the area but this instance is never notified.
  const memoryB = createMemoryStorage();
  await createVault({ passphrase: "invented export-refresh passphrase B", storage: memoryB, iterations: 1_000 });
  const blobB = memoryB.read();
  assert.notEqual(blobB, blobA);
  map.set(POPUP_VAULT_KEY, blobB);
  // The hazard, at core level: the cache still serves A, and an
  // export from the cache alone hands out A's backup — slice 75's
  // re-reads cannot see past a synchronous cache.
  assert.equal(storage.read(), blobA, "the cache is stale after the missed event");
  assert.equal(await exportSealedBackup(storage), blobA, "exporting from the stale cache backs up the replaced vault");
  // The slice-77 popup sequence — refresh, then export — backs up
  // the vault the area actually holds.
  await storage.refresh();
  assert.equal(await exportSealedBackup(storage), blobB, "refresh-then-export backs up the stored vault");
});
