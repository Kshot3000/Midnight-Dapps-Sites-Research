import assert from "node:assert/strict";
import { test } from "node:test";

import { createWebStorage, VAULT_STORAGE_KEY } from "../src/storage.mjs";
import { createVault, openVault } from "../src/vault.mjs";

// A Web Storage-shaped fake: the same getItem/setItem/removeItem
// surface window.localStorage exposes, backed by a Map.
function fakeBackend() {
  const map = new Map();
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

test("the web storage adapter round-trips, overwrites and clears under one key", () => {
  const backend = fakeBackend();
  const storage = createWebStorage({ backend });
  assert.equal(storage.read(), null);
  storage.write("sealed-one");
  assert.equal(storage.read(), "sealed-one");
  assert.equal(backend.map.get(VAULT_STORAGE_KEY), "sealed-one");
  assert.equal(backend.map.size, 1);
  storage.write("sealed-two");
  assert.equal(storage.read(), "sealed-two");
  storage.clear();
  assert.equal(storage.read(), null);
  assert.equal(backend.map.size, 0);
});

test("the adapter refuses a backend without the Web Storage shape", () => {
  assert.throws(() => createWebStorage({ backend: {} }), /getItem\/setItem\/removeItem/);
  assert.throws(() => createWebStorage({}), /getItem\/setItem\/removeItem/);
  assert.throws(() => createWebStorage({ backend: fakeBackend(), key: "" }), /non-empty key/);
  // A blank key is no key (CLAUDE-SHROUD-110): a whitespace-only
  // key passed the raw-length check and stored the vault under
  // "   ", a key no surface names.
  assert.throws(() => createWebStorage({ backend: fakeBackend(), key: "   " }), /non-empty key/);
  assert.throws(() => createWebStorage({ backend: fakeBackend(), key: "\t\n" }), /non-empty key/);
});

// The slice-11 promise, exercised end to end: a vault created over
// the persistent adapter is still there for a fresh openVault over a
// NEW adapter on the same backend — the "reload" case — and the
// stored string is the sealed blob only.
test("a vault persists across adapter instances and the stored blob holds no plaintext", async () => {
  const backend = fakeBackend();
  const created = await createVault({
    passphrase: "invented persist passphrase",
    storage: createWebStorage({ backend }),
    iterations: 1_000,
  });
  await created.addEntry({
    kind: "note",
    label: "Invented persist label",
    secret: "invented persist secret",
    origin: "https://example.invalid",
  });
  created.lock();

  const stored = backend.map.get(VAULT_STORAGE_KEY);
  assert.equal(typeof stored, "string");
  for (const plain of ["invented persist passphrase", "Invented persist label", "invented persist secret", "example.invalid"]) {
    assert.ok(!stored.includes(plain), `stored blob must not contain: ${plain}`);
  }
  const blob = JSON.parse(stored);
  assert.deepEqual(Object.keys(blob).sort(), ["iterations", "kdf", "payload", "salt", "verifier", "version"]);

  const reopened = await openVault({
    passphrase: "invented persist passphrase",
    storage: createWebStorage({ backend }),
  });
  assert.equal(reopened.listEntries().length, 1);
  await assert.rejects(
    () => openVault({ passphrase: "wrong invented passphrase", storage: createWebStorage({ backend }) }),
    /wrong passphrase/,
  );
});

test("forgetting (clear) removes the stored vault for good", async () => {
  const backend = fakeBackend();
  const storage = createWebStorage({ backend });
  await createVault({ passphrase: "invented forget passphrase", storage, iterations: 1_000 });
  storage.clear();
  await assert.rejects(
    () => openVault({ passphrase: "invented forget passphrase", storage: createWebStorage({ backend }) }),
    /no vault/,
  );
});

test("the adapter honours a custom key and touches no other key (CLAUDE-SHROUD-88)", () => {
  const backend = fakeBackend();
  const storage = createWebStorage({ backend, key: "custom.vault.key" });
  storage.write("sealed-custom");
  assert.equal(backend.map.get("custom.vault.key"), "sealed-custom");
  assert.equal(backend.map.has(VAULT_STORAGE_KEY), false, "the default key is untouched");
  assert.equal(storage.read(), "sealed-custom");
  storage.clear();
  assert.equal(backend.map.size, 0);
});

test("the adapter refuses each missing backend method and each bad key (CLAUDE-SHROUD-88)", () => {
  const full = fakeBackend();
  assert.throws(() => createWebStorage({ backend: { setItem: full.setItem, removeItem: full.removeItem } }), /getItem\/setItem\/removeItem/, "missing getItem refused");
  assert.throws(() => createWebStorage({ backend: { getItem: full.getItem, removeItem: full.removeItem } }), /getItem\/setItem\/removeItem/, "missing setItem refused");
  assert.throws(() => createWebStorage({ backend: { getItem: full.getItem, setItem: full.setItem } }), /getItem\/setItem\/removeItem/, "missing removeItem refused");
  assert.throws(() => createWebStorage({ backend: null }), /getItem\/setItem\/removeItem/, "a null backend refused");
  assert.throws(() => createWebStorage({ backend: full, key: 42 }), /non-empty key/, "a non-string key refused");
  assert.throws(() => createWebStorage({ backend: full, key: null }), /non-empty key/, "a null key refused");
});

test("the adapter's write returns nothing and its read passes the backend value through (CLAUDE-SHROUD-88)", () => {
  const backend = fakeBackend();
  const storage = createWebStorage({ backend });
  assert.equal(storage.write("sealed-x"), undefined, "write is fire-and-forget by shape");
  assert.equal(storage.read(), "sealed-x");
  backend.map.set(VAULT_STORAGE_KEY, "changed elsewhere");
  assert.equal(storage.read(), "changed elsewhere", "read is a live pass-through, not a cache");
});

test("the adapter refuses a non-string or blank write and stores nothing (CLAUDE-SHROUD-120)", () => {
  const backend = fakeBackend();
  const storage = createWebStorage({ backend });
  storage.write("sealed-good");
  // Until slice 120 the write passed its value straight to the
  // backend, whose Web Storage coercion stored "[object Object]",
  // "null" or "42" in the vault slot — the sealed blob was gone,
  // replaced by text no open could ever read, with no error.
  for (const bad of [{ iv: "x" }, null, undefined, 42, true, "", "   ", "\t\n"]) {
    assert.throws(() => storage.write(bad), /sealed blob text/, `write of ${String(bad)} refused`);
  }
  assert.equal(storage.read(), "sealed-good", "a refused write leaves the stored vault untouched");
  assert.equal(backend.map.size, 1);
  assert.equal(backend.map.get(VAULT_STORAGE_KEY), "sealed-good");
});

test("the adapter refuses a present non-string or blank slot value on read (CLAUDE-SHROUD-130)", () => {
  const backend = fakeBackend();
  const storage = createWebStorage({ backend });
  // Slice 120 stopped this adapter WRITING a non-string or
  // blank value, and slices 122/129 made the chrome adapter
  // refuse one on every read path — but this adapter's read
  // still passed whatever the backend held straight through
  // as the blob: a slot holding "" or "   " (a value another
  // writer, or corruption, left there) was served as the
  // vault, so openVault misreported it as "unsupported vault
  // format" and createVault refused over it as "already
  // holds a vault" (probe on main a3d3794). A present value
  // that is not the sealed blob text is refused with the
  // adapter's own error, and the slot is left untouched.
  for (const bad of ["", "   ", "\t\n", 42, true, { iv: "x" }]) {
    backend.map.set(VAULT_STORAGE_KEY, bad);
    assert.throws(() => storage.read(), /not the sealed blob text/, `read of ${String(bad)} refused`);
    assert.equal(backend.map.get(VAULT_STORAGE_KEY), bad, "a refused read leaves the slot untouched");
  }
  backend.map.set(VAULT_STORAGE_KEY, "sealed-elsewhere");
  assert.equal(storage.read(), "sealed-elsewhere", "a genuine blob still passes through live");
  backend.map.delete(VAULT_STORAGE_KEY);
  assert.equal(storage.read(), null, "an absent slot still reads as no vault");
});
