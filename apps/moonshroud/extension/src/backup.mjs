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

import { claimVaultSlot, requireStorage, validateBlob } from "./vault.mjs";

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
  // The backup's shape is exact (CLAUDE-SHROUD-121): slices
  // 89–91 made the vault core refuse a stored blob carrying a
  // field it never writes — the alternative is "accepted, then
  // erased, with no refusal anywhere" — but this parser escaped
  // the rule: it rebuilt a canonical blob from the six named
  // fields and ran validateBlob on the REBUILT object, so an
  // extra field at the top level, or inside the verifier or
  // payload part, was silently dropped before the core's own
  // validation could ever see it (probe on main 1916c41: all
  // three extras accepted and dropped). The file a user
  // restores from must be the blob that lands, so the backup
  // is held to the core's exact shape before canonicalising.
  const blobKeys = Object.keys(blob);
  if (
    blobKeys.length !== 6 ||
    !blobKeys.every((k) => k === "version" || k === "kdf" || k === "iterations" || k === "salt" || k === "verifier" || k === "payload")
  ) {
    throw new Error("the backup carries fields a sealed vault blob does not");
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
  // CLAUDE-SHROUD-121 (continued): each sealed part is exact
  // too — exactly { iv, data }, as slice 91 holds the core's
  // stored parts. isSealedPart above checks only that the two
  // fields are present and non-empty; an extra field beside
  // them rode through and was dropped by the canonical
  // rebuild below.
  for (const [part, name] of [[blob.verifier, "verifier"], [blob.payload, "payload"]]) {
    const partKeys = Object.keys(part);
    if (partKeys.length !== 2 || !partKeys.every((k) => k === "iv" || k === "data")) {
      throw new Error(`the backup's ${name} carries fields a sealed part does not`);
    }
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
  // CLAUDE-SHROUD-105: the storage argument is validated like
  // the vault core's own entry points validate it — until this
  // slice a missing or malformed storage died here (and in
  // importSealedBackup below) on a raw TypeError from the first
  // read ("Cannot read properties of null", "storage.read is
  // not a function"), where createVault/openVault have always
  // refused up front with the core's own adapter error (probe
  // on main 4e367c5: null, undefined, a string, a number, {}
  // and { read: 1 } all TypeError on both functions).
  requireStorage(storage);
  const raw = await storage.read();
  if (raw === null || raw === undefined) {
    throw new Error("storage holds no vault to back up");
  }
  // CLAUDE-SHROUD-75: that read was the last single read left
  // in the vault modules — every other read that a decision
  // rests on got its re-read in slices 62–74, but the export
  // handed out a backup of one snapshot alone. A replacement
  // landing from another surface sharing the storage while
  // the read was resolving — a Forget + re-create, or a
  // restore, that COMPLETED in that window — left the export
  // fulfilling with the STALE blob while storage held the
  // replacement: the user files a "backup" of a vault that no
  // longer exists, and the vault that does exist is never
  // backed up (probe on the slice-74 tree: read
  // snapshot-gated, replacement landed during its resolution,
  // release — the export returned the stale blob). Re-read
  // immediately before handing the backup out — twice, the
  // slice-70 double-read rule, because the first re-read's
  // snapshot can itself predate a replacement landing during
  // its resolution — and refuse when the storage no longer
  // holds the blob that was first read; the replacement is
  // left exactly as it landed and the user backs up again
  // against the vault that is actually there. A replacement
  // landing after the final read is outside what a read/write
  // adapter contract can order — the slice-68 residual,
  // stated honestly, not hidden.
  const now = await storage.read();
  if (now !== raw) {
    throw new Error("the stored vault changed while it was being backed up; nothing was backed up — try again");
  }
  const confirmed = await storage.read();
  if (confirmed !== raw) {
    throw new Error("the stored vault changed while it was being backed up; nothing was backed up — try again");
  }
  return parseSealedBackup(confirmed);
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
  // CLAUDE-SHROUD-74: the emptiness check above is a single
  // awaited read, separated from the write by that read's own
  // resolution — the one check-then-write left in the vault
  // modules with no re-verification (vault.mjs's persist and
  // open got their re-reads in slices 62–73; this import never
  // did). A vault landing from another surface sharing the
  // storage — a create or a restore that COMPLETED while this
  // import's check read was resolving, outside the claim chain
  // because it came through a different adapter instance over
  // the same backend — was silently overwritten by this
  // import's write, breaking the "restore never overwrites"
  // rule above (probe on main 6b9c579: check read
  // snapshot-gated, replacement landed during its resolution,
  // release — the import fulfilled and storage held the
  // restored blob; the replacement was gone). Re-read
  // immediately before the write — the slice-73 pre-write
  // re-read, applied to the import — and refuse on the same
  // already-holds error when the fresh read no longer shows
  // an empty storage; the replacement is left exactly as it
  // landed.
  const rechecked = await storage.read();
  if (rechecked !== null && rechecked !== undefined) {
    throw new Error("storage already holds a vault; refusing to overwrite it — forget it first if replacement is intended");
  }
  await storage.write(canonical);
  // CLAUDE-SHROUD-74 (post-write side): the write is an await
  // too, and nothing re-read the storage after it resolved —
  // a replacement landing while the write was in flight, after
  // this import's own write had landed but before its
  // resolution reached the import, left the storage holding
  // another surface's vault while the import still fulfilled:
  // the caller was told the restore had landed and the user
  // would try to open a vault that is not there (probe on main
  // 6b9c579: write landed, replacement landed during the
  // write's resolution, release — the import fulfilled and
  // returned the canonical blob while storage held the
  // replacement). Re-read after the write — twice, the
  // slice-70 double-read rule, because the first post-write
  // read's snapshot can itself predate a replacement landing
  // during its resolution — and refuse when the storage no
  // longer holds the blob just written; the replacement is
  // left exactly as it landed. A replacement whose own write
  // is still in flight underneath this import's write is
  // outside what a read/write adapter contract can order —
  // the slice-68 residual, stated honestly, not hidden.
  const afterWrite = await storage.read();
  if (afterWrite !== canonical) {
    throw new Error("the stored vault changed while the backup was being restored; the restore is not the stored vault — open the stored vault, or forget it and restore again");
  }
  const confirmed = await storage.read();
  if (confirmed !== canonical) {
    throw new Error("the stored vault changed while the backup was being restored; the restore is not the stored vault — open the stored vault, or forget it and restore again");
  }
  return canonical;
};

// Write a backup into `storage`. Refuses to overwrite an existing
// vault and refuses anything parseSealedBackup rejects. Returns the
// canonical blob string that was written.
export async function importSealedBackup(storage, text) {
  const canonical = parseSealedBackup(text);
  // CLAUDE-SHROUD-105: same storage validation as the export
  // above, after the backup text itself is parsed — a bad
  // backup still reports its own error first, and a bad
  // storage is refused before the slot claim touches it.
  requireStorage(storage);
  if (storage === null || (typeof storage !== "object" && typeof storage !== "function")) {
    return runImport(storage, canonical);
  }
  return claimVaultSlot(storage, () => runImport(storage, canonical));
}
