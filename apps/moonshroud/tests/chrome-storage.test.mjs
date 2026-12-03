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
  // A blank key is no key (CLAUDE-SHROUD-110): a whitespace-only
  // key passed the raw-length check and stored the vault under
  // "  ", a key no surface names.
  await assert.rejects(
    () => createChromeStorageCache({ area: fakeArea(), key: "  " }),
    /non-empty key/,
  );
  await assert.rejects(
    () => createChromeStorageCache({ area: fakeArea(), key: "\t\n" }),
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

// CLAUDE-SHROUD-24 (GROK-65 F1/F5): two popup instances over one
// storage area must not diverge. The fake hub below shares one Map
// and one onChanged emitter; set/remove fire the emitter the way
// chrome.storage.onChanged reports every write, including the
// writer's own (which the writer's adapter must ignore as an echo).
function fakeHub() {
  const map = new Map();
  const listeners = [];
  const fire = (key) => {
    const change = { [key]: { newValue: map.has(key) ? map.get(key) : undefined } };
    for (const fn of listeners) fn(change, "local");
  };
  return {
    map,
    onChanged: { addListener: (fn) => listeners.push(fn) },
    area: {
      get: async (k) => (map.has(k) ? { [k]: map.get(k) } : {}),
      set: async (obj) => {
        for (const [k, v] of Object.entries(obj)) { map.set(k, v); fire(k); }
      },
      remove: async (k) => { map.delete(k); fire(k); },
    },
  };
}

test("a second instance follows the first instance's writes and cannot create over its vault (CLAUDE-SHROUD-24)", async () => {
  const hub = fakeHub();
  const aExternal = [];
  const bExternal = [];
  const a = await createChromeStorageCache({ area: hub.area, onChanged: hub.onChanged, onExternalChange: (v) => aExternal.push(v) });
  const b = await createChromeStorageCache({ area: hub.area, onChanged: hub.onChanged, onExternalChange: (v) => bExternal.push(v) });
  await createVault({ passphrase: "invented hub passphrase", storage: a, iterations: 1_000 });
  await a.flush();
  assert.equal(aExternal.length, 0, "an instance's own writes never fire its external-change callback");
  assert.equal(bExternal.length, 1, "the other instance is told its stored vault changed");
  assert.equal(b.read(), hub.map.get(POPUP_VAULT_KEY), "the second instance's cache follows the write");
  await assert.rejects(
    () => createVault({ passphrase: "invented other passphrase", storage: b, iterations: 1_000 }),
    /already holds a vault/,
    "create-over from a second instance is refused once it follows the first instance's write",
  );
  const opened = await openVault({ passphrase: "invented hub passphrase", storage: b });
  assert.equal(opened.isUnlocked(), true);
});

test("a Forget in one instance removes the vault for every instance (CLAUDE-SHROUD-24)", async () => {
  const hub = fakeHub();
  const bExternal = [];
  const a = await createChromeStorageCache({ area: hub.area, onChanged: hub.onChanged });
  const b = await createChromeStorageCache({ area: hub.area, onChanged: hub.onChanged, onExternalChange: (v) => bExternal.push(v) });
  await createVault({ passphrase: "invented hub passphrase", storage: a, iterations: 1_000 });
  await a.flush();
  assert.notEqual(b.read(), null);
  a.clear();
  await a.flush();
  assert.equal(b.read(), null, "the forgotten vault is gone from the second instance's cache too");
  assert.equal(bExternal.length, 2, "external changes reported the write, then the removal");
  assert.equal(typeof bExternal[0], "string");
  assert.equal(bExternal[1], null);
  await assert.rejects(
    () => openVault({ passphrase: "invented hub passphrase", storage: b }),
    /no vault/,
  );
});

// GROK-68 F3 (CLAUDE-SHROUD-30): own-write echoes were recognised
// only when the echoed value still equalled the cache, so two
// writes queued back to back made the FIRST write's echo look
// external — the instance locked itself as if another window had
// changed the vault. Echoes are now recognised against every write
// this instance has not yet seen echoed.
test("two back-to-back writes never fire the instance's own external-change callback (CLAUDE-SHROUD-30)", async () => {
  const hub = fakeHub();
  const external = [];
  const a = await createChromeStorageCache({ area: hub.area, onChanged: hub.onChanged, onExternalChange: (v) => external.push(v) });
  a.write("sealed-first");
  a.write("sealed-second");
  await a.flush();
  assert.equal(external.length, 0, "an older own-write echo arriving after a newer write is still an own echo");
  assert.equal(a.read(), "sealed-second");
  assert.equal(hub.map.get(POPUP_VAULT_KEY), "sealed-second");
  // A genuinely external write afterwards is still followed.
  hub.map.set(POPUP_VAULT_KEY, "sealed-elsewhere");
  const b = await createChromeStorageCache({ area: hub.area, onChanged: hub.onChanged });
  b.write("sealed-elsewhere-2");
  await b.flush();
  assert.deepEqual(external, ["sealed-elsewhere-2"], "external changes still fire once own echoes are consumed");
});

// CLAUDE-SHROUD-35 (GROK-71 F2): Chrome fires NO onChanged for a
// no-op — removing an absent key or re-setting the stored value —
// and a failed operation never echoes. The adapter must not leave
// unechoable entries in pendingEchoes: a stale null from a no-op
// clear in B used to swallow A's later genuine removal, so B kept
// serving (and could re-persist) a forgotten vault (GROK-65 F1's
// symptom on this sequence). This hub fires only on REAL changes,
// like Chrome.
function fakeChromeHub() {
  const map = new Map();
  const listeners = [];
  const fire = (key) => {
    const change = { [key]: { newValue: map.has(key) ? map.get(key) : undefined } };
    for (const fn of listeners) fn(change, "local");
  };
  return {
    map,
    onChanged: { addListener: (fn) => listeners.push(fn) },
    area: {
      get: async (k) => (map.has(k) ? { [k]: map.get(k) } : {}),
      set: async (obj) => {
        for (const [k, v] of Object.entries(obj)) {
          if (map.get(k) !== v) { map.set(k, v); fire(k); }
        }
      },
      remove: async (k) => {
        if (map.has(k)) { map.delete(k); fire(k); }
      },
    },
  };
}

test("a no-op clear in instance B does not swallow instance A's later real removal (CLAUDE-SHROUD-35, GROK-71 F2)", async () => {
  const hub = fakeChromeHub();
  const bExternal = [];
  const a = await createChromeStorageCache({ area: hub.area, onChanged: hub.onChanged });
  const b = await createChromeStorageCache({ area: hub.area, onChanged: hub.onChanged, onExternalChange: (v) => bExternal.push(v) });
  // B forgets while nothing is stored: a no-op clear, no echo ever.
  b.clear();
  await b.flush();
  // A creates a vault; B follows it.
  a.write("sealed-from-a");
  await a.flush();
  assert.deepEqual(bExternal, ["sealed-from-a"]);
  assert.equal(b.read(), "sealed-from-a");
  // A forgets for real: B's callback must still fire and its cache
  // must drop the blob — the stale null must not swallow this.
  a.clear();
  await a.flush();
  assert.deepEqual(bExternal, ["sealed-from-a", null], "A's genuine removal still fires B's external-change callback");
  assert.equal(b.read(), null, "the forgotten vault is gone from B's cache");
});

test("a failed clear in instance B does not swallow instance A's later real removal (CLAUDE-SHROUD-35, GROK-71 F2)", async () => {
  const hub = fakeChromeHub();
  const a = await createChromeStorageCache({ area: hub.area, onChanged: hub.onChanged });
  a.write("sealed-from-a");
  await a.flush();
  const bExternal = [];
  const failingArea = {
    ...hub.area,
    remove: async () => { throw new Error("storage unavailable (simulated)"); },
  };
  const b = await createChromeStorageCache({ area: failingArea, onChanged: hub.onChanged, onExternalChange: (v) => bExternal.push(v) });
  assert.equal(b.read(), "sealed-from-a");
  // B's Forget fails at the area: no echo ever arrives for it.
  b.clear();
  await assert.rejects(() => b.flush(), /storage unavailable/);
  // A forgets for real: B must still be told.
  a.clear();
  await a.flush();
  assert.deepEqual(bExternal, [null], "A's genuine removal still fires B's callback after B's failed clear");
  assert.equal(b.read(), null);
});

// CLAUDE-SHROUD-47 (GROK-74 F1, Medium): slice 35 compared each
// clear against `persisted`, the last value that had LANDED, so a
// second clear() queued while the first remove was still pending
// pushed a second expected null echo. Chrome fires one onChanged
// for the one real removal and none for the no-op, so the stale
// null stayed in pendingEchoes and swallowed another instance's
// later genuine removal — that instance kept serving (and could
// re-persist) a forgotten vault. Echo decisions now compare
// against `queued`, the value the area will hold after the queued
// operations run.
test("two clears queued before flush do not swallow another instance's later write and removal (CLAUDE-SHROUD-47, GROK-74 F1)", async () => {
  const hub = fakeChromeHub();
  const bExternal = [];
  const a = await createChromeStorageCache({ area: hub.area, onChanged: hub.onChanged });
  const b = await createChromeStorageCache({ area: hub.area, onChanged: hub.onChanged, onExternalChange: (v) => bExternal.push(v) });
  a.write("sealed-from-a");
  await a.flush();
  assert.deepEqual(bExternal, ["sealed-from-a"]);
  // B forgets twice inside one storage round-trip: both clear()
  // calls land before flush drains the queue.
  b.clear();
  b.clear();
  await b.flush();
  assert.equal(b.read(), null);
  assert.equal(hub.map.size, 0);
  // A writes again, then forgets for real: B must follow BOTH —
  // the stale second null must not swallow A's genuine removal.
  a.write("sealed-back-again");
  await a.flush();
  assert.equal(b.read(), "sealed-back-again");
  a.clear();
  await a.flush();
  assert.deepEqual(bExternal, ["sealed-from-a", "sealed-back-again", null],
    "A's genuine removal still fires B's external-change callback after B's double clear");
  assert.equal(b.read(), null, "the forgotten vault is gone from B's cache");
});

// CLAUDE-SHROUD-47 (GROK-74 F5): the write half of the slice-35
// no-push rule had no test — making write() always push passed
// every suite. B writes the value already persisted (a no-op set:
// Chrome fires no onChanged), then A moves the area away and back
// to that same value; the return is a real change and B must
// follow it, not consume its echo as B's own stale entry.
test("a write of the value already persisted leaves no stale echo: instance B still follows instance A's later return to it (CLAUDE-SHROUD-47, GROK-74 F5)", async () => {
  const hub = fakeChromeHub();
  const bExternal = [];
  const a = await createChromeStorageCache({ area: hub.area, onChanged: hub.onChanged });
  const b = await createChromeStorageCache({ area: hub.area, onChanged: hub.onChanged, onExternalChange: (v) => bExternal.push(v) });
  a.write("sealed-shared");
  await a.flush();
  assert.deepEqual(bExternal, ["sealed-shared"]);
  // B re-writes the value already persisted: no echo ever arrives.
  b.write("sealed-shared");
  await b.flush();
  // A writes a different value, then writes the shared value back.
  a.write("sealed-elsewhere");
  await a.flush();
  assert.equal(b.read(), "sealed-elsewhere");
  a.write("sealed-shared");
  await a.flush();
  assert.deepEqual(bExternal, ["sealed-shared", "sealed-elsewhere", "sealed-shared"],
    "A's genuine return to the already-persisted value still fires B's callback");
  assert.equal(b.read(), "sealed-shared", "B's cache follows A's return to the shared value");
});

// CLAUDE-SHROUD-52: an external change adopted MID-QUEUE diverged
// the cache from the area permanently — applyExternal moved the
// cache to the external value, this instance's queued write then
// landed and overwrote the area, and its echo was consumed as an
// own echo, so the cache never came back. Probe on main 38740e2:
// cache "sealed-elsewhere", area "sealed-mine" after flush. The
// gated hub below blocks this instance's set() until released, so
// the external event provably arrives while the write is queued.
function fakeGatedHub() {
  const map = new Map();
  const listeners = [];
  let release;
  let gate = null;
  let failSets = false;
  const fire = (key) => {
    const change = { [key]: { newValue: map.has(key) ? map.get(key) : undefined } };
    for (const fn of listeners) fn(change, "local");
  };
  return {
    map,
    fire,
    onChanged: { addListener: (fn) => listeners.push(fn) },
    blockNextSet: () => { gate = new Promise((r) => { release = r; }); },
    releaseSet: () => { if (release) release(); },
    setFailSets: (v) => { failSets = v; },
    area: {
      get: async (k) => (map.has(k) ? { [k]: map.get(k) } : {}),
      set: async (obj) => {
        if (gate) { const g = gate; gate = null; await g; }
        if (failSets) throw new Error("storage unavailable (simulated)");
        for (const [k, v] of Object.entries(obj)) { map.set(k, v); fire(k); }
      },
      remove: async (k) => { if (map.delete(k)) fire(k); },
    },
  };
}

test("an external change arriving mid-queue does not diverge the cache from the area (CLAUDE-SHROUD-52)", async () => {
  const hub = fakeGatedHub();
  const external = [];
  const a = await createChromeStorageCache({ area: hub.area, onChanged: hub.onChanged, onExternalChange: (v) => external.push(v) });
  hub.blockNextSet();
  a.write("sealed-mine");
  // Another instance's write commits while mine is still queued.
  hub.map.set(POPUP_VAULT_KEY, "sealed-elsewhere");
  hub.fire(POPUP_VAULT_KEY);
  assert.deepEqual(external, ["sealed-elsewhere"], "the surface is still told (locking is the safe direction)");
  assert.equal(a.read(), "sealed-mine", "the cache is not adopted away from the queued write mid-queue");
  hub.releaseSet();
  await a.flush();
  assert.equal(hub.map.get(POPUP_VAULT_KEY), "sealed-mine", "the queued write lands last and holds the area");
  assert.equal(a.read(), "sealed-mine", "cache and area agree after the queue drains");
});

test("a mid-queue external change is what the cache serves when the queued write then fails (CLAUDE-SHROUD-52)", async () => {
  const hub = fakeGatedHub();
  const a = await createChromeStorageCache({ area: hub.area, onChanged: hub.onChanged });
  hub.blockNextSet();
  a.write("sealed-mine");
  hub.map.set(POPUP_VAULT_KEY, "sealed-elsewhere");
  hub.fire(POPUP_VAULT_KEY);
  hub.setFailSets(true);
  hub.releaseSet();
  await assert.rejects(() => a.flush(), /storage unavailable/);
  hub.setFailSets(false);
  assert.equal(hub.map.get(POPUP_VAULT_KEY), "sealed-elsewhere", "the failed write never overwrote the external value");
  assert.equal(a.read(), "sealed-elsewhere", "the drain reconciles the cache to the value the area actually holds");
});

// CLAUDE-SHROUD-53: the slice-52 drain reconcile awaited its
// area.get() with the queue already counted drained, so a write
// queued during that read was clobbered by the reconcile adopting
// the pre-write value — cache "sealed-mine", area "sealed-second"
// after flush (probe on main 9a7b603). This hub gates both set()
// and get() (get snapshots at call time, like a read that began
// before a later commit) so both reconcile-window races are
// provable.
function fakeReconcileHub() {
  const map = new Map();
  const listeners = [];
  let setGate = null, setRelease = null, getGate = null, getRelease = null, getStarted = false;
  const fire = (key) => {
    const change = { [key]: { newValue: map.has(key) ? map.get(key) : undefined } };
    for (const fn of listeners) fn(change, "local");
  };
  return {
    map,
    fire,
    onChanged: { addListener: (fn) => listeners.push(fn) },
    blockNextSet: () => { setGate = new Promise((r) => { setRelease = r; }); },
    releaseSet: () => { if (setRelease) setRelease(); },
    blockNextGet: () => { getGate = new Promise((r) => { getRelease = r; }); },
    releaseGet: () => { if (getRelease) getRelease(); },
    getStarted: () => getStarted,
    area: {
      get: async (k) => {
        const snapshot = map.has(k) ? { [k]: map.get(k) } : {};
        if (getGate) { const g = getGate; getGate = null; getStarted = true; await g; }
        return snapshot;
      },
      set: async (obj) => {
        if (setGate) { const g = setGate; setGate = null; await g; }
        for (const [k, v] of Object.entries(obj)) { map.set(k, v); fire(k); }
      },
      remove: async (k) => { if (map.delete(k)) fire(k); },
    },
  };
}

test("a write queued during the drain reconcile is not clobbered by it (CLAUDE-SHROUD-53)", async () => {
  const hub = fakeReconcileHub();
  const a = await createChromeStorageCache({ area: hub.area, onChanged: hub.onChanged });
  hub.blockNextSet();
  a.write("sealed-mine");
  hub.map.set(POPUP_VAULT_KEY, "sealed-elsewhere");
  hub.fire(POPUP_VAULT_KEY);
  hub.blockNextGet();
  hub.releaseSet();
  for (let i = 0; i < 50 && !hub.getStarted(); i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(hub.getStarted(), true, "the drain reconcile read is in flight");
  a.write("sealed-second");
  hub.releaseGet();
  await a.flush();
  assert.equal(hub.map.get(POPUP_VAULT_KEY), "sealed-second", "the later write holds the area");
  assert.equal(a.read(), "sealed-second", "cache and area agree — the reconcile did not clobber the queued write");
});

test("an external change arriving during the drain reconcile is adopted by a re-read (CLAUDE-SHROUD-53)", async () => {
  const hub = fakeReconcileHub();
  const external = [];
  const a = await createChromeStorageCache({ area: hub.area, onChanged: hub.onChanged, onExternalChange: (v) => external.push(v) });
  hub.blockNextSet();
  a.write("sealed-mine");
  hub.map.set(POPUP_VAULT_KEY, "sealed-elsewhere");
  hub.fire(POPUP_VAULT_KEY);
  hub.blockNextGet();
  hub.releaseSet();
  for (let i = 0; i < 50 && !hub.getStarted(); i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(hub.getStarted(), true, "the drain reconcile read is in flight");
  // Another instance commits while the reconcile read (snapshotted
  // at "sealed-mine") is still in flight.
  hub.map.set(POPUP_VAULT_KEY, "sealed-elsewhere-2");
  hub.fire(POPUP_VAULT_KEY);
  hub.releaseGet();
  await a.flush();
  assert.deepEqual(external, ["sealed-elsewhere", "sealed-elsewhere-2"], "the surface is told about both external changes");
  assert.equal(a.read(), "sealed-elsewhere-2", "the reconcile re-reads instead of adopting its stale snapshot");
});

// CLAUDE-SHROUD-56: refresh() did its own area.get() outside the
// queue with none of the slice-53 guard. An external change
// arriving during that read was adopted by applyExternal (cache
// moved, surface callback fired) and then clobbered when refresh
// adopted its pre-change snapshot over it — cache "sealed-v1",
// area "sealed-elsewhere" after refresh, permanently (probe on
// main b5152aa). The gated hub above snapshots get() at call
// time, so each refresh-window race below is provable.
test("an external change arriving during a refresh read is not clobbered by it (CLAUDE-SHROUD-56)", async () => {
  const hub = fakeReconcileHub();
  const external = [];
  const a = await createChromeStorageCache({ area: hub.area, onChanged: hub.onChanged, onExternalChange: (v) => external.push(v) });
  a.write("sealed-v1");
  await a.flush();
  hub.blockNextGet();
  const refreshing = a.refresh();
  for (let i = 0; i < 50 && !hub.getStarted(); i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(hub.getStarted(), true, "the refresh read is in flight");
  // Another instance commits while the refresh read (snapshotted
  // at "sealed-v1") is still in flight.
  hub.map.set(POPUP_VAULT_KEY, "sealed-elsewhere");
  hub.fire(POPUP_VAULT_KEY);
  hub.releaseGet();
  assert.equal(await refreshing, true, "refresh reports the change it ends up adopting");
  assert.deepEqual(external, ["sealed-elsewhere"], "the surface is told about the external change");
  assert.equal(a.read(), "sealed-elsewhere", "refresh re-reads instead of adopting its stale snapshot");
  assert.equal(hub.map.get(POPUP_VAULT_KEY), "sealed-elsewhere", "cache and area agree after refresh");
});

test("a write queued during a refresh read is not clobbered by it (CLAUDE-SHROUD-56)", async () => {
  const hub = fakeReconcileHub();
  const a = await createChromeStorageCache({ area: hub.area, onChanged: hub.onChanged });
  a.write("sealed-v1");
  await a.flush();
  hub.blockNextGet();
  const refreshing = a.refresh();
  for (let i = 0; i < 50 && !hub.getStarted(); i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(hub.getStarted(), true, "the refresh read is in flight");
  a.write("sealed-second");
  hub.releaseGet();
  await refreshing;
  await a.flush();
  assert.equal(hub.map.get(POPUP_VAULT_KEY), "sealed-second", "the later write holds the area");
  assert.equal(a.read(), "sealed-second", "cache and area agree — refresh did not clobber the queued write");
});

// CLAUDE-SHROUD-76: refresh()'s queue settle awaited the `chain`
// snapshot taken when refresh started — the slice-64 flush bug,
// one caller over. A write/clear queued while that settle await
// was in flight was queued BEFORE refresh captured its queue
// generation, so neither the generation check nor the pending
// count could see it when it landed during refresh's read: the
// counts settled back to zero and refresh adopted its pre-write
// snapshot over the queued change — cache "sealed-A", area
// "sealed-B", permanently (probe on the slice-75 tree). This hub
// gates set/remove/get with gate QUEUES (two writes in flight at
// once) and snapshots get() at call time, so the settle-window
// races are provable.
function fakeSettleHub() {
  const map = new Map();
  const listeners = [];
  const gates = { set: [], remove: [], get: [] };
  let getStarted = false;
  const fire = (key) => {
    const change = { [key]: { newValue: map.has(key) ? map.get(key) : undefined } };
    for (const fn of listeners) fn(change, "local");
  };
  const block = (kind) => { let rel; gates[kind].push(new Promise((r) => { rel = r; })); return () => rel(); };
  const take = async (kind) => { const g = gates[kind].shift(); if (g) await g; };
  return {
    map,
    fire,
    onChanged: { addListener: (fn) => listeners.push(fn) },
    blockNextSet: () => block("set"),
    blockNextRemove: () => block("remove"),
    blockNextGet: () => block("get"),
    getStarted: () => getStarted,
    area: {
      get: async (k) => {
        const snapshot = map.has(k) ? { [k]: map.get(k) } : {};
        if (gates.get.length) { getStarted = true; await take("get"); }
        return snapshot;
      },
      set: async (obj) => {
        await take("set");
        for (const [k, v] of Object.entries(obj)) { map.set(k, v); fire(k); }
      },
      remove: async (k) => { await take("remove"); if (map.delete(k)) fire(k); },
    },
  };
}

test("a write queued while refresh is settling its queue is not clobbered by it (CLAUDE-SHROUD-76)", async () => {
  const hub = fakeSettleHub();
  const a = await createChromeStorageCache({ area: hub.area, onChanged: hub.onChanged });
  a.write("sealed-v1");
  await a.flush();
  const releaseA = hub.blockNextSet();
  a.write("sealed-A");
  const refreshing = a.refresh();
  // Queued while refresh is still settling its queue on A.
  a.write("sealed-B");
  const releaseB = hub.blockNextSet();
  const releaseGet = hub.blockNextGet();
  releaseA();
  // Pre-fix, refresh's read starts here (snapshotted at
  // "sealed-A") with B still gated; post-fix, refresh is still
  // settling and no read has started. Either way B now lands.
  await new Promise((r) => setTimeout(r, 50));
  releaseB();
  for (let i = 0; i < 50 && !hub.getStarted(); i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(hub.getStarted(), true, "the refresh read is in flight");
  releaseGet();
  await refreshing;
  await a.flush();
  assert.equal(hub.map.get(POPUP_VAULT_KEY), "sealed-B", "the later write holds the area");
  assert.equal(a.read(), "sealed-B", "cache and area agree — refresh did not clobber the write queued during its settle");
});

test("a clear queued while refresh is settling its queue is not clobbered by it (CLAUDE-SHROUD-76)", async () => {
  const hub = fakeSettleHub();
  const a = await createChromeStorageCache({ area: hub.area, onChanged: hub.onChanged });
  a.write("sealed-v1");
  await a.flush();
  const releaseA = hub.blockNextSet();
  a.write("sealed-A");
  const refreshing = a.refresh();
  // A Forget queued while refresh is still settling its queue on A.
  a.clear();
  const releaseRemove = hub.blockNextRemove();
  const releaseGet = hub.blockNextGet();
  releaseA();
  await new Promise((r) => setTimeout(r, 50));
  releaseRemove();
  for (let i = 0; i < 50 && !hub.getStarted(); i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(hub.getStarted(), true, "the refresh read is in flight");
  releaseGet();
  await refreshing;
  await a.flush();
  assert.equal(hub.map.has(POPUP_VAULT_KEY), false, "the Forget holds the area");
  assert.equal(a.read(), null, "cache and area agree — refresh did not resurrect the forgotten vault");
});

test("an external change carrying the cached value still invalidates a refresh read (CLAUDE-SHROUD-56)", async () => {
  const hub = fakeReconcileHub();
  const a = await createChromeStorageCache({ area: hub.area, onChanged: hub.onChanged });
  a.write("sealed-v1");
  await a.flush();
  // The area silently moves (a missed event): the cache is stale.
  hub.map.set(POPUP_VAULT_KEY, "sealed-area");
  hub.blockNextGet();
  const refreshing = a.refresh();
  for (let i = 0; i < 50 && !hub.getStarted(); i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(hub.getStarted(), true, "the refresh read is in flight");
  // Another instance writes the value the cache already serves —
  // equal to the cache, but the area moved during the read, so
  // the read's "sealed-area" snapshot predates it.
  hub.map.set(POPUP_VAULT_KEY, "sealed-v1");
  hub.fire(POPUP_VAULT_KEY);
  hub.releaseGet();
  await refreshing;
  assert.equal(hub.map.get(POPUP_VAULT_KEY), "sealed-v1", "the external write holds the area");
  assert.equal(a.read(), "sealed-v1", "refresh re-reads instead of adopting the snapshot the external write superseded");
});

test("refresh adopts the area's current value even when a change event was missed (CLAUDE-SHROUD-24)", async () => {
  const area = fakeArea();
  const storage = await createChromeStorageCache({ area });
  assert.equal(storage.read(), null);
  // Another instance writes straight to the area; no event reaches us.
  area.map.set(POPUP_VAULT_KEY, "sealed-from-elsewhere");
  assert.equal(storage.read(), null, "the cache is stale until refreshed");
  assert.equal(await storage.refresh(), true);
  assert.equal(storage.read(), "sealed-from-elsewhere");
  assert.equal(await storage.refresh(), false, "a second refresh finds nothing new");
  area.map.delete(POPUP_VAULT_KEY);
  assert.equal(await storage.refresh(), true);
  assert.equal(storage.read(), null);
});

// CLAUDE-SHROUD-55 (GROK-80 F3): the AP2 sequence — a FAILED WRITE
// on an empty area must reset `queued` to `persisted`, or a clear
// with no refresh queues a null echo that never arrives and later
// swallows another instance's genuine write + removal.
test("a failed write, then a no-refresh clear, does not swallow another instance's events (CLAUDE-SHROUD-55, GROK-80 F3)", async () => {
  const hub = fakeChromeHub();
  const a = await createChromeStorageCache({ area: hub.area, onChanged: hub.onChanged });
  const bExternal = [];
  const failingSetArea = { ...hub.area, set: async () => { throw new Error("storage unavailable (simulated)"); } };
  const b = await createChromeStorageCache({ area: failingSetArea, onChanged: hub.onChanged, onExternalChange: (v) => bExternal.push(v) });
  b.write("sealed-from-b");
  await assert.rejects(() => b.flush(), /storage unavailable/);
  b.clear();
  await b.flush();
  a.write("sealed-from-a");
  await a.flush();
  assert.deepEqual(bExternal, ["sealed-from-a"], "A's write reaches B after B's failed write + clear");
  a.clear();
  await a.flush();
  assert.deepEqual(bExternal, ["sealed-from-a", null], "A's genuine removal still reaches B");
  assert.equal(b.read(), null);
});

// CLAUDE-SHROUD-58: the initial load ran before the onChanged
// listener was registered, so an external change committing
// during it was never delivered and the load adopted its
// pre-change snapshot over it — cache "sealed-v1", area
// "sealed-elsewhere", permanently (probe on main 42886df).
// The gated hub snapshots get() at call time, so the load
// window is provable exactly like the slice-53/56 windows.
test("an external change arriving during the initial load is not lost (CLAUDE-SHROUD-58)", async () => {
  const hub = fakeReconcileHub();
  hub.map.set(POPUP_VAULT_KEY, "sealed-v1");
  hub.blockNextGet();
  const creating = createChromeStorageCache({ area: hub.area, onChanged: hub.onChanged });
  for (let i = 0; i < 50 && !hub.getStarted(); i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(hub.getStarted(), true, "the initial load read is in flight");
  // Another instance commits while the load read (snapshotted
  // at "sealed-v1") is still in flight.
  hub.map.set(POPUP_VAULT_KEY, "sealed-elsewhere");
  hub.fire(POPUP_VAULT_KEY);
  hub.releaseGet();
  const a = await creating;
  assert.equal(a.read(), "sealed-elsewhere", "the load re-reads instead of adopting its stale snapshot");
  assert.equal(hub.map.get(POPUP_VAULT_KEY), "sealed-elsewhere", "cache and area agree after the load");
});

test("an external removal arriving during the initial load is not lost (CLAUDE-SHROUD-58)", async () => {
  const hub = fakeReconcileHub();
  hub.map.set(POPUP_VAULT_KEY, "sealed-v1");
  hub.blockNextGet();
  const creating = createChromeStorageCache({ area: hub.area, onChanged: hub.onChanged });
  for (let i = 0; i < 50 && !hub.getStarted(); i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(hub.getStarted(), true, "the initial load read is in flight");
  // Another instance forgets the vault while the load read is
  // still in flight.
  hub.map.delete(POPUP_VAULT_KEY);
  hub.fire(POPUP_VAULT_KEY);
  hub.releaseGet();
  const a = await creating;
  assert.equal(a.read(), null, "the load adopts the removal, not its stale snapshot of the forgotten vault");
});

// CLAUDE-SHROUD-60 (GROK-82 F1–F3): the slice-52 drain reconcile
// was correct but three of its branches were held by no test —
// GROK-82's mutation probes removed `cache = actual` (M5),
// `queued = actual` (M7) and reset the cache in the
// failed-reconcile-read branch (M12) and every app test still
// passed. The three tests below pin each branch directly, in
// the drain itself rather than through flush()'s rollback.

test("the drain reconcile serves the external value before any flush rollback (CLAUDE-SHROUD-60, GROK-82 F2)", async () => {
  const hub = fakeGatedHub();
  const a = await createChromeStorageCache({ area: hub.area, onChanged: hub.onChanged });
  hub.blockNextSet();
  a.write("sealed-mine");
  hub.map.set(POPUP_VAULT_KEY, "sealed-elsewhere");
  hub.fire(POPUP_VAULT_KEY);
  hub.setFailSets(true);
  hub.releaseSet();
  // No flush() call: poll the cache while the queue drains on
  // its own. flush()'s rollback would set cache = persisted
  // (which the reconcile also moves), masking a drain that
  // forgot `cache = actual`; the drain itself must serve the
  // value the area actually holds.
  let served = null;
  for (let i = 0; i < 100; i++) {
    served = a.read();
    if (served === "sealed-elsewhere") break;
    await new Promise((r) => setTimeout(r, 10));
  }
  assert.equal(served, "sealed-elsewhere", "the drain reconcile itself moves the cache to the area's value");
  hub.setFailSets(false);
  await assert.rejects(() => a.flush(), /storage unavailable/);
  assert.equal(a.read(), "sealed-elsewhere", "the cache still agrees with the area after flush");
});

// A Chrome-faithful hub for F1: chrome.storage fires no
// onChanged for a set that stores the value already held, so
// this fake suppresses the event for a no-op set — the case a
// stale expected echo would silently swallow.
function fakeNoOpHub() {
  const map = new Map();
  const listeners = [];
  let setGate = null, setRelease = null, failSets = false;
  const fire = (key) => {
    const change = { [key]: { newValue: map.has(key) ? map.get(key) : undefined } };
    for (const fn of listeners) fn(change, "local");
  };
  return {
    map,
    fire,
    onChanged: { addListener: (fn) => listeners.push(fn) },
    blockNextSet: () => { setGate = new Promise((r) => { setRelease = r; }); },
    releaseSet: () => { if (setRelease) setRelease(); },
    setFailSets: (v) => { failSets = v; },
    area: {
      get: async (k) => (map.has(k) ? { [k]: map.get(k) } : {}),
      set: async (obj) => {
        if (setGate) { const g = setGate; setGate = null; await g; }
        if (failSets) throw new Error("storage unavailable (simulated)");
        for (const [k, v] of Object.entries(obj)) {
          if (map.get(k) !== v) { map.set(k, v); fire(k); }
        }
      },
      remove: async (k) => { if (map.delete(k)) fire(k); },
    },
  };
}

test("the drain reconcile moves `queued`, so a later write of the area's value pushes no stale echo (CLAUDE-SHROUD-60, GROK-82 F1)", async () => {
  const hub = fakeNoOpHub();
  const a = await createChromeStorageCache({ area: hub.area, onChanged: hub.onChanged });
  a.write("sealed-shared");
  await a.flush();
  // A write fails while an external value lands mid-queue: the
  // failed op resets `queued` to the pre-queue value, so only
  // the drain reconcile's `queued = actual` leaves `queued`
  // naming what the area actually holds.
  hub.blockNextSet();
  a.write("sealed-mine");
  hub.map.set(POPUP_VAULT_KEY, "sealed-elsewhere");
  hub.fire(POPUP_VAULT_KEY);
  hub.setFailSets(true);
  hub.releaseSet();
  await assert.rejects(() => a.flush(), /storage unavailable/);
  hub.setFailSets(false);
  assert.equal(a.read(), "sealed-elsewhere", "the drain reconciled the cache to the external value");
  // Writing the value the area already holds is a no-op set:
  // Chrome fires no event for it, so it must push no expected
  // echo. Without `queued = actual` it pushes one, and the
  // stale entry stays pending.
  a.write("sealed-elsewhere");
  await a.flush();
  // Another instance moves the vault away and genuinely back:
  // the return to "sealed-elsewhere" is a real external change
  // and must be adopted, not swallowed by a stale own echo.
  hub.map.set(POPUP_VAULT_KEY, "sealed-other");
  hub.fire(POPUP_VAULT_KEY);
  assert.equal(a.read(), "sealed-other", "the move away is adopted");
  hub.map.set(POPUP_VAULT_KEY, "sealed-elsewhere");
  hub.fire(POPUP_VAULT_KEY);
  assert.equal(a.read(), "sealed-elsewhere", "the genuine return is adopted, not swallowed by a stale echo");
  assert.equal(hub.map.get(POPUP_VAULT_KEY), "sealed-elsewhere", "cache and area agree");
});

test("a failed drain-reconcile read keeps the landed state and refresh() re-reads (CLAUDE-SHROUD-60, GROK-82 F3)", async () => {
  const hub = fakeGatedHub();
  let failNextGet = false;
  const realGet = hub.area.get;
  hub.area.get = async (k) => {
    if (failNextGet) { failNextGet = false; throw new Error("storage read unavailable (simulated)"); }
    return realGet(k);
  };
  const a = await createChromeStorageCache({ area: hub.area, onChanged: hub.onChanged });
  hub.blockNextSet();
  a.write("sealed-mine");
  hub.map.set(POPUP_VAULT_KEY, "sealed-elsewhere");
  hub.fire(POPUP_VAULT_KEY);
  // The queued write lands (area: "sealed-mine"); the drain
  // reconcile's read is the next get, and it fails.
  failNextGet = true;
  hub.releaseSet();
  await a.flush();
  assert.equal(hub.map.get(POPUP_VAULT_KEY), "sealed-mine", "the queued write holds the area");
  assert.equal(a.read(), "sealed-mine", "a failed reconcile read keeps the landed state, not a reset cache");
  assert.equal(await a.refresh(), false, "refresh() re-reads and finds the cache already agrees");
  assert.equal(a.read(), "sealed-mine", "cache and area still agree after refresh");
});

test("flush waits for a write queued while it was already awaiting (CLAUDE-SHROUD-64)", async () => {
  const map = new Map();
  const gates = [];
  const area = {
    map,
    get: async (k) => (map.has(k) ? { [k]: map.get(k) } : {}),
    set: async (obj) => {
      const gate = gates.shift();
      if (gate) await gate;
      for (const [k, v] of Object.entries(obj)) map.set(k, v);
    },
    remove: async (k) => map.delete(k),
  };
  const storage = await createChromeStorageCache({ area });
  let releaseA;
  gates.push(new Promise((r) => (releaseA = r)));
  storage.write("sealed-A");
  let flushSettled = false;
  const flushing = storage.flush().then(() => { flushSettled = true; });
  let releaseB;
  gates.push(new Promise((r) => (releaseB = r)));
  storage.write("sealed-B");
  // Let write A's queued operation reach its gated set, then land it.
  await new Promise((r) => setTimeout(r, 20));
  releaseA();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(map.get(POPUP_VAULT_KEY), "sealed-A", "the first write landed");
  assert.equal(flushSettled, false, "the flush is still waiting: write B, queued during it, has not landed");
  releaseB();
  await flushing;
  assert.equal(flushSettled, true);
  assert.equal(map.get(POPUP_VAULT_KEY), "sealed-B", "the flush resolved only once every queued write landed");
  assert.equal(storage.read(), "sealed-B", "cache and area agree");
});

test("flush reports a failure from a write queued while it was already awaiting, and rolls back (CLAUDE-SHROUD-64)", async () => {
  const map = new Map();
  let setCalls = 0;
  let releaseA; let releaseB;
  const area = {
    map,
    get: async (k) => (map.has(k) ? { [k]: map.get(k) } : {}),
    set: async (obj) => {
      setCalls++;
      if (setCalls === 1) await new Promise((r) => (releaseA = r));
      if (setCalls === 2) { await new Promise((r) => (releaseB = r)); throw new Error("QUOTA_BYTES (simulated)"); }
      for (const [k, v] of Object.entries(obj)) map.set(k, v);
    },
    remove: async (k) => map.delete(k),
  };
  const storage = await createChromeStorageCache({ area });
  storage.write("sealed-A");
  const flushing = storage.flush();
  // Attach the rejection expectation immediately: the flush must
  // reject with write B's error, never resolve early.
  const expectation = assert.rejects(flushing, /QUOTA_BYTES/);
  storage.write("sealed-B");
  await new Promise((r) => setTimeout(r, 20));
  releaseA();
  await new Promise((r) => setTimeout(r, 20));
  releaseB();
  await expectation;
  assert.equal(map.get(POPUP_VAULT_KEY), "sealed-A", "the failed write never landed");
  assert.equal(storage.read(), "sealed-A", "the failed flush rolls the cache back to the persisted value, not the failed write");
});

// CLAUDE-SHROUD-79: a failed write's echo entry is shared with a
// duplicate write of the same value queued behind it. The first
// set fails (no echo ever fires for it), the duplicate's set DOES
// change the area and fires the one echo — dropping the entry on
// the failure, as slice 35 did unconditionally, left that echo
// unrecognised: it was adopted as an external change, the surface
// callback fired, and the stale value stayed adopted over a later
// write whose own echo was then consumed as its own.
test("a duplicate write behind a failed write keeps its echo recognised (CLAUDE-SHROUD-79)", async () => {
  const map = new Map();
  const listeners = [];
  let setCalls = 0;
  const area = {
    map,
    get: async (k) => (map.has(k) ? { [k]: map.get(k) } : {}),
    set: async (obj) => {
      setCalls++;
      if (setCalls === 1) throw new Error("transient quota boom (simulated)");
      for (const [k, v] of Object.entries(obj)) map.set(k, v);
    },
    remove: async (k) => map.delete(k),
  };
  const onChanged = { addListener: (fn) => listeners.push(fn) };
  const external = [];
  const storage = await createChromeStorageCache({ area, onChanged, onExternalChange: (v) => external.push(v) });
  storage.write("sealed-A");
  storage.write("sealed-A");
  storage.write("sealed-B");
  await storage.flush();
  assert.equal(map.get(POPUP_VAULT_KEY), "sealed-B");
  assert.equal(storage.read(), "sealed-B");
  // The echoes arrive in commit order, after the queue drained:
  // first the surviving duplicate's set of "sealed-A", then B's.
  for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: { newValue: "sealed-A" } }, "local");
  assert.deepEqual(external, [], "the surviving write's own echo never fires the external-change callback");
  assert.equal(storage.read(), "sealed-B", "the stale echo is not adopted over the later write");
  for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: { newValue: "sealed-B" } }, "local");
  assert.deepEqual(external, []);
  assert.equal(storage.read(), "sealed-B", "cache and area stay in agreement after both echoes");
  assert.equal(storage.read(), map.get(POPUP_VAULT_KEY));
});

// CLAUDE-SHROUD-79 (the slice-35 rule, preserved): with NO
// duplicate queued behind it, a failed write's echo entry is
// still dropped — a later genuine external change carrying the
// same value must be adopted, not swallowed as an own echo.
test("a failed write with no duplicate behind it still drops its echo entry (CLAUDE-SHROUD-79)", async () => {
  const hub = fakeHub();
  let failOnce = true;
  const flakyArea = {
    get: hub.area.get,
    set: async (obj) => {
      if (failOnce) { failOnce = false; throw new Error("transient quota boom (simulated)"); }
      return hub.area.set(obj);
    },
    remove: hub.area.remove,
  };
  const external = [];
  const a = await createChromeStorageCache({ area: flakyArea, onChanged: hub.onChanged, onExternalChange: (v) => external.push(v) });
  const b = await createChromeStorageCache({ area: hub.area, onChanged: hub.onChanged });
  a.write("sealed-shared");
  await assert.rejects(() => a.flush(), /transient quota boom/);
  assert.equal(a.read(), null, "the failed write rolled back");
  b.write("sealed-shared");
  await b.flush();
  assert.equal(a.read(), "sealed-shared", "the other instance's genuine write of the same value is adopted, not swallowed");
  assert.deepEqual(external, ["sealed-shared"]);
});

// CLAUDE-SHROUD-80: the mirror of slice 79. A rewrite of the
// persisted value queued behind a FAILED clear pushed its echo
// entry against the clear's null — but the clear never landed,
// so the area never stopped holding that value, the rewrite's
// set is a no-op against the area and Chrome fires no onChanged
// for it. The entry stayed in the multiset forever and later
// swallowed another instance's genuine change back to that
// value: cache and area diverged permanently with no surface
// callback. The failure path now recomputes every still-queued
// operation's echo expectation against what the area will
// actually hold when it runs.
test("a rewrite of the persisted value behind a failed clear leaves no stale echo entry (CLAUDE-SHROUD-80)", async () => {
  const map = new Map([[POPUP_VAULT_KEY, "sealed-A"]]);
  const listeners = [];
  let removeCalls = 0;
  const area = {
    map,
    get: async (k) => (map.has(k) ? { [k]: map.get(k) } : {}),
    set: async (obj) => {
      for (const [k, v] of Object.entries(obj)) map.set(k, v);
    },
    remove: async (k) => {
      removeCalls++;
      if (removeCalls === 1) throw new Error("transient remove boom (simulated)");
      map.delete(k);
    },
  };
  const onChanged = { addListener: (fn) => listeners.push(fn) };
  const external = [];
  const storage = await createChromeStorageCache({ area, onChanged, onExternalChange: (v) => external.push(v) });
  assert.equal(storage.read(), "sealed-A");
  storage.clear();
  storage.write("sealed-A");
  // The failed remove is superseded by the successful rewrite,
  // so flush resolves; the area holds "sealed-A" throughout and
  // no echo ever fires for either operation.
  await storage.flush();
  assert.equal(map.get(POPUP_VAULT_KEY), "sealed-A");
  assert.equal(storage.read(), "sealed-A");
  // Another instance's genuine changes: B is adopted, and the
  // change back to A must be adopted too — pre-fix the stale
  // entry from the rewrite swallowed it as an own echo.
  map.set(POPUP_VAULT_KEY, "sealed-B");
  for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: { newValue: "sealed-B" } }, "local");
  assert.equal(storage.read(), "sealed-B");
  map.set(POPUP_VAULT_KEY, "sealed-A");
  for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: { newValue: "sealed-A" } }, "local");
  assert.equal(storage.read(), "sealed-A", "the genuine external change back is adopted, not swallowed by the stale entry");
  assert.deepEqual(external, ["sealed-B", "sealed-A"]);
  assert.equal(storage.read(), map.get(POPUP_VAULT_KEY), "cache and area stay in agreement");
});

// CLAUDE-SHROUD-80: the recomputation walks the whole queue, not
// just the operation behind the failed one — in a longer queue
// the first rewrite of the persisted value loses its entry while
// a later rewrite of the same value (after an intervening
// different write) keeps its own, and both real echoes are still
// recognised as this instance's.
test("the failure recomputation walks the whole queue in order (CLAUDE-SHROUD-80)", async () => {
  const map = new Map([[POPUP_VAULT_KEY, "sealed-A"]]);
  const listeners = [];
  let removeCalls = 0;
  const area = {
    map,
    get: async (k) => (map.has(k) ? { [k]: map.get(k) } : {}),
    set: async (obj) => {
      for (const [k, v] of Object.entries(obj)) map.set(k, v);
    },
    remove: async (k) => {
      removeCalls++;
      if (removeCalls === 1) throw new Error("transient remove boom (simulated)");
      map.delete(k);
    },
  };
  const onChanged = { addListener: (fn) => listeners.push(fn) };
  const external = [];
  const storage = await createChromeStorageCache({ area, onChanged, onExternalChange: (v) => external.push(v) });
  storage.clear();
  storage.write("sealed-A");
  storage.write("sealed-B");
  storage.write("sealed-A");
  await storage.flush();
  assert.equal(map.get(POPUP_VAULT_KEY), "sealed-A");
  // Commit-order echoes: the first rewrite of A fired none (the
  // area already held A), then B's, then the second A's.
  for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: { newValue: "sealed-B" } }, "local");
  for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: { newValue: "sealed-A" } }, "local");
  assert.deepEqual(external, [], "both real echoes are recognised as this instance's own");
  assert.equal(storage.read(), "sealed-A");
  // And no entry is left over: another instance's B then A are
  // both adopted as the external changes they are.
  map.set(POPUP_VAULT_KEY, "sealed-B");
  for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: { newValue: "sealed-B" } }, "local");
  map.set(POPUP_VAULT_KEY, "sealed-A");
  for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: { newValue: "sealed-A" } }, "local");
  assert.deepEqual(external, ["sealed-B", "sealed-A"], "no stale entry survives the drained queue");
  assert.equal(storage.read(), map.get(POPUP_VAULT_KEY));
});

