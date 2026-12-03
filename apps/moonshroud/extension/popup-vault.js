// Vault surface for the Moonshroud extension popup (CLAUDE-SHROUD-8,
// slice 8; vault-surface fixes from GROK-60 added by
// CLAUDE-SHROUD-14, slice 14; sealed-blob backup + restore added by
// CLAUDE-SHROUD-15, slice 15; persistent storage added by
// CLAUDE-SHROUD-17, slice 17; change-passphrase surface added by
// CLAUDE-SHROUD-30, slice 30 — the external-change status only
// claims a lock when this window actually had a vault open
// (GROK-68 F4). CLAUDE-SHROUD-31, slice 31 — the core's
// updateEntry / removeEntry (slice 6) get their surfaces here and
// on the review page: per-entry Edit and Remove controls inside
// the unlocked-only panel, an edit form filled from getEntry()
// whose secret field is cleared on save, on cancel, on lock, on
// forget and on an external change, and a two-step Remove.
// CLAUDE-SHROUD-33, slice 33 — passphrase confirmation: Create and
// Change compare a confirmation field against the passphrase field
// BEFORE the core is called; a mismatch creates and changes
// nothing and says so (the core has no recovery, so a typo used to
// seal the vault under an unknown passphrase). Open never reads
// the confirmation fields. Both are cleared everywhere the fields
// they confirm are cleared, the external-change handler included.
// CLAUDE-SHROUD-48, slice 48 — the core-module imports below carry
// a ?v= cache key (GROK-74 F7), pinned by the root cache-key guard.
// (Remove → Confirm remove / Cancel) that is never one-click.
// Edit and Remove flush like Add and changePassphrase: if the
// flush fails, the change did not land (the adapter rolls its
// cache back to the stored blob), so this window locks its copy
// and says the stored vault is unchanged. A core validation error
// (empty label / secret) is NOT a flush failure: it surfaces as
// the normal error text and the vault stays unlocked, exactly as
// Add handles it. CLAUDE-SHROUD-29, slice 29 — the core's changePassphrase (slice 6)
// re-seals the SAME entries under a new passphrase with a fresh
// salt, from inside the unlocked-only entry panel; the field is
// cleared on every change attempt, on lock, on forget and when
// another window changes the vault; if the re-sealed blob's flush
// fails, the change did not land (the adapter rolls its cache back
// to the stored blob), so this window locks its copy and says the
// OLD passphrase still opens the stored vault). The slice-7 vault surface (../../vault-ui.js on the review
// page) comes to the popup: the same slice-6 core (./src/vault.mjs).
// Since slice 17 the popup persists the vault's SEALED BLOB ONLY in
// the extension's own storage area, through the write-through cache
// adapter (./src/chrome-storage.mjs) — that is what the manifest's
// first and only permission, "storage", is for. Still no host
// access, no content scripts, no background worker, and no network.
// The blob is ciphertext only: anyone who can read this browser
// profile's extension storage can copy it, and its only protection
// is the passphrase. If the extension storage area is unavailable
// (the popup opened outside an extension context), the surface
// falls back to the in-memory adapter and says so on screen: then
// the blob lives in this popup's memory only and closing the popup
// destroys it.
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
//   every create / open / lock.
// - Everything rendered is textContent-only, so entry data can never
//   inject markup. There is no fetch anywhere in this file.
// - Sample entries are invented by the user in this simulator — the
//   popup says, in plain text, never to type a real credential here.

import { exportSealedBackup, importSealedBackup } from "./src/backup.mjs?v=7";
import { createChromeStorageCache } from "./src/chrome-storage.mjs?v=17";
import { createMemoryStorage, createVault, openVault } from "./src/vault.mjs?v=28";

