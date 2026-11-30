import assert from "node:assert/strict";
import { test } from "node:test";

import { createChromeStorageCache, POPUP_VAULT_KEY } from "../src/chrome-storage.mjs";
import { createVault, openVault } from "../src/vault.mjs";

// A chrome.storage.local-shaped fake: promise-returning get/set/
// remove over a Map, exactly the surface the popup passes for real.
function fakeArea() {
  const map = new Map();
  return {
    map,
    get: async (k) => (map.has(k) ? { [k]: map.get(k) } : {}),
    set: async (obj) => {
      for (const [k, v] of Object.entries(obj)) map.set(k, v);
    },
    remove: async (k) => map.delete(k),
  };
}

test("the chrome storage cache round-trips, overwrites and clears under one key", async () => {
  const area = fakeArea();
  const storage = await createChromeStorageCache({ area });
  assert.equal(storage.read(), null);
  storage.write("sealed-one");
  assert.equal(storage.read(), "sealed-one");
  await storage.flush();
  assert.equal(area.map.get(POPUP_VAULT_KEY), "sealed-one");
  assert.equal(area.map.size, 1);
  storage.write("sealed-two");
  await storage.flush();
  assert.equal(area.map.get(POPUP_VAULT_KEY), "sealed-two");
  storage.clear();
  assert.equal(storage.read(), null);
  await storage.flush();
  assert.equal(area.map.size, 0);
});

test("the adapter refuses an area without the chrome storage shape", async () => {
  await assert.rejects(() => createChromeStorageCache({ area: {} }), /get\/set\/remove/);
  await assert.rejects(() => createChromeStorageCache({}), /get\/set\/remove/);
  await assert.rejects(
    () => createChromeStorageCache({ area: fakeArea(), key: "" }),
    /non-empty key/,
  );
});

// The slice-17 promise, exercised end to end: a vault created over
// the popup's persistent adapter is still there for a fresh cache
// over the same area — the "popup closed and reopened" case — and
// the stored string is the sealed blob only.
test("a vault persists across popup sessions and the stored blob holds no plaintext", async () => {
  const area = fakeArea();
  const first = await createChromeStorageCache({ area });
  const created = await createVault({
    passphrase: "invented popup persist passphrase",
    storage: first,
    iterations: 1_000,
  });
  await created.addEntry({
    kind: "note",
    label: "Invented popup persist label",
    secret: "invented popup persist secret",
    origin: "https://example.invalid",
  });
  created.lock();
  await first.flush();

  const stored = area.map.get(POPUP_VAULT_KEY);
  assert.equal(typeof stored, "string");
  for (const plain of [
    "invented popup persist passphrase",
    "Invented popup persist label",
    "invented popup persist secret",
    "example.invalid",
  ]) {
    assert.ok(!stored.includes(plain), `stored blob must not contain: ${plain}`);
  }

  const second = await createChromeStorageCache({ area });
  const reopened = await openVault({
    passphrase: "invented popup persist passphrase",
    storage: second,
  });
  assert.equal(reopened.listEntries().length, 1);
  await assert.rejects(
    () => openVault({ passphrase: "wrong invented passphrase", storage: second }),
    /wrong passphrase/,
  );
});

test("flush surfaces a storage failure instead of claiming persistence", async () => {
  const area = fakeArea();
  area.set = async () => {
    throw new Error("QUOTA_BYTES quota exceeded");
  };
  const storage = await createChromeStorageCache({ area });
  storage.write("sealed-never-lands");
  assert.equal(storage.read(), "sealed-never-lands", "the cache serves the write until flush settles it");
  await assert.rejects(() => storage.flush(), /QUOTA_BYTES/);
  // CLAUDE-SHROUD-22 (GROK-64 F1) flip, stated in the app README:
  // this test used to assert the cache kept serving the failed
  // write after flush; a failed flush now rolls the cache back to
  // the last persisted value (here: nothing), so the cache never
  // claims a blob the storage area does not hold.
  assert.equal(storage.read(), null, "a failed flush rolls the cache back to the persisted value");
});

test("a failed flush rolls back to the last persisted value and a retry lands (CLAUDE-SHROUD-22)", async () => {
  const area = fakeArea();
  const storage = await createChromeStorageCache({ area });
  storage.write("sealed-persisted");
  await storage.flush();
  let failing = true;
  const realSet = area.set;
  area.set = async (obj) => {
    if (failing) throw new Error("QUOTA_BYTES quota exceeded");
    return realSet(obj);
  };
  storage.write("sealed-never-lands");
  await assert.rejects(() => storage.flush(), /QUOTA_BYTES/);
  assert.equal(storage.read(), "sealed-persisted", "rollback restores the value the area actually holds");
  failing = false;
  storage.write("sealed-retry");
  await storage.flush();
  assert.equal(storage.read(), "sealed-retry");
  assert.equal(area.map.get(POPUP_VAULT_KEY), "sealed-retry");
});

test("a failed clear rolls back too, so Forget never claims a removal that did not land (CLAUDE-SHROUD-22)", async () => {
  const area = fakeArea();
  const storage = await createChromeStorageCache({ area });
  storage.write("sealed-persisted");
  await storage.flush();
  area.remove = async () => {
    throw new Error("storage unavailable");
  };
  storage.clear();
  await assert.rejects(() => storage.flush(), /storage unavailable/);
  assert.equal(storage.read(), "sealed-persisted");
  assert.equal(area.map.get(POPUP_VAULT_KEY), "sealed-persisted");
});

test("forgetting (clear) removes the persisted vault for good", async () => {
  const area = fakeArea();
  const storage = await createChromeStorageCache({ area });
  await createVault({ passphrase: "invented forget passphrase", storage, iterations: 1_000 });
  await storage.flush();
  storage.clear();
  await storage.flush();
  const fresh = await createChromeStorageCache({ area });
  await assert.rejects(
    () => openVault({ passphrase: "invented forget passphrase", storage: fresh }),
    /no vault/,
  );
});
