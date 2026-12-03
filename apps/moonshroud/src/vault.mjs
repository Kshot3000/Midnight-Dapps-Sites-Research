// Moonshroud local vault core (CLAUDE-SHROUD-6, slice 6;
// CLAUDE-SHROUD-12 browser/validation fixes; CLAUDE-SHROUD-19
// part-binding + header validation, format version 2).
//
// Slices 1–5 review and mediate wallet requests. Backlog idea #15 also
// names a wallet-linked encrypted local profile — the vault — for
// browsing data, saved sign-ins and private credentials. This slice is
// the vault's pure core, in the slice-1 pattern: a tested model first,
// no surface yet.
//
// The vault is a sealed blob. Everything the user stores — entry
// labels, kinds, origins and secrets — lives inside one AES-256-GCM
// ciphertext under a key derived from the user's passphrase with
// PBKDF2-HMAC-SHA-256 (WebCrypto, so the same code runs in Node ≥24
// and in a browser). Outside the ciphertext the blob carries only the
// format version, the KDF name and iteration count, and the random
// salt: the payload is padded to a fixed size bucket before sealing
// (CLAUDE-SHROUD-12, fixing GROK-59 F2), so an observer learns at
// most which bucket the vault's total size falls into — never an
// entry count or what the entries are. A wrong passphrase fails the GCM verifier
// check and unlocks nothing. Locking drops the derived key and every
// decrypted entry from memory; while locked, every entry operation
// throws.
//
// Persistence goes through a storage adapter ({ read, write, clear })
// supplied by the caller. As built in slice 6 this core shipped only
// an in-memory adapter; slices 11 and 17 have since shipped real
// backends (`src/storage.mjs`, `src/chrome-storage.mjs`) — the core
// itself still writes nowhere on its own, and the sample entries in
// the tests are invented. (History note, CLAUDE-SHROUD-18 / GROK-62 F4.)
//
// Honesty boundaries:
// - A local vault is a LOCAL SECURITY CLAIM, not on-chain privacy
//   (GROK-31). It protects data at rest on this device, as strong as
//   the passphrase is; it does not hide anything from a site the user
//   approves a request for, and it is not an audited password manager.
// - Entries are data the user typed or saved themselves. The vault
//   never sees — and never claims to see — what a user types, pastes
//   or uploads into a page directly (the slice-1 boundary).
// - No real credentials belong in this slice: tests and demos use
//   invented sample entries only.

const FORMAT_VERSION = 2;
const KDF_NAME = "PBKDF2-HMAC-SHA-256";
const DEFAULT_ITERATIONS = 210_000;
const MAX_ITERATIONS = 10_000_000;
const VERIFIER_PLAINTEXT = "moonshroud-vault-v2";
const ENTRY_KINDS = ["sign-in", "credential-ref", "note"];

const subtle = globalThis.crypto.subtle;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

// Portable base64 (CLAUDE-SHROUD-12, fixing GROK-59 F1): btoa/atob
// exist in Node >=24 and in browsers; Node's Buffer does not exist in
// a browser, and the slice-6 core claimed to run in both.
const toB64 = (bytes) => {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
};
const fromB64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

