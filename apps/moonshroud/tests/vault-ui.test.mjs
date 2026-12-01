import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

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
  assert.match(html, /src="\.\/vault-ui\.js\?v=21"/);
  assert.match(html, /href="\.\/shroud\.css\?v=4"/);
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
  assert.match(ui, /function lock\(auto = false\) \{\s*cancelIdleAutoLock\(\);\s*if \(vault\) vault\.lock\(\);\s*passphraseInput\.value = "";\s*newPassphraseInput\.value = "";/);
  // The page states the no-recovery honesty line next to the field.
  const html = await read("../index.html");
  assert.match(html, /there is no recovery if you forget the new one/);
});

test("slice 31: the page surface wires updateEntry/removeEntry — edit form, two-step remove, secret cleared on lock", async () => {
  const ui = await read("../vault-ui.js");
  const html = await read("../index.html");
  for (const id of ["vault-entry-edit-panel", "vault-entry-edit-label", "vault-entry-edit-kind",
    "vault-entry-edit-origin", "vault-entry-edit-secret", "vault-entry-edit-save", "vault-entry-edit-cancel"]) {
    assert.match(html, new RegExp(`id="${id}"`));
    assert.match(ui, new RegExp(`document\\.querySelector\\("#${id}"\\)`));
  }
  assert.match(ui, /editSaveButton\.addEventListener\("click", saveEdit\);/);
  assert.match(ui, /editCancelButton\.addEventListener\("click", cancelEdit\);/);
  // Edit populates the form from an explicit getEntry() call made
  // inside the Edit button's click handler, like Reveal's.
  assert.match(ui, /edit\.addEventListener\("click", \(\) => \{\s*const full = vault\.getEntry\(entry\.id\);/);
  assert.match(ui, /editSecretInput\.value = full\.secret;/);
  // Save calls the core's updateEntry with the form's fields, and a
  // successful save clears the whole edit form (secret included).
  const saveStart = ui.indexOf("async function saveEdit()");
  const saveBody = ui.slice(saveStart, ui.indexOf("\nasync function ", saveStart + 1));
  assert.match(saveBody, /await vault\.updateEntry\(editingId, \{/);
  assert.match(saveBody, /clearEditForm\(\)/);
  // Remove is two-step: the Remove button only arms the confirm
  // state; removeEntry is called from the Confirm button's path.
  assert.match(ui, /removeConfirmId = entry\.id;\s*renderEntries\(\);/);
  assert.match(ui, /Confirm remove \(simulated\)/);
  // CLAUDE-SHROUD-51 (GROK-76 F3): the Confirm handler acts only for
  // the armed id — removing this guard passed every suite before.
  assert.ok(ui.includes("if (removeConfirmId === entry.id) removeEntry(entry.id);"),
    "Confirm remove must act only for the armed entry id");
  const removeStart = ui.indexOf("async function removeEntry(id)");
  const removeBody = ui.slice(removeStart, ui.indexOf("\nasync function ", removeStart + 1));
  assert.match(removeBody, /await vault\.removeEntry\(id\);/);
  // The edit secret field is cleared on lock and on forget, like
  // the add form's secret field. CLAUDE-SHROUD-38 (GROK-72 F4):
  // each pin is matched inside that function's own body, sliced
  // to its closing brace — the old lazy regexes ran past the
  // function's end, so the next function's clear satisfied them.
  assert.match(fn(ui, "function lock(auto = false)"), /editSecretInput\.value = "";/);
  assert.match(fn(ui, "function forget()"), /editSecretInput\.value = "";/);
  // The locked branch of renderEntries clears the edit form too —
  // a second line of defence that must be pinned in its own right.
  const renderBody38 = fn(ui, "function renderEntries()");
  const lockedBranch38 = renderBody38.slice(
    renderBody38.indexOf("if (!vault || !vault.isUnlocked()) {"),
    renderBody38.indexOf("return;"),
  );
  assert.match(lockedBranch38, /clearEditForm\(\)/);
  // The edit controls live in the unlocked-only entry panel.
  const panel = html.slice(html.indexOf('id="vault-entry-panel"'), html.indexOf('id="how"'));
  assert.match(panel, /id="vault-entry-edit-panel"/);
});


test("slice 32: the page surface wires a metadata-only entry filter — no getEntry, cleared on lock", async () => {
  const ui = await read("../vault-ui.js");
  const html = await read("../index.html");
  for (const id of ["vault-entry-filter", "vault-filter-count"]) {
    assert.match(html, new RegExp(`id="${id}"`));
    assert.match(ui, new RegExp(`document\\.querySelector\\("#${id}"\\)`));
  }
  assert.match(ui, /filterInput\.addEventListener\("input", renderEntries\);/);
  // The matcher reads listEntries() metadata only: label, kind,
  // origin. It must never call getEntry() — filtering cannot
  // surface a secret.
  const mStart = ui.indexOf("function entryMatchesFilter(entry)");
  const mBody = ui.slice(mStart, ui.indexOf("\nfunction ", mStart + 1));
  assert.match(mBody, /entry\.label\.toLowerCase\(\)\.includes\(needle\)/);
  assert.match(mBody, /entry\.kind\.toLowerCase\(\)\.includes\(needle\)/);
  assert.match(mBody, /entry\.origin/);
  assert.ok(!mBody.includes("getEntry"), "the filter matcher must not call getEntry");
  assert.ok(!mBody.includes("secret"), "the filter matcher must not touch secrets");
  // renderEntries applies the filter and states the showing count.
  const rStart = ui.indexOf("function renderEntries()");
  const rBody = ui.slice(rStart, ui.indexOf("\nfunction ", rStart + 1));
  assert.match(rBody, /entries\.filter\(entryMatchesFilter\)/);
  assert.match(rBody, /Showing \$\{visible\.length\} of \$\{entries\.length\} entries/);
  assert.match(rBody, /No entries match your filter/);
  // The filter field is cleared on lock and on forget, and the
  // locked render clears it too, so a reopen starts unfiltered.
  assert.match(ui, /function lock\(auto = false\) \{\s*cancelIdleAutoLock\(\);\s*if \(vault\) vault\.lock\(\);[\s\S]*?filterInput\.value = "";/);
  assert.match(ui, /function forget\(\) \{[\s\S]*?filterInput\.value = "";/);
  // The filter controls live in the unlocked-only entry panel.
  const panel = html.slice(html.indexOf('id="vault-entry-panel"'), html.indexOf('id="how"'));
  assert.match(panel, /id="vault-entry-filter"/);
  assert.match(panel, /id="vault-filter-count"/);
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
  assert.match(ui, /from "\.\/src\/vault\.mjs\?v=5"/);
  assert.match(ui, /from "\.\/src\/storage\.mjs\?v=1"/);
  assert.match(ui, /from "\.\/src\/backup\.mjs\?v=3"/);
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

test("slice 33: the page surface confirms the passphrase on create and on change — a mismatch calls no core function", async () => {
  const ui = await read("../vault-ui.js");
  const html = await read("../index.html");
  for (const id of ["vault-passphrase-confirm", "vault-new-passphrase-confirm"]) {
    assert.match(html, new RegExp(`id="${id}"`));
    assert.match(ui, new RegExp(`document\\.querySelector\\("#${id}"\\)`));
  }
  // Create compares the pair BEFORE createVault is reached, and the
  // mismatch branch creates nothing and clears both fields.
  const cStart = ui.indexOf("async function create()");
  const cBody = ui.slice(cStart, ui.indexOf("\nasync function ", cStart + 1));
  assert.ok(cBody.indexOf("passphraseConfirmInput.value !== passphraseInput.value") >= 0,
    "create must compare the confirmation field");
  assert.ok(cBody.indexOf("passphraseConfirmInput.value !== passphraseInput.value") < cBody.indexOf("createVault("),
    "create compares the confirmation before calling the core");
  assert.match(cBody, /do not match, so nothing was created/);
  assert.match(cBody, /passphraseConfirmInput\.value = "";/);
  // Change compares the pair BEFORE the core's changePassphrase.
  const chStart = ui.indexOf("async function changePassphrase()");
  const chBody = ui.slice(chStart, ui.indexOf("\nasync function ", chStart + 1));
  assert.ok(chBody.indexOf("newPassphraseConfirmInput.value !== newPassphraseInput.value") >= 0,
    "change must compare the confirmation field");
  assert.ok(chBody.indexOf("newPassphraseConfirmInput.value !== newPassphraseInput.value") < chBody.indexOf("await vault.changePassphrase("),
    "change compares the confirmation before calling the core");
  assert.match(chBody, /do not match, so nothing was changed/);
  assert.match(chBody, /\} finally \{\s*newPassphraseInput\.value = "";\s*newPassphraseConfirmInput\.value = "";/);
  // Open never reads a confirmation field — opening proves the
  // passphrase against the sealed blob itself.
  const oStart = ui.indexOf("async function open()");
  const oBody = ui.slice(oStart, ui.indexOf("\nfunction ", oStart + 1));
  assert.ok(!oBody.includes("ConfirmInput.value !=="), "open must not gate on the confirmation fields");
  // Both confirmation fields are cleared on lock and on forget,
  // exactly where the fields they confirm are cleared.
  assert.match(ui, /function lock\(auto = false\) \{\s*cancelIdleAutoLock\(\);\s*if \(vault\) vault\.lock\(\);[\s\S]*?passphraseConfirmInput\.value = "";/);
  assert.match(ui, /function lock\(auto = false\) \{\s*cancelIdleAutoLock\(\);\s*if \(vault\) vault\.lock\(\);[\s\S]*?newPassphraseConfirmInput\.value = "";/);
  assert.match(ui, /function forget\(\) \{[\s\S]*?passphraseConfirmInput\.value = "";/);
  assert.match(ui, /function forget\(\) \{[\s\S]*?newPassphraseConfirmInput\.value = "";/);
  // The create confirmation sits with the passphrase field; the
  // change confirmation inside the unlocked-only change row.
  assert.match(html, /Create refuses unless both fields match/);
  const row = html.slice(html.indexOf('id="vault-change-row"'), html.indexOf('id="vault-backup-text"'));
  assert.match(row, /id="vault-new-passphrase-confirm"/);
});

test("slice 34: the page surface wires a Hide control for a revealed secret — clearRevealed only, vault untouched", async () => {
  const ui = await read("../vault-ui.js");
  const html = await read("../index.html");
  assert.match(html, /id="vault-revealed-hide"/);
  assert.match(ui, /document\.querySelector\("#vault-revealed-hide"\)/);
  // The Hide button lives inside the revealed box, so it is only
  // reachable while a secret is actually showing. CLAUDE-SHROUD-48
  // (GROK-74 F3): the slice ends at the box's OWN closing </p>, not
  // at the entry-label field — markup after the box no longer
  // counts, so moving the button out of the box fails here.
  const boxStart = html.indexOf('id="vault-revealed"');
  const box = html.slice(boxStart, html.indexOf("</p>", boxStart) + "</p>".length);
  assert.match(box, /id="vault-revealed-hide"/);
  // Hide is wired straight to clearRevealed — existence asserted
  // first (an indexOf of -1 must not pass as "wired").
  assert.ok(ui.includes('revealedHideButton.addEventListener("click", clearRevealed);'),
    "hide must be wired to clearRevealed");
  // CLAUDE-SHROUD-48 (GROK-74 F2): exactly ONE listener may sit on
  // the Hide button — an extra listener that re-renders or wipes
  // fields passed every suite before this count.
  assert.equal((ui.match(/revealedHideButton\.addEventListener\(/g) ?? []).length, 1,
    "exactly one listener may be wired on the Hide button");
  // clearRevealed itself only empties the text and hides the box:
  // it must not lock the vault or touch the entry list.
  const crStart = ui.indexOf("function clearRevealed()");
  const crBody = ui.slice(crStart, ui.indexOf("\n}", crStart) + 2);
  assert.match(crBody, /revealedText\.textContent = "";/);
  assert.match(crBody, /revealedBox\.hidden = true;/);
  assert.ok(!crBody.includes(".lock()"), "hide must not lock the vault");
  assert.ok(!crBody.includes("renderEntries"), "hide must not re-render the entry list");
});

test("slice 36: the page surface auto-hides a revealed secret after 30 seconds — per-reveal timer, cancelled by any clear", async () => {
  const ui = await read("../vault-ui.js");
  const html = await read("../index.html");
  // The delay is one named constant, and the timer fires the same
  // clearRevealed() the Hide button uses — no second clearing path.
  assert.match(ui, /const REVEAL_AUTO_HIDE_MS = 30_000;/);
  assert.ok(ui.includes("revealAutoHideTimer = setTimeout(clearRevealed, REVEAL_AUTO_HIDE_MS);"),
    "the auto-hide timer must fire clearRevealed");
  // Reveal schedules the timer only when an entry actually opened.
  assert.ok(ui.includes("if (full) scheduleRevealAutoHide();"),
    "reveal must schedule the auto-hide");
  // clearRevealed cancels the timer first, so Hide, lock and every
  // re-render leave no stale timer behind to fire later.
  const crStart = ui.indexOf("function clearRevealed()");
  const crBody = ui.slice(crStart, ui.indexOf("\n}", crStart) + 2);
  assert.match(crBody, /cancelRevealAutoHide\(\);/);
  // Scheduling cancels any previous timer before arming a new one:
  // revealing a second entry restarts the 30 seconds, never stacks.
  const scStart = ui.indexOf("function scheduleRevealAutoHide()");
  const scBody = ui.slice(scStart, ui.indexOf("\n}", scStart) + 2);
  assert.match(scBody, /cancelRevealAutoHide\(\);/);
  assert.match(scBody, /setTimeout\(clearRevealed, REVEAL_AUTO_HIDE_MS\)/);
  // The box copy states the auto-hide honestly, next to the secret.
  assert.match(html, /auto-hides after 30 seconds/);
});

test("slice 37: the page surface auto-locks an unlocked vault after 1 idle minute — activity restarts it, every lock path cancels it", async () => {
  const ui = await read("../vault-ui.js");
  const html = await read("../index.html");
  // One named constant, and the timer fires the same lock() the
  // Lock button uses, with its auto flag — no second locking path.
  assert.match(ui, /const IDLE_AUTO_LOCK_MS = 60_000;/);
  assert.ok(ui.includes("idleAutoLockTimer = setTimeout(() => lock(true), IDLE_AUTO_LOCK_MS);"),
    "the idle timer must fire lock(true)");
  assert.ok(ui.includes("function lock(auto = false)"), "lock takes the auto flag");
  assert.match(ui, /Vault auto-locked after 1 minute without activity/);
  // The Lock button must not pass its click event as the flag.
  assert.ok(ui.includes('lockButton.addEventListener("click", () => lock());'),
    "the Lock button calls lock() with no argument");
  // Arming is guarded: scheduling with no unlocked vault arms nothing.
  const scStart = ui.indexOf("function scheduleIdleAutoLock()");
  const scBody = ui.slice(scStart, ui.indexOf("\n}", scStart) + 2);
  assert.match(scBody, /cancelIdleAutoLock\(\);/);
  assert.match(scBody, /if \(!vault \|\| !vault\.isUnlocked\(\)\) return;/);
  // Create and Open arm the timer on success. CLAUDE-SHROUD-51
  // (GROK-76 F2): each is pinned inside its OWN function body — the
  // old shared string was satisfied by Create's copy alone, so
  // removing Open's arming passed every suite.
  assert.match(fn(ui, "async function create()"), /renderEntries\(\);\s*scheduleIdleAutoLock\(\);/,
    "create must arm the idle timer after rendering");
  assert.match(fn(ui, "async function open()"), /renderEntries\(\);\s*scheduleIdleAutoLock\(\);/,
    "open must arm the idle timer after rendering");
  // lock() cancels first, and the locked render branch cancels
  // again, so Forget / external-change paths leave no stale timer.
  const lockStart = ui.indexOf("function lock(auto = false)");
  const lockBody = ui.slice(lockStart, ui.indexOf("\n}", lockStart) + 2);
  assert.match(lockBody, /cancelIdleAutoLock\(\);/);
  const lockedBranch = ui.indexOf("if (!vault || !vault.isUnlocked()) {");
  assert.match(ui.slice(lockedBranch, lockedBranch + 120), /cancelIdleAutoLock\(\);/);
  // Activity on the surface restarts the minute while unlocked.
  assert.ok(ui.includes('document.addEventListener("pointerdown", noteVaultActivity);'));
  assert.ok(ui.includes('document.addEventListener("keydown", noteVaultActivity);'));
  const actStart = ui.indexOf("function noteVaultActivity()");
  const actBody = ui.slice(actStart, ui.indexOf("\n}", actStart) + 2);
  assert.match(actBody, /if \(vault && vault\.isUnlocked\(\)\) scheduleIdleAutoLock\(\);/);
  // The page copy states the auto-lock honestly, up front.
  assert.match(html, /locks itself after 1 minute without activity/);
});
