// Vault surface for Moonshroud (CLAUDE-SHROUD-7, slice 7; persistent
// backend added by CLAUDE-SHROUD-11, slice 11; sealed-blob backup +
// restore added by CLAUDE-SHROUD-13, slice 13; vault-surface fixes
// from GROK-60 added by CLAUDE-SHROUD-14, slice 14; backup +
// storage-messaging fixes from GROK-63 added by CLAUDE-SHROUD-20,
// slice 20; change-passphrase surface added by CLAUDE-SHROUD-29,
// slice 29; entry edit + remove surface added by CLAUDE-SHROUD-31,
// slice 31; entry filter added by CLAUDE-SHROUD-32, slice 32;
// passphrase confirmation added by CLAUDE-SHROUD-33, slice 33;
// core-module imports cache-keyed by CLAUDE-SHROUD-48, slice 48).
//
// Slice 31: the core's updateEntry / removeEntry (slice 6) get
// their surfaces here and in the popup. Each entry row gains Edit
// and Remove controls, shown only while unlocked (they are part of
// the entry list renderEntries builds). Edit opens a form filled
// from getEntry() — label, kind, origin and the secret itself, as
// the add form holds them; Save calls updateEntry, Cancel abandons
// the edit, and the edit secret field is cleared on save, on
// cancel, on lock and on forget, exactly like the add form's
// secret field. Remove is two-step: Remove arms a per-entry
// Confirm remove / Cancel pair, and only Confirm calls
// removeEntry — removal is never one-click. A core validation
// error (empty label / secret) surfaces as the normal error text
// and leaves the vault unlocked, mirroring Add.
//
// Slice 29: the core's changePassphrase (slice 6) gets its surface
// here and in the popup. The new-passphrase row and button are
// shown only while the vault is unlocked (renderEntries toggles
// them with the Lock button), the field is cleared on every change
// attempt, on lock and on forget, and a change re-seals the SAME
// entries — it is never a recovery path: a locked vault cannot
// change its passphrase, and there is no way back from a forgotten
// new passphrase.
//
// Slice 33: creating a vault and changing its passphrase now ask
// for the passphrase twice. The core has no recovery by design, so
// a single typo at create time used to seal the vault under a
// passphrase nobody knew, and a typo in the new passphrase at
// change time locked the owner out the same way. Both surfaces
// carry a confirmation field beside each passphrase field; Create
// and Change compare the pair BEFORE the core is called and, on a
// mismatch, create and change nothing and say so. Open never reads
// the confirmation fields — opening proves the passphrase against
// the sealed blob itself. The confirmation fields are cleared
// everywhere the fields they confirm are cleared.
//
// The slice-6 vault core (src/vault.mjs) gets its first surface here:
// an unlock screen and an entry list on the review page. By default
// the surface runs the core over its in-memory storage adapter only —
// the sealed blob lives in this tab's memory and nowhere else, and
// closing or reloading the tab destroys it. Slice 11 adds the
// separately-claimed real storage backend as an explicit opt-in: if
// the user ticks "keep on this device" before creating or opening,
// the surface runs the core over the Web Storage adapter
// (src/storage.mjs) on window.localStorage, so the SEALED BLOB ONLY
// survives a reload on this device. The passphrase is never stored;
// anyone who can read this browser profile can copy the blob, and
// its only protection is the passphrase. The Forget button removes
// the stored blob outright. There is still no network anywhere.
//
// Slice 13 adds the backup slice 11's text promised: the Export
// button downloads the SEALED BLOB ONLY from the storage the
// checkbox picks (and shows it in the backup box), and Restore
// writes a pasted backup back into that storage — refusing to
// overwrite a vault already there, and unlocking nothing. A backup
// never contains the passphrase; anyone with the file still needs
// it, and anyone with both has the vault.
//
// Honesty boundaries, held on screen as well as in code:
// - The entry list renders metadata only (label, kind, origin) from
//   listEntries(). A secret is rendered only after the user clicks
//   that entry's Reveal button, which calls getEntry() explicitly,
//   and it is cleared again on lock, on adding another entry, and on
//   revealing a different entry.
// - Locking calls the core's lock(), which drops the key and every
//   decrypted entry; the surface then clears its own rendered list
//   and any revealed secret, and the passphrase field is cleared on
//   every create / open / lock ATTEMPT, success or failure (slice
//   14). Creating or opening while a vault is unlocked locks the old
//   vault first, and a failed add clears any revealed secret and the
//   typed secret field (slice 14).
// - Everything rendered is textContent-only, so entry data can never
//   inject markup. There is no fetch anywhere in this file.
// - Sample entries are invented by the user in this simulator — the
//   page says, in plain text, never to type a real credential here.

