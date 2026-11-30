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
