// Moonshroud vault storage adapter for the extension popup
// (CLAUDE-SHROUD-17, slice 17).
//
// Slices 8/15 kept the popup vault on the in-memory adapter only, and
// the README named the follow-on explicitly: "Persisting the vault
// inside the extension popup (it would need the manifest's first
// permission) is a later, separately-claimed decision". This slice is
// that claim. The manifest now requests exactly one permission —
// "storage" — and nothing else: still no host access, no content
// scripts, no background worker, no network.
//
// The vault core's storage shape is synchronous ({ read, write,
// clear }) while chrome.storage.local is promise-based, so this
// adapter is a write-through cache: an async factory loads the one
// sealed blob out of the extension storage area once, the core then
// reads and writes the cache synchronously, and every write is also
// queued to the storage area in order. flush() awaits the queue and
// rethrows the last storage error, so a surface can tell the user
// when a write did not land instead of pretending it persisted.
// Since CLAUDE-SHROUD-22 (GROK-64 F1) a failed flush also rolls the
// cache back to the last value the storage area actually holds: a
// write that never landed must not keep serving from the cache —
// before this fix a failed restore left the blob in the cache, so a
// retry was refused as "already holds a vault" and Open unlocked a
// vault that existed nowhere on disk.
//
// What is stored — and what is not:
// - One string under one key: the vault's sealed blob (format
//   version, KDF parameters, salt, AES-256-GCM ciphertext). Labels,
//   origins and secrets exist only inside that ciphertext.
// - The passphrase is never passed to, derived by, or stored by this
//   adapter. Anyone who can read this browser profile's extension
//   storage can copy the blob; its only protection is the
//   passphrase, exactly as strong as the passphrase is. The vault
//   remains a local security claim, not on-chain privacy, and not
//   an audited password manager.
// - clear() removes the blob from the cache and the storage area
//   outright ("forget this device") — after it, nothing short of a
//   backup the user made themselves can bring the vault back.

export const POPUP_VAULT_KEY = "moonshroud.vault.v1";

// Build a vault-core storage adapter over a chrome.storage.local-
// shaped area ({ get, set, remove }, all promise-returning). `area`
// is injected so tests drive it with a fake; the popup passes
// chrome.storage.local. The factory is async because the existing
// blob must be loaded into the cache before the core can read it.
export async function createChromeStorageCache({ area, key = POPUP_VAULT_KEY } = {}) {
  if (
    !area ||
    typeof area.get !== "function" ||
    typeof area.set !== "function" ||
    typeof area.remove !== "function"
  ) {
    throw new Error("the chrome storage adapter requires an area with get/set/remove");
  }
  if (typeof key !== "string" || key.length === 0) {
    throw new Error("the chrome storage adapter requires a non-empty key");
  }
  const stored = await area.get(key);
  let cache = stored && typeof stored[key] === "string" ? stored[key] : null;
  // The last value the storage area is known to hold — the initial
  // load, updated by every queued operation that succeeds. This is
  // the rollback target when a later operation fails.
  let persisted = cache;

  let chain = Promise.resolve();
  let lastError = null;
  const enqueue = (op, landed) => {
    chain = chain.then(async () => {
      try {
        await op();
        persisted = landed;
        lastError = null;
      } catch (error) {
        lastError = error;
      }
    });
  };

  return {
    read: () => cache,
    write: (next) => {
      cache = next;
      enqueue(() => area.set({ [key]: next }), next);
    },
    clear: () => {
      cache = null;
      enqueue(() => area.remove(key), null);
    },
    // Await every queued write/remove; throws the last storage error
    // if one failed, so callers never claim persistence that did not
    // happen. On failure the cache is rolled back to the last
    // persisted value first (CLAUDE-SHROUD-22, GROK-64 F1), so the
    // cache never keeps serving a blob the area does not hold.
    flush: async () => {
      await chain;
      if (lastError) {
        const error = lastError;
        lastError = null;
        cache = persisted;
        throw error;
      }
    },
  };
}