import { createMemoryStorage, createVault, openVault } from "./src/vault.mjs?v=23";
import { createWebStorage } from "./src/storage.mjs?v=1";
import { exportSealedBackup, importSealedBackup } from "./src/backup.mjs?v=6";

const memoryStorage = createMemoryStorage();
// Slice 14 (GROK-60 F5): the Web Storage backend is created LAZILY,
// on first opt-in use, inside a try — reading window.localStorage at
// module load throws when the browser denies site storage, which
// used to kill the whole surface including its in-memory default.
let webStorage = null;
let webStorageDenied = false;
let activeStorage = memoryStorage;
let vault = null;

const statusLine = document.querySelector("#vault-status");
const passphraseInput = document.querySelector("#vault-passphrase");
const passphraseConfirmInput = document.querySelector("#vault-passphrase-confirm");
const createButton = document.querySelector("#vault-create");
const openButton = document.querySelector("#vault-open");
const lockButton = document.querySelector("#vault-lock");
const changeRow = document.querySelector("#vault-change-row");
const newPassphraseInput = document.querySelector("#vault-new-passphrase");
const newPassphraseConfirmInput = document.querySelector("#vault-new-passphrase-confirm");
const changePassphraseButton = document.querySelector("#vault-change-passphrase");
const persistCheckbox = document.querySelector("#vault-persist");
const forgetButton = document.querySelector("#vault-forget");
const backupExportButton = document.querySelector("#vault-backup-export");
const backupRestoreButton = document.querySelector("#vault-backup-restore");
const backupText = document.querySelector("#vault-backup-text");
const entryPanel = document.querySelector("#vault-entry-panel");
const entryList = document.querySelector("#vault-entries");
const revealedBox = document.querySelector("#vault-revealed");
const revealedText = document.querySelector("#vault-revealed-text");
const revealedHideButton = document.querySelector("#vault-revealed-hide");
const labelInput = document.querySelector("#vault-entry-label");
const kindInput = document.querySelector("#vault-entry-kind");
const originInput = document.querySelector("#vault-entry-origin");
const secretInput = document.querySelector("#vault-entry-secret");
const addButton = document.querySelector("#vault-add");
const editPanel = document.querySelector("#vault-entry-edit-panel");
const editLabelInput = document.querySelector("#vault-entry-edit-label");
const editKindInput = document.querySelector("#vault-entry-edit-kind");
const editOriginInput = document.querySelector("#vault-entry-edit-origin");
const editSecretInput = document.querySelector("#vault-entry-edit-secret");
const editSaveButton = document.querySelector("#vault-entry-edit-save");
const editCancelButton = document.querySelector("#vault-entry-edit-cancel");
const filterInput = document.querySelector("#vault-entry-filter");
const filterCount = document.querySelector("#vault-filter-count");

// Slice 31: which entry is being edited, and which entry's removal
// is armed awaiting its confirm step. Both live only while the
// vault is unlocked; renderEntries() and lock() reset them.
let editingId = null;
let removeConfirmId = null;

function clearEditForm() {
  editingId = null;
  editLabelInput.value = "";
  editOriginInput.value = "";
  editSecretInput.value = "";
  editPanel.hidden = true;
}

const DENIAL_NOTE = "Site storage is denied in this browser, so the \u201ckeep on this device\u201d opt-in is unavailable; the vault works in this tab's memory only.";

function setStatus(text) {
  // CLAUDE-SHROUD-20 (GROK-63 F3): while storage is denied, keep the
  // denial note attached to whatever status replaces it — slice 14
  // set the note inside getWebStorage() and the calling action's own
  // status overwrote it in the same tick, so the user never saw it.
  statusLine.textContent =
    webStorageDenied && !text.includes("denied") ? `${text} ${DENIAL_NOTE}` : text;
}

