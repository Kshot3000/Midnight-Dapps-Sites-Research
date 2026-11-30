// Moonshroud vault persistent storage adapter (CLAUDE-SHROUD-11,
// slice 11).
//
// Slices 6–8 shipped the vault core and its two surfaces over the
// in-memory adapter only: the sealed blob died with the tab or the
// popup. The README named the follow-on explicitly — "a real storage
// backend for the vault (persisting the sealed blob beyond the tab or
// the popup) is a later, separately-claimed decision". This slice is
// that claim, scoped to the review page: an adapter over a Web
// Storage backend (window.localStorage in the browser) that persists
// ONLY the sealed blob the vault core hands it.
//
// What the adapter can and cannot see:
// - It stores one string under one key: the vault's sealed blob —
//   format version, KDF parameters, salt, and AES-256-GCM ciphertext.
//   Labels, origins and secrets exist only inside that ciphertext.
// - The passphrase is NEVER passed to, derived by, or stored by this
//   adapter. Anyone who can read this browser profile can copy the
//   blob; its only protection is the passphrase, exactly as strong as
//   the passphrase is. The vault remains a local security claim, not
//   on-chain privacy, and not an audited password manager.
// - clear() removes the blob outright ("forget this device") — after
//   it, openVault on this adapter fails with "no vault", and nothing
//   short of a backup the user made themselves can bring it back.
//
// The extension popup does NOT use this adapter in this slice: it
// stays on the in-memory adapter and the manifest stays
// permissionless (no "storage" permission). Persisting inside the
// extension is a separate later decision.

export const VAULT_STORAGE_KEY = "moonshroud.vault.v1";

// Build a vault-core storage adapter ({ read, write, clear }) over a
// Web Storage-like backend ({ getItem, setItem, removeItem }).
// `backend` is injected so tests drive it with a fake; the page
// passes window.localStorage.
export function createWebStorage({ backend, key = VAULT_STORAGE_KEY } = {}) {
  if (
    !backend ||
    typeof backend.getItem !== "function" ||
    typeof backend.setItem !== "function" ||
    typeof backend.removeItem !== "function"
  ) {
    throw new Error("the web storage adapter requires a backend with getItem/setItem/removeItem");
  }
  if (typeof key !== "string" || key.length === 0) {
    throw new Error("the web storage adapter requires a non-empty key");
  }
  return {
    read: () => backend.getItem(key),
    write: (next) => {
      backend.setItem(key, next);
    },
    clear: () => {
      backend.removeItem(key);
    },
  };
}