// CLAUDE-SHROUD-81: slice 80's recomputation claims two branches
// its own tests never exercised. (1) "If a later operation fails
// too, its own failure path re-runs this recomputation from the
// then-current persisted value" — here a clear fails, a write
// lands behind it, and a second clear fails too: the second
// failure must recompute from the value the write landed, the
// flush must throw that second error, and no echo entry may
// survive either failure.
test("a second failure re-runs the echo recomputation from the then-current persisted value (CLAUDE-SHROUD-81)", async () => {
  const map = new Map([[POPUP_VAULT_KEY, "sealed-A"]]);
  const listeners = [];
  let removeCalls = 0;
  const area = {
    map,
    get: async (k) => (map.has(k) ? { [k]: map.get(k) } : {}),
    set: async (obj) => {
      for (const [k, v] of Object.entries(obj)) map.set(k, v);
    },
    remove: async (k) => {
      removeCalls++;
      if (removeCalls <= 2) throw new Error("transient remove boom (simulated)");
      map.delete(k);
    },
  };
  const onChanged = { addListener: (fn) => listeners.push(fn) };
  const external = [];
  const storage = await createChromeStorageCache({ area, onChanged, onExternalChange: (v) => external.push(v) });
  storage.clear();
  storage.write("sealed-B");
  storage.clear();
  await assert.rejects(() => storage.flush(), /transient remove boom/);
  assert.equal(map.get(POPUP_VAULT_KEY), "sealed-B", "the write between the two failed clears landed");
  assert.equal(storage.read(), "sealed-B", "the flush rollback serves the last persisted value");
  // No entry survives either failure: another instance's genuine
  // change is adopted, not swallowed as an own echo.
  map.set(POPUP_VAULT_KEY, "sealed-A");
  for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: { newValue: "sealed-A" } }, "local");
  assert.equal(storage.read(), "sealed-A", "the genuine external change is adopted after two failures");
  assert.deepEqual(external, ["sealed-A"]);
  assert.equal(storage.read(), map.get(POPUP_VAULT_KEY), "cache and area stay in agreement");
});