// Slice 36: a revealed secret auto-hides 30 seconds after Reveal.
// Slice 34's Hide button is the manual way off the screen; this is
// the backstop for a secret left showing on an unattended screen.
// The timer is per-reveal: revealing (again, or another entry)
// restarts it, and anything that clears the box — Hide, lock, a
// re-render — cancels it via clearRevealed().
const REVEAL_AUTO_HIDE_MS = 30_000;
let revealAutoHideTimer = null;

function cancelRevealAutoHide() {
  if (revealAutoHideTimer !== null) {
    clearTimeout(revealAutoHideTimer);
    revealAutoHideTimer = null;
  }
}

function scheduleRevealAutoHide() {
  cancelRevealAutoHide();
  revealAutoHideTimer = setTimeout(clearRevealed, REVEAL_AUTO_HIDE_MS);
}

function clearRevealed() {
  cancelRevealAutoHide();
  revealedText.textContent = "";
  revealedBox.hidden = true;
}

// Slice 37: an unlocked vault locks itself after 60 seconds
// without activity. Slice 36 hides a revealed secret when the
// user walks away; this closes the vault itself. Activity is a
// pointer press or a key press anywhere on this surface: each
// one restarts the minute while the vault is unlocked. The
// timer fires the same lock() the Lock button uses — with its
// auto flag, so the status says the vault locked itself — and
// every path that locks or drops the vault (Lock, Forget, an
// external change) cancels it: lock() cancels it first, and the
// locked branch of renderEntries() cancels it again, so no
// stale timer can fire into a later session and lock a vault
// that was just opened.
const IDLE_AUTO_LOCK_MS = 60_000;
let idleAutoLockTimer = null;

function cancelIdleAutoLock() {
  if (idleAutoLockTimer !== null) {
    clearTimeout(idleAutoLockTimer);
    idleAutoLockTimer = null;
  }
}

function scheduleIdleAutoLock() {
  cancelIdleAutoLock();
  if (!vault || !vault.isUnlocked()) return;
  idleAutoLockTimer = setTimeout(() => lock(true), IDLE_AUTO_LOCK_MS);
}

function noteVaultActivity() {
  if (vault && vault.isUnlocked()) scheduleIdleAutoLock();
}

// Slice 32: the entry filter matches the metadata listEntries()
// returns — label, kind and origin — and nothing else. It never
// calls getEntry(), so filtering can never surface a secret, and
// it is view-only: it changes which rows render, never the vault.
function entryMatchesFilter(entry) {
  const needle = filterInput.value.trim().toLowerCase();
  if (!needle) return true;
  return (
    entry.label.toLowerCase().includes(needle) ||
    entry.kind.toLowerCase().includes(needle) ||
    (entry.origin ?? "").toLowerCase().includes(needle)
  );
}

