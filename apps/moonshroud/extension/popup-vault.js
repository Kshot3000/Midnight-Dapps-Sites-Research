// Vault surface for the Moonshroud extension popup (CLAUDE-SHROUD-8,
// slice 8; vault-surface fixes from GROK-60 added by
// CLAUDE-SHROUD-14, slice 14; sealed-blob backup + restore added by
// CLAUDE-SHROUD-15, slice 15). The slice-7 vault surface (../../vault-ui.js on the review
// page) comes to the popup: the same slice-6 core (./src/vault.mjs)
// over its in-memory storage adapter only — the sealed blob lives in
// this popup's memory and nowhere else: no disk, no browser storage
// area of any kind, no network, and closing
// the popup destroys it. That is deliberate for this slice; a real
// storage backend is a later, separately-claimed decision, and the
// manifest is unchanged — still no permissions, no host access, no
// content scripts, no background worker.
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

import { exportSealedBackup, importSealedBackup } from "./src/backup.mjs";
import { createMemoryStorage, createVault, openVault } from "./src/vault.mjs";

const storage = createMemoryStorage();
let vault = null;

const statusLine = document.querySelector("#pv-status");
const passphraseInput = document.querySelector("#pv-passphrase");
const createButton = document.querySelector("#pv-create");
const openButton = document.querySelector("#pv-open");
const lockButton = document.querySelector("#pv-lock");
const entryPanel = document.querySelector("#pv-panel");
const entryList = document.querySelector("#pv-entries");
const revealedBox = document.querySelector("#pv-revealed");
const revealedText = document.querySelector("#pv-revealed-text");
const labelInput = document.querySelector("#pv-entry-label");
const kindInput = document.querySelector("#pv-entry-kind");
const originInput = document.querySelector("#pv-entry-origin");
const secretInput = document.querySelector("#pv-entry-secret");
const addButton = document.querySelector("#pv-add");
const backupExportButton = document.querySelector("#pv-backup-export");
const backupRestoreButton = document.querySelector("#pv-backup-restore");
const backupText = document.querySelector("#pv-backup-text");

function setStatus(text) {
  statusLine.textContent = text;
}

function clearRevealed() {
  revealedText.textContent = "";
  revealedBox.hidden = true;
}

function renderEntries() {
  entryList.replaceChildren();
  clearRevealed();
  if (!vault || !vault.isUnlocked()) {
    entryPanel.hidden = true;
    lockButton.hidden = true;
    return;
  }
  entryPanel.hidden = false;
  lockButton.hidden = false;
  const entries = vault.listEntries();
  if (entries.length === 0) {
    const li = document.createElement("li");
    li.textContent = "No entries yet. Add an invented sample entry below.";
    entryList.append(li);
    return;
  }
  for (const entry of entries) {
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
    });
    li.append(" ", reveal);
    entryList.append(li);
  }
}

async function create() {
  try {
    const next = await createVault({ passphrase: passphraseInput.value, storage });
    if (vault) vault.lock();
    vault = next;
    setStatus("Vault created and unlocked in this popup's memory only. Nothing was stored or sent anywhere.");
    renderEntries();
  } catch (error) {
    setStatus(`Could not create the vault: ${error.message}`);
  } finally {
    passphraseInput.value = "";
  }
}

async function open() {
  try {
    const next = await openVault({ passphrase: passphraseInput.value, storage });
    if (vault) vault.lock();
    vault = next;
    setStatus("Vault unlocked in this popup's memory only. A wrong passphrase would have unlocked nothing.");
    renderEntries();
  } catch (error) {
    setStatus(`Could not open the vault: ${error.message}`);
  } finally {
    passphraseInput.value = "";
  }
}

function lock() {
  if (vault) vault.lock();
  passphraseInput.value = "";
  secretInput.value = "";
  setStatus("Vault locked: the key and every decrypted entry were dropped from memory. The sealed blob stays in this popup's memory, so you can open it again with the same passphrase while the popup stays open — closing the popup destroys it.");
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
    backupText.value = await exportSealedBackup(storage);
    setStatus("Sealed backup shown in the backup box. It is ciphertext only — the passphrase is not in it — but anyone with the text and the passphrase has the vault, so keep it like a secret. Copy it out before closing this popup: closing the popup destroys the in-memory vault, and a copied backup is the only way back in.");
  } catch (error) {
    setStatus(`Could not export a backup: ${error.message}`);
  }
}

async function restoreBackup() {
  try {
    await importSealedBackup(storage, backupText.value);
    backupText.value = "";
    setStatus("Backup restored into this popup's memory. Nothing was unlocked — open the vault with its passphrase as usual. Closing the popup destroys it again unless you export a fresh backup.");
  } catch (error) {
    setStatus(`Could not restore the backup: ${error.message}`);
  }
}

createButton.addEventListener("click", create);
openButton.addEventListener("click", open);
lockButton.addEventListener("click", lock);
addButton.addEventListener("click", addEntry);
backupExportButton.addEventListener("click", exportBackup);
backupRestoreButton.addEventListener("click", restoreBackup);

setStatus("No vault yet in this popup. Create one with an invented passphrase, or open the one you created earlier while this popup stays open.");
renderEntries();