// CLAUDE-SHROUD-81: slice 79's transfer, with a CLEAR as the
// heir. A write gated to fail pushed its entry; the clear queued
// behind it pushed its own null entry against the write's value.
// When the write fails, the recomputation walk must keep the
// clear's entry (against the persisted value the clear still
// differs), the clear must land and its echo be recognised as
// this instance's own — and nothing may be left over afterwards.
test("a clear queued behind a failed write keeps its echo entry and is recognised (CLAUDE-SHROUD-81)", async () => {
  const map = new Map([[POPUP_VAULT_KEY, "sealed-A"]]);
  const listeners = [];
  let setCalls = 0;
  const area = {
    map,
    get: async (k) => (map.has(k) ? { [k]: map.get(k) } : {}),
    set: async (obj) => {
      setCalls++;
      if (setCalls === 1) throw new Error("transient set boom (simulated)");
      for (const [k, v] of Object.entries(obj)) map.set(k, v);
    },
    remove: async (k) => {
      map.delete(k);
    },
  };
  const onChanged = { addListener: (fn) => listeners.push(fn) };
  const external = [];
  const storage = await createChromeStorageCache({ area, onChanged, onExternalChange: (v) => external.push(v) });
  storage.write("sealed-B");
  storage.clear();
  // The failed write is superseded by the successful clear, so
  // flush resolves; the area ends empty and exactly one echo —
  // the clear's null — ever fires.
  await storage.flush();
  assert.equal(map.has(POPUP_VAULT_KEY), false);
  assert.equal(storage.read(), null);
  for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: { newValue: undefined } }, "local");
  assert.deepEqual(external, [], "the clear's echo is recognised as this instance's own");
  map.set(POPUP_VAULT_KEY, "sealed-C");
  for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: { newValue: "sealed-C" } }, "local");
  assert.equal(storage.read(), "sealed-C", "no stale entry survives: a later external change is adopted");
  assert.deepEqual(external, ["sealed-C"]);
});

// CLAUDE-SHROUD-81: after a failed write's flush rolls the cache
// back, a fresh write of the SAME value is a new operation, not
// a continuation of the failed one: it must push a fresh echo
// entry (the failed operation's was dropped by the failure
// path), its echo must be recognised, and no entry may remain
// once it has been consumed.
test("a rewrite of the same value after a failed write pushes a fresh echo entry (CLAUDE-SHROUD-81)", async () => {
  const map = new Map([[POPUP_VAULT_KEY, "sealed-A"]]);
  const listeners = [];
  let setCalls = 0;
  const area = {
    map,
    get: async (k) => (map.has(k) ? { [k]: map.get(k) } : {}),
    set: async (obj) => {
      setCalls++;
      if (setCalls === 1) throw new Error("transient set boom (simulated)");
      for (const [k, v] of Object.entries(obj)) map.set(k, v);
    },
    remove: async (k) => {
      map.delete(k);
    },
  };
  const onChanged = { addListener: (fn) => listeners.push(fn) };
  const external = [];
  const storage = await createChromeStorageCache({ area, onChanged, onExternalChange: (v) => external.push(v) });
  storage.write("sealed-B");
  await assert.rejects(() => storage.flush(), /transient set boom/);
  assert.equal(storage.read(), "sealed-A", "the failed flush rolled the cache back to the persisted value");
  storage.write("sealed-B");
  await storage.flush();
  assert.equal(map.get(POPUP_VAULT_KEY), "sealed-B");
  for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: { newValue: "sealed-B" } }, "local");
  assert.deepEqual(external, [], "the rewrite's echo is recognised as this instance's own");
  map.set(POPUP_VAULT_KEY, "sealed-A");
  for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: { newValue: "sealed-A" } }, "local");
  assert.equal(storage.read(), "sealed-A", "the consumed entry leaves nothing behind to swallow a genuine change");
  assert.deepEqual(external, ["sealed-A"]);
});

// CLAUDE-SHROUD-83: adapter pin sweep, continuing slices 81/82 —
// three branches the chrome-storage code comments claim were
// exercised by no test. (1) Slice 80's recomputation GAIN case
// for a queued CLEAR: a second clear queued behind a first
// clear pushed no echo entry of its own (against `queued` it
// was a no-op, slice 47), but when the first clear's remove
// FAILS the second clear's remove is NOT a no-op against the
// area — it changes the area and fires the one null echo, so
// the recomputation must GIVE it an entry (slice 79's transfer
// pinned the gain for a duplicate write; this pins it for a
// clear). (2) The recomputation LOSE case for a queued clear:
// a clear behind a write on an empty area pushed its null
// entry against the write's value, but when the write fails
// the area never stopped being empty, the clear's remove is a
// no-op and Chrome fires no onChanged for it — the entry must
// be dropped, or it swallows another window's genuine Forget.
// (3) refresh()'s failure path (its doc comment: "Queued
// writes settle first (a failed one rolls back and throws,
// exactly like flush)"): a failed queued write makes refresh
// throw the storage error and roll the cache back to the
// persisted value instead of reading on. All three probes
// were run against the adapter on main 9ae6360 before being
// pinned — they passed unmodified, so this slice is
// test-only: no app code, no cache keys.
test("a second clear queued behind a failed clear gains its echo entry (CLAUDE-SHROUD-83)", async () => {
  const map = new Map([[POPUP_VAULT_KEY, "sealed-A"]]);
  const listeners = [];
  let removeCalls = 0;
  const area = {
    map,
    get: async (k) => (map.has(k) ? { [k]: map.get(k) } : {}),
    set: async (obj) => {
      for (const [k, v] of Object.entries(obj)) map.set(k, v);
    },
    remove: async (k) => {
      removeCalls++;
      if (removeCalls === 1) throw new Error("transient remove boom (simulated)");
      map.delete(k);
    },
  };
  const onChanged = { addListener: (fn) => listeners.push(fn) };
  const external = [];
  const storage = await createChromeStorageCache({ area, onChanged, onExternalChange: (v) => external.push(v) });
  storage.clear();
  storage.clear();
  // The first remove fails and the second lands, so flush
  // resolves; the area ends empty and exactly one echo — the
  // surviving clear's null — ever fires.
  await storage.flush();
  assert.equal(map.has(POPUP_VAULT_KEY), false);
  assert.equal(storage.read(), null);
  for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: { newValue: undefined } }, "local");
  assert.deepEqual(external, [], "the surviving clear's gained echo entry is recognised as this instance's own");
  assert.equal(storage.read(), null);
  map.set(POPUP_VAULT_KEY, "sealed-C");
  for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: { newValue: "sealed-C" } }, "local");
  assert.equal(storage.read(), "sealed-C", "no stale entry survives: a later external change is adopted");
  assert.deepEqual(external, ["sealed-C"]);
});

test("a clear queued behind a failed write on an empty area loses its echo entry (CLAUDE-SHROUD-83)", async () => {
  const map = new Map();
  const listeners = [];
  let setCalls = 0;
  const area = {
    map,
    get: async (k) => (map.has(k) ? { [k]: map.get(k) } : {}),
    set: async (obj) => {
      setCalls++;
      if (setCalls === 1) throw new Error("transient set boom (simulated)");
      for (const [k, v] of Object.entries(obj)) map.set(k, v);
    },
    remove: async (k) => {
      map.delete(k);
    },
  };
  const onChanged = { addListener: (fn) => listeners.push(fn) };
  const external = [];
  const storage = await createChromeStorageCache({ area, onChanged, onExternalChange: (v) => external.push(v) });
  storage.write("sealed-A");
  storage.clear();
  // The write fails and the clear's remove is a no-op against
  // the still-empty area, so flush resolves, no echo ever
  // fires for either operation, and no null entry may remain.
  await storage.flush();
  assert.equal(map.has(POPUP_VAULT_KEY), false);
  assert.equal(storage.read(), null);
  // Another instance's genuine write is adopted, and its
  // genuine Forget is adopted too — a stale null entry left
  // by the clear would swallow the Forget as an own echo.
  map.set(POPUP_VAULT_KEY, "sealed-B");
  for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: { newValue: "sealed-B" } }, "local");
  assert.equal(storage.read(), "sealed-B");
  map.delete(POPUP_VAULT_KEY);
  for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: { newValue: undefined } }, "local");
  assert.equal(storage.read(), null, "the genuine external Forget is adopted, not swallowed by the stale entry");
  assert.deepEqual(external, ["sealed-B", null]);
  assert.equal(storage.read(), map.has(POPUP_VAULT_KEY) ? map.get(POPUP_VAULT_KEY) : null, "cache and area stay in agreement");
});

test("refresh throws and rolls back when a queued write failed while settling (CLAUDE-SHROUD-83)", async () => {
  const map = new Map([[POPUP_VAULT_KEY, "sealed-A"]]);
  let setCalls = 0;
  const area = {
    map,
    get: async (k) => (map.has(k) ? { [k]: map.get(k) } : {}),
    set: async (obj) => {
      setCalls++;
      if (setCalls === 1) throw new Error("transient set boom (simulated)");
      for (const [k, v] of Object.entries(obj)) map.set(k, v);
    },
    remove: async (k) => {
      map.delete(k);
    },
  };
  const storage = await createChromeStorageCache({ area });
  storage.write("sealed-B");
  await assert.rejects(() => storage.refresh(), /transient set boom/, "refresh surfaces the queued write's failure, exactly like flush");
  assert.equal(storage.read(), "sealed-A", "the cache rolls back to the last persisted value");
  assert.equal(map.get(POPUP_VAULT_KEY), "sealed-A", "the failed write never landed in the area");
  // The error is consumed by the throw: a later refresh reads
  // the area normally instead of re-throwing the stale error.
  assert.equal(await storage.refresh(), false, "a later refresh settles and reports no change");
  assert.equal(storage.read(), "sealed-A");
});

test("the cache refuses a non-string or blank write and queues nothing (CLAUDE-SHROUD-120)", async () => {
  const area = fakeArea();
  const storage = await createChromeStorageCache({ area });
  storage.write("sealed-good");
  await storage.flush();
  // The chrome adapter's write had the same hole as the web
  // adapter's: the value went into the cache and the queued
  // area.set unchecked, so a non-string write replaced the sealed
  // blob in both places with a value no open could ever read.
  for (const bad of [{ iv: "x" }, null, undefined, 42, true, "", "   ", "\t\n"]) {
    assert.throws(() => storage.write(bad), /sealed blob text/, `write of ${String(bad)} refused`);
  }
  assert.equal(storage.read(), "sealed-good", "a refused write leaves the cache untouched");
  await storage.flush();
  assert.equal(area.map.get(POPUP_VAULT_KEY), "sealed-good", "a refused write queues nothing to the area");
  assert.equal(area.map.size, 1);
});

test("the cache refuses a slot holding a non-string value instead of treating it as no vault (CLAUDE-SHROUD-122)", async () => {
  // Slice 120 stopped this adapter WRITING a non-string into the
  // slot, but every READ path still coerced one away: the initial
  // load, refresh() and the onChanged listener each mapped a
  // present non-string value to null — "no vault" — so a value
  // another writer (or corruption) left in the slot was silently
  // discarded, and a create or restore then overwrote it with no
  // already-holds refusal anywhere (probe on main 24c8b12: a
  // numeric slot read back null and a later write replaced it).
  for (const bad of [42, true, { blob: "object" }, ["sealed"]]) {
    const area = fakeArea();
    area.map.set(POPUP_VAULT_KEY, bad);
    await assert.rejects(() => createChromeStorageCache({ area }), /not the sealed blob text/, `load over ${String(bad)} refused`);
    assert.equal(area.map.get(POPUP_VAULT_KEY), bad, "a refused load leaves the slot untouched");
  }
  // Refresh judges the same way, and a refused refresh leaves
  // the cache serving the vault it already held.
  const area = fakeArea();
  const storage = await createChromeStorageCache({ area });
  storage.write("sealed-good");
  await storage.flush();
  area.map.set(POPUP_VAULT_KEY, 42);
  await assert.rejects(() => storage.refresh(), /not the sealed blob text/);
  assert.equal(storage.read(), "sealed-good", "a refused refresh leaves the cache untouched");
  assert.equal(area.map.get(POPUP_VAULT_KEY), 42, "a refused refresh leaves the slot untouched");
});

test("the cache refuses a slot holding a blank string instead of treating it as the vault (CLAUDE-SHROUD-129)", async () => {
  // Slice 122 refused a present non-string, but a present BLANK
  // string still passed slotValue as the blob: the load and
  // refresh() adopted "" / "   " as the vault — read() served
  // the blank, and the foreign content was legitimised instead
  // of refused (probe on main dbb6a5b). No write path in this
  // project can produce a blank (slices 120/123 refuse one), so
  // a blank in the slot is a foreign value like any other.
  for (const bad of ["", "   ", "\t\n"]) {
    const area = fakeArea();
    area.map.set(POPUP_VAULT_KEY, bad);
    await assert.rejects(() => createChromeStorageCache({ area }), /not the sealed blob text/, `load over ${JSON.stringify(bad)} refused`);
    assert.equal(area.map.get(POPUP_VAULT_KEY), bad, "a refused load leaves the slot untouched");
  }
  // Refresh judges the same way, and a refused refresh leaves
  // the cache serving the vault it already held.
  const area = fakeArea();
  const storage = await createChromeStorageCache({ area });
  storage.write("sealed-good");
  await storage.flush();
  area.map.set(POPUP_VAULT_KEY, "   ");
  await assert.rejects(() => storage.refresh(), /not the sealed blob text/);
  assert.equal(storage.read(), "sealed-good", "a refused refresh leaves the cache untouched");
  assert.equal(area.map.get(POPUP_VAULT_KEY), "   ", "a refused refresh leaves the slot untouched");
});

test("an external change carrying a blank string is never adopted as the vault or a removal (CLAUDE-SHROUD-129)", async () => {
  const area = fakeArea();
  const listeners = [];
  const seen = [];
  const storage = await createChromeStorageCache({
    area,
    onChanged: { addListener: (fn) => listeners.push(fn) },
    onExternalChange: (next) => seen.push(next),
  });
  storage.write("sealed-good");
  await storage.flush();
  // Another writer leaves a blank string in the slot and the
  // change event reports it: the event fell through slice 122's
  // type-only branch and the cache adopted "   " as the vault.
  area.map.set(POPUP_VAULT_KEY, "   ");
  for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: { newValue: "   " } }, "local");
  assert.equal(storage.read(), "sealed-good", "a blank change is not adopted");
  assert.equal(seen.length, 1, "the surface is still told the stored vault changed");
  assert.equal(seen[0], "   ", "the change is reported as the value that actually arrived");
  // And the next guarded refresh surfaces the adapter's own
  // error instead of adopting the foreign value.
  await assert.rejects(() => storage.refresh(), /not the sealed blob text/);
  assert.equal(storage.read(), "sealed-good");
});