// Persistent when the extension storage area is there, in-memory
// fallback (with the fallback stated on screen) when it is not.
// Since CLAUDE-SHROUD-24 (GROK-65 F1) the adapter follows
// chrome.storage.onChanged and the guarded actions re-read the area
// first (storage.refresh), so two open popup instances cannot
// silently diverge: when another window replaces or removes the
// stored blob, this window locks and drops its open vault and says
// so, instead of opening a forgotten vault or re-persisting a stale
// one.
let storage = createMemoryStorage();
let persistent = false;
try {
  const area = globalThis.chrome?.storage?.local;
  if (area) {
    storage = await createChromeStorageCache({
      area,
      // CLAUDE-SHROUD-135: the area above is chrome.storage.local,
      // and the global onChanged fires for every area — name this
      // adapter's area so events from another area (sync, session,
      // managed) are never judged as this vault's changes.
      areaName: "local",
      onChanged: globalThis.chrome?.storage?.onChanged,
      onExternalChange: (next) => {
        // CLAUDE-SHROUD-30 (GROK-68 F4): the status must not claim
        // a lock that never happened — a window with no vault open
        // had nothing to lock or drop, so it says only that the
        // stored vault changed (or was removed) elsewhere.
        passphraseInput.value = "";
        newPassphraseInput.value = "";
        passphraseConfirmInput.value = "";
        newPassphraseConfirmInput.value = "";
        secretInput.value = "";
        editSecretInput.value = "";
        if (!vault) {
          setStatus(next === null
            ? "The vault stored here was removed in another Moonshroud window. Nothing was open in this window, so nothing was locked."
            : "The vault stored here was changed in another Moonshroud window. Nothing was open in this window, so nothing was locked — open the vault to use the one now stored.");
          renderEntries();
          return;
        }
        vault.lock();
        vault = null;
        setStatus("The vault was changed in another Moonshroud window, so this window's copy was locked and dropped. Open the vault again to use the one now stored.");
        renderEntries();
      },
    });
    persistent = true;
  }
} catch {
  storage = createMemoryStorage();
  persistent = false;
}
const where = () =>
  persistent
    ? "the extension storage area on this device (sealed blob only)"
    : "this popup's memory only (extension storage unavailable here)";

let vault = null;

const statusLine = document.querySelector("#pv-status");
const passphraseInput = document.querySelector("#pv-passphrase");
const passphraseConfirmInput = document.querySelector("#pv-passphrase-confirm");
const createButton = document.querySelector("#pv-create");
const openButton = document.querySelector("#pv-open");
const lockButton = document.querySelector("#pv-lock");
const entryPanel = document.querySelector("#pv-panel");
const entryList = document.querySelector("#pv-entries");
const revealedBox = document.querySelector("#pv-revealed");
const revealedText = document.querySelector("#pv-revealed-text");
const revealedHideButton = document.querySelector("#pv-revealed-hide");
const labelInput = document.querySelector("#pv-entry-label");
const kindInput = document.querySelector("#pv-entry-kind");
const originInput = document.querySelector("#pv-entry-origin");
const secretInput = document.querySelector("#pv-entry-secret");
const addButton = document.querySelector("#pv-add");
const editPanel = document.querySelector("#pv-entry-edit-panel");
const editLabelInput = document.querySelector("#pv-entry-edit-label");
const editKindInput = document.querySelector("#pv-entry-edit-kind");
const editOriginInput = document.querySelector("#pv-entry-edit-origin");
const editSecretInput = document.querySelector("#pv-entry-edit-secret");
const editSaveButton = document.querySelector("#pv-entry-edit-save");
const editCancelButton = document.querySelector("#pv-entry-edit-cancel");
const filterInput = document.querySelector("#pv-entry-filter");
const filterCount = document.querySelector("#pv-filter-count");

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
const newPassphraseInput = document.querySelector("#pv-new-passphrase");
const newPassphraseConfirmInput = document.querySelector("#pv-new-passphrase-confirm");
const changePassphraseButton = document.querySelector("#pv-change-passphrase");
const backupExportButton = document.querySelector("#pv-backup-export");
const backupRestoreButton = document.querySelector("#pv-backup-restore");
const backupText = document.querySelector("#pv-backup-text");
const forgetButton = document.querySelector("#pv-forget");