function renderEntries() {
  entryList.replaceChildren();
  clearRevealed();
  if (!vault || !vault.isUnlocked()) {
    cancelIdleAutoLock();
    entryPanel.hidden = true;
    lockButton.hidden = true;
    changeRow.hidden = true;
    changePassphraseButton.hidden = true;
    clearEditForm();
    removeConfirmId = null;
    filterInput.value = "";
    filterCount.hidden = true;
    return;
  }
  entryPanel.hidden = false;
  lockButton.hidden = false;
  changeRow.hidden = false;
  changePassphraseButton.hidden = false;
  const entries = vault.listEntries();
  if (entries.length === 0) {
    filterCount.hidden = true;
    const li = document.createElement("li");
    li.textContent = "No entries yet. Add an invented sample entry below.";
    entryList.append(li);
    return;
  }
  // Slice 32: apply the metadata filter. The count line says how
  // many of the vault's entries are showing whenever a filter is
  // typed; with no filter it stays hidden and every entry renders.
  const visible = entries.filter(entryMatchesFilter);
  filterCount.hidden = filterInput.value.trim() === "";
  filterCount.textContent =
    `Showing ${visible.length} of ${entries.length} entries — the filter matches label, kind and origin only, never secrets.`;
  if (visible.length === 0) {
    const li = document.createElement("li");
    li.textContent = "No entries match your filter. Clear the filter to see every entry.";
    entryList.append(li);
    return;
  }
  for (const entry of visible) {
    const li = document.createElement("li");
    li.textContent =
      `${entry.label} — ${entry.kind}` +
      (entry.origin ? ` — ${entry.origin}` : " — (no origin)");
    const reveal = document.createElement("button");
    reveal.type = "button";
    reveal.className = "button vault-reveal";
    reveal.textContent = "Reveal secret (simulated)";
    reveal.addEventListener("click", () => {
      const full = vault.getEntry(entry.id);
      revealedText.textContent = full ? full.secret : "";
      revealedBox.hidden = !full;
      if (full) scheduleRevealAutoHide();
    });
    li.append(" ", reveal);
    const edit = document.createElement("button");
    edit.type = "button";
    edit.className = "button vault-edit";
    edit.textContent = "Edit (simulated)";
    edit.addEventListener("click", () => {
      const full = vault.getEntry(entry.id);
      if (full) startEdit(full);
    });
    li.append(" ", edit);
    if (removeConfirmId === entry.id) {
      const confirmRemove = document.createElement("button");
      confirmRemove.type = "button";
      confirmRemove.className = "button vault-remove-confirm";
      confirmRemove.textContent = "Confirm remove (simulated)";
      confirmRemove.addEventListener("click", () => {
        if (removeConfirmId === entry.id) removeEntry(entry.id);
      });
      li.append(" ", confirmRemove);
      const cancelRemove = document.createElement("button");
      cancelRemove.type = "button";
      cancelRemove.className = "button vault-remove-cancel";
      cancelRemove.textContent = "Cancel remove (simulated)";
      cancelRemove.addEventListener("click", () => {
        removeConfirmId = null;
        renderEntries();
      });
      li.append(" ", cancelRemove);
    } else {
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "button vault-remove";
      remove.textContent = "Remove (simulated)";
      remove.addEventListener("click", () => {
        removeConfirmId = entry.id;
        renderEntries();
      });
      li.append(" ", remove);
    }
    entryList.append(li);
  }
}

function startEdit(full) {
  if (!vault || !vault.isUnlocked()) return;
  editingId = full.id;
  // CLAUDE-SHROUD-38 (GROK-72 F2): disarming a Remove on another
  // row must re-render, or its Confirm/Cancel pair stays on screen
  // while the state says nothing is armed. renderEntries() does
  // not touch the edit panel while unlocked, so the panel opened
  // below stays open.
  removeConfirmId = null;
  renderEntries();
  editLabelInput.value = full.label;
  editKindInput.value = full.kind;
  editOriginInput.value = full.origin ?? "";
  editSecretInput.value = full.secret;
  editPanel.hidden = false;
  clearRevealed();
}

function cancelEdit() {
  clearEditForm();
}

async function saveEdit() {
  if (!vault || !vault.isUnlocked() || editingId === null) return;
  try {
    await vault.updateEntry(editingId, {
      kind: editKindInput.value,
      label: editLabelInput.value,
      secret: editSecretInput.value,
      origin: editOriginInput.value || null,
    });
    clearEditForm();
    setStatus("Entry updated and sealed into the vault. The list below shows its metadata only — its secret stays inside the ciphertext until you reveal it.");
    renderEntries();
  } catch (error) {
    clearRevealed();
    editSecretInput.value = "";
    setStatus(`Could not update the entry: ${error.message}`);
  }
}

async function removeEntry(id) {
  if (!vault || !vault.isUnlocked()) return;
  removeConfirmId = null;
  try {
    await vault.removeEntry(id);
    if (editingId === id) clearEditForm();
    setStatus("Entry removed from the vault. The removal is sealed — the entry is gone from the stored vault too.");
    renderEntries();
  } catch (error) {
    clearRevealed();
    setStatus(`Could not remove the entry: ${error.message}`);
    renderEntries();
  }
}

function getWebStorage() {
  if (webStorage || webStorageDenied) return webStorage;
  try {
    webStorage = createWebStorage({ backend: window.localStorage });
  } catch {
    webStorageDenied = true;
    persistCheckbox.checked = false;
    persistCheckbox.disabled = true;
    setStatus(DENIAL_NOTE);
  }
  return webStorage;
}

// CLAUDE-SHROUD-20 (GROK-63 F1): there is deliberately no
// pickStorage() any more. Create / Open used to call it BEFORE the
// attempt, so even a FAILED attempt rebound activeStorage — Lock then
// claimed a stored blob that did not exist and Forget dropped an
// in-memory vault while saying it was untouched (the GROK-62 F2 class,
// which slice 18 fixed for the backup buttons only). Create / Open now
// compute the candidate with backupStorage() and assign activeStorage
// only after the call succeeds, next to `vault = next`.

