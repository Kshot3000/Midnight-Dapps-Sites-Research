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
// As built in slice 11 the extension popup did NOT use this
// adapter: it stayed on the in-memory adapter and the manifest
// stayed permissionless. That is history — slice 17
// (CLAUDE-SHROUD-17) gave the manifest its first permission
// ("storage") and the popup its own adapter
// (`src/chrome-storage.mjs`). (Updated CLAUDE-SHROUD-18 / GROK-62 F4.)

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
  // A blank key is no key (CLAUDE-SHROUD-110): the check measured
  // raw length, so a whitespace-only key passed and the vault was
  // stored under "   " — a key no surface names, colliding with
  // any other blank-keyed value in the same backend and invisible
  // to anyone inspecting storage by the real key. Blank counts as
  // none, as with origins (slice 16), amounts (slice 44),
  // passphrases (slice 106) and entry fields (slice 107); a key
  // with content keeps its surrounding spaces — the key itself is
  // never trimmed.
  if (typeof key !== "string" || key.trim().length === 0) {
    throw new Error("the web storage adapter requires a non-empty key");
  }
  return {
    read: () => {
      const value = backend.getItem(key);
      if (value === null || value === undefined) return null;
      // Only the sealed blob text can be read back
      // (CLAUDE-SHROUD-130): slice 120 stopped this adapter
      // WRITING a non-string or blank value, and slices
      // 122/129 made the chrome adapter refuse one on every
      // read path, but this adapter's read still passed
      // whatever the backend held straight through as the
      // blob — a slot holding "" or "   " (a value another
      // writer, or corruption, left there) was served as
      // the vault, so openVault misreported it as
      // "unsupported vault format" and createVault refused
      // over it as "already holds a vault" (probe on main
      // a3d3794). No write path in this project can produce
      // a non-string or a blank — so a present value that
      // is not a non-blank string is a foreign value like
      // any other, refused with this adapter's own error,
      // leaving the slot exactly as it was.
      if (typeof value !== "string" || value.trim().length === 0) {
        throw new Error("the web storage adapter found a value in the vault slot that is not the sealed blob text");
      }
      return value;
    },
    write: (next) => {
      // Only the sealed blob text can be stored (CLAUDE-SHROUD-120):
      // the write passed its value straight to the backend, whose
      // Web Storage coercion stored "[object Object]", "null" or
      // "42" in the vault slot — the sealed blob was gone, replaced
      // by text no open could ever read, with no error anywhere.
      // The one value this adapter ever stores is the vault core's
      // sealed-blob string; anything else — a non-string, or a
      // blank string, which is no blob at all (blank counts as
      // none, as with the key above) — is refused before the
      // backend is touched, leaving the stored vault untouched.
      if (typeof next !== "string" || next.trim().length === 0) {
        throw new Error("the web storage adapter can only store the sealed blob text");
      }
      backend.setItem(key, next);
    },
    clear: () => {
      backend.removeItem(key);
    },
  };
}