function setStatus(text) {
  statusLine.textContent = text;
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
    clearEditForm();
    removeConfirmId = null;
    filterInput.value = "";
    filterCount.hidden = true;
    return;
  }
  entryPanel.hidden = false;
  lockButton.hidden = false;
  const entries = vault.listEntries();
  if (entries.length === 0) {
    filterCount.hidden = true;
    const li = document.createElement("li");
    li.textContent = "No entries yet. Add an invented sample entry below.";
    entryList.append(li);
    return;
  }
  // Slice 32: apply the metadata filter (see vault-ui.js).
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
    edit.textContent = "Edit (simulated)";
    edit.addEventListener("click", () => {
      const full = vault.getEntry(entry.id);
      if (full) startEdit(full);
    });
    li.append(" ", edit);
    if (removeConfirmId === entry.id) {
      const confirmRemove = document.createElement("button");
      confirmRemove.type = "button";
      confirmRemove.textContent = "Confirm remove (simulated)";
      confirmRemove.addEventListener("click", () => {
        if (removeConfirmId === entry.id) removeEntry(entry.id);
      });
      li.append(" ", confirmRemove);
      const cancelRemove = document.createElement("button");
      cancelRemove.type = "button";
      cancelRemove.textContent = "Cancel remove (simulated)";
      cancelRemove.addEventListener("click", () => {
        removeConfirmId = null;
        renderEntries();
      });
      li.append(" ", cancelRemove);
    } else {
      const remove = document.createElement("button");
      remove.type = "button";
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
  // CLAUDE-SHROUD-38 (GROK-72 F2): same fix as the review page —
  // re-render after disarming a Remove on another row, keeping
  // the edit panel opened below open.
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
  } catch (error) {
    // A core validation error is not a flush failure (mirrors
    // addEntry): the vault stays unlocked and nothing was sealed.
    clearRevealed();
    editSecretInput.value = "";
    if (!vault) { renderEntries(); return; }
    setStatus(`Could not update the entry: ${error.message}`);
    return;
  }
  clearEditForm();
  try {
    await storage.flush?.();
  } catch (error) {
    // Same rule as addEntry's flush failure (CLAUDE-SHROUD-24,
    // GROK-65 F2): the edit never landed in storage and the adapter
    // has rolled its cache back to the stored blob, so lock this
    // window's copy rather than let it diverge — the stored vault
    // is unchanged and still holds the entry as it was.
    if (vault) vault.lock();
    setStatus(`Could not update the entry: saving it failed (${error.message}). The change did not land — the stored vault is unchanged — and the vault was locked, so open it again to continue.`);
    renderEntries();
    return;
  }
  setStatus("Entry updated and sealed into the vault. The list below shows its metadata only — its secret stays inside the ciphertext until you reveal it.");
  renderEntries();
}