test("an external change carrying a non-string value is never adopted as a removal (CLAUDE-SHROUD-122)", async () => {
  const area = fakeArea();
  const listeners = [];
  const seen = [];
  const storage = await createChromeStorageCache({
    area,
    onChanged: { addListener: (fn) => listeners.push(fn) },
    onExternalChange: (next) => seen.push(next),
  });
  storage.write("sealed-good");
  await storage.flush();
  // Another writer leaves a non-string in the slot and the change
  // event reports it: the listener coerced it to null, so the
  // cache adopted "removed" and the surface was told the vault
  // was gone — while the slot still held the foreign value.
  area.map.set(POPUP_VAULT_KEY, 42);
  for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: { newValue: 42 } }, "local");
  assert.equal(storage.read(), "sealed-good", "a non-string change is not adopted");
  assert.equal(seen.length, 1, "the surface is still told the stored vault changed");
  assert.notEqual(seen[0], null, "the change is not reported as a removal");
  // And the next guarded refresh surfaces the adapter's own
  // error instead of adopting the foreign value.
  await assert.rejects(() => storage.refresh(), /not the sealed blob text/);
  assert.equal(storage.read(), "sealed-good");
});

test("a change event whose entry is not a change object is never adopted as a removal (CLAUDE-SHROUD-131)", async () => {
  // Slices 122/129 made the listener refuse a foreign VALUE
  // carried in a well-formed change entry ({ newValue }), but
  // the entry's own shape was never judged: the listener read
  // changes[key].newValue unconditionally, so an entry that is
  // not a change object at all — a bare value, null, undefined
  // present under the key — had its missing newValue coerced
  // to the null that means "removed": the cache adopted "no
  // vault" and the surface was told the vault was removed,
  // while the slot still held the sealed blob; an undefined
  // entry threw inside the listener outright (probe on main
  // b362eda: bare-string entry -> read() null, surface told
  // null, area untouched; undefined entry -> TypeError). Only
  // an object entry can report a change: its absent newValue
  // is a removal, a present one is judged by applyExternal
  // like any other value. Anything else is a foreign event —
  // never adopted, never a removal, the surface still told
  // with the entry that arrived, and the next guarded refresh
  // re-reads the slot and surfaces the truth.
  const area = fakeArea();
  const listeners = [];
  const seen = [];
  const storage = await createChromeStorageCache({
    area,
    onChanged: { addListener: (fn) => listeners.push(fn) },
    onExternalChange: (next) => seen.push(next),
  });
  storage.write("sealed-good");
  await storage.flush();
  for (const bad of ["sealed-elsewhere", 42, true, null, undefined]) {
    for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: bad }, "local");
    assert.equal(storage.read(), "sealed-good", `a ${String(bad)} change entry is not adopted as a removal`);
    assert.equal(area.map.get(POPUP_VAULT_KEY), "sealed-good", "the slot is untouched");
  }
  assert.equal(seen.length, 5, "the surface is told about every foreign change entry");
  assert.ok(seen.every((v) => v !== null), "no foreign entry is reported as a removal");
  // A well-formed entry still works both ways: a present
  // newValue is adopted, an absent one is the removal.
  for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: { newValue: "sealed-two" } }, "local");
  assert.equal(storage.read(), "sealed-two", "a genuine change is still adopted");
  for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: { oldValue: "sealed-two" } }, "local");
  assert.equal(storage.read(), null, "a genuine removal is still adopted");
});

test("a change event whose entry is an array is never adopted as a removal (CLAUDE-SHROUD-133)", async () => {
  // Slice 131 judged the change entry's shape — but only
  // against non-objects: an ARRAY entry passes its
  // `typeof entry === "object"` check, so the listener read
  // entry.newValue off the array, got undefined, and coerced
  // it to the null that means "removed": the cache adopted
  // "no vault" and the surface was told the vault was removed
  // while the slot still held the sealed blob (probe on main
  // 24df176: entry ["sealed-real"] -> read() null, surface
  // told null, slot untouched). Slice 132 already refuses an
  // array as a get RESULT for exactly this reason — a change
  // entry must be a change RECORD the same way: an array
  // entry is a foreign event like any other non-object entry
  // (slice 131) — never adopted, never a removal, the surface
  // still told with the entry that arrived, and the next
  // guarded refresh re-reads the slot and surfaces the truth.
  const area = fakeArea();
  const listeners = [];
  const seen = [];
  const storage = await createChromeStorageCache({
    area,
    onChanged: { addListener: (fn) => listeners.push(fn) },
    onExternalChange: (next) => seen.push(next),
  });
  storage.write("sealed-good");
  await storage.flush();
  for (const bad of [["sealed-good"], [], [{ newValue: "sealed-two" }]]) {
    for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: bad }, "local");
    assert.equal(storage.read(), "sealed-good", "an array change entry is not adopted as a removal");
    assert.equal(area.map.get(POPUP_VAULT_KEY), "sealed-good", "the slot is untouched");
  }
  assert.equal(seen.length, 3, "the surface is told about every array change entry");
  assert.ok(seen.every((v) => v !== null), "no array entry is reported as a removal");
  // A well-formed entry still works both ways after the
  // foreign ones: a present newValue is adopted, an absent
  // one is the removal.
  for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: { newValue: "sealed-two" } }, "local");
  assert.equal(storage.read(), "sealed-two", "a genuine change is still adopted");
  for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: { oldValue: "sealed-two" } }, "local");
  assert.equal(storage.read(), null, "a genuine removal is still adopted");
});

test("a storage result that is not a slot record is refused, never adopted as no vault (CLAUDE-SHROUD-132)", async () => {
  // Slices 122/129 judged the VALUE inside a well-formed get
  // result and slice 131 judged the change entry, but the get
  // result's own shape was never judged: slotValue read
  // stored[key] off whatever area.get resolved, so a result
  // that is not a key→value record at all — a bare string, a
  // number, an array, null — yielded undefined for the key and
  // was adopted as null, "no vault", on the initial load and
  // on refresh() alike, while the slot still held the sealed
  // blob (probe on main b362eda: get resolving "sealed-real",
  // 42 and ["sealed-real"] each loaded as read() = null). A
  // non-record result is refused with the adapter's own error
  // wherever a read would judge by it, leaving the slot and
  // any landed cache exactly as they were.
  for (const bad of ["sealed-real", 42, true, null, undefined, ["sealed-real"]]) {
    const area = fakeArea();
    area.map.set(POPUP_VAULT_KEY, "sealed-real");
    area.get = async () => bad;
    await assert.rejects(
      () => createChromeStorageCache({ area }),
      /not the vault slot record/,
      `a ${String(bad)} storage result refuses the load`,
    );
    assert.equal(area.map.get(POPUP_VAULT_KEY), "sealed-real", "the slot is untouched");
  }
  // A cache that loaded well refuses a later non-record
  // refresh the same way and keeps serving the landed value.
  const area = fakeArea();
  const storage = await createChromeStorageCache({ area });
  storage.write("sealed-good");
  await storage.flush();
  const goodGet = area.get;
  area.get = async () => "sealed-elsewhere";
  await assert.rejects(() => storage.refresh(), /not the vault slot record/);
  assert.equal(storage.read(), "sealed-good", "the landed cache is untouched");
  area.get = goodGet;
  assert.equal(await storage.refresh(), false, "a well-formed record refreshes clean again");
  assert.equal(storage.read(), "sealed-good");
});

test("a foreign change entry arriving during the initial load only marks the load dirty (CLAUDE-SHROUD-134)", async () => {
  // Pin sweep (the slice-81/83 pattern): slices 131/133 gave
  // the listener's foreign-entry branch two paths the shipped
  // tests never drove. During the initial load a foreign entry
  // must ONLY mark the load dirty — the load re-reads past it
  // and adopts the area's true value, and the surface callback
  // does not fire (the adapter has not been returned yet, and
  // the value the load finally adopts IS the changed value) —
  // exactly as a genuine load-window change is treated since
  // slice 58. The slice-58 tests pin that for genuine entries;
  // this pins it for foreign ones (a bare value, an array, a
  // null entry arriving while the first read is in flight,
  // over a slot a foreign writer has just moved). Verified by
  // mutation this run: dropping the branch's load special-case
  // fails this test three ways (surface notified during the
  // load, no re-read, stale snapshot adopted).
  const map = new Map([[POPUP_VAULT_KEY, "sealed-v1"]]);
  const listeners = [];
  const seen = [];
  let getCalls = 0;
  let getGate = null;
  let getRelease = null;
  let getStarted = false;
  const area = {
    get: async (k) => {
      getCalls++;
      const snapshot = map.has(k) ? { [k]: map.get(k) } : {};
      if (getGate) { const g = getGate; getGate = null; getStarted = true; await g; }
      return snapshot;
    },
    set: async (obj) => { for (const [k, v] of Object.entries(obj)) map.set(k, v); },
    remove: async (k) => map.delete(k),
  };
  getGate = new Promise((r) => { getRelease = r; });
  const creating = createChromeStorageCache({
    area,
    onChanged: { addListener: (fn) => listeners.push(fn) },
    onExternalChange: (next) => seen.push(next),
  });
  for (let i = 0; i < 50 && !getStarted; i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(getStarted, true, "the initial load read is in flight");
  // A foreign writer commits a new value while the load read
  // (snapshotted at "sealed-v1") is in flight; its change
  // events arrive malformed in three different shapes.
  map.set(POPUP_VAULT_KEY, "sealed-elsewhere");
  for (const bad of [42, ["sealed-elsewhere"], null]) {
    for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: bad }, "local");
  }
  getRelease();
  const storage = await creating;
  assert.equal(seen.length, 0, "the surface is not notified about a load-window foreign entry");
  assert.ok(getCalls >= 2, "the load re-reads past the foreign entries instead of adopting its snapshot");
  assert.equal(storage.read(), "sealed-elsewhere", "the load adopts the area's true value");
  assert.equal(map.get(POPUP_VAULT_KEY), "sealed-elsewhere", "cache and area agree after the load");
});

test("a foreign change entry arriving mid-queue is never adopted and never reported as a removal (CLAUDE-SHROUD-134)", async () => {
  // Pin sweep, second branch: a foreign entry that arrives
  // while this instance's own write is still in flight takes
  // the same foreign path — never adopted, never a removal,
  // the surface still told with the entry that arrived, a
  // nullish entry reported as undefined (never the null that
  // means "removed") — and the queued write still lands and
  // is what the cache serves after the drain. Slices 131/133
  // pinned the idle case; the mid-queue case rested on the
  // code comment alone. Verified by mutation this run:
  // reporting the entry itself instead of
  // `entry ?? undefined` fails this test (a null entry reaches
  // the surface as the removal null).
  const map = new Map();
  const listeners = [];
  const seen = [];
  let setGate = null;
  let setRelease = null;
  const area = {
    get: async (k) => (map.has(k) ? { [k]: map.get(k) } : {}),
    set: async (obj) => {
      if (setGate) { const g = setGate; setGate = null; await g; }
      for (const [k, v] of Object.entries(obj)) map.set(k, v);
    },
    remove: async (k) => map.delete(k),
  };
  const storage = await createChromeStorageCache({
    area,
    onChanged: { addListener: (fn) => listeners.push(fn) },
    onExternalChange: (next) => seen.push(next),
  });
  storage.write("sealed-good");
  await storage.flush();
  seen.length = 0;
  setGate = new Promise((r) => { setRelease = r; });
  storage.write("sealed-mine");
  for (const bad of [42, ["sealed-mine"], null, undefined]) {
    for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: bad }, "local");
  }
  assert.equal(storage.read(), "sealed-mine", "a foreign entry mid-queue is not adopted as a removal");
  assert.equal(seen.length, 4, "the surface is told about every mid-queue foreign entry");
  assert.ok(seen.every((v) => v !== null), "no mid-queue foreign entry is reported as a removal");
  assert.equal(seen[2], undefined, "a null entry is reported as undefined, never as the removal null");
  assert.equal(seen[3], undefined, "an undefined entry is reported as undefined, never as the removal null");
  setRelease();
  await storage.flush();
  assert.equal(map.get(POPUP_VAULT_KEY), "sealed-mine", "the queued write still lands in the slot");
  assert.equal(storage.read(), "sealed-mine", "the cache serves the landed write after the drain");
  assert.equal(await storage.refresh(), false, "a refresh after the drain is clean");
  assert.equal(storage.read(), "sealed-mine");
});

test("a change event naming a different storage area is not this vault's change (CLAUDE-SHROUD-135)", async () => {
  // The popup subscribes to the GLOBAL chrome.storage.onChanged,
  // which fires for every storage area, but the listener never
  // looked at the event's area name — a change to the same key
  // in a different area was adopted as this slot's change, and a
  // different area's removal entry nulled the cache and told the
  // surface the vault was removed, while the local slot still
  // held the sealed blob (probe on main c8be7ba). An event
  // naming another area is not this adapter's event at all.
  const area = fakeArea();
  area.map.set(POPUP_VAULT_KEY, "sealed-real");
  const listeners = [];
  const seen = [];
  const storage = await createChromeStorageCache({
    area,
    onChanged: { addListener: (fn) => listeners.push(fn) },
    onExternalChange: (next) => seen.push(next),
  });
  assert.equal(storage.read(), "sealed-real");
  for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: { newValue: "sealed-sync" } }, "sync");
  assert.equal(storage.read(), "sealed-real", "a sync-area value is not adopted as the vault");
  for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: { oldValue: "sealed-sync" } }, "session");
  assert.equal(storage.read(), "sealed-real", "a session-area removal does not remove this vault");
  assert.equal(seen.length, 0, "the surface is never told about another area's events");
  assert.equal(area.map.get(POPUP_VAULT_KEY), "sealed-real", "the slot is untouched");
  assert.equal(await storage.refresh(), false, "a refresh after the foreign-area events is clean");
  assert.equal(storage.read(), "sealed-real");
  // The adapter's own area still reports normally afterwards.
  for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: { newValue: "sealed-elsewhere" } }, "local");
  assert.equal(storage.read(), "sealed-elsewhere", "a local-area change is still followed");
  assert.deepEqual(seen, ["sealed-elsewhere"]);
});

test("a different-area event does not consume this instance's own pending echo (CLAUDE-SHROUD-135)", async () => {
  // The area check runs before echo recognition: an event from
  // another area carrying the very value this instance just
  // wrote must not eat the pending echo — otherwise the real
  // local echo would arrive unrecognised and be adopted as an
  // external change, locking the surface against its own write.
  const area = fakeArea();
  const listeners = [];
  const seen = [];
  const storage = await createChromeStorageCache({
    area,
    onChanged: { addListener: (fn) => listeners.push(fn) },
    onExternalChange: (next) => seen.push(next),
  });
  storage.write("sealed-mine");
  await storage.flush();
  for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: { newValue: "sealed-mine" } }, "sync");
  for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: { newValue: "sealed-mine" } }, "local");
  assert.equal(seen.length, 0, "neither the foreign event nor the real echo reaches the surface");
  assert.equal(storage.read(), "sealed-mine");
});

test("a different-area event during the initial load does not mark the load dirty (CLAUDE-SHROUD-135)", async () => {
  // Slice 58's load loop re-reads when a change arrives during
  // the load — but an event from another area is not a change
  // to this slot, so it must not force a re-read either: the
  // load adopts its (true) snapshot in a single read and the
  // surface is never involved.
  const map = new Map([[POPUP_VAULT_KEY, "sealed-real"]]);
  const listeners = [];
  const seen = [];
  let getCalls = 0;
  let getGate = null;
  let getRelease = null;
  let getStarted = false;
  const area = {
    get: async (k) => {
      getCalls++;
      const snapshot = map.has(k) ? { [k]: map.get(k) } : {};
      if (getGate) { const g = getGate; getGate = null; getStarted = true; await g; }
      return snapshot;
    },
    set: async (obj) => { for (const [k, v] of Object.entries(obj)) map.set(k, v); },
    remove: async (k) => map.delete(k),
  };
  getGate = new Promise((r) => { getRelease = r; });
  const creating = createChromeStorageCache({
    area,
    onChanged: { addListener: (fn) => listeners.push(fn) },
    onExternalChange: (next) => seen.push(next),
  });
  for (let i = 0; i < 50 && !getStarted; i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(getStarted, true, "the initial load read is in flight");
  for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: { newValue: "sealed-sync" } }, "sync");
  getRelease();
  const storage = await creating;
  assert.equal(getCalls, 1, "the load does not re-read for another area's event");
  assert.equal(storage.read(), "sealed-real", "the load adopts its own area's value");
  assert.equal(seen.length, 0, "the surface is not notified about a load-window foreign-area event");
});

test("the chrome storage adapter refuses a blank area name (CLAUDE-SHROUD-135)", async () => {
  // Blank counts as none, as with the key (slice 110): a
  // whitespace-only area name would match no real event's area
  // and silently mute the follower.
  await assert.rejects(
    () => createChromeStorageCache({ area: fakeArea(), areaName: "  " }),
    /non-empty area name/,
  );
  await assert.rejects(
    () => createChromeStorageCache({ area: fakeArea(), areaName: 42 }),
    /non-empty area name/,
  );
});

test("a change event whose changes argument is not a record is a foreign event (CLAUDE-SHROUD-136)", async () => {
  // Slices 131/133 judged the change ENTRY and slice 132 the
  // get result, but the changes argument's own shape was never
  // judged — a non-record changes (null, a bare value, an
  // array) failed the key check and was dropped in silence, so
  // when the slot really had changed underneath, the cache kept
  // serving the superseded blob permanently and the surface was
  // never told to lock (probe on main c2699c7). A non-record
  // changes argument is a foreign event like a foreign entry:
  // never adopted, never a removal, treated as mid-queue so the
  // next refresh() re-reads the slot, and the surface is still
  // notified with the value that arrived.
  const area = fakeArea();
  area.map.set(POPUP_VAULT_KEY, "sealed-real");
  const listeners = [];
  const seen = [];
  const storage = await createChromeStorageCache({
    area,
    onChanged: { addListener: (fn) => listeners.push(fn) },
    onExternalChange: (next) => seen.push(next),
  });
  assert.equal(storage.read(), "sealed-real");
  // Another writer commits a new value to the slot; the events
  // that report it carry malformed changes arguments.
  area.map.set(POPUP_VAULT_KEY, "sealed-elsewhere");
  for (const fn of listeners) fn(["sealed-elsewhere"], "local");
  for (const fn of listeners) fn("sealed-elsewhere", "local");
  for (const fn of listeners) fn(42, "local");
  for (const fn of listeners) fn(null, "local");
  assert.equal(storage.read(), "sealed-real", "no malformed event is adopted or read as a removal");
  assert.deepEqual(seen, [["sealed-elsewhere"], "sealed-elsewhere", 42, undefined],
    "the surface is notified of each foreign event, a nullish one as undefined, never as the removal null");
  assert.equal(await storage.refresh(), true, "the next refresh re-reads the slot the foreign events pointed at");
  assert.equal(storage.read(), "sealed-elsewhere", "refresh adopts the value the slot actually holds");
  // A malformed event with the slot unchanged is still foreign
  // — notified, never adopted — and the refresh after it is clean.
  for (const fn of listeners) fn(null, "local");
  assert.equal(seen.length, 5);
  assert.equal(storage.read(), "sealed-elsewhere");
  assert.equal(await storage.refresh(), false, "a refresh after a no-change foreign event is clean");
  assert.equal(storage.read(), "sealed-elsewhere");
});

test("a non-record changes event does not consume this instance's own pending echo (CLAUDE-SHROUD-136)", async () => {
  // The foreign branch runs before echo recognition and touches
  // no echo entries: a malformed event landing while this
  // instance's write echo is still outstanding must not eat it —
  // otherwise the real echo would arrive unrecognised and be
  // adopted as an external change, locking the surface against
  // its own write. Nor is the malformed event a removal: the
  // cache keeps serving the write.
  const area = fakeArea();
  const listeners = [];
  const seen = [];
  const storage = await createChromeStorageCache({
    area,
    onChanged: { addListener: (fn) => listeners.push(fn) },
    onExternalChange: (next) => seen.push(next),
  });
  storage.write("sealed-mine");
  await storage.flush();
  for (const fn of listeners) fn(null, "local");
  assert.deepEqual(seen, [undefined], "the malformed event reaches the surface as a foreign event, not as a removal");
  assert.equal(storage.read(), "sealed-mine", "the malformed event does not remove the cached vault");
  for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: { newValue: "sealed-mine" } }, "local");
  assert.equal(seen.length, 1, "the real echo is still recognised as this instance's own");
  assert.equal(storage.read(), "sealed-mine");
  assert.equal(await storage.refresh(), false, "a refresh after the echo is clean");
});

