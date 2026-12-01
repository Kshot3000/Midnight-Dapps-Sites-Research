// Moonshroud vault sealed-blob backup + restore (CLAUDE-SHROUD-13,
// slice 13).
//
// Slice 11's persistent backend states the consequence plainly: a
// stored vault removed by Forget — or lost with the browser profile —
// "is gone unless the user kept their own backup of the blob". Until
// this slice there was no surface for making that backup: the blob
// lived inside localStorage with no way to copy it out. This module
// is that surface's pure core, in the slice-1 pattern: tested model
// first, surface wiring in vault-ui.js.
//
// What a backup is — and is not:
// - A backup is the vault's SEALED BLOB ONLY: format version, KDF
//   name and iteration count, salt, verifier and the AES-256-GCM
//   payload ciphertext. Labels, origins and secrets exist only inside
//   that ciphertext; the passphrase is NEVER part of a backup.
// - Anyone who holds a backup file still needs the passphrase to open
//   it — and anyone who gets BOTH the file and the passphrase has the
//   vault. A backup is therefore a secret-bearing file: store it like
//   one. The vault remains a local security claim, not on-chain
//   privacy, and not an audited password manager.
// - Restore NEVER overwrites: importing into a storage that already
//   holds a vault is refused outright (mirroring createVault), so a
//   restore can never silently destroy the vault already there. The
//   user forgets the existing vault first if replacement is intended.
// - Restore does not unlock anything: it writes the sealed blob into
//   the target storage, and the user then opens it with the
//   passphrase exactly as usual. A tampered backup fails at open
//   time on a GCM tag check (verifier or payload), never silently.
//
// Storage adapters here are the vault core's { read, write, clear }
// shape; read/write may be sync (memory, Web Storage) or async —
// every call is awaited, so both work.

import { claimVaultSlot, validateBlob } from "./vault.mjs";

const FORMAT_VERSION = 2;
const KDF_NAME = "PBKDF2-HMAC-SHA-256";
const MAX_ITERATIONS = 10_000_000;

function isSealedPart(value) {
  return (
    value !== null &&
    typeof value === "object" &&
    typeof value.iv === "string" &&
    value.iv.length > 0 &&
    typeof value.data === "string" &&
    value.data.length > 0
  );
}

// Validate backup text and return the canonical sealed-blob string
// (only the six vault fields, in the core's field order). Anything
// that is not a well-formed slice-6 sealed blob is refused here, so
// a restore can never write arbitrary text into vault storage.
export function parseSealedBackup(text) {
  if (typeof text !== "string" || text.trim().length === 0) {
    throw new Error("a backup must be the sealed-blob text");
  }
  let blob;
  try {
    blob = JSON.parse(text);
  } catch {
    throw new Error("the backup is not valid JSON");
  }
  if (blob === null || typeof blob !== "object" || Array.isArray(blob)) {
    throw new Error("the backup is not a sealed vault blob");
  }
  if (blob.version !== FORMAT_VERSION) {
    throw new Error("unsupported vault format in the backup");
  }
  if (blob.kdf !== KDF_NAME) {
    throw new Error("unsupported KDF in the backup");
  }
  if (!Number.isInteger(blob.iterations) || blob.iterations <= 0 || blob.iterations > MAX_ITERATIONS) {
    throw new Error("the backup carries no valid iteration count");
  }
  if (typeof blob.salt !== "string" || blob.salt.length === 0) {
    throw new Error("the backup carries no salt");
  }
  if (!isSealedPart(blob.verifier)) {
    throw new Error("the backup carries no verifier");
  }
  if (!isSealedPart(blob.payload)) {
    throw new Error("the backup carries no payload");
  }
  const canonical = {
    version: blob.version,
    kdf: blob.kdf,
    iterations: blob.iterations,
    salt: blob.salt,
    verifier: { iv: blob.verifier.iv, data: blob.verifier.data },
    payload: { iv: blob.payload.iv, data: blob.payload.data },
  };
  // CLAUDE-SHROUD-20 (GROK-63 F2): shape alone is not enough — a salt
  // of "x" or a 3-byte IV passes the checks above but the core refuses
  // it at open, and the restored blob then occupies the slot and blocks
  // every later restore. Run the core's own header validation here so
  // restore refuses everything open would refuse.
  validateBlob(canonical);
  return JSON.stringify(canonical);
}

// Read the sealed blob out of `storage` as backup text. Fails when
// the storage holds no vault — there is nothing to back up — and
// validates what it read, so a corrupted store cannot be "backed up"
// into a file that looks valid.
export async function exportSealedBackup(storage) {
  const raw = await storage.read();
  if (raw === null || raw === undefined) {
    throw new Error("storage holds no vault to back up");
  }
  return parseSealedBackup(raw);
}

// CLAUDE-SHROUD-59: imports into the same storage are serialised
// on a per-storage promise chain (the chrome-storage adapter's
// queue pattern). The check above is check-then-act over two
// awaited storage calls, so two imports started together into an
// empty async storage both read "no vault" before either wrote —
// both fulfilled, and the second silently overwrote the first,
// breaking the "restore never overwrites" rule above (probe on
// main: gated reads, two concurrent imports, both fulfilled).
// Chaining each import's check-and-write behind the previous
// import into the SAME storage makes the pair atomic with respect
// to other imports: the second import's check runs only after the
// first import's write has landed, so it is refused as it should
// be. Imports into different storages are unaffected, and a
// refused import does not poison the chain.
// CLAUDE-SHROUD-61: the chain itself now lives in vault.mjs as
// claimVaultSlot, shared with createVault — an import racing a
// CREATE on the same storage was the same hole one module over
// (both fulfilled, the create's seal overwrote the restored
// blob), and two private chains cannot exclude each other.
const runImport = async (storage, canonical) => {
  const existing = await storage.read();
  if (existing !== null && existing !== undefined) {
    throw new Error("storage already holds a vault; refusing to overwrite it — forget it first if replacement is intended");
  }
  await storage.write(canonical);
  return canonical;
};

// Write a backup into `storage`. Refuses to overwrite an existing
// vault and refuses anything parseSealedBackup rejects. Returns the
// canonical blob string that was written.
export async function importSealedBackup(storage, text) {
  const canonical = parseSealedBackup(text);
  if (storage === null || (typeof storage !== "object" && typeof storage !== "function")) {
    return runImport(storage, canonical);
  }
  return claimVaultSlot(storage, () => runImport(storage, canonical));
}