async function removeEntry(id) {
  if (!vault || !vault.isUnlocked()) return;
  removeConfirmId = null;
  try {
    await vault.removeEntry(id);
  } catch (error) {
    clearRevealed();
    if (!vault) { renderEntries(); return; }
    setStatus(`Could not remove the entry: ${error.message}`);
    renderEntries();
    return;
  }
  if (editingId === id) clearEditForm();
  try {
    await storage.flush?.();
  } catch (error) {
    // Same rule as saveEdit's flush failure: the removal never
    // landed, the adapter rolled its cache back to the stored
    // blob, and the stored vault still holds the entry — lock
    // this window's copy so it cannot diverge from storage.
    if (vault) vault.lock();
    setStatus(`Could not remove the entry: saving the removal failed (${error.message}). The change did not land — the stored vault is unchanged and still holds the entry — and the vault was locked, so open it again to continue.`);
    renderEntries();
    return;
  }
  setStatus("Entry removed from the vault. The removal is sealed — the entry is gone from the stored vault too.");
  renderEntries();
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
    // Re-read the area first (CLAUDE-SHROUD-24, GROK-65 F1): the
    // core's "storage already holds a vault" refusal must judge the
    // area as it is now, not this window's possibly stale cache.
    await storage.refresh?.();
    const next = await createVault({ passphrase: passphraseInput.value, storage });
    try {
      // Flush BEFORE the new vault becomes this window's vault
      // (CLAUDE-SHROUD-24, GROK-65 F2): if the write does not land,
      // the unlocked object is locked and dropped instead of
      // staying bound while storage holds nothing.
      await storage.flush?.();
    } catch (error) {
      next.lock();
      throw error;
    }
    if (vault) vault.lock();
    vault = next;
    setStatus(`Vault created and unlocked. Its sealed blob is kept in ${where()}; nothing was sent anywhere.`);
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
    await storage.refresh?.();
    const next = await openVault({ passphrase: passphraseInput.value, storage });
    if (vault) vault.lock();
    vault = next;
    setStatus("Vault unlocked. A wrong passphrase would have unlocked nothing.");
    renderEntries();
    scheduleIdleAutoLock();
  } catch (error) {
    setStatus(`Could not open the vault: ${error.message}`);
  } finally {
    passphraseInput.value = "";
    passphraseConfirmInput.value = "";
  }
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
  setStatus(persistent
    ? `${lead} The sealed blob stays in the extension storage area, so you can open it again with the same passphrase after closing the popup — Forget removes it for good.`
    : `${lead} The sealed blob stays in this popup's memory, so you can open it again with the same passphrase while the popup stays open — closing the popup destroys it.`);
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
  } catch (error) {
    clearRevealed();
    secretInput.value = "";
    if (!vault) { renderEntries(); return; }
    setStatus(`Could not add the entry: ${error.message}`);
    return;
  }
  labelInput.value = "";
  originInput.value = "";
  secretInput.value = "";
  try {
    await storage.flush?.();
  } catch (error) {
    // CLAUDE-SHROUD-24 (GROK-65 F2): the entry never landed in
    // storage, so it must not linger in the open vault either —
    // before this fix it stayed listed and the next successful
    // write persisted it. Locking drops the key and every
    // decrypted entry, the unsaved one included; the stored vault
    // is exactly the one the area holds.
    if (vault) vault.lock();
    setStatus(`Could not add the entry: saving it failed (${error.message}). The entry did not land, and the vault was locked so the unsaved entry is gone with the key — open the vault again to continue.`);
    renderEntries();
    return;
  }
  setStatus("Entry sealed into the vault. The list below shows its metadata only — its secret stays inside the ciphertext until you reveal it.");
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
  } catch (error) {
    if (!vault) return;
    setStatus(`Could not change the passphrase: ${error.message}`);
    return;
  } finally {
    newPassphraseInput.value = "";
    newPassphraseConfirmInput.value = "";
  }
  try {
    await storage.flush?.();
  } catch (error) {
    // Same rule as addEntry's flush failure (CLAUDE-SHROUD-24,
    // GROK-65 F2): the re-sealed blob never landed, and the adapter
    // has rolled its cache back to the stored blob — which still
    // opens with the OLD passphrase. This window's in-memory copy
    // now holds the new key, so lock it rather than let it diverge
    // from what is stored.
    if (vault) vault.lock();
    setStatus(`Could not change the passphrase: saving the re-sealed vault failed (${error.message}). The change did not land — the stored vault still opens with the old passphrase — and this window's copy was locked, so open it again with the old passphrase.`);
    renderEntries();
    return;
  }
  setStatus("Passphrase changed: the vault was re-sealed under the new passphrase with a fresh salt, and its entries are unchanged. The old passphrase no longer opens it.");
  renderEntries();
}

async function exportBackup() {
  try {
    // Same stale-cache guard as Create / Open / Restore / Forget
    // (CLAUDE-SHROUD-24, GROK-65 F1) — Export was the one guarded
    // action missing it (CLAUDE-SHROUD-77). Over the
    // chrome-storage adapter, read() is this instance's
    // synchronous cache, so slice 75's double re-read inside
    // exportSealedBackup all read that same cache: a replacement
    // another window committed whose change event this instance
    // missed was invisible to them, and the export handed out a
    // backup of the stale cached vault while the area held the
    // replacement. Re-read the area first, so the backup is of
    // the vault actually stored. (The review page needs no such
    // step: its Web Storage adapter reads the backend live on
    // every read, so slice 75's re-reads are real reads there.)
    await storage.refresh?.();
    backupText.value = await exportSealedBackup(storage);
    setStatus("Sealed backup shown in the backup box. It is ciphertext only — the passphrase is not in it — but anyone with the text and the passphrase has the vault, so keep it like a secret. A backup is your copy outside this device profile: if this profile is lost or you forget the vault here, a copied backup is the only way back in.");
  } catch (error) {
    setStatus(`Could not export a backup: ${error.message}`);
  }
}