// The backup buttons get their OWN storage choice (CLAUDE-SHROUD-18,
// fixing GROK-62 F2): they must not rebind activeStorage, or Lock /
// Forget would afterwards describe — and act on — a storage the open
// vault does not live in.
function backupStorage() {
  return persistCheckbox.checked ? (getWebStorage() ?? memoryStorage) : memoryStorage;
}

function storageModeText() {
  return webStorage && activeStorage === webStorage
    ? "Its sealed blob is kept on this device (this browser's local storage) so it survives a reload; the passphrase was never stored."
    : "Nothing was stored anywhere: the sealed blob lives in this tab's memory only.";
}

async function create() {
  // Slice 33: the confirmation is compared BEFORE the core runs —
  // a mismatch creates nothing, so no vault is ever sealed under a
  // mistyped passphrase.
  if (passphraseConfirmInput.value !== passphraseInput.value) {
    passphraseInput.value = "";
    passphraseConfirmInput.value = "";
    setStatus("Could not create the vault: the passphrase and its confirmation do not match, so nothing was created. Type the same invented passphrase in both fields.");
    return;
  }
  try {
    const target = backupStorage();
    const next = await createVault({ passphrase: passphraseInput.value, storage: target });
    if (vault) vault.lock();
    vault = next;
    activeStorage = target;
    setStatus(`Vault created and unlocked. ${storageModeText()}`);
    renderEntries();
    scheduleIdleAutoLock();
  } catch (error) {
    setStatus(`Could not create the vault: ${error.message}`);
  } finally {
    passphraseInput.value = "";
    passphraseConfirmInput.value = "";
  }
}

async function open() {
  try {
    const target = backupStorage();
    const next = await openVault({ passphrase: passphraseInput.value, storage: target });
    if (vault) vault.lock();
    vault = next;
    activeStorage = target;
    setStatus(`Vault unlocked. A wrong passphrase would have unlocked nothing. ${storageModeText()}`);
    renderEntries();
    scheduleIdleAutoLock();
  } catch (error) {
    setStatus(`Could not open the vault: ${error.message}`);
  } finally {
    passphraseInput.value = "";
    passphraseConfirmInput.value = "";
  }
}

function forget() {
  passphraseInput.value = "";
  newPassphraseInput.value = "";
  passphraseConfirmInput.value = "";
  newPassphraseConfirmInput.value = "";
  secretInput.value = "";
  editSecretInput.value = "";
  filterInput.value = "";
  if (!webStorage) {
    // No Web Storage backend exists (denied, or never available):
    // nothing is stored on this device, so there is nothing to remove
    // — and the in-memory vault is genuinely untouched (GROK-63 F3:
    // this path used to claim a stored vault was removed).
    setStatus("Nothing is stored on this device to forget: no site storage is in use, so no sealed blob was removed. A vault held only in this tab's memory is untouched.");
    renderEntries();
    return;
  }
  // Read before clearing (CLAUDE-SHROUD-26, fixing GROK-66 F2): with
  // storage allowed but nothing ever stored, the old code still
  // announced a removal that never happened.
  const hadStoredBlob = webStorage.read() !== null;
  webStorage.clear();
  if (activeStorage === webStorage && vault) {
    vault.lock();
    vault = null;
  }
  setStatus(hadStoredBlob
    ? "The vault stored on this device was removed. A vault held only in this tab's memory is untouched; a stored vault is gone for good unless you kept your own backup of its sealed blob."
    : "Nothing was stored on this device, so nothing was removed. A vault held only in this tab's memory is untouched.");
  renderEntries();
}

function lock(auto = false) {
  cancelIdleAutoLock();
  if (vault) vault.lock();
  passphraseInput.value = "";
  newPassphraseInput.value = "";
  passphraseConfirmInput.value = "";
  newPassphraseConfirmInput.value = "";
  secretInput.value = "";
  editSecretInput.value = "";
  filterInput.value = "";
  const lead = auto
    ? "Vault auto-locked after 1 minute without activity: the key and every decrypted entry were dropped from memory."
    : "Vault locked: the key and every decrypted entry were dropped from memory.";
  setStatus(webStorage && activeStorage === webStorage
    ? `${lead} The sealed blob stays stored on this device, so you can open it again with the same passphrase — or remove it for good with the Forget button.`
    : `${lead} The sealed blob stays in this tab's memory, so you can open it again with the same passphrase — reloading the tab destroys it.`);
  renderEntries();
}