test("a non-record changes event during the initial load marks the load dirty (CLAUDE-SHROUD-136)", async () => {
  // Slice 58's load loop re-reads when a change arrives during
  // the load — but a malformed changes argument was dropped
  // before it could mark anything, so the load adopted its
  // pre-change snapshot over a commit it was never told about
  // (probe on main c2699c7). A foreign event in the load window
  // marks the load dirty exactly as the foreign-entry branch
  // does: the surface is not notified (the adapter has not been
  // returned yet) and the load re-reads and adopts the area's
  // true value.
  const map = new Map([[POPUP_VAULT_KEY, "sealed-real"]]);
  const listeners = [];
  const seen = [];
  let getCalls = 0;
  let getGate = null;
  let getRelease = null;
  let getStarted = false;
  const area = {
    get: async (k) => {
      getCalls++;
      const snapshot = map.has(k) ? { [k]: map.get(k) } : {};
      if (getGate) { const g = getGate; getGate = null; getStarted = true; await g; }
      return snapshot;
    },
    set: async (obj) => { for (const [k, v] of Object.entries(obj)) map.set(k, v); },
    remove: async (k) => map.delete(k),
  };
  getGate = new Promise((r) => { getRelease = r; });
  const creating = createChromeStorageCache({
    area,
    onChanged: { addListener: (fn) => listeners.push(fn) },
    onExternalChange: (next) => seen.push(next),
  });
  for (let i = 0; i < 50 && !getStarted; i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(getStarted, true, "the initial load read is in flight");
  map.set(POPUP_VAULT_KEY, "sealed-elsewhere");
  for (const fn of listeners) fn(["sealed-elsewhere"], "local");
  getRelease();
  const storage = await creating;
  assert.equal(getCalls, 2, "the load re-reads past the load-window foreign event");
  assert.equal(storage.read(), "sealed-elsewhere", "the load adopts the area's true value, not its pre-change snapshot");
  assert.equal(seen.length, 0, "the surface is not notified about a load-window foreign event");
});

test("a change event whose area argument is not an area name is a foreign event (CLAUDE-SHROUD-137)", async () => {
  // Slice 135 judged the area name's VALUE, but its check
  // required a non-empty string before comparing — an event
  // whose area argument was not a name at all (42, ["local"],
  // an object, a boolean, a blank string) fell through and was
  // judged as this area's event: its value was adopted as the
  // vault while the slot's true state was never established
  // (probe on main fdb51d5). An event whose area cannot be
  // named is a foreign event like slice 136's non-record
  // changes: never adopted, never a removal, treated as
  // mid-queue so the next refresh() re-reads the slot, and the
  // surface is still notified with the value that arrived.
  const area = fakeArea();
  area.map.set(POPUP_VAULT_KEY, "sealed-real");
  const listeners = [];
  const seen = [];
  const storage = await createChromeStorageCache({
    area,
    onChanged: { addListener: (fn) => listeners.push(fn) },
    onExternalChange: (next) => seen.push(next),
  });
  assert.equal(storage.read(), "sealed-real");
  area.map.set(POPUP_VAULT_KEY, "sealed-elsewhere");
  for (const bad of [42, ["local"], { name: "local" }, true, "", "   ", null]) {
    for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: { newValue: "sealed-elsewhere" } }, bad);
  }
  assert.equal(storage.read(), "sealed-real", "no malformed-area event is adopted");
  assert.deepEqual(seen, ["sealed-elsewhere", "sealed-elsewhere", "sealed-elsewhere", "sealed-elsewhere", "sealed-elsewhere", "sealed-elsewhere", "sealed-elsewhere"],
    "the surface is notified of each foreign event with the value that arrived");
  assert.equal(await storage.refresh(), true, "the next refresh re-reads the slot the foreign events pointed at");
  assert.equal(storage.read(), "sealed-elsewhere", "refresh adopts the value the slot actually holds");
  // A malformed-area removal-shaped event is never a removal.
  for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: { oldValue: "sealed-elsewhere" } }, 42);
  assert.equal(storage.read(), "sealed-elsewhere", "a malformed-area event does not remove the cached vault");
  assert.equal(seen.length, 8);
  assert.equal(seen[7], undefined, "a value-less foreign event is reported as undefined, never as the removal null");
  assert.equal(await storage.refresh(), false, "a refresh after a no-change foreign event is clean");
  assert.equal(storage.read(), "sealed-elsewhere");
});

test("a malformed-area event does not consume this instance's own pending echo (CLAUDE-SHROUD-137)", async () => {
  // The foreign branch runs before echo recognition and touches
  // no echo entries: a malformed-area event carrying this
  // instance's just-written value must not eat the pending
  // echo — otherwise the real local echo would arrive
  // unrecognised and be adopted as an external change, locking
  // the surface against its own write.
  const area = fakeArea();
  const listeners = [];
  const seen = [];
  const storage = await createChromeStorageCache({
    area,
    onChanged: { addListener: (fn) => listeners.push(fn) },
    onExternalChange: (next) => seen.push(next),
  });
  storage.write("sealed-mine");
  await storage.flush();
  for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: { newValue: "sealed-mine" } }, ["local"]);
  assert.deepEqual(seen, ["sealed-mine"], "the malformed-area event reaches the surface as a foreign event");
  assert.equal(storage.read(), "sealed-mine");
  for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: { newValue: "sealed-mine" } }, "local");
  assert.equal(seen.length, 1, "the real echo is still recognised as this instance's own");
  assert.equal(storage.read(), "sealed-mine");
  assert.equal(await storage.refresh(), false, "a refresh after the echo is clean");
});

test("a malformed-area event during the initial load marks the load dirty (CLAUDE-SHROUD-137)", async () => {
  // Slice 58's load loop re-reads when a change arrives during
  // the load — but a malformed area argument fell through the
  // slice-135 check entirely, so the load adopted its
  // pre-change snapshot over a commit it was never told about
  // (probe on main fdb51d5). A foreign event in the load window
  // marks the load dirty exactly as slices 131/136 do: the
  // surface is not notified (the adapter has not been returned
  // yet) and the load re-reads and adopts the area's true value.
  const map = new Map([[POPUP_VAULT_KEY, "sealed-real"]]);
  const listeners = [];
  const seen = [];
  let getCalls = 0;
  let getGate = null;
  let getRelease = null;
  let getStarted = false;
  const area = {
    get: async (k) => {
      getCalls++;
      const snapshot = map.has(k) ? { [k]: map.get(k) } : {};
      if (getGate) { const g = getGate; getGate = null; getStarted = true; await g; }
      return snapshot;
    },
    set: async (obj) => { for (const [k, v] of Object.entries(obj)) map.set(k, v); },
    remove: async (k) => map.delete(k),
  };
  getGate = new Promise((r) => { getRelease = r; });
  const creating = createChromeStorageCache({
    area,
    onChanged: { addListener: (fn) => listeners.push(fn) },
    onExternalChange: (next) => seen.push(next),
  });
  for (let i = 0; i < 50 && !getStarted; i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(getStarted, true, "the initial load read is in flight");
  map.set(POPUP_VAULT_KEY, "sealed-elsewhere");
  for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: { newValue: "sealed-elsewhere" } }, 42);
  getRelease();
  const storage = await creating;
  assert.equal(getCalls, 2, "the load re-reads past the load-window malformed-area event");
  assert.equal(storage.read(), "sealed-elsewhere", "the load adopts the area's true value, not its pre-change snapshot");
  assert.equal(seen.length, 0, "the surface is not notified about a load-window foreign event");
});

test("a non-record changes event arriving mid-queue is treated as mid-queue (CLAUDE-SHROUD-138)", async () => {
  // Pin sweep, slice 136's mid-queue path: slice 136 pinned
  // the idle, echo and load-window paths of its foreign
  // branch, but the mid-queue path — a non-record changes
  // event arriving while this instance's own write is still
  // in flight — rested on the code comment alone, exactly
  // the gap slice 134 closed for the foreign ENTRY. Pinned
  // here: never adopted and never a removal while the write
  // is in flight, the surface told with the value that
  // arrived (a nullish one as undefined, never the removal
  // null), the queued write still lands and is served after
  // the drain, and the drain reconcile re-reads the slot
  // (exactly one drain get) because the event was treated
  // as mid-queue. Mutation-verified this run: dropping the
  // branch's mid-queue marking leaves the drain with no
  // reconcile read and fails this test.
  const map = new Map();
  const listeners = [];
  const seen = [];
  let getCalls = 0;
  let setGate = null;
  let setRelease = null;
  const area = {
    get: async (k) => { getCalls++; return map.has(k) ? { [k]: map.get(k) } : {}; },
    set: async (obj) => {
      if (setGate) { const g = setGate; setGate = null; await g; }
      for (const [k, v] of Object.entries(obj)) map.set(k, v);
    },
    remove: async (k) => map.delete(k),
  };
  const storage = await createChromeStorageCache({
    area,
    onChanged: { addListener: (fn) => listeners.push(fn) },
    onExternalChange: (next) => seen.push(next),
  });
  storage.write("sealed-good");
  await storage.flush();
  seen.length = 0;
  setGate = new Promise((r) => { setRelease = r; });
  storage.write("sealed-mine");
  // Another writer commits a new value to the slot while this
  // instance's write is gated in flight; the events reporting
  // it carry non-record changes arguments.
  map.set(POPUP_VAULT_KEY, "sealed-elsewhere");
  for (const fn of listeners) fn(["sealed-elsewhere"], "local");
  for (const fn of listeners) fn(null, "local");
  assert.equal(storage.read(), "sealed-mine", "a non-record changes event mid-queue is not adopted and is not a removal");
  assert.deepEqual(seen, [["sealed-elsewhere"], undefined],
    "the surface is told with the value that arrived, a nullish one as undefined, never the removal null");
  const getsBeforeDrain = getCalls;
  setRelease();
  await storage.flush();
  assert.equal(getCalls - getsBeforeDrain, 1, "the drain reconcile re-reads the slot exactly once for the mid-queue foreign events");
  assert.equal(map.get(POPUP_VAULT_KEY), "sealed-mine", "the queued write still lands in the slot, after the external commit it supersedes");
  assert.equal(storage.read(), "sealed-mine", "the cache serves the landed write after the drain");
  assert.equal(await storage.refresh(), false, "a refresh after the drain is clean");
  assert.equal(storage.read(), "sealed-mine");
});

test("a malformed-area event arriving mid-queue is treated as mid-queue (CLAUDE-SHROUD-138)", async () => {
  // Pin sweep, slice 137's mid-queue path: slice 137 pinned
  // the idle, echo and load-window paths of its foreign
  // branch, but the mid-queue path — an event whose area
  // argument is not an area name, arriving while this
  // instance's own write is still in flight — rested on the
  // code comment alone, the same gap as slice 136's above.
  // Pinned here: never adopted and never a removal while
  // the write is in flight, the surface told with the value
  // the event's entry arrived carrying, the queued write
  // still lands and is served after the drain, and the
  // drain reconcile re-reads the slot (exactly one drain
  // get) because the event was treated as mid-queue.
  // Mutation-verified this run: dropping the branch's
  // mid-queue marking leaves the drain with no reconcile
  // read and fails this test.
  const map = new Map();
  const listeners = [];
  const seen = [];
  let getCalls = 0;
  let setGate = null;
  let setRelease = null;
  const area = {
    get: async (k) => { getCalls++; return map.has(k) ? { [k]: map.get(k) } : {}; },
    set: async (obj) => {
      if (setGate) { const g = setGate; setGate = null; await g; }
      for (const [k, v] of Object.entries(obj)) map.set(k, v);
    },
    remove: async (k) => map.delete(k),
  };
  const storage = await createChromeStorageCache({
    area,
    onChanged: { addListener: (fn) => listeners.push(fn) },
    onExternalChange: (next) => seen.push(next),
  });
  storage.write("sealed-good");
  await storage.flush();
  seen.length = 0;
  setGate = new Promise((r) => { setRelease = r; });
  storage.write("sealed-mine");
  // Another writer commits a new value to the slot while this
  // instance's write is gated in flight; the events reporting
  // it carry area arguments that are not area names.
  map.set(POPUP_VAULT_KEY, "sealed-elsewhere");
  for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: { newValue: "sealed-elsewhere" } }, 42);
  for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: { newValue: "sealed-elsewhere" } }, ["local"]);
  assert.equal(storage.read(), "sealed-mine", "a malformed-area event mid-queue is not adopted and is not a removal");
  assert.deepEqual(seen, ["sealed-elsewhere", "sealed-elsewhere"],
    "the surface is told with the value the entry arrived carrying, never the removal null");
  const getsBeforeDrain = getCalls;
  setRelease();
  await storage.flush();
  assert.equal(getCalls - getsBeforeDrain, 1, "the drain reconcile re-reads the slot exactly once for the mid-queue foreign events");
  assert.equal(map.get(POPUP_VAULT_KEY), "sealed-mine", "the queued write still lands in the slot, after the external commit it supersedes");
  assert.equal(storage.read(), "sealed-mine", "the cache serves the landed write after the drain");
  assert.equal(await storage.refresh(), false, "a refresh after the drain is clean");
  assert.equal(storage.read(), "sealed-mine");
});

test("a different-area event arriving mid-queue is ignored entirely, with no drain reconcile (CLAUDE-SHROUD-139)", async () => {
  // Pin sweep, slice 135's mid-queue path: slice 135 pinned
  // the idle, echo and load-window paths of its foreign-area
  // branch, and slices 136/137 pinned their branches'
  // mid-queue paths in slice 138 — but a different-area event
  // arriving while this instance's own write is still in
  // flight rested on the code comment alone. Its claim is the
  // OPPOSITE of the slice-136/137 branches': a foreign-area
  // event is not this adapter's event at all, so it is not
  // adopted and not a removal, the surface is NEVER told, and
  // it does NOT mark the queue mid-queue — the drain performs
  // no reconcile re-read for it (zero drain gets) — while the
  // queued write still lands and is served after the drain.
  // Mutation-verified this run: making the foreign-area
  // branch mark the queue mid-queue like the other foreign
  // branches leaves the drain reconciling and fails exactly
  // this test.
  const map = new Map();
  const listeners = [];
  const seen = [];
  let getCalls = 0;
  let setGate = null;
  let setRelease = null;
  const area = {
    get: async (k) => { getCalls++; return map.has(k) ? { [k]: map.get(k) } : {}; },
    set: async (obj) => {
      if (setGate) { const g = setGate; setGate = null; await g; }
      for (const [k, v] of Object.entries(obj)) map.set(k, v);
    },
    remove: async (k) => map.delete(k),
  };
  const storage = await createChromeStorageCache({
    area,
    onChanged: { addListener: (fn) => listeners.push(fn) },
    onExternalChange: (next) => seen.push(next),
  });
  storage.write("sealed-good");
  await storage.flush();
  seen.length = 0;
  setGate = new Promise((r) => { setRelease = r; });
  storage.write("sealed-mine");
  // The same key changes in OTHER areas while this instance's
  // write is gated in flight; this adapter's slot is untouched.
  for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: { newValue: "sealed-sync" } }, "sync");
  for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: { oldValue: "sealed-good" } }, "session");
  assert.equal(storage.read(), "sealed-mine", "a different-area event mid-queue is not adopted and is not a removal");
  assert.equal(seen.length, 0, "the surface is never told about another area's events, even mid-queue");
  const getsBeforeDrain = getCalls;
  setRelease();
  await storage.flush();
  assert.equal(getCalls - getsBeforeDrain, 0, "the drain performs no reconcile re-read for another area's events");
  assert.equal(map.get(POPUP_VAULT_KEY), "sealed-mine", "the queued write still lands in the slot");
  assert.equal(storage.read(), "sealed-mine", "the cache serves the landed write after the drain");
  assert.equal(await storage.refresh(), false, "a refresh after the drain is clean");
  assert.equal(storage.read(), "sealed-mine");
});

test("a foreign-value event arriving mid-queue is treated as mid-queue (CLAUDE-SHROUD-140)", async () => {
  // Pin sweep, the applyExternal foreign-value branch's
  // mid-queue path (slices 122/129): those slices pinned the
  // idle paths — a change event carrying a non-string or a
  // blank string is never adopted as the vault or as a
  // removal — and slices 134/138/139 pinned the mid-queue
  // paths of the foreign-entry, foreign-changes,
  // malformed-area and foreign-area branches, but THIS
  // branch's mid-queue claim rested on the code comment
  // alone: arriving while this instance's own write is
  // still in flight, the event is treated as mid-queue —
  // never adopted, the surface told with the value that
  // actually arrived (never the removal null), and the
  // drain reconcile re-reads the slot (exactly one drain
  // get) — while the queued write still lands and is
  // served after the drain. Mutation-verified this run:
  // dropping the branch's mid-queue marking leaves the
  // drain with no reconcile read and fails this test.
  const map = new Map();
  const listeners = [];
  const seen = [];
  let getCalls = 0;
  let setGate = null;
  let setRelease = null;
  const area = {
    get: async (k) => { getCalls++; return map.has(k) ? { [k]: map.get(k) } : {}; },
    set: async (obj) => {
      if (setGate) { const g = setGate; setGate = null; await g; }
      for (const [k, v] of Object.entries(obj)) map.set(k, v);
    },
    remove: async (k) => map.delete(k),
  };
  const storage = await createChromeStorageCache({
    area,
    onChanged: { addListener: (fn) => listeners.push(fn) },
    onExternalChange: (next) => seen.push(next),
  });
  storage.write("sealed-good");
  await storage.flush();
  seen.length = 0;
  setGate = new Promise((r) => { setRelease = r; });
  storage.write("sealed-mine");
  // Another writer leaves foreign values in the slot while
  // this instance's write is gated in flight; the events
  // reporting them carry a number and a blank string.
  for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: { newValue: 42 } }, "local");
  for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: { newValue: "   " } }, "local");
  assert.equal(storage.read(), "sealed-mine", "a foreign-value event mid-queue is not adopted and is not a removal");
  assert.deepEqual(seen, [42, "   "],
    "the surface is told with the values that arrived, never the removal null");
  const getsBeforeDrain = getCalls;
  setRelease();
  await storage.flush();
  assert.equal(getCalls - getsBeforeDrain, 1, "the drain reconcile re-reads the slot exactly once for the mid-queue foreign-value events");
  assert.equal(map.get(POPUP_VAULT_KEY), "sealed-mine", "the queued write still lands in the slot");
  assert.equal(storage.read(), "sealed-mine", "the cache serves the landed write after the drain");
  assert.equal(await storage.refresh(), false, "a refresh after the drain is clean");
  assert.equal(storage.read(), "sealed-mine");
});

test("a stale-value event arriving mid-queue is treated as mid-queue (CLAUDE-SHROUD-141)", async () => {
  // Pin sweep, the applyExternal mid-queue branch for an
  // event carrying the SUPERSEDED value: slice 52 pinned a
  // mid-queue event carrying a new value, and slice 56
  // pinned an event carrying the cached value in the
  // refresh window — but an event arriving while this
  // instance's own write is still in flight carrying the
  // value the slot held BEFORE that write (the value
  // `persisted` still names, though the write-through cache
  // already serves the queued write) rested on the code
  // reading alone. It is a genuine external change, not a
  // no-change event: another instance re-committed the old
  // value underneath the queued write. The claim: never
  // adopted (the cache keeps serving the queued write),
  // the surface told with the value that arrived, treated
  // as mid-queue so the drain reconcile re-reads the slot
  // exactly once, and the queued write still lands and is
  // served after the drain. Mutation-verified this run:
  // judging the event against `persisted` instead of the
  // cache in applyExternal's equal-value branch drops it
  // in silence and fails exactly this test.
  const map = new Map();
  const listeners = [];
  const seen = [];
  let getCalls = 0;
  let setGate = null;
  let setRelease = null;
  const area = {
    get: async (k) => { getCalls++; return map.has(k) ? { [k]: map.get(k) } : {}; },
    set: async (obj) => {
      if (setGate) { const g = setGate; setGate = null; await g; }
      for (const [k, v] of Object.entries(obj)) map.set(k, v);
    },
    remove: async (k) => map.delete(k),
  };
  const storage = await createChromeStorageCache({
    area,
    onChanged: { addListener: (fn) => listeners.push(fn) },
    onExternalChange: (next) => seen.push(next),
  });
  storage.write("sealed-good");
  await storage.flush();
  // Consume the first write's own echo, so the event below
  // is judged as an external change and not as an echo.
  for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: { newValue: "sealed-good" } }, "local");
  assert.equal(seen.length, 0, "the first write's echo is recognised as this instance's own");
  setGate = new Promise((r) => { setRelease = r; });
  storage.write("sealed-mine");
  // Another instance re-commits the superseded value while
  // this instance's write is gated in flight.
  map.set(POPUP_VAULT_KEY, "sealed-good");
  for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: { newValue: "sealed-good" } }, "local");
  assert.equal(storage.read(), "sealed-mine", "a stale-value event mid-queue is not adopted over the queued write");
  assert.deepEqual(seen, ["sealed-good"], "the surface is told with the value that arrived, even though it is the superseded one");
  const getsBeforeDrain = getCalls;
  setRelease();
  await storage.flush();
  assert.equal(getCalls - getsBeforeDrain, 1, "the drain reconcile re-reads the slot exactly once for the mid-queue stale-value event");
  assert.equal(map.get(POPUP_VAULT_KEY), "sealed-mine", "the queued write still lands in the slot");
  assert.equal(storage.read(), "sealed-mine", "the cache serves the landed write after the drain");
  assert.equal(await storage.refresh(), false, "a refresh after the drain is clean");
  assert.equal(storage.read(), "sealed-mine");
});