async function deriveKey(passphrase, salt, iterations) {
  const material = await subtle.importKey("raw", encoder.encode(passphrase), "PBKDF2", false, ["deriveKey"]);
  return subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

// Part binding (CLAUDE-SHROUD-19, fixing GROK-59 F4): the verifier
// is sealed with the canonical header fields (version, KDF,
// iterations, salt) as AES-GCM additional data, and the payload is
// sealed with those fields PLUS the exact verifier ciphertext as
// additional data. A verifier or payload spliced in from another
// vault — or from under a different header — therefore fails the
// GCM tag check instead of opening. What this does NOT stop,
// honestly: replacing the payload with an older payload from the
// SAME vault (same header, same verifier) — that is a rollback of
// one part to an earlier genuine state, and stopping it needs a
// backend-side counter no sealed blob can keep for itself
// (GROK-59's own note). Whole-blob rollback is the same case.
function headerAad({ version, kdf, iterations, salt }) {
  return encoder.encode(JSON.stringify({ version, kdf, iterations, salt }));
}

function payloadAad(header) {
  return encoder.encode(JSON.stringify({
    version: header.version,
    kdf: header.kdf,
    iterations: header.iterations,
    salt: header.salt,
    verifier: header.verifier,
  }));
}

async function encryptJson(key, value, additionalData) {
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const cipher = await subtle.encrypt({ name: "AES-GCM", iv, additionalData }, key, encoder.encode(JSON.stringify(value)));
  return { iv: toB64(iv), data: toB64(new Uint8Array(cipher)) };
}

const PAYLOAD_BUCKET_BYTES = 4096;

// Seal the payload with its JSON padded up to the next bucket
// multiple, so ciphertext length shows at most which bucket the
// vault falls into (GROK-59 F2). The padding is done in BYTES
// (CLAUDE-SHROUD-18, fixing GROK-62 F1): the JSON is encoded first
// and the byte array is filled with ASCII spaces (which JSON.parse
// ignores) — padding the string with padEnd counted UTF-16 code
// units, so any non-ASCII text overshot the bucket and the sealed
// length tracked content size again.
async function encryptPaddedJson(key, value, additionalData) {
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const bytes = encoder.encode(JSON.stringify(value));
  const target = Math.max(PAYLOAD_BUCKET_BYTES, Math.ceil(bytes.length / PAYLOAD_BUCKET_BYTES) * PAYLOAD_BUCKET_BYTES);
  const padded = new Uint8Array(target);
  padded.set(bytes);
  padded.fill(0x20, bytes.length);
  const cipher = await subtle.encrypt({ name: "AES-GCM", iv, additionalData }, key, padded);
  return { iv: toB64(iv), data: toB64(new Uint8Array(cipher)) };
}

async function decryptJson(key, sealed, additionalData) {
  const plain = await subtle.decrypt(
    { name: "AES-GCM", iv: fromB64(sealed.iv), additionalData },
    key,
    fromB64(sealed.data),
  );
  return JSON.parse(decoder.decode(plain));
}

// In-memory storage adapter: the sealed blob lives in a closure and
// nowhere else. Tests and simulators use it; the real backends live
// in `src/storage.mjs` / `src/chrome-storage.mjs` (slices 11 / 17).
export function createMemoryStorage() {
  let blob = null;
  return {
    read: () => blob,
    write: (next) => {
      // Only the sealed blob text can be stored (CLAUDE-SHROUD-123):
      // slice 120 guarded the web and chrome adapters' writes, but
      // this adapter — the third under the same { read, write,
      // clear } contract, and the popup's own fallback storage —
      // assigned whatever it was handed, so a non-string or blank
      // write silently replaced the sealed blob with a value no
      // open could ever read, and a write of undefined or null
      // silently erased the vault record altogether, with no error
      // anywhere (probe on main 55faf9f: write(undefined) left the
      // storage reading "no vault", write(42) left it reading a
      // number, the vault gone in both cases). The one value this
      // adapter ever stores is the sealed-blob string; anything
      // else is refused before the slot is touched (blank counts
      // as none, as with the other adapters), leaving the stored
      // vault untouched. Erasing is clear()'s job, never write's.
      if (typeof next !== "string" || next.trim().length === 0) {
        throw new Error("the memory storage adapter can only store the sealed blob text");
      }
      blob = next;
    },
    clear: () => {
      blob = null;
    },
  };
}

// Exported for backup.mjs (CLAUDE-SHROUD-105): the backup
// entry points rest on the same adapter shape, so they refuse
// a missing or malformed storage with this same error instead
// of dying on a raw TypeError inside their first read.
export function requireStorage(storage) {
  // CLAUDE-SHROUD-113: the check now tests clear too. The
  // error always named the shape read/write/clear, but only
  // read and write were tested — an adapter carrying both and
  // no clear passed every entry point (create, open, and the
  // backup module's export/import, which rest on this same
  // check since slice 105), sealed and opened fine, and the
  // missing member surfaced only later, when a surface's
  // Forget called storage.clear() directly and died on a raw
  // TypeError instead of this refusal (probe on main 82dc795).
  // The adapter contract is the three members every shipped
  // backend (memory, Web Storage, chrome storage) provides;
  // it is judged whole, up front.
  if (
    !storage ||
    typeof storage.read !== "function" ||
    typeof storage.write !== "function" ||
    typeof storage.clear !== "function"
  ) {
    throw new Error("the vault requires a storage adapter with read/write/clear");
  }
}

// Entry-argument shape (CLAUDE-SHROUD-93): the entry methods'
// arguments are held to the same exact-shape rule slices 89–91
// applied to what the core READS. Before this slice addEntry
// destructured its argument blindly — a null argument died on a
// raw TypeError, and a caller-supplied `id` (or any other field
// addEntry does not write) was silently dropped while a random
// id was generated, so the caller believed the entry lived under
// an id it does not have — and updateEntry's patch was read the
// same way: a null patch died on a raw TypeError, a string patch
// "succeeded" as a no-op re-seal, and a patch carrying `id` or
// other foreign fields silently ignored them. Both methods now
// refuse a non-object argument and any field outside the four
// entry fields, with the vault's own errors, before anything is
// validated or sealed.
const ENTRY_FIELDS = ["kind", "label", "secret", "origin"];

function requireEntryArgument(value, what) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${what} must be an object carrying only: ${ENTRY_FIELDS.join(", ")}`);
  }
  const keys = Object.keys(value);
  if (!keys.every((k) => ENTRY_FIELDS.includes(k))) {
    throw new Error(`${what} must be an object carrying only: ${ENTRY_FIELDS.join(", ")}`);
  }
}

function validateEntryFields({ kind, label, secret, origin }) {
  if (!ENTRY_KINDS.includes(kind)) {
    throw new Error(`entry kind must be one of: ${ENTRY_KINDS.join(", ")}`);
  }
  // A blank label or secret is no label or secret
  // (CLAUDE-SHROUD-107): both checks measured raw length, so a
  // whitespace-only label passed and listed as an invisible row,
  // and a whitespace-only secret sealed as an entry protecting
  // nothing — the slice-106 blank-passphrase defect in the entry
  // fields (probe on main 95dc4231). Blank counts as none, as with
  // passphrases (slice 106), origins (slice 16) and amounts
  // (slice 44). Only all-whitespace is refused: a label or secret
  // with content keeps its surrounding spaces — the strings
  // themselves are never trimmed.
  if (typeof label !== "string" || label.trim().length === 0) {
    throw new Error("an entry needs a non-empty label");
  }
  if (typeof secret !== "string" || secret.trim().length === 0) {
    throw new Error("an entry needs a non-empty secret");
  }
  if (origin !== null && origin !== undefined && typeof origin !== "string") {
    throw new Error("an entry origin must be a string or null");
  }
}

// The origin an entry is STORED under (CLAUDE-SHROUD-107): the
// trimmed string, with a blank origin stored as null — the review
// core's normalizeOrigin rule (slices 16/97) applied at the vault's
// write boundary. Before this slice addEntry/updateEntry stored
// the caller's origin verbatim, so a padded origin
// (" https://a.example ") was sealed, listed and handed out with
// its padding intact and never matched the trimmed origin a
// presentation is judged against, and a whitespace-only origin was
// stored as a string instead of the null every other layer reads
// as "no origin" (probe on main 95dc4231). Callers pass only what
// validateEntryFields accepted: a string, null, or undefined.
function storedOrigin(origin) {
  if (origin === null || origin === undefined) {
    return null;
  }
  const trimmed = origin.trim();
  return trimmed.length === 0 ? null : trimmed;
}

// Header validation (CLAUDE-SHROUD-19, fixing GROK-59 F5): every
// field the unlock path trusts is checked BEFORE any key is
// derived, and every failure is the vault's own "unsupported vault
// format" — never a raw SyntaxError from JSON.parse, a raw
// DOMException from PBKDF2, or a silently accepted string iteration
// count. The iteration bound is a ceiling against a crafted blob
// stalling openVault; no minimum is enforced on open (test and
// development vaults legitimately seal below the production
// default — createVault's default stays 210,000).
function decodeB64Field(text) {
  if (typeof text !== "string" || text.length === 0) {
    return null;
  }
  let bytes;
  try {
    bytes = fromB64(text);
  } catch {
    return null;
  }
  // Canonical base64 only (CLAUDE-SHROUD-26, fixing GROK-66 F1):
  // atob tolerates whitespace inside the string, so a salt with a
  // space inserted decoded to the right bytes and passed validation,
  // then failed at open as a passphrase error. Re-encoding must
  // reproduce the field exactly.
  if (toB64(bytes) !== text) {
    return null;
  }
  return bytes;
}

function isSealedPart(value) {
  if (value === null || typeof value !== "object") {
    return false;
  }
  // A sealed part carries exactly { iv, data } (CLAUDE-SHROUD-91):
  // encryptJson writes nothing else, and an extra field rode
  // through validation untouched — the payload part's extras were
  // silently ignored at open, and the verifier's were caught only
  // indirectly, by the payload AAD happening to bind the whole
  // verifier object.
  const partKeys = Object.keys(value);
  if (partKeys.length !== 2 || !partKeys.every((k) => k === "iv" || k === "data")) {
    return false;
  }
  const iv = decodeB64Field(value.iv);
  const data = decodeB64Field(value.data);
  // A sealed part is IV + ciphertext + the 16-byte GCM tag, so its
  // data can never be shorter than the tag itself (CLAUDE-SHROUD-26,
  // fixing GROK-66 F1): a 1-byte part used to pass validation and
  // fail at open as "wrong passphrase or corrupted vault", and
  // restore would write it into the vault slot, blocking every
  // later restore until Forget.
  return iv !== null && iv.length === 12 && data !== null && data.length >= 16;
}

export function validateBlob(blob) {
  if (blob === null || typeof blob !== "object" || Array.isArray(blob)) {
    throw new Error("unsupported vault format");
  }
  // The blob carries exactly the six fields sealNew/persist write
  // (CLAUDE-SHROUD-91): slices 89/90 made the payload and each
  // entry exact on open, but a top-level field this core never
  // writes still passed validation and was silently dropped at
  // the first persist — accepted, then erased, with no refusal
  // anywhere. Exact shape, like the layers inside it.
  const blobKeys = Object.keys(blob);
  if (
    blobKeys.length !== 6 ||
    !blobKeys.every((k) => k === "version" || k === "kdf" || k === "iterations" || k === "salt" || k === "verifier" || k === "payload")
  ) {
    throw new Error("unsupported vault format");
  }
  if (blob.version !== FORMAT_VERSION || blob.kdf !== KDF_NAME) {
    throw new Error("unsupported vault format");
  }
  if (!Number.isInteger(blob.iterations) || blob.iterations <= 0 || blob.iterations > MAX_ITERATIONS) {
    throw new Error("unsupported vault format");
  }
  const salt = decodeB64Field(blob.salt);
  if (salt === null || salt.length !== 16) {
    throw new Error("unsupported vault format");
  }
  if (!isSealedPart(blob.verifier) || !isSealedPart(blob.payload)) {
    throw new Error("unsupported vault format");
  }
}

function requirePassphrase(passphrase) {
  // A blank passphrase is no passphrase (CLAUDE-SHROUD-106): the
  // check measured raw length, so a whitespace-only passphrase
  // passed — createVault sealed a vault under "   " and
  // changePassphrase re-sealed an existing vault under spaces,
  // leaving it protected by nothing a user would ever guess they
  // had set (probe on main 3072180). Blank counts as none, as with
  // origins (slice 16) and amounts (slice 44). Only all-whitespace
  // is refused: a passphrase with content keeps its spaces — the
  // string itself is never trimmed for key derivation.
  if (typeof passphrase !== "string" || passphrase.trim().length === 0) {
    throw new Error("a non-empty passphrase is required");
  }
}

// CLAUDE-SHROUD-61: claiming a storage's single vault slot —
// createVault below and backup.mjs's importSealedBackup — is
// serialised on a per-storage promise chain (the chrome-storage
// adapter's queue pattern, first applied to imports alone by
// CLAUDE-SHROUD-59). Both claims are check-then-act over awaited
// work: createVault read "no vault" and then awaited key
// derivation before its write landed, so two creates started
// together on one empty storage both passed the check, both
// fulfilled, and the second silently overwrote the first — and a
// create racing an import did the same to the import (probe on
// main 153057a: concurrent creates both fulfilled, the storage
// opened only under the second passphrase; create + import both
// fulfilled, the import's blob overwritten). Chaining each claim
// behind the previous claim on the SAME storage makes the pair
// atomic with respect to other claims: the second claim's check
// runs only after the first claim's write has landed, so it is
// refused as it should be. Claims on different storages are
// unaffected, and a refused claim does not poison the chain.
const slotClaimChains = new WeakMap();

export async function claimVaultSlot(storage, claim) {
  if (storage === null || (typeof storage !== "object" && typeof storage !== "function")) {
    return claim();
  }
  const previous = slotClaimChains.get(storage) ?? Promise.resolve();
  const current = previous.then(claim);
  slotClaimChains.set(storage, current.catch(() => {}));
  return current;
}

// Create a new vault over `storage` and seal it under `passphrase`.
// Fails if the storage already holds a vault — opening an existing
// vault is openVault's job, so a create can never silently overwrite
// someone's entries.
export async function createVault({ passphrase, storage, iterations = DEFAULT_ITERATIONS } = {}) {
  requireStorage(storage);
  requirePassphrase(passphrase);
  if (!Number.isInteger(iterations) || iterations <= 0 || iterations > MAX_ITERATIONS) {
    throw new Error("unsupported vault format");
  }
  return claimVaultSlot(storage, async () => {
    // CLAUDE-SHROUD-66: this read is awaited like every other
    // read in this module (openVault, persist). It was the one
    // un-awaited read left: with a promise-returning storage —
    // the shape backup.mjs documents for this same adapter
    // contract — the check compared a Promise against null, so
    // creating into an EMPTY async storage was refused as
    // "already holds a vault" (probe on main 1606b25).
    const existing = await storage.read();
    if (existing !== null && existing !== undefined) {
      throw new Error("storage already holds a vault; open it instead of creating over it");
    }
    const built = await buildVault({ storage, iterations });
    await built.sealNew(passphrase);
    return handOut(built);
  });
}

// Open the vault held in `storage` with `passphrase`. A wrong
// passphrase — or a tampered blob — throws and unlocks nothing.
export async function openVault({ passphrase, storage } = {}) {
  requireStorage(storage);
  requirePassphrase(passphrase);
  const raw = await storage.read();
  if (raw === null || raw === undefined) {
    throw new Error("storage holds no vault to open");
  }
  let blob;
  try {
    blob = JSON.parse(raw);
  } catch {
    throw new Error("unsupported vault format");
  }
  const built = await buildVault({ storage });
  await built.unlockWith(passphrase, blob, raw);
  // CLAUDE-SHROUD-62: the read above and the unlock are separated
  // by the awaited key derivation, so the storage can be replaced
  // while an open is in flight — forgotten and re-created, or a
  // backup imported, from another surface sharing the storage.
  // The pre-fix open still succeeded on the STALE blob, and the
  // stale vault's first write then sealed its old entries over
  // the replacement vault, silently destroying it (probe on main:
  // open started, storage cleared + re-created under a new
  // passphrase, stale open fulfilled, its addEntry left the new
  // passphrase opening nothing). Re-read after the unlock and
  // refuse if the blob moved: an open may only hand out a vault
  // whose storage still holds the blob it unlocked.
  const now = await storage.read();
  if (now !== raw) {
    built.lock();
    throw new Error("the stored vault changed while it was being opened; nothing was opened — try again");
  }
  // CLAUDE-SHROUD-72: that confirmation read is itself an await,
  // and its snapshot can predate a replacement that landed while
  // it was resolving — the open then handed out the STALE vault
  // over a storage that no longer holds its blob: a Forget +
  // re-create landing in that window resurrected the forgotten
  // vault's entries in memory, the slice-58 sin one layer up
  // (probe on main 4d888b8: confirmation read snapshot-gated,
  // storage forgotten and re-created during its resolution,
  // release — the open fulfilled and listed the forgotten
  // entry while storage held the replacement). Re-read
  // immediately before handing the vault out — the slice-70
  // double-read rule, applied to the open — and refuse on the
  // same slice-62 error when the fresh read no longer holds
  // the blob that was unlocked; the replacement is left exactly
  // as it landed. A replacement whose own write lands after
  // this final read is outside what a read/write adapter
  // contract can order — the slice-68 residual, stated
  // honestly, not hidden; the handed-out vault's first write
  // still refuses at the slice-63 baseline check in that case,
  // so the replacement can never be overwritten by it.
  const confirmed = await storage.read();
  if (confirmed !== raw) {
    built.lock();
    throw new Error("the stored vault changed while it was being opened; nothing was opened — try again");
  }
  return handOut(built);
}

// The vault object a caller is handed (CLAUDE-SHROUD-112):
// buildVault's object carries the two internal entry points
// sealNew / unlockWith alongside the public methods, and until
// this slice createVault / openVault handed that very object
// out — so any holder of an open vault could call
// vault.unlockWith(otherPassphrase, otherBlob) and silently
// swap the open vault's in-memory contents for a DIFFERENT
// vault's entries (probe on main 44bac04: vault A, open over
// storage A, listed vault B's entry and handed out B's secret
// after unlockWith with B's blob, while storage A still held
// A's blob; a following sealNew call then replaced the key and
// emptied the entry map before its persist refused, leaving
// the object unlocked over nothing it could write). The writes
// failed safe at the slice-63 baseline check, but the in-memory
// swap itself is the slice-62 confusion — a vault whose memory
// no longer matches its storage — reachable with no other
// surface involved. The internal entry points are this
// module's alone: createVault / openVault use them on the
// built object and hand out a copy without them. The public
// methods are closures over the built vault's state (no
// `this`), so the copy IS the vault, minus the two internals.
function handOut(built) {
  const { sealNew, unlockWith, ...vault } = built;
  return vault;
}

async function buildVault({ storage, iterations }) {
  let key = null;
  let header = null;
  let entries = null; // Map<id, entry> while unlocked; null while locked
  // CLAUDE-SHROUD-50 (GROK-76 F1): a lock epoch. lock() bumps it;
  // every mutating method captures it before persist() and persist
  // refuses to write when it has moved — a lock that lands while a
  // write is in flight (inside the sealing await) must stop the
  // write, not be overwritten by it. Before this fix an in-flight
  // update resolved and sealed into storage after lock() had
  // dropped the key, and the commit-after-persist re-installed the
  // decrypted entry map into the locked object; an in-flight
  // passphrase change died on a raw TypeError from the nulled map.
  let lockEpoch = 0;
  // CLAUDE-SHROUD-55 (GROK-80 F5): mutations are refused while
  // another is still sealing. Two mutations started together used
  // to build their next maps from the same live map and commit in
  // completion order — last-writer-wins on the whole map: two
  // concurrent adds stored only the second, and a remove racing an
  // update reported success while the entry stayed stored.
  let mutationBusy = false;
  // CLAUDE-SHROUD-63: the last blob this vault knows its storage
  // holds — the blob it was opened from, or the last blob its own
  // persist() wrote. Slice 62 stopped a stale OPEN handing out a
  // vault over a replaced storage, but a vault opened BEFORE the
  // replacement (or while another surface held it open) still
  // sealed its next write over whatever had replaced it: an
  // external forget + re-create, or a backup import, from another
  // tab/surface sharing the storage was silently destroyed by the
  // stale vault's first addEntry / updateEntry / removeEntry /
  // changePassphrase (probe on main 2e94e3a: stale add and stale
  // passphrase change both fulfilled; the replacement vault's
  // passphrase then opened nothing). persist() below re-reads the
  // storage after sealing and refuses when it no longer holds
  // this baseline, so a stale vault can never write again — it
  // must be locked and the stored vault opened fresh.
  let lastStoredBlob = null;
  const serialized = async (fn) => {
    if (mutationBusy) {
      throw new Error("another vault change is still being sealed; wait for it to finish and try again");
    }
    mutationBusy = true;
    try { return await fn(); } finally { mutationBusy = false; }
  };

  const persist = async (useKey = key, useHeader = header, useEntries = entries, epochAtStart = null) => {
    const payload = await encryptPaddedJson(useKey, { entries: [...useEntries.values()] }, payloadAad(useHeader));
    if (epochAtStart !== null && epochAtStart !== lockEpoch) {
      throw new Error("the vault was locked while the change was being sealed; nothing was written");
    }
    // CLAUDE-SHROUD-63: refuse to write over a storage that no
    // longer holds the blob this vault last knew (see the
    // lastStoredBlob note above). The check runs after the
    // sealing await, so a replacement landing at any point up to
    // the write is caught.
    const current = await storage.read();
    if ((current ?? null) !== lastStoredBlob) {
      throw new Error("the stored vault changed since this vault was opened; nothing was written — lock this vault, open the stored vault, and try again");
    }
    // CLAUDE-SHROUD-65: the slice-50 epoch check above runs BEFORE
    // this baseline read, and the read is itself an await — a lock
    // landing while it was in flight slipped past the check, and
    // the write then landed anyway: an addEntry fulfilled and
    // sealed its entry into storage after lock() had dropped the
    // key (probe on main 0593d39: gated baseline read, lock during
    // it, release — the stored vault held the "locked-away"
    // entry), and a changePassphrase in the same window went on
    // to install its new key over the lock. The epoch is therefore
    // checked AGAIN after the read, immediately before the write:
    // a lock at any point up to the write refuses it.
    if (epochAtStart !== null && epochAtStart !== lockEpoch) {
      throw new Error("the vault was locked while the change was being sealed; nothing was written");
    }
    // CLAUDE-SHROUD-73: that baseline read is itself an await,
    // and its snapshot can predate a replacement that landed
    // while it was resolving — persist then checked a storage
    // that no longer existed and its write sealed over the
    // replacement: a Forget + backup restore that COMPLETED
    // during the baseline read's resolution was silently
    // destroyed by the stale vault's write, the slice-63 sin
    // committed through a stale snapshot (probe on main
    // 882fac0: baseline read snapshot-gated, storage forgotten
    // + replacement imported during its resolution, release —
    // the add fulfilled, storage held the stale vault's blob,
    // and the replacement no longer opened). Re-read
    // immediately before the write — the slice-70 double-read
    // rule, applied to the pre-write side — and refuse on the
    // same slice-63 error when the fresh read no longer holds
    // the baseline; the replacement is left exactly as it
    // landed. The epoch is checked once more after this read
    // (the slice-65/71 rule: every await in the seal gets an
    // epoch check after it). A replacement whose own write is
    // still in flight underneath this write is outside what a
    // read/write adapter contract can order — the slice-68
    // residual, stated honestly, not hidden.
    const rechecked = await storage.read();
    if ((rechecked ?? null) !== lastStoredBlob) {
      throw new Error("the stored vault changed since this vault was opened; nothing was written — lock this vault, open the stored vault, and try again");
    }
    if (epochAtStart !== null && epochAtStart !== lockEpoch) {
      throw new Error("the vault was locked while the change was being sealed; nothing was written");
    }
    const nextBlob = JSON.stringify({ ...useHeader, payload });
    // CLAUDE-SHROUD-66: the write is awaited, so persist() only
    // resolves once the blob has actually landed and a rejecting
    // write fails the mutation instead of surfacing as an
    // unhandled rejection after the caller was told the change
    // was sealed. Un-awaited, a promise-returning storage let
    // createVault resolve while its seal was still in flight
    // (probe on main 1606b25: gated write, create resolved,
    // storage still empty) — reopening, for async storages, the
    // check-then-act window the slice-61 claim chain closes:
    // a second claim starting in that window read an empty
    // storage and overwrote the first vault when both writes
    // landed. lastStoredBlob moves only after the write lands,
    // so a failed write leaves the slice-63 baseline untouched.
    await storage.write(nextBlob);
    // CLAUDE-SHROUD-67: the slice-65 epoch re-check guards every
    // point up to the write, but the write itself is an await
    // (slice 66) — a lock landing while it was in flight was
    // never re-checked, so the change sealed into storage after
    // lock() had dropped the key and the caller still fulfilled:
    // an add sealed its "locked-away" entry, and a
    // changePassphrase went on to install its new key over the
    // lock, leaving the object claiming to be unlocked
    // (isUnlocked() true) with its entry map dropped (probe on
    // main 4b32642: gated write, lock during it, release — both
    // mutations fulfilled, the stored vault re-sealed under the
    // new passphrase). The epoch is therefore checked a third
    // time, after the write: when it has moved, the write is
    // rolled back — if storage still holds the blob just written,
    // the baseline blob this persist started from is written
    // back — and the mutation refuses with the slice-50 error,
    // so a lock at any point in the seal wins exactly as if the
    // write had never started. If another surface replaced the
    // blob after this write landed, the replacement is left
    // alone (the slice-63 rule) and the refusal still stands.
    if (epochAtStart !== null && epochAtStart !== lockEpoch) {
      if (lastStoredBlob !== null && (await storage.read()) === nextBlob) {
        // CLAUDE-SHROUD-69: that verification read is itself an
        // await, and its snapshot can predate a replacement that
        // landed while it was resolving — writing the baseline
        // back on the stale snapshot alone clobbered the
        // replacement, the slice-63 sin committed by the rollback
        // itself (probe on main 2c35df3: gated write, lock during
        // it, replacement landing during the rollback read's
        // resolution — the mutation refused, but the stored vault
        // was the rolled-back baseline and the replacement was
        // gone). Re-read immediately before the write back and
        // roll back only when storage STILL holds the blob just
        // written; a replacement the fresh read can see is left
        // exactly as it landed, and the refusal stands either
        // way. A replacement whose own write is still in flight
        // underneath the write back is outside what a read/write
        // adapter contract can order — the slice-68 residual,
        // stated honestly, not hidden.
        if ((await storage.read()) === nextBlob) {
          await storage.write(lastStoredBlob);
        }
      }
      throw new Error("the vault was locked while the change was being sealed; nothing was written");
    }
    // CLAUDE-SHROUD-68: the checks above all guard points up to
    // and including the write, but nothing re-read the storage
    // AFTER the write resolved. A replacement landing while the
    // write was in flight — after this persist's own write had
    // landed, before its resolution reached persist — left the
    // storage holding another surface's vault while the mutation
    // still fulfilled and committed its change in memory: the
    // caller was told the change was sealed, the in-memory vault
    // listed an entry the stored vault has never held, and the
    // two silently diverged until the NEXT mutation tripped the
    // slice-63 baseline check (probe on main 1e927fe: write lands,
    // replacement lands during the write's resolution, release —
    // the add fulfilled, storage held the replacement, memory
    // held the entry). Re-read after the write and refuse when
    // the storage no longer holds the blob just written: the
    // mutation does not commit (the persist-first callers assign
    // only on success), lastStoredBlob keeps the old baseline so
    // every later mutation refuses at the slice-63 check instead
    // of sealing over the replacement, and the replacement itself
    // is left exactly as it landed. A replacement that lands
    // BEFORE this persist's write is already refused by the
    // slice-63 baseline check above; one whose write is still in
    // flight underneath this one is outside what a read/write
    // adapter contract can order — stated honestly, not hidden.
    const afterWrite = await storage.read();
    if ((afterWrite ?? null) !== nextBlob) {
      throw new Error("the stored vault changed while the change was being sealed; the change is not the stored vault — lock this vault, open the stored vault, and try again");
    }
    // CLAUDE-SHROUD-70: that post-write read is itself an await,
    // and its snapshot can predate a replacement that landed
    // while it was resolving — persist then saw the blob it
    // wrote, fulfilled, and committed the change in memory while
    // storage held the replacement: the slice-68 divergence, one
    // await later (probe on main b2f5c61: write lands, post-write
    // read gated, replacement lands during its resolution,
    // release — the add fulfilled and listed an entry the stored
    // vault has never held). Re-read immediately before
    // committing and refuse on the same slice-68 error when the
    // fresh read no longer holds the blob just written; a
    // replacement the fresh read can see is left exactly as it
    // landed. A replacement whose own write is still in flight
    // underneath this read is outside what a read/write adapter
    // contract can order — the slice-68 residual, stated
    // honestly, not hidden.
    const confirmed = await storage.read();
    if ((confirmed ?? null) !== nextBlob) {
      throw new Error("the stored vault changed while the change was being sealed; the change is not the stored vault — lock this vault, open the stored vault, and try again");
    }
    // CLAUDE-SHROUD-71: the two post-write reads above are awaits
    // too, and no epoch check ran after them — a lock landing
    // while either was resolving was never seen, so the mutation
    // fulfilled and its change stayed sealed in storage after
    // lock() had dropped the key: an add sealed its "locked-away"
    // entry, and a changePassphrase left the stored vault sealed
    // under the new passphrase while the caller was told the
    // change had simply succeeded (probe on main 3e23244: final
    // confirmation read gated, lock during it, release — the add
    // fulfilled and the stored vault held the entry). The epoch
    // is therefore checked one last time, after the final read:
    // when it has moved, the write is rolled back under the
    // slice-69 double-read guard — the baseline is written back
    // only when storage still holds the blob just written, so a
    // replacement the fresh read can see is left exactly as it
    // landed — and the mutation refuses with the slice-50 error,
    // so a lock at any point in the seal wins exactly as if the
    // write had never started.
    if (epochAtStart !== null && epochAtStart !== lockEpoch) {
      if (lastStoredBlob !== null && (await storage.read()) === nextBlob) {
        if ((await storage.read()) === nextBlob) {
          await storage.write(lastStoredBlob);
        }
      }
      throw new Error("the vault was locked while the change was being sealed; nothing was written");
    }
    lastStoredBlob = nextBlob;
  };

  const requireUnlocked = () => {
    if (key === null || entries === null) {
      throw new Error("the vault is locked");
    }
  };

  return {
    // Internal (CLAUDE-SHROUD-112: stripped by handOut before
    // the vault reaches a caller): seal a brand-new, empty vault.
    async sealNew(passphrase) {
      const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
      key = await deriveKey(passphrase, salt, iterations);
      const fields = {
        version: FORMAT_VERSION,
        kdf: KDF_NAME,
        iterations,
        salt: toB64(salt),
      };
      header = {
        ...fields,
        verifier: await encryptJson(key, VERIFIER_PLAINTEXT, headerAad(fields)),
      };
      entries = new Map();
      await persist();
    },

    // Internal (CLAUDE-SHROUD-112: stripped by handOut before
    // the vault reaches a caller): verify the passphrase against
    // a stored blob and load it.
    // `raw` is the exact stored string the blob was parsed from
    // (CLAUDE-SHROUD-63 baseline); it defaults to the canonical
    // re-serialisation for callers that only hold the parsed blob.
    async unlockWith(passphrase, blob, raw = null) {
      validateBlob(blob);
      const candidate = await deriveKey(passphrase, fromB64(blob.salt), blob.iterations);
      let verifier;
      try {
        verifier = await decryptJson(candidate, blob.verifier, headerAad(blob));
      } catch {
        throw new Error("wrong passphrase or corrupted vault");
      }
      if (verifier !== VERIFIER_PLAINTEXT) {
        throw new Error("wrong passphrase or corrupted vault");
      }
      let payload;
      try {
        payload = await decryptJson(candidate, blob.payload, payloadAad(blob));
      } catch {
        throw new Error("wrong passphrase or corrupted vault");
      }
      // CLAUDE-SHROUD-89: a payload can decrypt cleanly under the
      // right passphrase and still not be a payload this core
      // sealed — a blob written by a different build, a restore
      // spliced from another format version's payload under this
      // header, or plain corruption the GCM tag cannot see
      // because the bytes are a genuine ciphertext of the wrong
      // shape. The map construction below trusted the shape
      // blindly: a non-array `entries` (or a scalar/null payload)
      // died on a raw TypeError ("payload.entries.map is not a
      // function"), an entry missing its fields opened silently
      // and listed with undefined kind/label, and two entries
      // sharing an id silently collapsed into one (probe on main
      // db81eff, payloads sealed in this exact format with the
      // probe's own passphrase). The decrypted payload is now
      // validated to the shape sealNew/persist write — an object
      // whose `entries` is an array of well-formed entries (the
      // addEntry field rules) with unique ids — and every failure
      // is the vault's own corruption error, never a raw
      // TypeError and never a silent acceptance.
      if (payload === null || typeof payload !== "object" || Array.isArray(payload) || !Array.isArray(payload.entries)) {
        throw new Error("wrong passphrase or corrupted vault");
      }
      // CLAUDE-SHROUD-91: the payload object itself is exact too —
      // persist seals { entries } and nothing else, but a payload
      // carrying a field beside `entries` opened cleanly and the
      // foreign field was silently dropped at the next persist
      // (probe on main 2e1c2b4, payload sealed in this exact
      // format). Slices 89/90 made the entries and their shape
      // exact; the container is held to the same rule.
      const payloadKeys = Object.keys(payload);
      if (payloadKeys.length !== 1 || payloadKeys[0] !== "entries") {
        throw new Error("wrong passphrase or corrupted vault");
      }
      const seenIds = new Set();
      for (const entry of payload.entries) {
        // CLAUDE-SHROUD-111: the id check measured raw length,
        // so a whitespace-only id passed — an entry this core
        // never sealed (its ids are randomUUIDs) opened, was
        // listed and handed out under a blank id, and every
        // later persist re-sealed it. Blank counts as none, as
        // with passphrases (slice 106), entry fields (slice
        // 107) and adapter keys (slice 110): an id whose
        // trimmed length is zero is refused on the same
        // corruption error. An id with content keeps its
        // surrounding spaces — the id itself is never trimmed.
        if (entry === null || typeof entry !== "object" || typeof entry.id !== "string" || entry.id.trim().length === 0 || seenIds.has(entry.id)) {
          throw new Error("wrong passphrase or corrupted vault");
        }
        // CLAUDE-SHROUD-90: slice 89 checked each field's VALUE
        // but not the entry's exact SHAPE — an entry carrying a
        // field this core never writes opened, was handed out by
        // getEntry, and was re-sealed verbatim by every later
        // persist, so foreign data rode inside the vault forever;
        // and an entry missing `origin` (which addEntry always
        // writes, as null when unset) opened and listed with the
        // field absent (probe on main 59344a8, payloads sealed
        // in this exact format). An entry this core sealed
        // carries exactly the five fields addEntry writes — no
        // more, no fewer — and anything else is refused on the
        // same corruption error.
        const entryKeys = Object.keys(entry);
        if (
          entryKeys.length !== 5 ||
          !entryKeys.every((k) => k === "id" || k === "kind" || k === "label" || k === "secret" || k === "origin")
        ) {
          throw new Error("wrong passphrase or corrupted vault");
        }
        seenIds.add(entry.id);
        try {
          validateEntryFields(entry);
        } catch {
          throw new Error("wrong passphrase or corrupted vault");
        }
      }
      key = candidate;
      header = {
        version: blob.version,
        kdf: blob.kdf,
        iterations: blob.iterations,
        salt: blob.salt,
        verifier: blob.verifier,
      };
      // CLAUDE-SHROUD-108: the stored origins are normalised on
      // the way in, by the same storedOrigin rule slice 107
      // applied at the write boundary. Slice 107 stopped
      // addEntry/updateEntry SEALING a padded or blank origin,
      // but a blob sealed before that fix — or by any other
      // writer of this format — still carries them, and the map
      // below took the entries verbatim: a padded origin was
      // listed and handed out with its padding intact (never
      // matching the trimmed origin a presentation is judged
      // against), a whitespace-only origin was handed out as a
      // string instead of the null every other layer reads as
      // "no origin", and every later persist re-sealed both
      // verbatim, so the defect survived indefinitely (probe on
      // main 89d45da, hand-sealed payload in this exact format).
      // The entries this vault holds are the entries in their
      // stored form — trimmed, blank as null — and the next
      // persist seals that form.
      entries = new Map(payload.entries.map((entry) => [entry.id, { ...entry, origin: storedOrigin(entry.origin) }]));
      lastStoredBlob = raw ?? JSON.stringify(blob);
    },

    isUnlocked() {
      return key !== null;
    },

    // Drop the key and every decrypted entry. The sealed blob in
    // storage is untouched — locking never destroys data.
    lock() {
      lockEpoch++;
      key = null;
      entries = null;
    },

    // Add an entry. `kind` is one of ENTRY_KINDS; `secret` is the
    // sensitive value (a password, a credential reference, note text)
    // and only ever exists inside the ciphertext or unlocked memory.
    async addEntry(entryArg = {}) { return serialized(async () => {
      requireUnlocked();
      requireEntryArgument(entryArg, "an entry");
      const { kind, label, secret, origin = null } = entryArg;
      validateEntryFields({ kind, label, secret, origin });
      const epochAtStart = lockEpoch;
      const entry = {
        id: globalThis.crypto.randomUUID(),
        kind,
        label,
        secret,
        origin: storedOrigin(origin),
      };
      // CLAUDE-SHROUD-49: build the next entry map, persist() it
      // first, and commit it to the live entries only after the
      // write succeeds — the slice-38 persist-first pattern
      // (GROK-72 F1) that updateEntry / removeEntry got and this
      // method, the last entry-mutating one, escaped. The old code
      // set the entry before persist(), so a throwing storage
      // write left the "failed" entry in memory and the next
      // ordinary write sealed it into the stored vault.
      const nextEntries = new Map(entries);
      nextEntries.set(entry.id, entry);
      await persist(key, header, nextEntries, epochAtStart);
      entries = nextEntries;
      return { ...entry };
    }); },

    // One entry, secret included — the caller asked for it explicitly.
    getEntry(id) {
      requireUnlocked();
      const entry = entries.get(id);
      return entry ? { ...entry } : null;
    },

    // Entry metadata only: labels, kinds and origins, never secrets.
    // Safe to render in a list while the user picks what to open.
    listEntries() {
      requireUnlocked();
      return [...entries.values()].map(({ id, kind, label, origin }) => ({ id, kind, label, origin }));
    },

    async updateEntry(id, patch = {}) { return serialized(async () => {
      requireUnlocked();
      requireEntryArgument(patch, "an entry patch");
      const entry = entries.get(id);
      if (!entry) {
        throw new Error("no such entry");
      }
      const epochAtStart = lockEpoch;
      // Same validation as addEntry (CLAUDE-SHROUD-12, fixing
      // GROK-59 F3): an update may not seal values an add would refuse.
      validateEntryFields({
        kind: patch.kind !== undefined ? patch.kind : entry.kind,
        label: patch.label !== undefined ? patch.label : entry.label,
        secret: patch.secret !== undefined ? patch.secret : entry.secret,
        origin: patch.origin !== undefined ? patch.origin : entry.origin,
      });
      const next = {
        ...entry,
        ...(patch.kind !== undefined ? { kind: patch.kind } : {}),
        ...(patch.label !== undefined ? { label: patch.label } : {}),
        ...(patch.secret !== undefined ? { secret: patch.secret } : {}),
        ...(patch.origin !== undefined ? { origin: storedOrigin(patch.origin) } : {}),
      };
      // CLAUDE-SHROUD-38 (GROK-72 F1): build the next entry map,
      // persist() it first, and commit it to the live entries only
      // after the write succeeds — the slice-35 changePassphrase
      // pattern. The old code set the entry before persist(), so a
      // throwing storage write left the in-memory vault changed
      // while the caller was told the update had failed, and the
      // next ordinary write sealed the "failed" change.
      const nextEntries = new Map(entries);
      nextEntries.set(id, next);
      await persist(key, header, nextEntries, epochAtStart);
      entries = nextEntries;
      return { ...next };
    }); },

    async removeEntry(id) { return serialized(async () => {
      requireUnlocked();
      if (!entries.has(id)) {
        throw new Error("no such entry");
      }
      const epochAtStart = lockEpoch;
      // CLAUDE-SHROUD-38 (GROK-72 F1): same persist-first pattern
      // as updateEntry above — a throwing write must leave the
      // in-memory entries exactly as they were.
      const nextEntries = new Map(entries);
      nextEntries.delete(id);
      await persist(key, header, nextEntries, epochAtStart);
      entries = nextEntries;
    }); },

    // Re-seal the same entries under a new passphrase (fresh salt).
    // The caller must already hold the vault unlocked — this is a
    // change by the owner, never a recovery path.
    async changePassphrase(nextPassphrase) { return serialized(async () => {
      requireUnlocked();
      requirePassphrase(nextPassphrase);
      // Capture the entry map alongside the epoch (CLAUDE-SHROUD-50):
      // lock() nulls the closure's map, so reading it after the
      // derive awaits below would hand persist() null instead of
      // the entries this change was sealing.
      const epochAtStart = lockEpoch;
      const entriesAtStart = entries;
      // CLAUDE-SHROUD-35 (GROK-71 F1): derive the new key and header
      // into LOCALS and persist with them; assign key/header only
      // after the write succeeds. The old code swapped key/header
      // before persist(), so a throwing write left the vault open
      // on the new key while storage still held the old blob — the
      // next ordinary write then silently re-sealed under the new
      // passphrase and the old one stopped opening.
      const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
      const nextKey = await deriveKey(nextPassphrase, salt, header.iterations);
      const fields = {
        version: header.version,
        kdf: header.kdf,
        iterations: header.iterations,
        salt: toB64(salt),
      };
      const nextHeader = {
        ...fields,
        verifier: await encryptJson(nextKey, VERIFIER_PLAINTEXT, headerAad(fields)),
      };
      await persist(nextKey, nextHeader, entriesAtStart, epochAtStart);
      key = nextKey;
      header = nextHeader;
    }); },
  };
}