async function changePassphrase() {
  if (!vault || !vault.isUnlocked()) return;
  // Slice 33: same confirmation rule as Create — a mismatch
  // changes nothing, and the vault keeps its current passphrase.
  if (newPassphraseConfirmInput.value !== newPassphraseInput.value) {
    newPassphraseInput.value = "";
    newPassphraseConfirmInput.value = "";
    setStatus("Could not change the passphrase: the new passphrase and its confirmation do not match, so nothing was changed — the vault still opens with its current passphrase. Type the same new passphrase in both fields.");
    renderEntries();
    return;
  }
  try {
    await vault.changePassphrase(newPassphraseInput.value);
    setStatus(`Passphrase changed: the vault was re-sealed under the new passphrase with a fresh salt, and its entries are unchanged. The old passphrase no longer opens it. ${storageModeText()}`);
  } catch (error) {
    setStatus(`Could not change the passphrase: ${error.message}`);
  } finally {
    newPassphraseInput.value = "";
    newPassphraseConfirmInput.value = "";
  }
  renderEntries();
}

async function addEntry() {
  if (!vault || !vault.isUnlocked()) return;
  try {
    await vault.addEntry({
      kind: kindInput.value,
      label: labelInput.value,
      secret: secretInput.value,
      origin: originInput.value || null,
    });
    labelInput.value = "";
    originInput.value = "";
    secretInput.value = "";
    setStatus("Entry sealed into the vault. The list below shows its metadata only — its secret stays inside the ciphertext until you reveal it.");
    renderEntries();
  } catch (error) {
    clearRevealed();
    secretInput.value = "";
    setStatus(`Could not add the entry: ${error.message}`);
  }
}

async function exportBackup() {
  try {
    const text = await exportSealedBackup(backupStorage());
    backupText.value = text;
    const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "moonshroud-vault-backup.json";
    link.click();
    URL.revokeObjectURL(url);
    setStatus("Sealed backup downloaded and shown in the backup box. It is ciphertext only — the passphrase is not in it — but anyone with the file and the passphrase has the vault, so keep the file like a secret.");
  } catch (error) {
    setStatus(`Could not export a backup: ${error.message}`);
  }
}

async function restoreBackup() {
  try {
    const target = backupStorage();
    await importSealedBackup(target, backupText.value);
    backupText.value = "";
    setStatus(webStorage && target === webStorage
      ? "Backup restored into this device's local storage (the storage picked above). Nothing was unlocked — open the vault with its passphrase as usual."
      : "Backup restored into this tab's memory only (the storage picked above holds nothing on this device). Nothing was unlocked — open the vault with its passphrase as usual.");
  } catch (error) {
    setStatus(`Could not restore the backup: ${error.message}`);
  }
}

// CLAUDE-SHROUD-20 (GROK-63 F3): probe site storage once at load, so
// a denial disables the opt-in up front instead of surfacing only on
// first opt-in use (and being overwritten in the same tick).
getWebStorage();

createButton.addEventListener("click", create);
openButton.addEventListener("click", open);
lockButton.addEventListener("click", () => lock());
forgetButton.addEventListener("click", forget);
backupExportButton.addEventListener("click", exportBackup);
backupRestoreButton.addEventListener("click", restoreBackup);
addButton.addEventListener("click", addEntry);
editSaveButton.addEventListener("click", saveEdit);
editCancelButton.addEventListener("click", cancelEdit);
changePassphraseButton.addEventListener("click", changePassphrase);
filterInput.addEventListener("input", renderEntries);
// Slice 34: Hide is the one explicit way to take a revealed secret
// back off the screen — it runs clearRevealed() only: the vault
// stays unlocked, the entry list stays rendered, nothing else moves.
revealedHideButton.addEventListener("click", clearRevealed);
// Slice 37: activity anywhere on the surface restarts the idle
// auto-lock minute while the vault is unlocked.
document.addEventListener("pointerdown", noteVaultActivity);
document.addEventListener("keydown", noteVaultActivity);

setStatus("No vault yet in this tab. Create one with an invented passphrase, or open the one you created earlier in this tab session.");
renderEntries();