test("a foreign-value change event arriving during the initial load only marks the load dirty, and the re-read refuses the foreign slot (CLAUDE-SHROUD-142)", async () => {
  // Pin sweep (the slice-134 pattern, one branch over): slices
  // 134/136/137 pinned the load-window paths of the listener's
  // foreign-entry, foreign-changes and malformed-area branches,
  // and slices 122/129 pinned the applyExternal foreign-value
  // branch's idle paths — but a change event carrying a foreign
  // VALUE (a non-string, a blank string) that arrives while the
  // initial load read is in flight rested on the code reading
  // alone. applyExternal checks the load first, so such an
  // event must ONLY mark the load dirty: no surface callback
  // (the adapter has not been returned yet), no adoption, and
  // the load re-reads — and because the foreign writer's commit
  // is what the slot now holds, the re-read judges it by
  // slotValue and the load REFUSES with the adapter's own
  // error, leaving the slot exactly as the foreign writer left
  // it. Verified by mutation this run: judging the foreign
  // value before the load check in applyExternal fails this
  // test (the surface is notified during the load and the
  // stale snapshot is adopted, so no refusal ever happens).
  for (const foreign of [42, "   "]) {
    const map = new Map([[POPUP_VAULT_KEY, "sealed-v1"]]);
    const listeners = [];
    const seen = [];
    let getCalls = 0;
    let getGate = null;
    let getRelease = null;
    let getStarted = false;
    const area = {
      get: async (k) => {
        getCalls++;
        const snapshot = map.has(k) ? { [k]: map.get(k) } : {};
        if (getGate) { const g = getGate; getGate = null; getStarted = true; await g; }
        return snapshot;
      },
      set: async (obj) => { for (const [k, v] of Object.entries(obj)) map.set(k, v); },
      remove: async (k) => map.delete(k),
    };
    getGate = new Promise((r) => { getRelease = r; });
    const creating = createChromeStorageCache({
      area,
      onChanged: { addListener: (fn) => listeners.push(fn) },
      onExternalChange: (next) => seen.push(next),
    });
    // Attach the rejection expectation before the load can settle.
    const refused = assert.rejects(creating, /not the sealed blob text/);
    for (let i = 0; i < 50 && !getStarted; i++) await new Promise((r) => setTimeout(r, 10));
    assert.equal(getStarted, true, "the initial load read is in flight");
    // A foreign writer commits a foreign value while the load
    // read (snapshotted at "sealed-v1") is in flight, and its
    // change event arrives as a well-formed entry carrying it.
    map.set(POPUP_VAULT_KEY, foreign);
    for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: { newValue: foreign } }, "local");
    getRelease();
    await refused;
    assert.equal(seen.length, 0, "the surface is not notified about a load-window foreign value");
    assert.ok(getCalls >= 2, "the load re-reads past the foreign value instead of adopting its snapshot");
    assert.equal(map.get(POPUP_VAULT_KEY), foreign, "the refused load leaves the slot exactly as it was");
  }
});

test("a foreign-value change event during the initial load does not block a load whose re-read finds the true value (CLAUDE-SHROUD-142)", async () => {
  // Second half of the load-window pin: the foreign-value
  // event only marks the load dirty — it is the RE-READ, not
  // the event, that decides what the load adopts. When a
  // genuine commit lands behind the foreign one before the
  // re-read runs, the slot holds a valid sealed blob again:
  // the load adopts that true value, the surface callback
  // never fires, and cache and area agree. Verified by
  // mutation this run (same mutation as its sibling test):
  // judging the foreign value before the load check fires the
  // surface callback during the load and fails this test.
  const map = new Map([[POPUP_VAULT_KEY, "sealed-v1"]]);
  const listeners = [];
  const seen = [];
  let getCalls = 0;
  let getGate = null;
  let getRelease = null;
  let getStarted = false;
  const area = {
    get: async (k) => {
      getCalls++;
      const snapshot = map.has(k) ? { [k]: map.get(k) } : {};
      if (getGate) { const g = getGate; getGate = null; getStarted = true; await g; }
      return snapshot;
    },
    set: async (obj) => { for (const [k, v] of Object.entries(obj)) map.set(k, v); },
    remove: async (k) => map.delete(k),
  };
  getGate = new Promise((r) => { getRelease = r; });
  const creating = createChromeStorageCache({
    area,
    onChanged: { addListener: (fn) => listeners.push(fn) },
    onExternalChange: (next) => seen.push(next),
  });
  for (let i = 0; i < 50 && !getStarted; i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(getStarted, true, "the initial load read is in flight");
  // A foreign value commits and its event arrives during the
  // load; a genuine commit from another instance then lands
  // behind it, so the slot holds a valid blob by re-read time.
  map.set(POPUP_VAULT_KEY, 42);
  for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: { newValue: 42 } }, "local");
  map.set(POPUP_VAULT_KEY, "sealed-elsewhere");
  getRelease();
  const storage = await creating;
  assert.equal(seen.length, 0, "the surface is not notified about a load-window foreign value");
  assert.ok(getCalls >= 2, "the load re-reads past the foreign value instead of adopting its snapshot");
  assert.equal(storage.read(), "sealed-elsewhere", "the load adopts the area's true value");
  assert.equal(map.get(POPUP_VAULT_KEY), "sealed-elsewhere", "cache and area agree after the load");
});

test("a change event naming only another key is ignored entirely while idle (CLAUDE-SHROUD-143)", async () => {
  // Pin sweep, the listener's other-key early return: every
  // foreign branch of this listener is pinned (entries 131/133,
  // changes records 136, area names 135/137, values 122/129),
  // but the one branch that is NOT foreign rested on the code
  // comment alone — a well-formed change record that simply
  // does not name this adapter's key. Other keys in the same
  // storage area change all the time (the area is the whole
  // extension storage, not this adapter's private space), and
  // such an event is not this adapter's event at all: it is
  // never adopted, never a removal, never surfaced, and it
  // must not consume a pending own echo either — the key check
  // runs before any entry is judged. Verified by mutation
  // this run: dropping the key check sends the missing entry
  // down the foreign-entry branch, which surfaces the event
  // and fails this test.
  const map = new Map([[POPUP_VAULT_KEY, "sealed-v1"]]);
  const listeners = [];
  const seen = [];
  const area = {
    get: async (k) => (map.has(k) ? { [k]: map.get(k) } : {}),
    set: async (obj) => { for (const [k, v] of Object.entries(obj)) map.set(k, v); },
    remove: async (k) => map.delete(k),
  };
  const storage = await createChromeStorageCache({
    area,
    onChanged: { addListener: (fn) => listeners.push(fn) },
    onExternalChange: (next) => seen.push(next),
  });
  // Value form, removal form (no newValue), and a record
  // naming this key's neighbours — none names the vault key.
  for (const fn of listeners) fn({ "other.key": { newValue: "sealed-elsewhere" } }, "local");
  for (const fn of listeners) fn({ "other.key": { oldValue: "sealed-elsewhere" } }, "local");
  for (const fn of listeners) fn({ "other.key": { newValue: "sealed-elsewhere" }, "another.key": { newValue: "sealed-third" } }, "local");
  assert.equal(storage.read(), "sealed-v1", "an other-key event is never adopted and never a removal");
  assert.equal(seen.length, 0, "the surface is never told about another key's change");
  assert.equal(map.get(POPUP_VAULT_KEY), "sealed-v1", "the slot is untouched");
  assert.equal(await storage.refresh(), false, "a refresh after other-key events is clean");
  assert.equal(storage.read(), "sealed-v1");
});

test("a change event naming only another key arriving mid-queue does not mark the queue (CLAUDE-SHROUD-143)", async () => {
  // Second half of the other-key pin, the mid-queue window —
  // the mirror of slice 139's foreign-area pin: an other-key
  // event arriving while this instance's own write is still
  // in flight is still not this adapter's event, so it never
  // marks the queue mid-queue and the drain performs NO
  // reconcile re-read for it (zero drain gets, counted on the
  // area's `get`), the surface is never told, and the queued
  // write still lands and is served after the drain.
  // Verified by mutation this run: dropping the key check
  // sends the missing entry down the foreign-entry branch,
  // which marks the queue and leaves the drain reconciling —
  // exactly one extra get — failing this test.
  const map = new Map();
  const listeners = [];
  const seen = [];
  let getCalls = 0;
  let setGate = null;
  let setRelease = null;
  const area = {
    get: async (k) => { getCalls++; return map.has(k) ? { [k]: map.get(k) } : {}; },
    set: async (obj) => {
      if (setGate) { const g = setGate; setGate = null; await g; }
      for (const [k, v] of Object.entries(obj)) map.set(k, v);
    },
    remove: async (k) => map.delete(k),
  };
  const storage = await createChromeStorageCache({
    area,
    onChanged: { addListener: (fn) => listeners.push(fn) },
    onExternalChange: (next) => seen.push(next),
  });
  storage.write("sealed-good");
  await storage.flush();
  seen.length = 0;
  setGate = new Promise((r) => { setRelease = r; });
  storage.write("sealed-mine");
  // Another key in the same area changes while this
  // instance's write is gated in flight.
  for (const fn of listeners) fn({ "other.key": { newValue: "sealed-elsewhere" } }, "local");
  assert.equal(storage.read(), "sealed-mine", "an other-key event mid-queue is not adopted");
  assert.equal(seen.length, 0, "the surface is never told about another key's change");
  const getsBeforeDrain = getCalls;
  setRelease();
  await storage.flush();
  assert.equal(getCalls - getsBeforeDrain, 0, "the drain performs no reconcile re-read for an other-key event");
  assert.equal(map.get(POPUP_VAULT_KEY), "sealed-mine", "the queued write still lands in the slot");
  assert.equal(storage.read(), "sealed-mine", "the cache serves the landed write after the drain");
  assert.equal(await storage.refresh(), false, "a refresh after the drain is clean");
  assert.equal(storage.read(), "sealed-mine");
});

test("a change event naming only another key arriving during the initial load does not dirty the load (CLAUDE-SHROUD-143)", async () => {
  // Third window of the other-key pin, the initial load —
  // again the mirror of slice 139: an other-key event is not
  // this adapter's event even before the adapter exists, so
  // it does NOT mark the load dirty: the load adopts its
  // first read with exactly one get, no re-read, and the
  // surface callback never fires. Verified by mutation this
  // run: dropping the key check sends the missing entry down
  // the foreign-entry branch, whose load special-case marks
  // the load dirty and forces a second get — failing this
  // test.
  const map = new Map([[POPUP_VAULT_KEY, "sealed-v1"]]);
  const listeners = [];
  const seen = [];
  let getCalls = 0;
  let getGate = null;
  let getRelease = null;
  let getStarted = false;
  const area = {
    get: async (k) => {
      getCalls++;
      const snapshot = map.has(k) ? { [k]: map.get(k) } : {};
      if (getGate) { const g = getGate; getGate = null; getStarted = true; await g; }
      return snapshot;
    },
    set: async (obj) => { for (const [k, v] of Object.entries(obj)) map.set(k, v); },
    remove: async (k) => map.delete(k),
  };
  getGate = new Promise((r) => { getRelease = r; });
  const creating = createChromeStorageCache({
    area,
    onChanged: { addListener: (fn) => listeners.push(fn) },
    onExternalChange: (next) => seen.push(next),
  });
  for (let i = 0; i < 50 && !getStarted; i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(getStarted, true, "the initial load read is in flight");
  // Another key changes while the load read is in flight.
  for (const fn of listeners) fn({ "other.key": { newValue: "sealed-elsewhere" } }, "local");
  getRelease();
  const storage = await creating;
  assert.equal(getCalls, 1, "the load does not re-read for another key's change");
  assert.equal(seen.length, 0, "the surface is not notified about a load-window other-key event");
  assert.equal(storage.read(), "sealed-v1", "the load adopts its first read");
  assert.equal(map.get(POPUP_VAULT_KEY), "sealed-v1", "cache and area agree after the load");
});

test("a change event carrying the cached value while idle is a no-change event (CLAUDE-SHROUD-144)", async () => {
  // Pin sweep, the applyExternal equal-value branch in the
  // IDLE window: slice 56 pinned an event carrying the cached
  // value in the refresh window (it invalidates the read) and
  // slice 141 pinned a superseded-value event mid-queue — but
  // an event carrying exactly the value the cache already
  // serves, arriving while nothing is in flight, rested on
  // the code reading alone. It is a no-change event: the
  // cache already names the slot's value, so there is nothing
  // to adopt, nothing to reconcile and — unlike every foreign
  // branch, where locking is the safe direction — nothing to
  // tell the surface, because nothing changed. The claim:
  // read() unchanged, zero surface callbacks, a flush runs no
  // reconcile read, and a refresh afterwards does exactly one
  // get and reports no change (a second get would mean the
  // event was treated as mid-queue and the read re-taken).
  // Mutation-verified this run: dropping the equal-value
  // early return lets the event fall through to the adoption
  // branch, which notifies the surface — failing this test.
  const area = fakeArea();
  area.map.set(POPUP_VAULT_KEY, "sealed-good");
  const listeners = [];
  const seen = [];
  let getCalls = 0;
  const countingArea = {
    get: async (k) => { getCalls++; return area.get(k); },
    set: area.set,
    remove: area.remove,
  };
  const storage = await createChromeStorageCache({
    area: countingArea,
    onChanged: { addListener: (fn) => listeners.push(fn) },
    onExternalChange: (next) => seen.push(next),
  });
  assert.equal(storage.read(), "sealed-good");
  const getsAfterLoad = getCalls;
  // Another instance re-commits the very value the slot
  // already holds (or this event is a duplicate delivery of
  // the change that put it there).
  for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: { newValue: "sealed-good" } }, "local");
  assert.equal(storage.read(), "sealed-good", "the cached value is still served");
  assert.equal(seen.length, 0, "the surface is not notified about a no-change event");
  await storage.flush();
  assert.equal(getCalls, getsAfterLoad, "a flush after a no-change event runs no reconcile read");
  assert.equal(await storage.refresh(), false, "a refresh after a no-change event reports no change");
  assert.equal(getCalls, getsAfterLoad + 1, "the refresh re-reads the slot exactly once — the event was not treated as mid-queue");
  assert.equal(storage.read(), "sealed-good");
  assert.equal(area.map.get(POPUP_VAULT_KEY), "sealed-good", "cache and area agree");
});

test("a removal event during the initial load of an empty slot still marks the load dirty (CLAUDE-SHROUD-144)", async () => {
  // Pin sweep, the equal-value branch's ORDER in the load
  // window: during the initial load the cache is still null,
  // so a removal event (newValue absent, judged as null) is
  // carrying the very value the cache "holds" — an
  // equal-value event by the branch's own terms. It must
  // still mark the load dirty: applyExternal judges the load
  // BEFORE it judges the value, because a change that commits
  // during the load read means the read's snapshot may
  // predate it, whatever value the event carries — the
  // slice-58 rule admits no equal-value exception. The claim:
  // the load re-reads (exactly two gets), adopts the slot's
  // true state (still empty), and the surface callback never
  // fires (the adapter has not been returned yet).
  // Mutation-verified this run: judging the equal-value
  // branch before the loading branch drops this event in
  // silence and the load adopts its first read in one get —
  // failing this test.
  const map = new Map();
  const listeners = [];
  const seen = [];
  let getCalls = 0;
  let getGate = null;
  let getRelease = null;
  let getStarted = false;
  const area = {
    get: async (k) => {
      getCalls++;
      const snapshot = map.has(k) ? { [k]: map.get(k) } : {};
      if (getGate) { const g = getGate; getGate = null; getStarted = true; await g; }
      return snapshot;
    },
    set: async (obj) => { for (const [k, v] of Object.entries(obj)) map.set(k, v); },
    remove: async (k) => map.delete(k),
  };
  getGate = new Promise((r) => { getRelease = r; });
  const creating = createChromeStorageCache({
    area,
    onChanged: { addListener: (fn) => listeners.push(fn) },
    onExternalChange: (next) => seen.push(next),
  });
  for (let i = 0; i < 50 && !getStarted; i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(getStarted, true, "the initial load read is in flight");
  // A removal of the already-empty slot is committed and
  // reported while the load read is in flight.
  for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: {} }, "local");
  getRelease();
  const storage = await creating;
  assert.equal(getCalls, 2, "the load re-reads past a load-window removal event, even one carrying the cached null");
  assert.equal(seen.length, 0, "the surface is not notified about a load-window event");
  assert.equal(storage.read(), null, "the load adopts the slot's true state — no vault");
  assert.equal(map.has(POPUP_VAULT_KEY), false, "the slot is still empty");
});

test("a change event carrying the queued value arriving mid-queue is consumed as this instance's pending echo (CLAUDE-SHROUD-145)", async () => {
  // Pin sweep, the echo branch in the MID-QUEUE window: a
  // write queues its echo entry the moment it is queued
  // (CLAUDE-SHROUD-35), so while the write is still in flight
  // an event carrying exactly the queued value is
  // indistinguishable from this instance's own echo — the
  // listener cannot tell "another instance committed the same
  // sealed blob" from "Chrome reporting my own set". The
  // adapter judges it as the echo: the entry is consumed, the
  // surface is never told, the queue is not marked (the drain
  // runs no reconcile re-read), and the queued write lands.
  // The cost of that judgement is pinned too, because it is
  // the slice-30 multiset's known edge: the write's GENUINE
  // echo, delivered after a newer write has moved the cache,
  // finds no entry left and is judged as an external change —
  // adopted and surfaced — until a refresh re-reads the area
  // and heals the cache. Verified by mutation this run:
  // judging the equal-value branch before the echo branch
  // leaves the entry unconsumed, the late echo is swallowed
  // as an echo, and the divergence assertions fail.
  const map = new Map([[POPUP_VAULT_KEY, "sealed-good"]]);
  const listeners = [];
  const seen = [];
  let getCalls = 0;
  let setGate = null;
  let setRelease = null;
  const area = {
    get: async (k) => { getCalls++; return map.has(k) ? { [k]: map.get(k) } : {}; },
    set: async (obj) => {
      if (setGate) { const g = setGate; setGate = null; await g; }
      for (const [k, v] of Object.entries(obj)) map.set(k, v);
    },
    remove: async (k) => map.delete(k),
  };
  const storage = await createChromeStorageCache({
    area,
    onChanged: { addListener: (fn) => listeners.push(fn) },
    onExternalChange: (next) => seen.push(next),
  });
  assert.equal(storage.read(), "sealed-good");
  setGate = new Promise((r) => { setRelease = r; });
  storage.write("sealed-mine");
  // An event carrying the queued value arrives while the
  // write is gated in flight.
  for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: { newValue: "sealed-mine" } }, "local");
  assert.equal(storage.read(), "sealed-mine", "the cache serves the queued write");
  assert.equal(seen.length, 0, "the surface is not notified — the event is consumed as the pending echo");
  const getsBeforeDrain = getCalls;
  setRelease();
  await storage.flush();
  assert.equal(getCalls - getsBeforeDrain, 0, "the drain performs no reconcile re-read for a consumed echo");
  assert.equal(map.get(POPUP_VAULT_KEY), "sealed-mine", "the queued write still lands in the slot");
  // A newer write moves the cache; the first write's genuine
  // echo is delivered late, after it.
  storage.write("sealed-two");
  await storage.flush();
  assert.equal(map.get(POPUP_VAULT_KEY), "sealed-two");
  for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: { newValue: "sealed-mine" } }, "local");
  assert.deepEqual(seen, ["sealed-mine"], "the late genuine echo is judged external — its entry was already consumed");
  assert.equal(storage.read(), "sealed-mine", "the late echo is adopted as an external change");
  assert.equal(await storage.refresh(), true, "a refresh re-reads the area and reports the divergence");
  assert.equal(storage.read(), "sealed-two", "the refresh heals the cache to the area's true value");
});