async function restoreBackup() {
  try {
    // Same stale-cache guard as Create (CLAUDE-SHROUD-24, GROK-65
    // F1): Restore's "never overwrite a stored vault" check judges
    // the area as it is now.
    await storage.refresh?.();
    await importSealedBackup(storage, backupText.value);
  } catch (error) {
    setStatus(`Could not restore the backup: ${error.message}`);
    return;
  }
  try {
    await storage.flush?.();
  } catch (error) {
    // CLAUDE-SHROUD-22 (GROK-64 F1): the write never landed, so the
    // restore did not happen — say so, instead of leaving a blob
    // that blocks a retry and opens in-session while existing
    // nowhere on disk. CLAUDE-SHROUD-28 (GROK-67 F1): there is NO
    // explicit clear here any more. The chrome-storage adapter
    // already rolls its cache back to the last persisted value on
    // a failed flush, and since slice 24 that value can be another
    // window's vault (the onChanged follower adopts it) — an
    // unconditional clear + flush would remove THAT vault from
    // the storage area. The adapter's rollback alone is correct:
    // this restore's blob is gone, whatever the area actually
    // holds is kept.
    setStatus(`Could not restore the backup: saving it failed (${error.message}). The restore did not land — nothing was kept, and you can try again.`);
    return;
  }
  backupText.value = "";
  setStatus(`Backup restored into ${where()}. Nothing was unlocked — open the vault with its passphrase as usual.`);
}

// CLAUDE-SHROUD-47 (GROK-74 F1): a second Forget click while one
// is still in flight is ignored. Two forgets inside one storage
// round-trip each refreshed, read the still-stored blob and
// cleared; the second clear queued behind the first remove, and
// its status then claimed nothing was stored even though the
// first click had just removed the blob. (The adapter now also
// refuses to queue the second clear's unechoable echo — the two
// fixes close the same sequence at both layers.)
let forgetInFlight = false;

async function forget() {
  if (forgetInFlight) return;
  forgetInFlight = true;
  if (vault) vault.lock();
  vault = null;
  // CLAUDE-SHROUD-35 (GROK-71 F3): read what is stored BEFORE
  // clearing, after a refresh — mirroring the review page's
  // slice-26 fix (GROK-66 F2). The popup always claimed a blob was
  // removed, even when nothing was stored; that no-op clear was
  // also the trigger for GROK-71 F2's stale echo entry.
  let hadStoredBlob = false;
  try {
    await storage.refresh?.();
    hadStoredBlob = storage.read() !== null;
  } catch {
    hadStoredBlob = storage.read() !== null;
  }
  storage.clear();
  try {
    await storage.flush?.();
    setStatus(hadStoredBlob
      ? (persistent
        ? "Forgotten: the sealed blob was removed from the extension storage area. Nothing short of a backup you made yourself can bring this vault back."
        : "Forgotten: the sealed blob was removed from this popup's memory.")
      : "Forgotten: nothing was stored, so nothing was removed.");
  } catch (error) {
    setStatus(`Could not remove the stored blob: ${error.message}`);
  }
  passphraseInput.value = "";
  newPassphraseInput.value = "";
  passphraseConfirmInput.value = "";
  newPassphraseConfirmInput.value = "";
  secretInput.value = "";
  editSecretInput.value = "";
  filterInput.value = "";
  renderEntries();
  forgetInFlight = false;
}

createButton.addEventListener("click", create);
openButton.addEventListener("click", open);
lockButton.addEventListener("click", () => lock());
addButton.addEventListener("click", addEntry);
editSaveButton.addEventListener("click", saveEdit);
editCancelButton.addEventListener("click", cancelEdit);
changePassphraseButton.addEventListener("click", changePassphrase);
backupExportButton.addEventListener("click", exportBackup);
backupRestoreButton.addEventListener("click", restoreBackup);
forgetButton.addEventListener("click", forget);
filterInput.addEventListener("input", renderEntries);
// Slice 34: Hide is the one explicit way to take a revealed secret
// back off the screen — it runs clearRevealed() only: the vault
// stays unlocked, the entry list stays rendered, nothing else moves.
revealedHideButton.addEventListener("click", clearRevealed);
// Slice 37: activity anywhere on the surface restarts the idle
// auto-lock minute while the vault is unlocked.
document.addEventListener("pointerdown", noteVaultActivity);
document.addEventListener("keydown", noteVaultActivity);

setStatus(persistent
  ? "The vault's sealed blob persists in the extension storage area on this device. Create a vault with an invented passphrase, or open the one stored here."
  : "Extension storage is unavailable here, so a vault in this popup lives in this popup's memory only and closing the popup destroys it. No vault yet in this popup. Create one with an invented passphrase, or open the one you created earlier while this popup stays open.");
renderEntries();