test("a removal event arriving mid-queue while a clear is queued is consumed as the clear's pending echo (CLAUDE-SHROUD-145)", async () => {
  // Second half of the mid-queue echo pin, the null form: a
  // clear queues a null echo entry the moment it is queued,
  // so another instance's removal event (newValue absent,
  // judged as null) arriving while the clear is in flight is
  // indistinguishable from this instance's own remove echo
  // and is consumed the same way — never surfaced, never
  // marking the queue, the queued clear still landing. The
  // cost is the same edge in null form: the clear's genuine
  // echo, delivered after a newer write has landed, finds no
  // entry and is judged as an external removal — the cache
  // serves no vault and the surface is told the vault was
  // removed — until a refresh re-reads the area and heals it.
  // Verified by mutation this run (same mutation as its
  // sibling test): judging the equal-value branch before the
  // echo branch leaves the null entry unconsumed, the late
  // removal is swallowed as an echo, and the divergence
  // assertions fail.
  const map = new Map([[POPUP_VAULT_KEY, "sealed-good"]]);
  const listeners = [];
  const seen = [];
  let getCalls = 0;
  let removeGate = null;
  let removeRelease = null;
  const area = {
    get: async (k) => { getCalls++; return map.has(k) ? { [k]: map.get(k) } : {}; },
    set: async (obj) => { for (const [k, v] of Object.entries(obj)) map.set(k, v); },
    remove: async (k) => {
      if (removeGate) { const g = removeGate; removeGate = null; await g; }
      map.delete(k);
    },
  };
  const storage = await createChromeStorageCache({
    area,
    onChanged: { addListener: (fn) => listeners.push(fn) },
    onExternalChange: (next) => seen.push(next),
  });
  assert.equal(storage.read(), "sealed-good");
  removeGate = new Promise((r) => { removeRelease = r; });
  storage.clear();
  assert.equal(storage.read(), null, "the cache serves the queued clear");
  // A removal event arrives while the clear is gated in
  // flight.
  for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: {} }, "local");
  assert.equal(storage.read(), null, "the removal event changes nothing — it is consumed as the pending echo");
  assert.equal(seen.length, 0, "the surface is not notified about a consumed echo");
  const getsBeforeDrain = getCalls;
  removeRelease();
  await storage.flush();
  assert.equal(getCalls - getsBeforeDrain, 0, "the drain performs no reconcile re-read for a consumed echo");
  assert.equal(map.has(POPUP_VAULT_KEY), false, "the queued clear still lands in the slot");
  // A newer write lands; the clear's genuine echo is
  // delivered late, after it.
  storage.write("sealed-new");
  await storage.flush();
  assert.equal(map.get(POPUP_VAULT_KEY), "sealed-new");
  for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: {} }, "local");
  assert.deepEqual(seen, [null], "the late genuine removal echo is judged external — its entry was already consumed");
  assert.equal(storage.read(), null, "the late removal is adopted as an external change");
  assert.equal(await storage.refresh(), true, "a refresh re-reads the area and reports the divergence");
  assert.equal(storage.read(), "sealed-new", "the refresh heals the cache to the area's true value");
});

test("a change event naming only another key arriving during a refresh read does not invalidate the read (CLAUDE-SHROUD-146)", async () => {
  // Pin sweep, the listener's two SILENT branches in the one
  // window no pin covered — the refresh read. Slices 135/139
  // pinned the different-area return and slice 143 the
  // other-key return in the idle, mid-queue and load windows,
  // and slice 56 pinned that a REAL change arriving during a
  // refresh read DOES invalidate it (the read re-taken). The
  // silent branches are the contrast case: an event that is
  // not this adapter's event at all must not invalidate the
  // read either — refresh adopts its first read with exactly
  // one get, reports what that read found, and the surface is
  // never told. This test takes the other-key form: another
  // key in the same area changes while the refresh read
  // (snapshotted at the slot's new value, its own change
  // event missed) is gated in flight. Verified by mutation
  // this run: dropping the key check sends the missing entry
  // down the foreign-entry branch, which marks the read
  // mid-queue — refresh re-reads (a second get) and the
  // surface is told — failing this test.
  const map = new Map([[POPUP_VAULT_KEY, "sealed-v1"]]);
  const listeners = [];
  const seen = [];
  let getCalls = 0;
  let getGate = null;
  let getRelease = null;
  let getStarted = false;
  const area = {
    get: async (k) => {
      getCalls++;
      const snapshot = map.has(k) ? { [k]: map.get(k) } : {};
      if (getGate) { const g = getGate; getGate = null; getStarted = true; await g; }
      return snapshot;
    },
    set: async (obj) => { for (const [k, v] of Object.entries(obj)) map.set(k, v); },
    remove: async (k) => map.delete(k),
  };
  const storage = await createChromeStorageCache({
    area,
    onChanged: { addListener: (fn) => listeners.push(fn) },
    onExternalChange: (next) => seen.push(next),
  });
  assert.equal(storage.read(), "sealed-v1");
  // The slot moves with its change event missed — the case
  // refresh() exists for.
  map.set(POPUP_VAULT_KEY, "sealed-elsewhere");
  getGate = new Promise((r) => { getRelease = r; });
  const getsAtRefreshStart = getCalls;
  const refreshing = storage.refresh();
  for (let i = 0; i < 50 && !getStarted; i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(getStarted, true, "the refresh read is in flight");
  // Another key in the same area changes while the refresh
  // read is in flight.
  for (const fn of listeners) fn({ "other.key": { newValue: "sealed-third" } }, "local");
  getRelease();
  assert.equal(await refreshing, true, "refresh reports the change its first read found");
  assert.equal(getCalls - getsAtRefreshStart, 1, "the refresh adopts its first read — an other-key event does not invalidate it");
  assert.equal(seen.length, 0, "the surface is never told about another key's change");
  assert.equal(storage.read(), "sealed-elsewhere", "refresh adopts the slot's true value");
  assert.equal(map.get(POPUP_VAULT_KEY), "sealed-elsewhere", "cache and area agree after refresh");
});

test("a change event naming a different storage area arriving during a refresh read does not invalidate the read (CLAUDE-SHROUD-146)", async () => {
  // Second half of the refresh-window silent-branch pin, the
  // different-area form (slices 135/139): an event naming a
  // DIFFERENT storage area — even one carrying this adapter's
  // own key — is not this adapter's event at all, so during a
  // refresh read it is ignored entirely: never adopted, never
  // surfaced, and it does not invalidate the read (refresh
  // adopts its first read with exactly one get). Verified by
  // mutation this run: dropping the area check lets the event
  // reach applyExternal, which judges it mid-queue during the
  // read — refresh re-reads (a second get) and the surface is
  // told the sync area's value — failing this test.
  const map = new Map([[POPUP_VAULT_KEY, "sealed-v1"]]);
  const listeners = [];
  const seen = [];
  let getCalls = 0;
  let getGate = null;
  let getRelease = null;
  let getStarted = false;
  const area = {
    get: async (k) => {
      getCalls++;
      const snapshot = map.has(k) ? { [k]: map.get(k) } : {};
      if (getGate) { const g = getGate; getGate = null; getStarted = true; await g; }
      return snapshot;
    },
    set: async (obj) => { for (const [k, v] of Object.entries(obj)) map.set(k, v); },
    remove: async (k) => map.delete(k),
  };
  const storage = await createChromeStorageCache({
    area,
    onChanged: { addListener: (fn) => listeners.push(fn) },
    onExternalChange: (next) => seen.push(next),
  });
  assert.equal(storage.read(), "sealed-v1");
  map.set(POPUP_VAULT_KEY, "sealed-elsewhere");
  getGate = new Promise((r) => { getRelease = r; });
  const getsAtRefreshStart = getCalls;
  const refreshing = storage.refresh();
  for (let i = 0; i < 50 && !getStarted; i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(getStarted, true, "the refresh read is in flight");
  // The same key changes in the sync area while the refresh
  // read is in flight.
  for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: { newValue: "sealed-sync" } }, "sync");
  getRelease();
  assert.equal(await refreshing, true, "refresh reports the change its first read found");
  assert.equal(getCalls - getsAtRefreshStart, 1, "the refresh adopts its first read — a different-area event does not invalidate it");
  assert.equal(seen.length, 0, "the surface is never told about another area's change");
  assert.equal(storage.read(), "sealed-elsewhere", "refresh adopts this area's true value, never the sync area's");
  assert.equal(map.get(POPUP_VAULT_KEY), "sealed-elsewhere", "cache and area agree after refresh");
});

test("a foreign change entry arriving during a refresh read invalidates the read and is surfaced as itself (CLAUDE-SHROUD-147)", async () => {
  // Pin sweep, the listener's LOUD branches in the one window
  // no pin covered — the refresh read. Slice 146 pinned the
  // two SILENT branches (other-key, different-area) in this
  // window; the foreign branches are the opposite contrast to
  // slice 56's real-change rule: a foreign event is not
  // adopted and never read as a removal, but it DOES
  // invalidate a refresh read in flight (the branch marks the
  // event mid-queue, so refresh discards its snapshot and
  // re-reads), and the surface is told, with the value that
  // actually arrived. This test takes the foreign-ENTRY form
  // (slices 131/133, pinned idle; slice 134, pinned load +
  // mid-queue): the entry under this adapter's key is a bare
  // value, not a change record. Verified by mutation this
  // run: dropping the entry branch's mid-queue mark lets
  // refresh adopt its first read (one get, no re-read) —
  // failing this test.
  const map = new Map([[POPUP_VAULT_KEY, "sealed-v1"]]);
  const listeners = [];
  const seen = [];
  let getCalls = 0;
  let getGate = null;
  let getRelease = null;
  let getStarted = false;
  const area = {
    get: async (k) => {
      getCalls++;
      const snapshot = map.has(k) ? { [k]: map.get(k) } : {};
      if (getGate) { const g = getGate; getGate = null; getStarted = true; await g; }
      return snapshot;
    },
    set: async (obj) => { for (const [k, v] of Object.entries(obj)) map.set(k, v); },
    remove: async (k) => map.delete(k),
  };
  const storage = await createChromeStorageCache({
    area,
    onChanged: { addListener: (fn) => listeners.push(fn) },
    onExternalChange: (next) => seen.push(next),
  });
  assert.equal(storage.read(), "sealed-v1");
  // The slot moves with its change event missed — the case
  // refresh() exists for.
  map.set(POPUP_VAULT_KEY, "sealed-elsewhere");
  getGate = new Promise((r) => { getRelease = r; });
  const getsAtRefreshStart = getCalls;
  const refreshing = storage.refresh();
  for (let i = 0; i < 50 && !getStarted; i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(getStarted, true, "the refresh read is in flight");
  // A foreign entry — a bare value under this adapter's key —
  // arrives while the refresh read is in flight.
  for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: "sealed-third" }, "local");
  getRelease();
  assert.equal(await refreshing, true, "refresh reports the change its re-read found");
  assert.equal(getCalls - getsAtRefreshStart, 2, "the foreign entry invalidates the refresh read — refresh re-reads");
  assert.deepEqual(seen, ["sealed-third"], "the surface is told the entry that arrived, never the removal null");
  assert.equal(storage.read(), "sealed-elsewhere", "refresh adopts the slot's true value, never the foreign entry");
  assert.equal(map.get(POPUP_VAULT_KEY), "sealed-elsewhere", "cache and area agree after refresh");
});

test("a non-record changes event arriving during a refresh read invalidates the read and is surfaced as itself (CLAUDE-SHROUD-147)", async () => {
  // Second form of the refresh-window foreign pin: the
  // changes argument itself is not a record (slice 136,
  // pinned idle + load). During a refresh read it takes the
  // same foreign branch — never adopted, never a removal,
  // the read invalidated and re-taken, and the surface
  // notified with the argument that arrived. Verified by
  // mutation this run: dropping the non-record branch's
  // mid-queue mark lets refresh adopt its first read —
  // failing this test.
  const map = new Map([[POPUP_VAULT_KEY, "sealed-v1"]]);
  const listeners = [];
  const seen = [];
  let getCalls = 0;
  let getGate = null;
  let getRelease = null;
  let getStarted = false;
  const area = {
    get: async (k) => {
      getCalls++;
      const snapshot = map.has(k) ? { [k]: map.get(k) } : {};
      if (getGate) { const g = getGate; getGate = null; getStarted = true; await g; }
      return snapshot;
    },
    set: async (obj) => { for (const [k, v] of Object.entries(obj)) map.set(k, v); },
    remove: async (k) => map.delete(k),
  };
  const storage = await createChromeStorageCache({
    area,
    onChanged: { addListener: (fn) => listeners.push(fn) },
    onExternalChange: (next) => seen.push(next),
  });
  assert.equal(storage.read(), "sealed-v1");
  map.set(POPUP_VAULT_KEY, "sealed-elsewhere");
  getGate = new Promise((r) => { getRelease = r; });
  const getsAtRefreshStart = getCalls;
  const refreshing = storage.refresh();
  for (let i = 0; i < 50 && !getStarted; i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(getStarted, true, "the refresh read is in flight");
  // The changes argument is an array, not a change record.
  for (const fn of listeners) fn(["sealed-third"], "local");
  getRelease();
  assert.equal(await refreshing, true, "refresh reports the change its re-read found");
  assert.equal(getCalls - getsAtRefreshStart, 2, "the non-record event invalidates the refresh read — refresh re-reads");
  assert.deepEqual(seen, [["sealed-third"]], "the surface is told the argument that arrived, never the removal null");
  assert.equal(storage.read(), "sealed-elsewhere", "refresh adopts the slot's true value, never the malformed argument");
  assert.equal(map.get(POPUP_VAULT_KEY), "sealed-elsewhere", "cache and area agree after refresh");
});

test("a malformed-area event arriving during a refresh read invalidates the read and is surfaced with its value (CLAUDE-SHROUD-147)", async () => {
  // Third form of the refresh-window foreign pin: the event's
  // area argument is not an area name at all (slice 137,
  // pinned idle + load) — here a number, so the event cannot
  // be confirmed as this adapter's. During a refresh read it
  // takes the foreign branch: never adopted, never a
  // removal, the read invalidated and re-taken, and the
  // surface notified with the value the event carried.
  // Verified by mutation this run: dropping the
  // malformed-area branch's mid-queue mark lets refresh
  // adopt its first read — failing this test.
  const map = new Map([[POPUP_VAULT_KEY, "sealed-v1"]]);
  const listeners = [];
  const seen = [];
  let getCalls = 0;
  let getGate = null;
  let getRelease = null;
  let getStarted = false;
  const area = {
    get: async (k) => {
      getCalls++;
      const snapshot = map.has(k) ? { [k]: map.get(k) } : {};
      if (getGate) { const g = getGate; getGate = null; getStarted = true; await g; }
      return snapshot;
    },
    set: async (obj) => { for (const [k, v] of Object.entries(obj)) map.set(k, v); },
    remove: async (k) => map.delete(k),
  };
  const storage = await createChromeStorageCache({
    area,
    onChanged: { addListener: (fn) => listeners.push(fn) },
    onExternalChange: (next) => seen.push(next),
  });
  assert.equal(storage.read(), "sealed-v1");
  map.set(POPUP_VAULT_KEY, "sealed-elsewhere");
  getGate = new Promise((r) => { getRelease = r; });
  const getsAtRefreshStart = getCalls;
  const refreshing = storage.refresh();
  for (let i = 0; i < 50 && !getStarted; i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(getStarted, true, "the refresh read is in flight");
  // A well-formed entry, but the area argument is a number,
  // not an area name.
  for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: { newValue: "sealed-third" } }, 42);
  getRelease();
  assert.equal(await refreshing, true, "refresh reports the change its re-read found");
  assert.equal(getCalls - getsAtRefreshStart, 2, "the malformed-area event invalidates the refresh read — refresh re-reads");
  assert.deepEqual(seen, ["sealed-third"], "the surface is told the value the event carried, never the removal null");
  assert.equal(storage.read(), "sealed-elsewhere", "refresh adopts the slot's true value, never the unnameable area's value");
  assert.equal(map.get(POPUP_VAULT_KEY), "sealed-elsewhere", "cache and area agree after refresh");
});

test("a foreign-value event arriving during a refresh read invalidates the read and is surfaced as itself (CLAUDE-SHROUD-147)", async () => {
  // Fourth form of the refresh-window foreign pin: a
  // well-formed entry carrying a value that is not the
  // sealed blob text (slices 122/129, pinned idle; slice
  // 140, pinned mid-queue; slice 142, pinned load). During a
  // refresh read applyExternal's foreign branch marks the
  // event mid-queue without adopting it, so refresh discards
  // its snapshot and re-reads, and the surface is notified
  // with the value that arrived. Verified by mutation this
  // run: dropping the foreign branch's mid-queue mark lets
  // refresh adopt its first read — failing this test.
  const map = new Map([[POPUP_VAULT_KEY, "sealed-v1"]]);
  const listeners = [];
  const seen = [];
  let getCalls = 0;
  let getGate = null;
  let getRelease = null;
  let getStarted = false;
  const area = {
    get: async (k) => {
      getCalls++;
      const snapshot = map.has(k) ? { [k]: map.get(k) } : {};
      if (getGate) { const g = getGate; getGate = null; getStarted = true; await g; }
      return snapshot;
    },
    set: async (obj) => { for (const [k, v] of Object.entries(obj)) map.set(k, v); },
    remove: async (k) => map.delete(k),
  };
  const storage = await createChromeStorageCache({
    area,
    onChanged: { addListener: (fn) => listeners.push(fn) },
    onExternalChange: (next) => seen.push(next),
  });
  assert.equal(storage.read(), "sealed-v1");
  map.set(POPUP_VAULT_KEY, "sealed-elsewhere");
  getGate = new Promise((r) => { getRelease = r; });
  const getsAtRefreshStart = getCalls;
  const refreshing = storage.refresh();
  for (let i = 0; i < 50 && !getStarted; i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(getStarted, true, "the refresh read is in flight");
  // A well-formed entry carrying a non-string value — a
  // foreign value, not the sealed blob text.
  for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: { newValue: 42 } }, "local");
  getRelease();
  assert.equal(await refreshing, true, "refresh reports the change its re-read found");
  assert.equal(getCalls - getsAtRefreshStart, 2, "the foreign value invalidates the refresh read — refresh re-reads");
  assert.deepEqual(seen, [42], "the surface is told the value that arrived, never the removal null");
  assert.equal(storage.read(), "sealed-elsewhere", "refresh adopts the slot's true value, never the foreign value");
  assert.equal(map.get(POPUP_VAULT_KEY), "sealed-elsewhere", "cache and area agree after refresh");
});

test("an own echo arriving during a refresh read is consumed and does not invalidate the read (CLAUDE-SHROUD-148)", async () => {
  // Pin sweep, the listener's ECHO branch in the one window
  // no pin covered — the refresh read. Slices 146/147 closed
  // the refresh window for the silent branches (other-key,
  // different-area) and the loud foreign branches (entry,
  // changes, area, value), and slice 56 pinned the real-change
  // and equal-value forms there — but an event carrying one
  // of this instance's own written values, its echo still
  // undelivered when refresh starts, rested on the code
  // reading alone in this window. The echo branch judges
  // BEFORE the mid-queue branches: the entry is consumed,
  // the surface is never told, and the read is NOT
  // invalidated — refresh adopts its first read with exactly
  // one get. The consumption is pinned too: the entry is
  // gone, so a later genuine external event carrying the
  // same value is judged as the external change it is.
  // Verified by mutation this run: dropping the echo
  // consumption lets the event fall to the equal-value
  // branch, which marks the read mid-queue under the
  // reconciling guard — refresh re-reads (a second get) —
  // failing this test (0 pass / 1 fail on the targeted test).
  const map = new Map([[POPUP_VAULT_KEY, "sealed-v1"]]);
  const listeners = [];
  const seen = [];
  let getCalls = 0;
  let getGate = null;
  let getRelease = null;
  let getStarted = false;
  const area = {
    get: async (k) => {
      getCalls++;
      const snapshot = map.has(k) ? { [k]: map.get(k) } : {};
      if (getGate) { const g = getGate; getGate = null; getStarted = true; await g; }
      return snapshot;
    },
    set: async (obj) => { for (const [k, v] of Object.entries(obj)) map.set(k, v); },
    remove: async (k) => map.delete(k),
  };
  const storage = await createChromeStorageCache({
    area,
    onChanged: { addListener: (fn) => listeners.push(fn) },
    onExternalChange: (next) => seen.push(next),
  });
  assert.equal(storage.read(), "sealed-v1");
  // This instance writes and lands a new blob; Chrome's echo
  // of that write has not been delivered yet, so its entry
  // is still pending when refresh starts.
  storage.write("sealed-v2");
  await storage.flush();
  assert.equal(storage.read(), "sealed-v2");
  // Another instance then moves the slot, its change event
  // missed — the case refresh() exists for.
  map.set(POPUP_VAULT_KEY, "sealed-elsewhere");
  getGate = new Promise((r) => { getRelease = r; });
  const getsAtRefreshStart = getCalls;
  const refreshing = storage.refresh();
  for (let i = 0; i < 50 && !getStarted; i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(getStarted, true, "the refresh read is in flight");
  // This instance's own echo is delivered while the refresh
  // read is in flight.
  for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: { newValue: "sealed-v2" } }, "local");
  getRelease();
  assert.equal(await refreshing, true, "refresh reports the change its first read found");
  assert.equal(getCalls - getsAtRefreshStart, 1, "the refresh adopts its first read — an own echo does not invalidate it");
  assert.equal(seen.length, 0, "the surface is never told about this instance's own echo");
  assert.equal(storage.read(), "sealed-elsewhere", "refresh adopts the slot's true value");
  // The echo entry was consumed, not left pending: a later
  // genuine external event carrying the same value is
  // surfaced and adopted as an external change.
  for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: { newValue: "sealed-v2" } }, "local");
  assert.deepEqual(seen, ["sealed-v2"], "a later genuine event carrying the echoed value is surfaced, not swallowed as an echo");
  assert.equal(storage.read(), "sealed-v2", "the genuine external change is adopted");
});

test("an external removal arriving during a refresh read invalidates the read and is surfaced as a removal (CLAUDE-SHROUD-148)", async () => {
  // Second half of the refresh-window completion, the real
  // change in its NULL form: slice 56 pinned an external
  // VALUE change arriving during a refresh read (invalidates
  // the read, surface told the value) and the equal-value
  // form, and slice 58 pinned a removal in the load window —
  // but an external REMOVAL during a refresh read (a
  // well-formed entry with newValue absent, judged as null
  // against a non-null cache) rested on the code reading
  // alone. It takes applyExternal's bottom branch under the
  // reconciling guard exactly like the value form: treated
  // as mid-queue, never adopted over the read, the surface
  // told once with the null that means "removed" — and
  // refresh discards its snapshot, re-reads (exactly 2
  // gets), adopts the slot's true state (no vault) and
  // reports the change. Verified by mutation this run:
  // dropping the reconciling half of the bottom branch's
  // mid-queue condition lets refresh adopt its first read —
  // failing this test (0 pass / 1 fail targeted; 81 pass /
  // 3 fail on the whole file, the other two being slice
  // 56's refresh pins that share the same branch).
  const map = new Map([[POPUP_VAULT_KEY, "sealed-v1"]]);
  const listeners = [];
  const seen = [];
  let getCalls = 0;
  let getGate = null;
  let getRelease = null;
  let getStarted = false;
  const area = {
    get: async (k) => {
      getCalls++;
      const snapshot = map.has(k) ? { [k]: map.get(k) } : {};
      if (getGate) { const g = getGate; getGate = null; getStarted = true; await g; }
      return snapshot;
    },
    set: async (obj) => { for (const [k, v] of Object.entries(obj)) map.set(k, v); },
    remove: async (k) => map.delete(k),
  };
  const storage = await createChromeStorageCache({
    area,
    onChanged: { addListener: (fn) => listeners.push(fn) },
    onExternalChange: (next) => seen.push(next),
  });
  assert.equal(storage.read(), "sealed-v1");
  // Another instance removes the vault; the removal lands in
  // the area before refresh reads, so the read's snapshot is
  // already the empty slot — what is pinned is what the
  // removal EVENT does to the read in flight.
  map.delete(POPUP_VAULT_KEY);
  getGate = new Promise((r) => { getRelease = r; });
  const getsAtRefreshStart = getCalls;
  const refreshing = storage.refresh();
  for (let i = 0; i < 50 && !getStarted; i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(getStarted, true, "the refresh read is in flight");
  // The removal event is delivered while the refresh read
  // is in flight.
  for (const fn of listeners) fn({ [POPUP_VAULT_KEY]: {} }, "local");
  getRelease();
  assert.equal(await refreshing, true, "refresh reports the change its re-read found");
  assert.equal(getCalls - getsAtRefreshStart, 2, "the removal invalidates the refresh read — refresh re-reads");
  assert.deepEqual(seen, [null], "the surface is told once, with the removal null");
  assert.equal(storage.read(), null, "refresh adopts the slot's true state — no vault");
  assert.equal(map.has(POPUP_VAULT_KEY), false, "cache and area agree after refresh — the slot is empty");
});

// CLAUDE-SHROUD-149: the drain reconcile is the adapter's last
// unpinned read window. Slices 146–148 closed the REFRESH window
// for every listener branch (silent, foreign, echo, real change);
// the drain reconcile (slice 52/53) reads under the same
// `reconciling` guard, but in that window only slice 53's real
// value change and slice 60's three drain branches were pinned —
// the silent branches and the four loud foreign branches rested
// on the code reading alone there. This hub gates both set() and
// get() (get snapshots at call time, like a read that began
// before a later commit) and counts gets, so each branch's
// effect on the reconcile read in flight is provable. Events are
// delivered by hand, so no write echo arrives on its own.
function fakeReconcilePinHub() {
  const map = new Map([[POPUP_VAULT_KEY, "sealed-v1"]]);
  const listeners = [];
  let getCalls = 0;
  let setGate = null, setRelease = null, getGate = null, getRelease = null, getStarted = false;
  return {
    map,
    deliver: (changes, areaName) => { for (const fn of listeners) fn(changes, areaName); },
    onChanged: { addListener: (fn) => listeners.push(fn) },
    blockNextSet: () => { setGate = new Promise((r) => { setRelease = r; }); },
    releaseSet: () => { if (setRelease) setRelease(); },
    blockNextGet: () => { getGate = new Promise((r) => { getRelease = r; }); },
    releaseGet: () => { if (getRelease) getRelease(); },
    getStarted: () => getStarted,
    getCalls: () => getCalls,
    area: {
      get: async (k) => {
        getCalls++;
        const snapshot = map.has(k) ? { [k]: map.get(k) } : {};
        if (getGate) { const g = getGate; getGate = null; getStarted = true; await g; }
        return snapshot;
      },
      set: async (obj) => {
        if (setGate) { const g = setGate; setGate = null; await g; }
        for (const [k, v] of Object.entries(obj)) map.set(k, v);
      },
      remove: async (k) => map.delete(k),
    },
  };
}

// Drive the adapter into its drain reconcile with the reconcile
// read gated in flight: this instance's write is gated, another
// instance's change lands mid-queue (the surface is told, the
// value is not adopted), and releasing the write lets it land and
// starts the reconcile, whose get snapshots the landed value.
async function startReconcile(hub, seen) {
  const storage = await createChromeStorageCache({
    area: hub.area,
    onChanged: hub.onChanged,
    onExternalChange: (next) => seen.push(next),
  });
  assert.equal(storage.read(), "sealed-v1");
  hub.blockNextSet();
  storage.write("sealed-mine");
  hub.map.set(POPUP_VAULT_KEY, "sealed-elsewhere");
  hub.deliver({ [POPUP_VAULT_KEY]: { newValue: "sealed-elsewhere" } }, "local");
  assert.deepEqual(seen, ["sealed-elsewhere"], "the mid-queue change is surfaced, not adopted");
  assert.equal(storage.read(), "sealed-mine", "the cache serves the queued write mid-queue");
  hub.blockNextGet();
  hub.releaseSet();
  for (let i = 0; i < 50 && !hub.getStarted(); i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(hub.getStarted(), true, "the drain reconcile read is in flight");
  return storage;
}

test("a change event naming only another key arriving during a drain reconcile does not invalidate the read (CLAUDE-SHROUD-149)", async () => {
  // Pin sweep, the listener's two SILENT branches in the one
  // window no pin covered — the drain reconcile read. Slices
  // 143/146 pinned the other-key return in the idle, mid-queue,
  // load and refresh windows, and slice 53 pinned that a REAL
  // change arriving during a reconcile read DOES invalidate it
  // (the read is re-taken). The silent branches are the contrast
  // case: an event that is not this adapter's event at all must
  // not invalidate the reconcile either — the reconcile adopts
  // its first read with exactly one get and the surface is never
  // told. This test takes the other-key form. Verified by
  // mutation this run: dropping the key check sends the missing
  // entry down the foreign-entry branch, which marks the read
  // mid-queue — the reconcile re-reads (a second get) and the
  // surface is told — failing this test.
  const hub = fakeReconcilePinHub();
  const seen = [];
  const storage = await startReconcile(hub, seen);
  const getsAtReconcileStart = hub.getCalls();
  // Another key in the same area changes while the reconcile
  // read is in flight.
  hub.deliver({ "other.key": { newValue: "sealed-third" } }, "local");
  hub.releaseGet();
  await storage.flush();
  assert.equal(hub.getCalls() - getsAtReconcileStart, 0, "the reconcile adopts its first read — an other-key event does not invalidate it");
  assert.deepEqual(seen, ["sealed-elsewhere"], "the surface is never told about another key's change");
  assert.equal(storage.read(), "sealed-mine", "the reconcile adopts the landed value");
  assert.equal(hub.map.get(POPUP_VAULT_KEY), "sealed-mine", "cache and area agree after the drain");
});

test("a change event naming a different storage area arriving during a drain reconcile does not invalidate the read (CLAUDE-SHROUD-149)", async () => {
  // Second half of the reconcile-window silent-branch pin, the
  // different-area form (slices 135/139/146): an event naming a
  // DIFFERENT storage area — even one carrying this adapter's
  // own key — is not this adapter's event at all, so during a
  // reconcile read it is ignored entirely: never adopted, never
  // surfaced, and it does not invalidate the read (the reconcile
  // adopts its first read with exactly one get). Verified by
  // mutation this run: dropping the area check lets the event
  // reach applyExternal, which judges it mid-queue under the
  // reconciling guard — the reconcile re-reads (a second get)
  // and the surface is told the sync area's value — failing
  // this test.
  const hub = fakeReconcilePinHub();
  const seen = [];
  const storage = await startReconcile(hub, seen);
  const getsAtReconcileStart = hub.getCalls();
  // The same key changes in the sync area while the reconcile
  // read is in flight.
  hub.deliver({ [POPUP_VAULT_KEY]: { newValue: "sealed-sync" } }, "sync");
  hub.releaseGet();
  await storage.flush();
  assert.equal(hub.getCalls() - getsAtReconcileStart, 0, "the reconcile adopts its first read — a different-area event does not invalidate it");
  assert.deepEqual(seen, ["sealed-elsewhere"], "the surface is never told about another area's change");
  assert.equal(storage.read(), "sealed-mine", "the reconcile adopts this area's landed value, never the sync area's");
  assert.equal(hub.map.get(POPUP_VAULT_KEY), "sealed-mine", "cache and area agree after the drain");
});

test("a foreign change entry arriving during a drain reconcile invalidates the read and is surfaced as itself (CLAUDE-SHROUD-149)", async () => {
  // Pin sweep, the listener's LOUD foreign branches in the
  // reconcile window. Slice 149's first two tests pinned the
  // silent branches there; the foreign branches are the
  // opposite contrast to slice 53's real-change rule: a foreign
  // event is not adopted and never read as a removal, but it
  // DOES invalidate a reconcile read in flight (the branch
  // marks the event mid-queue, so the reconcile discards its
  // snapshot and re-reads), and the surface is told, with the
  // value that actually arrived. This test takes the
  // foreign-ENTRY form (slices 131/133, pinned idle; slice 134,
  // pinned load + mid-queue; slice 147, pinned refresh): the
  // entry under this adapter's key is a bare value, not a
  // change record. Verified by mutation this run: dropping the
  // entry branch's mid-queue mark lets the reconcile adopt its
  // first read (one get, no re-read) — failing this test.
  const hub = fakeReconcilePinHub();
  const seen = [];
  const storage = await startReconcile(hub, seen);
  const getsAtReconcileStart = hub.getCalls();
  // A foreign entry — a bare value under this adapter's key —
  // arrives while the reconcile read is in flight.
  hub.deliver({ [POPUP_VAULT_KEY]: "sealed-third" }, "local");
  hub.releaseGet();
  await storage.flush();
  assert.equal(hub.getCalls() - getsAtReconcileStart, 1, "the foreign entry invalidates the reconcile read — the reconcile re-reads");
  assert.deepEqual(seen, ["sealed-elsewhere", "sealed-third"], "the surface is told the entry that arrived, never the removal null");
  assert.equal(storage.read(), "sealed-mine", "the reconcile adopts the slot's true value, never the foreign entry");
  assert.equal(hub.map.get(POPUP_VAULT_KEY), "sealed-mine", "cache and area agree after the drain");
});

test("a non-record changes event arriving during a drain reconcile invalidates the read and is surfaced as itself (CLAUDE-SHROUD-149)", async () => {
  // Second form of the reconcile-window foreign pin: the
  // changes argument itself is not a record (slice 136, pinned
  // idle + load; slice 138, pinned mid-queue; slice 147,
  // pinned refresh). During a reconcile read it takes the same
  // foreign branch — never adopted, never a removal, the read
  // invalidated and re-taken, and the surface notified with
  // the argument that arrived. Verified by mutation this run:
  // dropping the non-record branch's mid-queue mark lets the
  // reconcile adopt its first read — failing this test.
  const hub = fakeReconcilePinHub();
  const seen = [];
  const storage = await startReconcile(hub, seen);
  const getsAtReconcileStart = hub.getCalls();
  // The changes argument is an array, not a change record.
  hub.deliver(["sealed-third"], "local");
  hub.releaseGet();
  await storage.flush();
  assert.equal(hub.getCalls() - getsAtReconcileStart, 1, "the non-record event invalidates the reconcile read — the reconcile re-reads");
  assert.deepEqual(seen, ["sealed-elsewhere", ["sealed-third"]], "the surface is told the argument that arrived, never the removal null");
  assert.equal(storage.read(), "sealed-mine", "the reconcile adopts the slot's true value, never the malformed argument");
  assert.equal(hub.map.get(POPUP_VAULT_KEY), "sealed-mine", "cache and area agree after the drain");
});

test("a malformed-area event arriving during a drain reconcile invalidates the read and is surfaced with its value (CLAUDE-SHROUD-149)", async () => {
  // Third form of the reconcile-window foreign pin: the
  // event's area argument is not an area name at all (slice
  // 137, pinned idle + load; slice 138, pinned mid-queue;
  // slice 147, pinned refresh) — here a number, so the event
  // cannot be confirmed as this adapter's. During a reconcile
  // read it takes the foreign branch: never adopted, never a
  // removal, the read invalidated and re-taken, and the
  // surface notified with the value the event carried.
  // Verified by mutation this run: dropping the
  // malformed-area branch's mid-queue mark lets the reconcile
  // adopt its first read — failing this test.
  const hub = fakeReconcilePinHub();
  const seen = [];
  const storage = await startReconcile(hub, seen);
  const getsAtReconcileStart = hub.getCalls();
  // A well-formed entry, but the area argument is a number,
  // not an area name.
  hub.deliver({ [POPUP_VAULT_KEY]: { newValue: "sealed-third" } }, 42);
  hub.releaseGet();
  await storage.flush();
  assert.equal(hub.getCalls() - getsAtReconcileStart, 1, "the malformed-area event invalidates the reconcile read — the reconcile re-reads");
  assert.deepEqual(seen, ["sealed-elsewhere", "sealed-third"], "the surface is told the value the event carried, never the removal null");
  assert.equal(storage.read(), "sealed-mine", "the reconcile adopts the slot's true value, never the unnameable area's value");
  assert.equal(hub.map.get(POPUP_VAULT_KEY), "sealed-mine", "cache and area agree after the drain");
});

test("a foreign-value event arriving during a drain reconcile invalidates the read and is surfaced as itself (CLAUDE-SHROUD-149)", async () => {
  // Fourth form of the reconcile-window foreign pin: a
  // well-formed entry carrying a value that is not the sealed
  // blob text (slices 122/129, pinned idle; slice 140, pinned
  // mid-queue; slice 142, pinned load; slice 147, pinned
  // refresh). During a reconcile read applyExternal's foreign
  // branch marks the event mid-queue without adopting it, so
  // the reconcile discards its snapshot and re-reads, and the
  // surface is notified with the value that arrived. Verified
  // by mutation this run: dropping the foreign branch's
  // mid-queue mark lets the reconcile adopt its first read —
  // failing this test.
  const hub = fakeReconcilePinHub();
  const seen = [];
  const storage = await startReconcile(hub, seen);
  const getsAtReconcileStart = hub.getCalls();
  // A well-formed entry carrying a non-string value — a
  // foreign value, not the sealed blob text.
  hub.deliver({ [POPUP_VAULT_KEY]: { newValue: 42 } }, "local");
  hub.releaseGet();
  await storage.flush();
  assert.equal(hub.getCalls() - getsAtReconcileStart, 1, "the foreign value invalidates the reconcile read — the reconcile re-reads");
  assert.deepEqual(seen, ["sealed-elsewhere", 42], "the surface is told the value that arrived, never the removal null");
  assert.equal(storage.read(), "sealed-mine", "the reconcile adopts the slot's true value, never the foreign value");
  assert.equal(hub.map.get(POPUP_VAULT_KEY), "sealed-mine", "cache and area agree after the drain");
});

test("an own echo arriving during a drain reconcile is consumed and does not invalidate the read (CLAUDE-SHROUD-150)", async () => {
  // Pin sweep, the last three forms of the reconcile window.
  // Slice 149 pinned the silent branches and the loud foreign
  // branches there; the echo, equal-value and removal forms
  // remained. This test takes the ECHO form (slices 24/30,
  // pinned in the refresh window by slice 148): the landed
  // write's own change event, delivered by hand while the
  // reconcile read is in flight, is recognised against
  // pendingEchoes and consumed — it is not an external change,
  // it does not invalidate the read (the reconcile adopts its
  // first read, exactly one get in the window), and the surface
  // is never told. Verified by mutation this run: dropping the
  // pendingEchoes consumption lets the echo fall through to the
  // equal-value branch, which marks the read mid-queue — the
  // reconcile re-reads (a second get) — failing this test.
  const hub = fakeReconcilePinHub();
  const seen = [];
  const storage = await startReconcile(hub, seen);
  const getsAtReconcileStart = hub.getCalls();
  // This instance's own write echo arrives while the reconcile
  // read is in flight (events are delivered by hand in this
  // hub, so the echo has not arrived on its own).
  hub.deliver({ [POPUP_VAULT_KEY]: { newValue: "sealed-mine" } }, "local");
  hub.releaseGet();
  await storage.flush();
  assert.equal(hub.getCalls() - getsAtReconcileStart, 0, "the reconcile adopts its first read — an own echo does not invalidate it");
  assert.deepEqual(seen, ["sealed-elsewhere"], "the surface is never told about this instance's own echo");
  assert.equal(storage.read(), "sealed-mine", "the reconcile adopts the landed value");
  assert.equal(hub.map.get(POPUP_VAULT_KEY), "sealed-mine", "cache and area agree after the drain");
});

test("an external event carrying the cached value arriving during a drain reconcile invalidates the read without a surface notice (CLAUDE-SHROUD-150)", async () => {
  // The EQUAL-VALUE form (slice 56, pinned in the refresh
  // window by slices 146–148's sweep): an external event that
  // happens to carry the cached value is not adopted and the
  // surface is NOT told (the value did not change) — but the
  // area moved during the read, so the read's snapshot may
  // predate a value the cache has never served, and the branch
  // marks the read mid-queue under the reconciling guard: the
  // reconcile discards its snapshot, re-reads (exactly 2 gets
  // in the window) and adopts the slot's true value. The echo
  // is delivered first so the second delivery of the same
  // value is judged as an external event, not consumed as this
  // instance's echo. Verified by mutation this run: dropping
  // the branch's reconciling mark lets the reconcile adopt its
  // first read (one get) — failing this test.
  const hub = fakeReconcilePinHub();
  const seen = [];
  const storage = await startReconcile(hub, seen);
  const getsAtReconcileStart = hub.getCalls();
  // Consume the landed write's own echo, then deliver the same
  // value again as an external event while the reconcile read
  // is in flight.
  hub.deliver({ [POPUP_VAULT_KEY]: { newValue: "sealed-mine" } }, "local");
  hub.deliver({ [POPUP_VAULT_KEY]: { newValue: "sealed-mine" } }, "local");
  hub.releaseGet();
  await storage.flush();
  assert.equal(hub.getCalls() - getsAtReconcileStart, 1, "the equal-value event invalidates the reconcile read — the reconcile re-reads");
  assert.deepEqual(seen, ["sealed-elsewhere"], "the surface is never told about an event carrying the value it already serves");
  assert.equal(storage.read(), "sealed-mine", "the reconcile adopts the slot's true value");
  assert.equal(hub.map.get(POPUP_VAULT_KEY), "sealed-mine", "cache and area agree after the drain");
});

test("an external removal arriving during a drain reconcile invalidates the read and is surfaced as a removal (CLAUDE-SHROUD-150)", async () => {
  // The REMOVAL form (slice 122's absent-value rule, pinned in
  // the refresh window by slice 148): another instance removes
  // the slot while the reconcile read is in flight — the event
  // is a well-formed entry with newValue absent, judged as the
  // null that means "removed". It is not adopted mid-read, but
  // it DOES invalidate the read (the branch marks the event
  // mid-queue under the reconciling guard): the reconcile
  // discards its pre-removal snapshot, re-reads (exactly 2 gets
  // in the window), adopts the slot's true state — no vault —
  // and the surface is told once, with null. Verified by
  // mutation this run: passing the entry's absent newValue
  // through unjudged sends the event down the foreign branch —
  // the surface is told undefined instead of the removal null —
  // failing this test.
  const hub = fakeReconcilePinHub();
  const seen = [];
  const storage = await startReconcile(hub, seen);
  const getsAtReconcileStart = hub.getCalls();
  // Another instance removes the slot while the reconcile read
  // is in flight (the gated get snapshotted the landed value
  // before the removal).
  hub.map.delete(POPUP_VAULT_KEY);
  hub.deliver({ [POPUP_VAULT_KEY]: { oldValue: "sealed-mine" } }, "local");
  hub.releaseGet();
  await storage.flush();
  assert.equal(hub.getCalls() - getsAtReconcileStart, 1, "the removal invalidates the reconcile read — the reconcile re-reads");
  assert.deepEqual(seen, ["sealed-elsewhere", null], "the surface is told once, with the null that means removed");
  assert.equal(storage.read(), null, "the reconcile adopts the slot's true state — no vault");
  assert.equal(hub.map.has(POPUP_VAULT_KEY), false, "cache and area agree after the drain — the slot is empty");
});
