import assert from "node:assert/strict";
import { test } from "node:test";

import { createMemoryStorage, createVault, openVault } from "../src/vault.mjs";

// Low iteration count keeps the suite fast; the production default in
// vault.mjs is 210,000 and is asserted separately below.
const FAST = { iterations: 1_000 };
const PASS = "correct horse battery staple (invented sample)";
const SAMPLE = { kind: "sign-in", label: "Example site sign-in", secret: "invented-password-123", origin: "https://example.invalid" };

test("a new vault starts unlocked and empty, and seals a blob to storage", async () => {
  const storage = createMemoryStorage();
  const vault = await createVault({ passphrase: PASS, storage, ...FAST });
  assert.equal(vault.isUnlocked(), true);
  assert.deepEqual(vault.listEntries(), []);
  assert.equal(typeof storage.read(), "string");
});

test("the memory adapter refuses a non-string or blank write and keeps the stored vault (CLAUDE-SHROUD-123)", async () => {
  const storage = createMemoryStorage();
  const vault = await createVault({ passphrase: PASS, storage, ...FAST });
  const added = await vault.addEntry(SAMPLE);
  const sealed = storage.read();
  for (const bad of [undefined, null, 42, true, {}, [], "", "   "]) {
    assert.throws(() => storage.write(bad), /can only store the sealed blob text/);
    assert.equal(storage.read(), sealed, "a refused write must leave the stored vault untouched");
  }
  const reopened = await openVault({ passphrase: PASS, storage });
  assert.deepEqual(reopened.getEntry(added.id), added);
});

test("entries round-trip through the sealed blob across instances", async () => {
  const storage = createMemoryStorage();
  const vault = await createVault({ passphrase: PASS, storage, ...FAST });
  const added = await vault.addEntry(SAMPLE);
  vault.lock();

  const reopened = await openVault({ passphrase: PASS, storage });
  assert.deepEqual(reopened.getEntry(added.id), added);
  assert.equal(reopened.listEntries().length, 1);
});

test("a wrong passphrase unlocks nothing", async () => {
  const storage = createMemoryStorage();
  const vault = await createVault({ passphrase: PASS, storage, ...FAST });
  await vault.addEntry(SAMPLE);
  await assert.rejects(() => openVault({ passphrase: "not the passphrase", storage }), /wrong passphrase/);
});

test("creating over an existing vault is refused, never a silent overwrite", async () => {
  const storage = createMemoryStorage();
  await createVault({ passphrase: PASS, storage, ...FAST });
  await assert.rejects(() => createVault({ passphrase: PASS, storage, ...FAST }), /already holds a vault/);
});

// CLAUDE-SHROUD-61: two creates started together on one empty
// storage both fulfilled on the pre-fix module — each read
// "no vault" before the first create's awaited key derivation
// landed its write, so the second silently overwrote the first
// and the first passphrase stopped opening the storage. The
// slot-claim chain in vault.mjs serialises the check-and-seal.
test("two concurrent creates on one empty storage cannot both land — the second is refused, not an overwrite (CLAUDE-SHROUD-61)", async () => {
  const storage = createMemoryStorage();
  const settled = await Promise.allSettled([
    createVault({ passphrase: "invented first passphrase", storage, ...FAST }),
    createVault({ passphrase: "invented second passphrase", storage, ...FAST }),
  ]);
  const fulfilled = settled.filter((s) => s.status === "fulfilled");
  const rejected = settled.filter((s) => s.status === "rejected");
  assert.equal(fulfilled.length, 1, "exactly one concurrent create may land");
  assert.equal(rejected.length, 1, "the other concurrent create must be refused");
  assert.match(rejected[0].reason.message, /already holds a vault/);
  // The vault that landed is the one that opens — no silent swap.
  const winner = settled[0].status === "fulfilled" ? "invented first passphrase" : "invented second passphrase";
  const loser = settled[0].status === "fulfilled" ? "invented second passphrase" : "invented first passphrase";
  await openVault({ passphrase: winner, storage });
  await assert.rejects(() => openVault({ passphrase: loser, storage }), /wrong passphrase/);
  // The chain is not poisoned by the refusal: after a forget, a
  // fresh create on the same storage still lands.
  storage.clear();
  await createVault({ passphrase: "invented third passphrase", storage, ...FAST });
  await openVault({ passphrase: "invented third passphrase", storage });
});

test("concurrent creates on different storages both land (CLAUDE-SHROUD-61)", async () => {
  const a = createMemoryStorage();
  const b = createMemoryStorage();
  await Promise.all([
    createVault({ passphrase: "invented storage A passphrase", storage: a, ...FAST }),
    createVault({ passphrase: "invented storage B passphrase", storage: b, ...FAST }),
  ]);
  await openVault({ passphrase: "invented storage A passphrase", storage: a });
  await openVault({ passphrase: "invented storage B passphrase", storage: b });
});

// CLAUDE-SHROUD-62: an open reads the blob, then awaits the key
// derivation — a storage replaced in between (forgotten and
// re-created from another surface) left the pre-fix open holding
// the STALE vault, and its first write sealed the old entries
// over the replacement, destroying it. The open now re-reads
// after unlocking and refuses when the blob moved.
test("an open whose storage is replaced mid-open is refused, and the replacement vault survives (CLAUDE-SHROUD-62)", async () => {
  const storage = createMemoryStorage();
  const first = await createVault({ passphrase: "invented old passphrase", storage, ...FAST });
  await first.addEntry(SAMPLE);
  // Start the open; its read has happened, its derivation is in flight.
  const opening = openVault({ passphrase: "invented old passphrase", storage });
  const openingRefused = assert.rejects(opening, /changed while it was being opened/);
  // Another surface forgets the vault and creates a new one.
  storage.clear();
  const replacement = await createVault({ passphrase: "invented new passphrase", storage, ...FAST });
  await replacement.addEntry({ kind: "note", label: "Replacement entry", secret: "invented replacement secret" });
  await openingRefused;
  // The replacement vault is intact and opens under its own passphrase.
  const reopened = await openVault({ passphrase: "invented new passphrase", storage });
  assert.deepEqual(reopened.listEntries().map((e) => e.label), ["Replacement entry"]);
});

test("an open whose storage is forgotten mid-open is refused (CLAUDE-SHROUD-62)", async () => {
  const storage = createMemoryStorage();
  await createVault({ passphrase: "invented old passphrase", storage, ...FAST });
  const opening = openVault({ passphrase: "invented old passphrase", storage });
  const openingRefused = assert.rejects(opening, /changed while it was being opened/);
  storage.clear();
  await openingRefused;
  // Nothing was opened and the storage stays empty — a later
  // create on the same storage still lands.
  await createVault({ passphrase: "invented fresh passphrase", storage, ...FAST });
});

// CLAUDE-SHROUD-72: slice 62's post-unlock confirmation is a
// single awaited read, and its snapshot can predate a replacement
// that lands while the read is resolving — the open then handed
// out the stale vault over a storage that no longer holds its
// blob, resurrecting a forgotten vault's entries in memory.
// These tests snapshot-gate the confirmation read (the second
// read of the open), land the change during its resolution, and
// pin the slice-62 refusal: nothing is handed out, and whatever
// landed in storage is left exactly as it landed.
function openConfirmReadGatedStorage(inner) {
  let reads = 0;
  let gate = null;
  return {
    storage: {
      read: () => {
        reads++;
        if (gate && reads === 2) {
          const armed = gate;
          gate = null;
          const snapshot = inner.read();
          armed.entered();
          return armed.promise.then(() => snapshot);
        }
        return inner.read();
      },
      write: (next) => inner.write(next),
      clear: () => inner.clear(),
    },
    arm() {
      reads = 0;
      let release;
      let entered;
      const promise = new Promise((resolve) => { release = resolve; });
      const enteredPromise = new Promise((resolve) => { entered = resolve; });
      gate = { promise, entered };
      return { release, enteredPromise };
    },
  };
}

test("a replacement that lands during an open's confirmation read is not handed a stale vault (CLAUDE-SHROUD-72)", async () => {
  const inner = createMemoryStorage();
  const { storage, arm } = openConfirmReadGatedStorage(inner);
  const first = await createVault({ passphrase: "invented old passphrase", storage, ...FAST });
  await first.addEntry(SAMPLE);
  const { release, enteredPromise } = arm();
  const opening = openVault({ passphrase: "invented old passphrase", storage });
  const openingRefused = assert.rejects(opening, /changed while it was being opened/);
  await enteredPromise;
  // Another surface forgets the vault and creates a new one while
  // the confirmation read is resolving on its stale snapshot.
  inner.clear();
  const replacementStorage = createMemoryStorage();
  const replacement = await createVault({ passphrase: "invented new passphrase", storage: replacementStorage, ...FAST });
  await replacement.addEntry({ kind: "note", label: "Replacement entry", secret: "invented replacement secret" });
  inner.write(replacementStorage.read());
  release();
  await openingRefused;
  // The replacement vault is intact and opens under its own passphrase.
  const reopened = await openVault({ passphrase: "invented new passphrase", storage });
  assert.deepEqual(reopened.listEntries().map((e) => e.label), ["Replacement entry"]);
});

test("a forget that lands during an open's confirmation read is not resurrected (CLAUDE-SHROUD-72)", async () => {
  const inner = createMemoryStorage();
  const { storage, arm } = openConfirmReadGatedStorage(inner);
  const first = await createVault({ passphrase: "invented old passphrase", storage, ...FAST });
  await first.addEntry(SAMPLE);
  const { release, enteredPromise } = arm();
  const opening = openVault({ passphrase: "invented old passphrase", storage });
  const openingRefused = assert.rejects(opening, /changed while it was being opened/);
  await enteredPromise;
  inner.clear();
  release();
  await openingRefused;
  assert.equal(inner.read(), null, "the storage stays forgotten — nothing was handed out or written back");
  // A later create on the same storage still lands.
  await createVault({ passphrase: "invented fresh passphrase", storage, ...FAST });
});

// CLAUDE-SHROUD-63: slice 62 stopped a stale OPEN, but a vault
// opened BEFORE its storage was replaced still sealed its next
// write over the replacement (probe on main 2e94e3a: the stale
// vault's addEntry and changePassphrase both fulfilled, and the
// replacement vault's passphrase then opened nothing). persist()
// now re-reads the storage after sealing and refuses when it no
// longer holds the blob this vault last knew.
test("a stale vault's addEntry after an external replacement is refused, and the replacement survives (CLAUDE-SHROUD-63)", async () => {
  const storage = createMemoryStorage();
  const first = await createVault({ passphrase: "invented old passphrase", storage, ...FAST });
  await first.addEntry(SAMPLE);
  const stale = await openVault({ passphrase: "invented old passphrase", storage });
  // Another surface forgets the vault and creates a new one.
  storage.clear();
  const replacement = await createVault({ passphrase: "invented new passphrase", storage, ...FAST });
  await replacement.addEntry({ kind: "note", label: "Replacement entry", secret: "invented replacement secret" });
  await assert.rejects(stale.addEntry({ kind: "note", label: "Stale entry", secret: "invented stale secret" }), /changed since this vault was opened; nothing was written/);
  // The replacement vault is intact and opens under its own passphrase.
  const reopened = await openVault({ passphrase: "invented new passphrase", storage });
  assert.deepEqual(reopened.listEntries().map((e) => e.label), ["Replacement entry"]);
});

test("a stale vault's update, remove and passphrase change after an external replacement are all refused (CLAUDE-SHROUD-63)", async () => {
  const storage = createMemoryStorage();
  const first = await createVault({ passphrase: "invented old passphrase", storage, ...FAST });
  const added = await first.addEntry(SAMPLE);
  const stale = await openVault({ passphrase: "invented old passphrase", storage });
  storage.clear();
  const replacement = await createVault({ passphrase: "invented new passphrase", storage, ...FAST });
  await replacement.addEntry({ kind: "note", label: "Replacement entry", secret: "invented replacement secret" });
  const sealedBefore = storage.read();
  await assert.rejects(stale.updateEntry(added.id, { label: "Stale rename" }), /changed since this vault was opened/);
  await assert.rejects(stale.removeEntry(added.id), /changed since this vault was opened/);
  await assert.rejects(stale.changePassphrase("invented stale new passphrase"), /changed since this vault was opened/);
  assert.equal(storage.read(), sealedBefore, "no stale write landed — the stored blob is byte-identical");
  const reopened = await openVault({ passphrase: "invented new passphrase", storage });
  assert.deepEqual(reopened.listEntries().map((e) => e.label), ["Replacement entry"]);
});

test("a stale vault's write after an external forget alone is refused (CLAUDE-SHROUD-63)", async () => {
  const storage = createMemoryStorage();
  const first = await createVault({ passphrase: "invented old passphrase", storage, ...FAST });
  await first.addEntry(SAMPLE);
  const stale = await openVault({ passphrase: "invented old passphrase", storage });
  storage.clear();
  await assert.rejects(stale.addEntry({ kind: "note", label: "Stale entry", secret: "invented stale secret" }), /changed since this vault was opened; nothing was written/);
  assert.equal(storage.read(), null, "the forgotten storage stays empty — the stale write resurrected nothing");
});

test("a vault whose storage nobody else touched keeps writing normally (CLAUDE-SHROUD-63)", async () => {
  const storage = createMemoryStorage();
  const vault = await createVault({ passphrase: PASS, storage, ...FAST });
  const added = await vault.addEntry(SAMPLE);
  await vault.updateEntry(added.id, { label: "Renamed invented entry" });
  await vault.changePassphrase("invented second passphrase");
  const reopened = await openVault({ passphrase: "invented second passphrase", storage });
  assert.deepEqual(reopened.listEntries().map((e) => e.label), ["Renamed invented entry"]);
  await reopened.removeEntry(added.id);
  assert.deepEqual(reopened.listEntries(), []);
});

test("the sealed blob reveals no label, secret, origin, or entry count", async () => {
  const storage = createMemoryStorage();
  const vault = await createVault({ passphrase: PASS, storage, ...FAST });
  await vault.addEntry(SAMPLE);
  await vault.addEntry({ kind: "note", label: "Second invented entry", secret: "another invented secret" });
  const blob = storage.read();
  for (const leaked of [SAMPLE.label, SAMPLE.secret, SAMPLE.origin, "Second invented entry", "another invented secret"]) {
    assert.ok(!blob.includes(leaked), `sealed blob leaks: ${leaked}`);
  }
  const header = JSON.parse(blob);
  assert.deepEqual(Object.keys(header).sort(), ["iterations", "kdf", "payload", "salt", "verifier", "version"]);
});

test("a tampered blob is rejected, not decrypted into garbage", async () => {
  const storage = createMemoryStorage();
  const vault = await createVault({ passphrase: PASS, storage, ...FAST });
  await vault.addEntry(SAMPLE);
  const blob = JSON.parse(storage.read());
  blob.payload.data = Buffer.from("tampered ciphertext bytes").toString("base64");
  storage.write(JSON.stringify(blob));
  await assert.rejects(() => openVault({ passphrase: PASS, storage }), /wrong passphrase or corrupted/);
});

test("while locked, every entry operation throws and locking destroys nothing", async () => {
  const storage = createMemoryStorage();
  const vault = await createVault({ passphrase: PASS, storage, ...FAST });
  const added = await vault.addEntry(SAMPLE);
  vault.lock();
  assert.equal(vault.isUnlocked(), false);
  assert.throws(() => vault.listEntries(), /locked/);
  assert.throws(() => vault.getEntry(added.id), /locked/);
  await assert.rejects(() => vault.addEntry(SAMPLE), /locked/);
  const reopened = await openVault({ passphrase: PASS, storage });
  assert.equal(reopened.listEntries().length, 1);
});

test("listEntries exposes metadata only — never a secret", async () => {
  const storage = createMemoryStorage();
  const vault = await createVault({ passphrase: PASS, storage, ...FAST });
  await vault.addEntry(SAMPLE);
  const [listed] = vault.listEntries();
  assert.deepEqual(Object.keys(listed).sort(), ["id", "kind", "label", "origin"]);
  assert.equal(listed.label, SAMPLE.label);
});

test("update and remove persist through the sealed blob", async () => {
  const storage = createMemoryStorage();
  const vault = await createVault({ passphrase: PASS, storage, ...FAST });
  const added = await vault.addEntry(SAMPLE);
  await vault.updateEntry(added.id, { secret: "rotated invented secret" });
  const reopened = await openVault({ passphrase: PASS, storage });
  assert.equal(reopened.getEntry(added.id).secret, "rotated invented secret");
  await reopened.removeEntry(added.id);
  assert.deepEqual(reopened.listEntries(), []);
  await assert.rejects(() => reopened.removeEntry(added.id), /no such entry/);
});

test("changePassphrase re-seals: the old passphrase fails, the new one opens", async () => {
  const storage = createMemoryStorage();
  const vault = await createVault({ passphrase: PASS, storage, ...FAST });
  await vault.addEntry(SAMPLE);
  await vault.changePassphrase("a brand new invented passphrase");
  await assert.rejects(() => openVault({ passphrase: PASS, storage }), /wrong passphrase/);
  const reopened = await openVault({ passphrase: "a brand new invented passphrase", storage });
  assert.equal(reopened.listEntries().length, 1);
});

test("a changePassphrase whose write throws leaves the vault on the OLD passphrase (CLAUDE-SHROUD-35, GROK-71 F1)", async () => {
  // A storage adapter whose write can be armed to throw, simulating
  // a quota failure during the re-seal's persist.
  const inner = createMemoryStorage();
  let armed = false;
  const storage = {
    read: () => inner.read(),
    write: (next) => {
      if (armed) throw new Error("QuotaExceededError (simulated)");
      inner.write(next);
    },
    clear: () => inner.clear(),
  };
  const vault = await createVault({ passphrase: PASS, storage, ...FAST });
  await vault.addEntry(SAMPLE);
  armed = true;
  await assert.rejects(() => vault.changePassphrase("a brand new invented passphrase"), /QuotaExceededError/);
  armed = false;
  // The vault is still unlocked on the old key: an ordinary write
  // afterwards must NOT silently re-seal under the new passphrase.
  await vault.addEntry({ kind: "note", label: "After failed change", secret: "invented after secret" });
  const reopened = await openVault({ passphrase: PASS, storage });
  assert.equal(reopened.listEntries().length, 2, "the stored vault still opens with the OLD passphrase");
  await assert.rejects(
    () => openVault({ passphrase: "a brand new invented passphrase", storage }),
    /wrong passphrase/,
    "the attempted new passphrase must not open the stored vault",
  );
});

test("an updateEntry whose write throws leaves the in-memory and stored entries unchanged (CLAUDE-SHROUD-38, GROK-72 F1)", async () => {
  const inner = createMemoryStorage();
  let armed = false;
  const storage = {
    read: () => inner.read(),
    write: (next) => {
      if (armed) throw new Error("QuotaExceededError (simulated)");
      inner.write(next);
    },
    clear: () => inner.clear(),
  };
  const vault = await createVault({ passphrase: PASS, storage, ...FAST });
  const added = await vault.addEntry(SAMPLE);
  armed = true;
  await assert.rejects(() => vault.updateEntry(added.id, { label: "Edited while failing", secret: "edited invented secret" }), /QuotaExceededError/);
  armed = false;
  // In-memory state is exactly as before the failed update.
  assert.deepEqual(vault.getEntry(added.id), added);
  assert.deepEqual(vault.listEntries(), [{ id: added.id, kind: added.kind, label: added.label, origin: added.origin }]);
  // A later ordinary write must not seal the failed edit.
  await vault.addEntry({ kind: "note", label: "After failed update", secret: "invented after secret" });
  const reopened = await openVault({ passphrase: PASS, storage });
  assert.deepEqual(reopened.getEntry(added.id), added, "the stored vault still holds the entry as it was");
  assert.equal(reopened.listEntries().length, 2);
});

test("a removeEntry whose write throws leaves the in-memory and stored entries unchanged (CLAUDE-SHROUD-38, GROK-72 F1)", async () => {
  const inner = createMemoryStorage();
  let armed = false;
  const storage = {
    read: () => inner.read(),
    write: (next) => {
      if (armed) throw new Error("QuotaExceededError (simulated)");
      inner.write(next);
    },
    clear: () => inner.clear(),
  };
  const vault = await createVault({ passphrase: PASS, storage, ...FAST });
  const added = await vault.addEntry(SAMPLE);
  armed = true;
  await assert.rejects(() => vault.removeEntry(added.id), /QuotaExceededError/);
  armed = false;
  assert.deepEqual(vault.getEntry(added.id), added);
  assert.equal(vault.listEntries().length, 1);
  await vault.addEntry({ kind: "note", label: "After failed remove", secret: "invented after secret" });
  const reopened = await openVault({ passphrase: PASS, storage });
  assert.deepEqual(reopened.getEntry(added.id), added, "the stored vault still holds the entry the failed remove targeted");
  assert.equal(reopened.listEntries().length, 2);
});

test("an addEntry whose write throws leaves the in-memory and stored entries unchanged (CLAUDE-SHROUD-49)", async () => {
  const inner = createMemoryStorage();
  let armed = false;
  const storage = {
    read: () => inner.read(),
    write: (next) => {
      if (armed) throw new Error("QuotaExceededError (simulated)");
      inner.write(next);
    },
    clear: () => inner.clear(),
  };
  const vault = await createVault({ passphrase: PASS, storage, ...FAST });
  armed = true;
  await assert.rejects(
    () => vault.addEntry({ kind: "note", label: "Failed add", secret: "invented failed secret" }),
    /QuotaExceededError/,
  );
  armed = false;
  // In-memory state is exactly as before the failed add: empty.
  assert.deepEqual(vault.listEntries(), []);
  // A later ordinary write must not seal the failed entry.
  await vault.addEntry({ kind: "note", label: "After failed add", secret: "invented after secret" });
  const reopened = await openVault({ passphrase: PASS, storage });
  assert.deepEqual(
    reopened.listEntries().map((entry) => entry.label),
    ["After failed add"],
    "the stored vault holds only the entry whose write succeeded",
  );
});

test("a lock that lands while an update is being sealed stops the write (CLAUDE-SHROUD-50, GROK-76 F1)", async () => {
  const storage = createMemoryStorage();
  const vault = await createVault({ passphrase: PASS, storage, ...FAST });
  const added = await vault.addEntry(SAMPLE);
  const sealedBefore = storage.read();
  // Start the update, then lock in the same task: the lock lands
  // inside persist()'s sealing await, before the write.
  const inFlight = vault.updateEntry(added.id, { label: "Edited after lock", secret: "edited invented secret" });
  vault.lock();
  await assert.rejects(inFlight, /the vault was locked while the change was being sealed/);
  assert.equal(vault.isUnlocked(), false, "the vault stays locked");
  assert.equal(storage.read(), sealedBefore, "the stored blob is byte-identical — nothing was written after the lock");
  const reopened = await openVault({ passphrase: PASS, storage });
  assert.deepEqual(reopened.getEntry(added.id), added, "the stored vault still holds the entry as it was");
});

test("a lock that lands while an add or a remove is being sealed stops the write (CLAUDE-SHROUD-50, GROK-76 F1)", async () => {
  const storage = createMemoryStorage();
  const vault = await createVault({ passphrase: PASS, storage, ...FAST });
  const added = await vault.addEntry(SAMPLE);
  const sealedBefore = storage.read();
  const inFlightAdd = vault.addEntry({ kind: "note", label: "Added after lock", secret: "invented after-lock secret" });
  vault.lock();
  await assert.rejects(inFlightAdd, /the vault was locked while the change was being sealed/);
  assert.equal(storage.read(), sealedBefore, "the failed-after-lock add sealed nothing");
  const reopened = await openVault({ passphrase: PASS, storage });
  assert.deepEqual(reopened.listEntries().map((entry) => entry.label), [SAMPLE.label], "only the original entry is stored");
  const inFlightRemove = reopened.removeEntry(added.id);
  reopened.lock();
  await assert.rejects(inFlightRemove, /the vault was locked while the change was being sealed/);
  assert.equal(storage.read(), sealedBefore, "the failed-after-lock remove sealed nothing");
  const again = await openVault({ passphrase: PASS, storage });
  assert.deepEqual(again.getEntry(added.id), added, "the entry the locked remove targeted is still stored");
});

test("a lock that lands while a passphrase change is being sealed stops the re-seal (CLAUDE-SHROUD-50, GROK-76 F1)", async () => {
  const storage = createMemoryStorage();
  const vault = await createVault({ passphrase: PASS, storage, ...FAST });
  await vault.addEntry(SAMPLE);
  const sealedBefore = storage.read();
  const inFlight = vault.changePassphrase("a brand-new invented passphrase");
  vault.lock();
  await assert.rejects(inFlight, /the vault was locked while the change was being sealed/);
  assert.equal(vault.isUnlocked(), false, "the vault stays locked");
  assert.equal(storage.read(), sealedBefore, "the stored blob is byte-identical — no re-seal landed");
  await assert.rejects(
    () => openVault({ passphrase: "a brand-new invented passphrase", storage }),
    /wrong passphrase or corrupted vault/,
    "the new passphrase does not open the stored vault",
  );
  const reopened = await openVault({ passphrase: PASS, storage });
  assert.equal(reopened.listEntries().length, 1, "the old passphrase still opens the stored vault, entries intact");
});

// CLAUDE-SHROUD-65: the slice-50 epoch check ran before persist()'s
// slice-63 baseline re-read, and that read is an await of its own —
// a lock landing while it was in flight was never seen by the check,
// so the write landed after the lock. These tests gate the baseline
// read, lock during it, and pin the refusal for an entry mutation
// and for a passphrase change.
function gatedReadStorage(inner) {
  let gate = null;
  return {
    storage: {
      read: () => {
        if (gate) {
          const armed = gate;
          gate = null;
          armed.entered();
          return armed.promise.then(() => inner.read());
        }
        return inner.read();
      },
      write: (next) => inner.write(next),
      clear: () => inner.clear(),
    },
    arm() {
      let release;
      let entered;
      const promise = new Promise((resolve) => { release = resolve; });
      const enteredPromise = new Promise((resolve) => { entered = resolve; });
      gate = { promise, entered };
      return { release, enteredPromise };
    },
  };
}

test("a lock that lands during persist's baseline re-read stops an add (CLAUDE-SHROUD-65)", async () => {
  const inner = createMemoryStorage();
  const { storage, arm } = gatedReadStorage(inner);
  const vault = await createVault({ passphrase: PASS, storage, ...FAST });
  const sealedBefore = inner.read();
  const { release, enteredPromise } = arm();
  const inFlight = vault.addEntry({ kind: "note", label: "Added while locking", secret: "invented gated secret" });
  const rejection = assert.rejects(inFlight, /the vault was locked while the change was being sealed/);
  await enteredPromise;
  vault.lock();
  release();
  await rejection;
  assert.equal(vault.isUnlocked(), false, "the vault stays locked");
  assert.equal(inner.read(), sealedBefore, "the stored blob is byte-identical — nothing was written after the lock");
  const reopened = await openVault({ passphrase: PASS, storage });
  assert.deepEqual(reopened.listEntries(), [], "the stored vault holds no entry from the locked-away add");
});

test("a lock that lands during persist's baseline re-read stops a passphrase change (CLAUDE-SHROUD-65)", async () => {
  const inner = createMemoryStorage();
  const { storage, arm } = gatedReadStorage(inner);
  const vault = await createVault({ passphrase: PASS, storage, ...FAST });
  await vault.addEntry(SAMPLE);
  const sealedBefore = inner.read();
  const { release, enteredPromise } = arm();
  const inFlight = vault.changePassphrase("a brand-new invented passphrase");
  const rejection = assert.rejects(inFlight, /the vault was locked while the change was being sealed/);
  await enteredPromise;
  vault.lock();
  release();
  await rejection;
  assert.equal(vault.isUnlocked(), false, "the vault stays locked — the new key was not installed over the lock");
  assert.equal(inner.read(), sealedBefore, "the stored blob is byte-identical — no re-seal landed");
  const reopened = await openVault({ passphrase: PASS, storage });
  assert.equal(reopened.listEntries().length, 1, "the old passphrase still opens the stored vault, entries intact");
});

// CLAUDE-SHROUD-66: createVault's slot-claim check was the one
// un-awaited storage read left in the core, and persist() never
// awaited its write. With a promise-returning storage (the shape
// backup.mjs documents for this same adapter contract) creating
// into an empty storage was refused as "already holds a vault"
// (a Promise is not null), and createVault resolved while its
// seal was still in flight — a second claim starting in that
// window read an empty storage and both writes landed, the
// slice-61 overwrite race reopened for async storages.
function asyncStorage() {
  let value = null;
  return {
    read: async () => value,
    write: async (next) => { value = next; },
    clear: async () => { value = null; },
    stored: () => value,
  };
}

test("creating into an empty promise-returning storage lands and opens (CLAUDE-SHROUD-66)", async () => {
  const storage = asyncStorage();
  const vault = await createVault({ passphrase: PASS, storage, ...FAST });
  assert.equal(typeof storage.stored(), "string", "the sealed blob landed before createVault resolved");
  await vault.addEntry(SAMPLE);
  vault.lock();
  const reopened = await openVault({ passphrase: PASS, storage });
  assert.equal(reopened.listEntries().length, 1, "the async-stored vault round-trips");
  await assert.rejects(() => createVault({ passphrase: PASS, storage, ...FAST }), /already holds a vault/);
});

test("createVault does not resolve while its seal write is still in flight (CLAUDE-SHROUD-66)", async () => {
  let value = null;
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const storage = {
    read: () => value,
    write: async (next) => { await gate; value = next; },
    clear: () => { value = null; },
  };
  let resolved = false;
  const creating = createVault({ passphrase: PASS, storage, ...FAST }).then((vault) => { resolved = true; return vault; });
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal(resolved, false, "create is still waiting for its write to land");
  assert.equal(value, null, "nothing has landed yet");
  release();
  const vault = await creating;
  assert.equal(resolved, true);
  assert.equal(typeof value, "string", "the blob landed before create resolved");
  assert.equal(vault.isUnlocked(), true);
});

test("a rejecting async write fails the mutation instead of reporting a seal that never landed (CLAUDE-SHROUD-66)", async () => {
  let value = null;
  let failWrites = false;
  const storage = {
    read: async () => value,
    write: async (next) => { if (failWrites) throw new Error("async storage write failed (invented)"); value = next; },
    clear: async () => { value = null; },
  };
  const vault = await createVault({ passphrase: PASS, storage, ...FAST });
  const sealedBefore = value;
  failWrites = true;
  await assert.rejects(() => vault.addEntry(SAMPLE), /async storage write failed/);
  assert.equal(value, sealedBefore, "the stored blob is untouched by the failed write");
  assert.deepEqual(vault.listEntries(), [], "the failed entry was not committed in memory either");
  failWrites = false;
  await vault.addEntry(SAMPLE);
  assert.equal(vault.listEntries().length, 1, "the vault still works after the failed write");
});

// CLAUDE-SHROUD-67: the slice-65 epoch re-check guards every
// point up to the write, but slice 66 made the write itself an
// await — a lock landing while the write was in flight was never
// re-checked, so the mutation fulfilled and sealed into storage
// after lock() dropped the key, and a passphrase change installed
// its new key over the lock (isUnlocked() true, entry map gone).
// These tests gate the write, lock during it, and pin the
// rollback: the mutation refuses, the stored blob is restored
// byte-identical, and the vault stays locked.
function gatedWriteStorage(inner) {
  let gate = null;
  return {
    storage: {
      read: () => inner.read(),
      write: (next) => {
        if (gate) {
          const armed = gate;
          gate = null;
          armed.entered();
          return armed.promise.then(() => inner.write(next));
        }
        return inner.write(next);
      },
      clear: () => inner.clear(),
    },
    arm() {
      let release;
      let entered;
      const promise = new Promise((resolve) => { release = resolve; });
      const enteredPromise = new Promise((resolve) => { entered = resolve; });
      gate = { promise, entered };
      return { release, enteredPromise };
    },
  };
}

test("a lock that lands during persist's write stops an add and rolls the write back (CLAUDE-SHROUD-67)", async () => {
  const inner = createMemoryStorage();
  const { storage, arm } = gatedWriteStorage(inner);
  const vault = await createVault({ passphrase: PASS, storage, ...FAST });
  const sealedBefore = inner.read();
  const { release, enteredPromise } = arm();
  const inFlight = vault.addEntry({ kind: "note", label: "Added while locking", secret: "invented gated secret" });
  const rejection = assert.rejects(inFlight, /the vault was locked while the change was being sealed/);
  await enteredPromise;
  vault.lock();
  release();
  await rejection;
  assert.equal(vault.isUnlocked(), false, "the vault stays locked");
  assert.equal(inner.read(), sealedBefore, "the stored blob is byte-identical — the landed write was rolled back");
  const reopened = await openVault({ passphrase: PASS, storage });
  assert.deepEqual(reopened.listEntries(), [], "the stored vault holds no entry from the locked-away add");
});

test("a lock that lands during persist's write stops a passphrase change and rolls the write back (CLAUDE-SHROUD-67)", async () => {
  const inner = createMemoryStorage();
  const { storage, arm } = gatedWriteStorage(inner);
  const vault = await createVault({ passphrase: PASS, storage, ...FAST });
  await vault.addEntry(SAMPLE);
  const sealedBefore = inner.read();
  const { release, enteredPromise } = arm();
  const inFlight = vault.changePassphrase("a brand-new invented passphrase");
  const rejection = assert.rejects(inFlight, /the vault was locked while the change was being sealed/);
  await enteredPromise;
  vault.lock();
  release();
  await rejection;
  assert.equal(vault.isUnlocked(), false, "the vault stays locked — the new key was not installed over the lock");
  assert.equal(inner.read(), sealedBefore, "the stored blob is byte-identical — the re-seal was rolled back");
  await assert.rejects(
    () => openVault({ passphrase: "a brand-new invented passphrase", storage }),
    /wrong passphrase or corrupted vault/,
    "the new passphrase does not open the stored vault",
  );
  const reopened = await openVault({ passphrase: PASS, storage });
  assert.equal(reopened.listEntries().length, 1, "the old passphrase still opens the stored vault, entries intact");
});

test("a lock that lands during persist's write stops a remove and rolls the write back (CLAUDE-SHROUD-67)", async () => {
  const inner = createMemoryStorage();
  const { storage, arm } = gatedWriteStorage(inner);
  const vault = await createVault({ passphrase: PASS, storage, ...FAST });
  const added = await vault.addEntry(SAMPLE);
  const sealedBefore = inner.read();
  const { release, enteredPromise } = arm();
  const inFlight = vault.removeEntry(added.id);
  const rejection = assert.rejects(inFlight, /the vault was locked while the change was being sealed/);
  await enteredPromise;
  vault.lock();
  release();
  await rejection;
  assert.equal(vault.isUnlocked(), false, "the vault stays locked");
  assert.equal(inner.read(), sealedBefore, "the stored blob is byte-identical — the removal was rolled back");
  const reopened = await openVault({ passphrase: PASS, storage });
  assert.equal(reopened.listEntries().length, 1, "the entry the locked-away remove targeted is still stored");
});

// CLAUDE-SHROUD-68: every persist() check guarded a point up to
// and including the write, but nothing re-read the storage after
// the write resolved — a replacement landing while the write was
// in flight (after this persist's write landed, before its
// resolution reached persist) left storage holding another
// surface's vault while the mutation fulfilled and committed in
// memory, silently diverging the two. These tests land the write,
// replace the storage during its resolution, and pin the refusal:
// the mutation rejects with the slice-68 error, nothing commits
// in memory, the replacement is left exactly as it landed, and
// the stale vault's later mutations refuse at the slice-63 check.
function landingGatedWriteStorage(inner) {
  let gate = null;
  return {
    storage: {
      read: () => inner.read(),
      write: (next) => {
        const landed = inner.write(next);
        if (gate) {
          const armed = gate;
          gate = null;
          armed.entered();
          return Promise.resolve(landed).then(() => armed.promise);
        }
        return landed;
      },
      clear: () => inner.clear(),
    },
    arm() {
      let release;
      let entered;
      const promise = new Promise((resolve) => { release = resolve; });
      const enteredPromise = new Promise((resolve) => { entered = resolve; });
      gate = { promise, entered };
      return { release, enteredPromise };
    },
  };
}

async function replacementBlob() {
  const other = createMemoryStorage();
  const vault = await createVault({ passphrase: "a different invented passphrase", storage: other, ...FAST });
  await vault.addEntry({ kind: "note", label: "Replacement entry", secret: "invented replacement secret" });
  return other.read();
}

test("a replacement that lands during persist's write resolution stops an add (CLAUDE-SHROUD-68)", async () => {
  const inner = createMemoryStorage();
  const { storage, arm } = landingGatedWriteStorage(inner);
  const vault = await createVault({ passphrase: PASS, storage, ...FAST });
  await vault.addEntry(SAMPLE);
  const replacement = await replacementBlob();
  const { release, enteredPromise } = arm();
  const inFlight = vault.addEntry({ kind: "note", label: "Added while replaced", secret: "invented gated secret" });
  const rejection = assert.rejects(inFlight, /the stored vault changed while the change was being sealed/);
  await enteredPromise;
  inner.write(replacement);
  release();
  await rejection;
  assert.equal(inner.read(), replacement, "the replacement is left exactly as it landed");
  assert.deepEqual(vault.listEntries().map((entry) => entry.label), [SAMPLE.label], "the refused add was not committed in memory");
  const reopened = await openVault({ passphrase: "a different invented passphrase", storage });
  assert.equal(reopened.listEntries().length, 1, "the stored vault is the replacement, intact");
  await assert.rejects(
    () => vault.addEntry({ kind: "note", label: "Later add", secret: "invented later secret" }),
    /the stored vault changed since this vault was opened/,
    "the stale vault's later mutations refuse at the slice-63 baseline check",
  );
});

test("a replacement that lands during persist's write resolution stops a passphrase change (CLAUDE-SHROUD-68)", async () => {
  const inner = createMemoryStorage();
  const { storage, arm } = landingGatedWriteStorage(inner);
  const vault = await createVault({ passphrase: PASS, storage, ...FAST });
  await vault.addEntry(SAMPLE);
  const replacement = await replacementBlob();
  const { release, enteredPromise } = arm();
  const inFlight = vault.changePassphrase("a brand-new invented passphrase");
  const rejection = assert.rejects(inFlight, /the stored vault changed while the change was being sealed/);
  await enteredPromise;
  inner.write(replacement);
  release();
  await rejection;
  assert.equal(vault.isUnlocked(), true, "the vault stays unlocked — no lock landed, and the new key was not installed");
  assert.equal(inner.read(), replacement, "the replacement is left exactly as it landed");
  await assert.rejects(
    () => openVault({ passphrase: "a brand-new invented passphrase", storage }),
    /wrong passphrase or corrupted vault/,
    "the refused re-seal never became the stored vault",
  );
});

test("a replacement that lands during a create's seal stops the create (CLAUDE-SHROUD-68)", async () => {
  const inner = createMemoryStorage();
  const { storage, arm } = landingGatedWriteStorage(inner);
  const replacement = await replacementBlob();
  const { release, enteredPromise } = arm();
  const inFlight = createVault({ passphrase: PASS, storage, ...FAST });
  const rejection = assert.rejects(inFlight, /the stored vault changed while the change was being sealed/);
  await enteredPromise;
  inner.write(replacement);
  release();
  await rejection;
  assert.equal(inner.read(), replacement, "the replacement is left exactly as it landed");
  const reopened = await openVault({ passphrase: "a different invented passphrase", storage });
  assert.equal(reopened.listEntries().length, 1, "the stored vault is the replacement, intact");
});

// CLAUDE-SHROUD-69: the slice-67 rollback verifies storage
// holds the blob just written before writing the baseline back,
// but that verification read is itself an await — a replacement
// landing while it resolves leaves the read holding a stale
// snapshot, and the rollback then wrote the baseline over the
// replacement, destroying the stored vault it was meant to leave
// alone. These tests gate persist's write (lock during it, the
// slice-67 shape), then gate the rollback's first read and land
// the replacement during its resolution: the mutation still
// refuses with the slice-50 error, but the replacement is left
// exactly as it landed and still opens.
function rollbackReadGatedStorage(inner) {
  let writeGate = null;
  let readGate = null;
  const mkGate = () => {
    let release;
    let entered;
    const promise = new Promise((resolve) => { release = resolve; });
    const enteredPromise = new Promise((resolve) => { entered = resolve; });
    return { promise, release, entered, enteredPromise };
  };
  return {
    storage: {
      read: () => {
        const snapshot = inner.read();
        if (readGate) {
          const armed = readGate;
          readGate = null;
          armed.entered();
          return armed.promise.then(() => snapshot);
        }
        return snapshot;
      },
      write: (next) => {
        if (writeGate) {
          const armed = writeGate;
          writeGate = null;
          armed.entered();
          return armed.promise.then(() => inner.write(next));
        }
        return inner.write(next);
      },
      clear: () => inner.clear(),
    },
    armWrite() {
      writeGate = mkGate();
      return writeGate;
    },
    armRead() {
      readGate = mkGate();
      return readGate;
    },
  };
}

test("a replacement that lands during the rollback read is not clobbered by an add's rollback (CLAUDE-SHROUD-69)", async () => {
  const inner = createMemoryStorage();
  const { storage, armWrite, armRead } = rollbackReadGatedStorage(inner);
  const vault = await createVault({ passphrase: PASS, storage, ...FAST });
  const replacement = await replacementBlob();
  const write = armWrite();
  const inFlight = vault.addEntry({ kind: "note", label: "Added while locking", secret: "invented gated secret" });
  const rejection = assert.rejects(inFlight, /the vault was locked while the change was being sealed/);
  await write.enteredPromise;
  vault.lock();
  const read = armRead();
  write.release();
  await read.enteredPromise;
  inner.write(replacement);
  read.release();
  await rejection;
  assert.equal(vault.isUnlocked(), false, "the vault stays locked — the lock still wins");
  assert.equal(inner.read(), replacement, "the replacement is left exactly as it landed — the rollback did not write over it");
  const reopened = await openVault({ passphrase: "a different invented passphrase", storage });
  assert.equal(reopened.listEntries().length, 1, "the stored vault is the replacement, intact");
});

test("a replacement that lands during the rollback read is not clobbered by a passphrase change's rollback (CLAUDE-SHROUD-69)", async () => {
  const inner = createMemoryStorage();
  const { storage, armWrite, armRead } = rollbackReadGatedStorage(inner);
  const vault = await createVault({ passphrase: PASS, storage, ...FAST });
  await vault.addEntry(SAMPLE);
  const replacement = await replacementBlob();
  const write = armWrite();
  const inFlight = vault.changePassphrase("a brand-new invented passphrase");
  const rejection = assert.rejects(inFlight, /the vault was locked while the change was being sealed/);
  await write.enteredPromise;
  vault.lock();
  const read = armRead();
  write.release();
  await read.enteredPromise;
  inner.write(replacement);
  read.release();
  await rejection;
  assert.equal(vault.isUnlocked(), false, "the vault stays locked — the new key was not installed over the lock");
  assert.equal(inner.read(), replacement, "the replacement is left exactly as it landed — the rollback did not write over it");
  const reopened = await openVault({ passphrase: "a different invented passphrase", storage });
  assert.equal(reopened.listEntries().length, 1, "the stored vault is the replacement, intact");
});

// CLAUDE-SHROUD-70: the slice-68 post-write check is a single
// awaited read, and its snapshot can predate a replacement that
// lands while the read is resolving — persist then saw the blob
// it wrote, fulfilled, and committed the change in memory while
// storage held the replacement: the slice-68 divergence, one
// await later. These tests land persist's write (the slice-68
// shape), gate the post-write read, and land the replacement
// during its resolution: the mutation must refuse with the
// slice-68 error, commit nothing in memory, and leave the
// replacement exactly as it landed.
function postWriteReadGatedStorage(inner) {
  let writeGate = null;
  let readGate = null;
  const mkGate = () => {
    let release;
    let entered;
    const promise = new Promise((resolve) => { release = resolve; });
    const enteredPromise = new Promise((resolve) => { entered = resolve; });
    return { promise, release, entered, enteredPromise };
  };
  return {
    storage: {
      read: () => {
        const snapshot = inner.read();
        if (readGate) {
          const armed = readGate;
          readGate = null;
          armed.entered();
          return armed.promise.then(() => snapshot);
        }
        return snapshot;
      },
      write: (next) => {
        const landed = inner.write(next);
        if (writeGate) {
          const armed = writeGate;
          writeGate = null;
          armed.entered();
          return Promise.resolve(landed).then(() => armed.promise);
        }
        return landed;
      },
      clear: () => inner.clear(),
    },
    armWrite() {
      writeGate = mkGate();
      return writeGate;
    },
    armRead() {
      readGate = mkGate();
      return readGate;
    },
  };
}

test("a replacement that lands during persist's post-write read stops an add (CLAUDE-SHROUD-70)", async () => {
  const inner = createMemoryStorage();
  const { storage, armWrite, armRead } = postWriteReadGatedStorage(inner);
  const vault = await createVault({ passphrase: PASS, storage, ...FAST });
  await vault.addEntry(SAMPLE);
  const replacement = await replacementBlob();
  const write = armWrite();
  const inFlight = vault.addEntry({ kind: "note", label: "Added while replaced", secret: "invented gated secret" });
  const rejection = assert.rejects(inFlight, /the stored vault changed while the change was being sealed/);
  await write.enteredPromise;
  const read = armRead();
  write.release();
  await read.enteredPromise;
  inner.write(replacement);
  read.release();
  await rejection;
  assert.equal(inner.read(), replacement, "the replacement is left exactly as it landed");
  assert.deepEqual(vault.listEntries().map((entry) => entry.label), [SAMPLE.label], "the refused add was not committed in memory");
  await assert.rejects(
    () => vault.addEntry({ kind: "note", label: "Later add", secret: "invented later secret" }),
    /the stored vault changed since this vault was opened/,
    "the stale vault's later mutations refuse at the slice-63 baseline check",
  );
});

test("a replacement that lands during persist's post-write read stops a passphrase change (CLAUDE-SHROUD-70)", async () => {
  const inner = createMemoryStorage();
  const { storage, armWrite, armRead } = postWriteReadGatedStorage(inner);
  const vault = await createVault({ passphrase: PASS, storage, ...FAST });
  await vault.addEntry(SAMPLE);
  const replacement = await replacementBlob();
  const write = armWrite();
  const inFlight = vault.changePassphrase("a brand-new invented passphrase");
  const rejection = assert.rejects(inFlight, /the stored vault changed while the change was being sealed/);
  await write.enteredPromise;
  const read = armRead();
  write.release();
  await read.enteredPromise;
  inner.write(replacement);
  read.release();
  await rejection;
  assert.equal(inner.read(), replacement, "the replacement is left exactly as it landed");
  await assert.rejects(
    () => openVault({ passphrase: "a brand-new invented passphrase", storage }),
    /wrong passphrase or corrupted vault/,
    "the refused re-seal never became the stored vault",
  );
});

// CLAUDE-SHROUD-71: persist's post-write reads (slices 68/70)
// are awaits with no lock-epoch check after them, so a lock
// landing while the final confirmation read was resolving was
// never seen — the mutation fulfilled and its change stayed
// sealed in storage after lock() had dropped the key. These
// tests land persist's write, gate the SECOND post-write read
// (the slice-70 confirmation), and lock during its resolution:
// the mutation must refuse with the slice-50 error, the write
// must be rolled back to the baseline blob, and the vault must
// stay locked.
function finalReadGatedStorage(inner) {
  let writeLanded = false;
  let postWriteReads = 0;
  let readGate = null;
  const mkGate = () => {
    let release;
    let entered;
    const promise = new Promise((resolve) => { release = resolve; });
    const enteredPromise = new Promise((resolve) => { entered = resolve; });
    return { promise, release, entered, enteredPromise };
  };
  return {
    storage: {
      read: () => {
        const snapshot = inner.read();
        if (writeLanded) {
          postWriteReads++;
          if (postWriteReads === 2 && readGate) {
            const armed = readGate;
            readGate = null;
            armed.entered();
            return armed.promise.then(() => snapshot);
          }
        }
        return snapshot;
      },
      write: (next) => {
        const landed = inner.write(next);
        writeLanded = true;
        return landed;
      },
      clear: () => inner.clear(),
    },
    armFinalRead() {
      writeLanded = false;
      postWriteReads = 0;
      readGate = mkGate();
      return readGate;
    },
  };
}

test("a lock that lands during persist's final confirmation read stops an add and rolls the write back (CLAUDE-SHROUD-71)", async () => {
  const inner = createMemoryStorage();
  const { storage, armFinalRead } = finalReadGatedStorage(inner);
  const vault = await createVault({ passphrase: PASS, storage, ...FAST });
  await vault.addEntry(SAMPLE);
  const baseline = inner.read();
  const read = armFinalRead();
  const inFlight = vault.addEntry({ kind: "note", label: "Added while locking", secret: "invented gated secret" });
  const rejection = assert.rejects(inFlight, /the vault was locked while the change was being sealed/);
  await read.enteredPromise;
  vault.lock();
  read.release();
  await rejection;
  assert.equal(vault.isUnlocked(), false, "the vault stays locked");
  assert.equal(inner.read(), baseline, "the write was rolled back to the baseline blob");
  const reopened = await openVault({ passphrase: PASS, storage: inner });
  assert.deepEqual(reopened.listEntries().map((entry) => entry.label), [SAMPLE.label], "the locked-away entry was never sealed");
});

test("a lock that lands during persist's final confirmation read stops a passphrase change and rolls the write back (CLAUDE-SHROUD-71)", async () => {
  const inner = createMemoryStorage();
  const { storage, armFinalRead } = finalReadGatedStorage(inner);
  const vault = await createVault({ passphrase: PASS, storage, ...FAST });
  await vault.addEntry(SAMPLE);
  const baseline = inner.read();
  const read = armFinalRead();
  const inFlight = vault.changePassphrase("a brand-new invented passphrase");
  const rejection = assert.rejects(inFlight, /the vault was locked while the change was being sealed/);
  await read.enteredPromise;
  vault.lock();
  read.release();
  await rejection;
  assert.equal(vault.isUnlocked(), false, "the vault stays locked — the new key was not installed over the lock");
  assert.equal(inner.read(), baseline, "the write was rolled back to the baseline blob");
  const reopened = await openVault({ passphrase: PASS, storage: inner });
  assert.equal(reopened.listEntries().length, 1, "the stored vault still opens under the old passphrase");
  await assert.rejects(
    () => openVault({ passphrase: "a brand-new invented passphrase", storage: inner }),
    /wrong passphrase or corrupted vault/,
    "the refused re-seal never became the stored vault",
  );
});

test("invalid entries are rejected before they can be sealed", async () => {
  const storage = createMemoryStorage();
  const vault = await createVault({ passphrase: PASS, storage, ...FAST });
  await assert.rejects(() => vault.addEntry({ kind: "seed-phrase", label: "x", secret: "y" }), /kind must be one of/);
  await assert.rejects(() => vault.addEntry({ kind: "note", label: "", secret: "y" }), /non-empty label/);
  await assert.rejects(() => vault.addEntry({ kind: "note", label: "x", secret: "" }), /non-empty secret/);
  assert.deepEqual(vault.listEntries(), []);
});

test("the default KDF iteration count is the production value, not the test one", async () => {
  const storage = createMemoryStorage();
  await createVault({ passphrase: PASS, storage });
  assert.equal(JSON.parse(storage.read()).iterations, 210_000);
});

// CLAUDE-SHROUD-12 regressions (GROK-59 F1/F2/F3/F7).
test("the vault core runs with Node's Buffer absent, as in a browser (F1)", async () => {
  const saved = globalThis.Buffer;
  globalThis.Buffer = undefined;
  try {
    const storage = createMemoryStorage();
    const vault = await createVault({ passphrase: PASS, storage,  ...FAST });
    await vault.addEntry({ kind: "sign-in", label: "Example", secret: "invented-secret", origin: "https://example.invalid" });
    vault.lock();
    const reopened = await openVault({ passphrase: PASS, storage });
    assert.equal(reopened.listEntries().length, 1);
  } finally {
    globalThis.Buffer = saved;
  }
});

test("sealed payload length stays in one bucket across 0-2 small entries (F2)", async () => {
  const lengths = [];
  for (const count of [0, 1, 2]) {
    const storage = createMemoryStorage();
    const vault = await createVault({ passphrase: PASS, storage,  ...FAST });
    for (let i = 0; i < count; i += 1) {
      await vault.addEntry({ kind: "note", label: `n${i}`, secret: "x" });
    }
    lengths.push(JSON.parse(storage.read()).payload.data.length);
  }
  assert.equal(lengths[0], lengths[1]);
  assert.equal(lengths[1], lengths[2]);
});

test("sealed payload length stays in the bucket for non-ASCII entries (GROK-62 F1)", async () => {
  const lengths = [];
  for (const secret of ["x".repeat(1000), "é".repeat(500), "é".repeat(1300), "😀".repeat(900)]) {
    const storage = createMemoryStorage();
    const vault = await createVault({ passphrase: PASS, storage, ...FAST });
    await vault.addEntry({ kind: "note", label: "n", secret });
    lengths.push(JSON.parse(storage.read()).payload.data.length);
  }
  // "x"×1000 and "é"×500 are the same UTF-8 byte count; every case
  // here fits the first 4 KiB bucket, so all four lengths are equal.
  assert.equal(new Set(lengths).size, 1);
  assert.equal(lengths[0], 5484);
});

// CLAUDE-SHROUD-19 regressions (GROK-59 F4/F5).
test("a payload spliced from another vault under this header is rejected (F4)", async () => {
  const mine = createMemoryStorage();
  const vault = await createVault({ passphrase: PASS, storage: mine, ...FAST });
  await vault.addEntry(SAMPLE);
  const other = createMemoryStorage();
  const otherVault = await createVault({ passphrase: PASS, storage: other, ...FAST });
  await otherVault.addEntry({ kind: "note", label: "Other vault entry", secret: "other invented secret" });

  const spliced = JSON.parse(mine.read());
  spliced.payload = JSON.parse(other.read()).payload;
  const target = createMemoryStorage();
  target.write(JSON.stringify(spliced));
  await assert.rejects(() => openVault({ passphrase: PASS, storage: target }), /wrong passphrase or corrupted/);
});

test("a verifier spliced from another vault under this header is rejected (F4)", async () => {
  const mine = createMemoryStorage();
  await createVault({ passphrase: PASS, storage: mine, ...FAST });
  const other = createMemoryStorage();
  await createVault({ passphrase: PASS, storage: other, ...FAST });

  const spliced = JSON.parse(mine.read());
  spliced.verifier = JSON.parse(other.read()).verifier;
  const target = createMemoryStorage();
  target.write(JSON.stringify(spliced));
  await assert.rejects(() => openVault({ passphrase: PASS, storage: target }), /wrong passphrase or corrupted/);
});

test("malformed headers fail as unsupported format, never raw errors (F5)", async () => {
  const good = createMemoryStorage();
  await createVault({ passphrase: PASS, storage: good, ...FAST });
  const blob = JSON.parse(good.read());

  const cases = [
    "not json at all",
    "[]",
    JSON.stringify({ ...blob, iterations: 0 }),
    JSON.stringify({ ...blob, iterations: "1000" }),
    JSON.stringify({ ...blob, iterations: 99_000_000 }),
    JSON.stringify({ ...blob, salt: "not base64!!" }),
    JSON.stringify({ ...blob, salt: Buffer.from("short").toString("base64") }),
    JSON.stringify({ ...blob, verifier: { iv: "x", data: "y" } }),
    JSON.stringify({ ...blob, payload: null }),
    JSON.stringify({ ...blob, version: 1 }),
    // GROK-66 F1 (fixed in CLAUDE-SHROUD-26): a part too short to
    // hold a GCM tag, and a salt in non-canonical base64 (a space
    // atob would silently skip), are format errors too — they used
    // to pass validation and fail at open as a passphrase error.
    JSON.stringify({ ...blob, payload: { ...blob.payload, data: "AA==" } }),
    JSON.stringify({ ...blob, verifier: { ...blob.verifier, data: "AA==" } }),
    JSON.stringify({ ...blob, salt: `${blob.salt.slice(0, 4)} ${blob.salt.slice(4)}` }),
  ];
  for (const text of cases) {
    const target = createMemoryStorage();
    target.write(text);
    await assert.rejects(() => openVault({ passphrase: PASS, storage: target }), /unsupported vault format/, `case: ${text.slice(0, 40)}`);
  }
});

test("updateEntry refuses values addEntry would refuse (F3)", async () => {
  const storage = createMemoryStorage();
  const vault = await createVault({ passphrase: PASS, storage,  ...FAST });
  const entry = await vault.addEntry({ kind: "note", label: "n", secret: "s" });
  await assert.rejects(() => vault.updateEntry(entry.id, { label: "" }));
  await assert.rejects(() => vault.updateEntry(entry.id, { secret: "" }));
  await assert.rejects(() => vault.updateEntry(entry.id, { secret: 42 }));
  await assert.rejects(() => vault.updateEntry(entry.id, { origin: {} }));
  await assert.rejects(() => vault.addEntry({ kind: "note", label: "n", secret: "s", origin: 42 }));
});

// CLAUDE-SHROUD-55 (GROK-80 F5): concurrent mutations are refused,
// never last-writer-wins. Two adds started together: one lands, the
// other rejects with the still-sealing error, and memory + storage
// agree. A remove racing an update likewise refuses one side.
test("concurrent mutations are refused, not last-writer-wins (CLAUDE-SHROUD-55, GROK-80 F5)", async () => {
  const storage = createMemoryStorage();
  const vault = await createVault({ passphrase: "invented concurrent passphrase", storage, iterations: 1_000 });
  const first = vault.addEntry({ kind: "note", label: "First concurrent", secret: "first secret" });
  const second = vault.addEntry({ kind: "note", label: "Second concurrent", secret: "second secret" });
  const results = await Promise.allSettled([first, second]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  const refused = results.find((r) => r.status === "rejected");
  assert.match(refused.reason.message, /still being sealed/);
  assert.equal(vault.listEntries().length, 1);
  const reopened = await openVault({ passphrase: "invented concurrent passphrase", storage, iterations: 1_000 });
  assert.equal(reopened.listEntries().length, 1, "storage holds exactly the mutation that landed");
  const id = reopened.listEntries()[0].id;
  const upd = reopened.updateEntry(id, { label: "Renamed concurrently" });
  const rem = reopened.removeEntry(id);
  const pair = await Promise.allSettled([upd, rem]);
  assert.equal(pair.filter((r) => r.status === "fulfilled").length, 1);
  assert.match(pair.find((r) => r.status === "rejected").reason.message, /still being sealed/);
});

// CLAUDE-SHROUD-73: the slice-63 baseline check is a single
// awaited read, and its snapshot can predate a replacement that
// lands while the read is resolving — persist then checked a
// storage that no longer existed and its write sealed over the
// replacement: a Forget + restore that completed during the
// baseline read's resolution was silently destroyed. These tests
// snapshot-gate the baseline read (the first read of the
// mutation's persist), land the replacement during its
// resolution, and require the slice-63 refusal, no in-memory
// commit, and the replacement left exactly as it landed.
function baselineReadGatedStorage(inner) {
  let readGate = null;
  const mkGate = () => {
    let release;
    let entered;
    const promise = new Promise((resolve) => { release = resolve; });
    const enteredPromise = new Promise((resolve) => { entered = resolve; });
    return { promise, release, entered, enteredPromise };
  };
  return {
    storage: {
      read: () => {
        const snapshot = inner.read();
        if (readGate) {
          const armed = readGate;
          readGate = null;
          armed.entered();
          return armed.promise.then(() => snapshot);
        }
        return snapshot;
      },
      write: (next) => inner.write(next),
      clear: () => inner.clear(),
    },
    armRead() {
      readGate = mkGate();
      return readGate;
    },
  };
}

test("a replacement that lands during persist's baseline read stops an add (CLAUDE-SHROUD-73)", async () => {
  const inner = createMemoryStorage();
  const { storage, armRead } = baselineReadGatedStorage(inner);
  const vault = await createVault({ passphrase: PASS, storage, ...FAST });
  await vault.addEntry(SAMPLE);
  const replacement = await replacementBlob();
  const read = armRead();
  const inFlight = vault.addEntry({ kind: "note", label: "Added while replaced", secret: "invented gated secret" });
  const rejection = assert.rejects(inFlight, /the stored vault changed since this vault was opened/);
  await read.enteredPromise;
  inner.clear();
  inner.write(replacement);
  read.release();
  await rejection;
  assert.equal(inner.read(), replacement, "the replacement is left exactly as it landed");
  assert.deepEqual(vault.listEntries().map((entry) => entry.label), [SAMPLE.label], "the refused add was not committed in memory");
  const reopened = await openVault({ passphrase: "a different invented passphrase", storage });
  assert.equal(reopened.listEntries().length, 1, "the stored vault is the replacement, intact");
});

test("a replacement that lands during persist's baseline read stops a passphrase change (CLAUDE-SHROUD-73)", async () => {
  const inner = createMemoryStorage();
  const { storage, armRead } = baselineReadGatedStorage(inner);
  const vault = await createVault({ passphrase: PASS, storage, ...FAST });
  await vault.addEntry(SAMPLE);
  const replacement = await replacementBlob();
  const read = armRead();
  const inFlight = vault.changePassphrase("a brand-new invented passphrase");
  const rejection = assert.rejects(inFlight, /the stored vault changed since this vault was opened/);
  await read.enteredPromise;
  inner.clear();
  inner.write(replacement);
  read.release();
  await rejection;
  assert.equal(inner.read(), replacement, "the replacement is left exactly as it landed");
  await assert.rejects(
    () => openVault({ passphrase: "a brand-new invented passphrase", storage }),
    /wrong passphrase or corrupted vault/,
    "the refused re-seal never became the stored vault",
  );
});

// CLAUDE-SHROUD-82: pin sweep for the vault core's remaining
// unpinned branches (the slice-81 precedent: branches the code
// comments claim, exercised by no test). (1) The slot-claim
// chain's "a refused claim does not poison the chain" rule
// (vault.mjs, claimVaultSlot): a create refused because the
// storage already holds a vault must leave the chain usable —
// after the storage is cleared, a later create on the SAME
// storage object lands and opens. (2) The slice-67 rollback's
// outer guard: when a lock lands during persist's write AND a
// replacement lands after the write but before persist resumes,
// the rollback's verification read already sees the replacement
// (not the blob just written), so NO baseline is written back —
// the slice-69 tests cover a replacement landing DURING that
// read; this pins the already-replaced case the guard's outer
// condition decides. (3) The same outer guard on the slice-71
// path: a lock and a replacement both landing during the final
// confirmation read's resolution — the rollback read sees the
// replacement and leaves it intact. All three probes were run
// against the core on main 6f22525 before being pinned — they
// passed unmodified, so this slice is test-only: no app code,
// no cache keys.
test("a refused create does not poison the slot-claim chain — a later create on the same storage lands (CLAUDE-SHROUD-82)", async () => {
  const storage = createMemoryStorage();
  await createVault({ passphrase: PASS, storage, ...FAST });
  await assert.rejects(() => createVault({ passphrase: PASS, storage, ...FAST }), /already holds a vault/);
  storage.clear();
  const vault = await createVault({ passphrase: "a second invented passphrase", storage, ...FAST });
  assert.equal(vault.isUnlocked(), true, "the create after the refusal landed");
  await vault.addEntry(SAMPLE);
  const reopened = await openVault({ passphrase: "a second invented passphrase", storage });
  assert.equal(reopened.listEntries().length, 1, "the later vault is stored and opens");
});

test("a lock during persist's write with a replacement already in place at the rollback read writes nothing back (CLAUDE-SHROUD-82)", async () => {
  const inner = createMemoryStorage();
  const replacement = await replacementBlob();
  let gate = null;
  const storage = {
    read: () => inner.read(),
    write: (next) => {
      if (gate) {
        const armed = gate;
        gate = null;
        armed.entered();
        // Our write lands, then the replacement lands over it,
        // both before persist resumes — so the slice-67
        // rollback's verification read sees the replacement,
        // not the blob just written.
        return armed.promise.then(() => { inner.write(next); inner.write(replacement); });
      }
      return inner.write(next);
    },
    clear: () => inner.clear(),
  };
  const vault = await createVault({ passphrase: PASS, storage, ...FAST });
  await vault.addEntry(SAMPLE);
  let release;
  let entered;
  const promise = new Promise((resolve) => { release = resolve; });
  const enteredPromise = new Promise((resolve) => { entered = resolve; });
  gate = { promise, entered };
  const inFlight = vault.addEntry({ kind: "note", label: "Added while locking", secret: "invented gated secret" });
  const rejection = assert.rejects(inFlight, /the vault was locked while the change was being sealed/);
  await enteredPromise;
  vault.lock();
  release();
  await rejection;
  assert.equal(vault.isUnlocked(), false, "the vault stays locked");
  assert.equal(inner.read(), replacement, "the replacement is left exactly as it landed — no baseline was written back over it");
  const reopened = await openVault({ passphrase: "a different invented passphrase", storage });
  assert.equal(reopened.listEntries().length, 1, "the stored vault is the replacement, intact");
});

test("a lock and a replacement during persist's final confirmation read leave the replacement intact (CLAUDE-SHROUD-82)", async () => {
  const inner = createMemoryStorage();
  const { storage, armFinalRead } = finalReadGatedStorage(inner);
  const vault = await createVault({ passphrase: PASS, storage, ...FAST });
  await vault.addEntry(SAMPLE);
  const replacement = await replacementBlob();
  const read = armFinalRead();
  const inFlight = vault.addEntry({ kind: "note", label: "Added while locking", secret: "invented gated secret" });
  const rejection = assert.rejects(inFlight, /the vault was locked while the change was being sealed/);
  await read.enteredPromise;
  vault.lock();
  inner.write(replacement);
  read.release();
  await rejection;
  assert.equal(vault.isUnlocked(), false, "the vault stays locked");
  assert.equal(inner.read(), replacement, "the replacement is left exactly as it landed — the slice-71 rollback wrote nothing back");
  const reopened = await openVault({ passphrase: "a different invented passphrase", storage: inner });
  assert.equal(reopened.listEntries().length, 1, "the stored vault is the replacement, intact");
});

// CLAUDE-SHROUD-89: the decrypted payload's shape is validated on
// open. These payloads are sealed in the vault's exact format
// (PBKDF2-HMAC-SHA-256 + AES-256-GCM, header/payload AAD binding)
// under the probe passphrase — they decrypt cleanly, so only the
// shape check can refuse them. Before this slice a non-array
// `entries` died on a raw TypeError, an entry missing its fields
// opened silently, and duplicate ids collapsed into one entry.
const sealRawPayload = async (payloadValue, passphrase = PASS) => {
  const subtle = globalThis.crypto.subtle;
  const encoder = new TextEncoder();
  const toB64 = (bytes) => btoa(String.fromCharCode(...bytes));
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const iterations = 1_000;
  const material = await subtle.importKey("raw", encoder.encode(passphrase), "PBKDF2", false, ["deriveKey"]);
  const key = await subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
  const fields = { version: 2, kdf: "PBKDF2-HMAC-SHA-256", iterations, salt: toB64(salt) };
  const encryptJson = async (value, aad) => {
    const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
    const cipher = await subtle.encrypt({ name: "AES-GCM", iv, additionalData: aad }, key, encoder.encode(JSON.stringify(value)));
    return { iv: toB64(new Uint8Array(iv)), data: toB64(new Uint8Array(cipher)) };
  };
  const verifier = await encryptJson("moonshroud-vault-v2", encoder.encode(JSON.stringify(fields)));
  const payloadAad = encoder.encode(JSON.stringify({ ...fields, verifier }));
  const bytes = encoder.encode(JSON.stringify(payloadValue));
  const target = Math.max(4096, Math.ceil(bytes.length / 4096) * 4096);
  const padded = new Uint8Array(target);
  padded.set(bytes);
  padded.fill(0x20, bytes.length);
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const cipher = await subtle.encrypt({ name: "AES-GCM", iv, additionalData: payloadAad }, key, padded);
  const payload = { iv: toB64(new Uint8Array(iv)), data: toB64(new Uint8Array(cipher)) };
  return JSON.stringify({ ...fields, verifier, payload });
};

test("a decryptable payload whose entries are not an array is refused as corrupted, not a raw TypeError (CLAUDE-SHROUD-89)", async () => {
  const storage = createMemoryStorage();
  storage.write(await sealRawPayload({ entries: "not an array" }));
  await assert.rejects(() => openVault({ passphrase: PASS, storage }), /wrong passphrase or corrupted vault/);
});

test("a decryptable scalar or null payload is refused as corrupted (CLAUDE-SHROUD-89)", async () => {
  for (const bad of [42, null, "text", []]) {
    const storage = createMemoryStorage();
    storage.write(await sealRawPayload(bad));
    await assert.rejects(() => openVault({ passphrase: PASS, storage }), /wrong passphrase or corrupted vault/);
  }
});

test("a decryptable payload with a malformed entry is refused as corrupted (CLAUDE-SHROUD-89)", async () => {
  const good = { id: "entry-1", kind: "note", label: "Invented", secret: "invented secret", origin: null };
  for (const bad of [[null], [{ id: "entry-1" }], [{ ...good, kind: "bogus" }], [{ ...good, secret: "" }], [{ ...good, id: "" }]]) {
    const storage = createMemoryStorage();
    storage.write(await sealRawPayload({ entries: bad }));
    await assert.rejects(() => openVault({ passphrase: PASS, storage }), /wrong passphrase or corrupted vault/);
  }
});

test("a decryptable payload with a whitespace-only entry id is refused as corrupted (CLAUDE-SHROUD-111)", async () => {
  // The slice-89 id check measured raw length, so an id of
  // spaces passed: the entry opened, listed and was handed out
  // under a blank id this core never seals (its ids are
  // randomUUIDs), and every later persist re-sealed it. Blank
  // counts as none, as with passphrases, entry fields and
  // adapter keys.
  for (const badId of ["   ", " ", "\t\n"]) {
    const entry = { id: badId, kind: "note", label: "Invented", secret: "invented secret", origin: null };
    const storage = createMemoryStorage();
    storage.write(await sealRawPayload({ entries: [entry] }));
    await assert.rejects(() => openVault({ passphrase: PASS, storage }), /wrong passphrase or corrupted vault/);
  }
});

test("a handed-out vault exposes no internal sealNew / unlockWith entry points (CLAUDE-SHROUD-112)", async () => {
  // buildVault's object carries the module-internal sealNew /
  // unlockWith beside the public methods, and createVault /
  // openVault used to hand that very object out: any holder of
  // an open vault could call unlockWith with another vault's
  // blob and silently swap the open vault's in-memory contents
  // for the other vault's entries (probe on main 44bac04), or
  // call sealNew and replace the key and entry map before its
  // persist refused. The handed-out vault is a copy without
  // the two internals, on both the create and the open path.
  const storage = createMemoryStorage();
  const created = await createVault({ passphrase: PASS, storage, ...FAST });
  assert.equal(typeof created.sealNew, "undefined");
  assert.equal(typeof created.unlockWith, "undefined");
  await created.addEntry(SAMPLE);
  created.lock();
  const opened = await openVault({ passphrase: PASS, storage });
  assert.equal(typeof opened.sealNew, "undefined");
  assert.equal(typeof opened.unlockWith, "undefined");
  // The copy is the vault: the public methods still work on the
  // built vault's state.
  assert.equal(opened.listEntries().length, 1);
  assert.equal(opened.getEntry(opened.listEntries()[0].id).secret, SAMPLE.secret);
});

test("create and open refuse a storage adapter with no clear, up front (CLAUDE-SHROUD-113)", async () => {
  // requireStorage's own error names the adapter shape
  // read/write/clear, but the check tested only read and write:
  // an adapter carrying both and no clear was accepted, the
  // vault sealed and opened over it, and the missing member
  // surfaced only later — the surfaces' Forget calls
  // storage.clear() directly, where it died on a raw TypeError
  // ("storage.clear is not a function") instead of the vault's
  // adapter error at the entry point (probe on main 82dc795).
  // A non-function clear is the same refusal.
  const inner = createMemoryStorage();
  for (const bad of [
    { read: inner.read, write: inner.write },
    { read: inner.read, write: inner.write, clear: "yes" },
  ]) {
    await assert.rejects(
      () => createVault({ passphrase: PASS, storage: bad, ...FAST }),
      /the vault requires a storage adapter with read\/write\/clear/,
    );
    await assert.rejects(
      () => openVault({ passphrase: PASS, storage: bad }),
      /the vault requires a storage adapter with read\/write\/clear/,
    );
  }
  // An adapter carrying all three still works end to end.
  const good = { read: inner.read, write: inner.write, clear: inner.clear };
  const vault = await createVault({ passphrase: PASS, storage: good, ...FAST });
  assert.equal(vault.isUnlocked(), true);
});

test("a decryptable payload with duplicate entry ids is refused as corrupted (CLAUDE-SHROUD-89)", async () => {
  const entry = { id: "entry-1", kind: "note", label: "Invented", secret: "invented secret", origin: null };
  const storage = createMemoryStorage();
  storage.write(await sealRawPayload({ entries: [entry, { ...entry, label: "Invented again" }] }));
  await assert.rejects(() => openVault({ passphrase: PASS, storage }), /wrong passphrase or corrupted vault/);
});

test("a decryptable payload whose entry carries a field this core never writes is refused as corrupted (CLAUDE-SHROUD-90)", async () => {
  const entry = { id: "entry-1", kind: "note", label: "Invented", secret: "invented secret", origin: null, role: "admin" };
  const storage = createMemoryStorage();
  storage.write(await sealRawPayload({ entries: [entry] }));
  await assert.rejects(() => openVault({ passphrase: PASS, storage }), /wrong passphrase or corrupted vault/);
});

test("a decryptable payload whose entry is missing a field this core always writes is refused as corrupted (CLAUDE-SHROUD-90)", async () => {
  const { origin, ...noOrigin } = { id: "entry-1", kind: "note", label: "Invented", secret: "invented secret", origin: null };
  const storage = createMemoryStorage();
  storage.write(await sealRawPayload({ entries: [noOrigin] }));
  await assert.rejects(() => openVault({ passphrase: PASS, storage }), /wrong passphrase or corrupted vault/);
});

test("a well-formed hand-sealed payload still opens (CLAUDE-SHROUD-89)", async () => {
  const entry = { id: "entry-1", kind: "note", label: "Invented", secret: "invented secret", origin: null };
  const storage = createMemoryStorage();
  storage.write(await sealRawPayload({ entries: [entry] }));
  const vault = await openVault({ passphrase: PASS, storage });
  assert.deepEqual(vault.getEntry("entry-1"), entry);
});

// CLAUDE-SHROUD-91: slices 89/90 made the payload and each entry
// exact on open, but the layers around them were not — a stored
// blob carrying a top-level field this core never writes, a
// sealed part carrying an extra field, or a decryptable payload
// carrying a field beside `entries` all opened cleanly (probe on
// main 2e1c2b4). The blob this core writes carries exactly six
// fields, each sealed part exactly { iv, data }, and the payload
// exactly { entries }; anything else is refused before any key
// is derived (blob/part shape) or on the vault's corruption
// error (payload shape).
test("a stored blob carrying a field this core never writes is refused as an unsupported format (CLAUDE-SHROUD-91)", async () => {
  const storage = createMemoryStorage();
  const vault = await createVault({ passphrase: PASS, storage, iterations: 1_000 });
  vault.lock();
  const blob = JSON.parse(storage.read());
  blob.comment = "foreign";
  storage.write(JSON.stringify(blob));
  await assert.rejects(() => openVault({ passphrase: PASS, storage }), /unsupported vault format/);
});

test("a stored blob whose sealed part carries an extra field is refused as an unsupported format (CLAUDE-SHROUD-91)", async () => {
  for (const part of ["verifier", "payload"]) {
    const storage = createMemoryStorage();
    const vault = await createVault({ passphrase: PASS, storage, iterations: 1_000 });
    vault.lock();
    const blob = JSON.parse(storage.read());
    blob[part] = { ...blob[part], extra: "foreign" };
    storage.write(JSON.stringify(blob));
    await assert.rejects(() => openVault({ passphrase: PASS, storage }), /unsupported vault format/);
  }
});

test("a decryptable payload carrying a field beside entries is refused as corrupted (CLAUDE-SHROUD-91)", async () => {
  const entry = { id: "entry-1", kind: "note", label: "Invented", secret: "invented secret", origin: null };
  const storage = createMemoryStorage();
  storage.write(await sealRawPayload({ entries: [entry], admin: true }));
  await assert.rejects(() => openVault({ passphrase: PASS, storage }), /wrong passphrase or corrupted vault/);
});

test("addEntry refuses a non-object argument and any field it does not write, with the vault's own error (CLAUDE-SHROUD-93)", async () => {
  const storage = createMemoryStorage();
  const vault = await createVault({ passphrase: PASS, storage, ...FAST });
  const blobBefore = storage.read();
  for (const bad of [null, "kind", 42, []]) {
    await assert.rejects(() => vault.addEntry(bad), /an entry must be an object carrying only: kind, label, secret, origin/);
  }
  // A caller-supplied id was silently dropped pre-fix while a random
  // id was generated — the caller believed the entry lived under an
  // id it does not have. Foreign fields are refused, not ignored.
  await assert.rejects(() => vault.addEntry({ ...SAMPLE, id: "caller-chosen-id" }), /an entry must be an object carrying only/);
  await assert.rejects(() => vault.addEntry({ ...SAMPLE, admin: true }), /an entry must be an object carrying only/);
  assert.deepEqual(vault.listEntries(), []);
  assert.equal(storage.read(), blobBefore);
});

test("updateEntry refuses a non-object patch and any field it does not write, and seals nothing (CLAUDE-SHROUD-93)", async () => {
  const storage = createMemoryStorage();
  const vault = await createVault({ passphrase: PASS, storage, ...FAST });
  const added = await vault.addEntry(SAMPLE);
  const blobBefore = storage.read();
  // A null patch died on a raw TypeError pre-fix; a string patch
  // "succeeded" as a no-op re-seal.
  for (const bad of [null, "label", 42, []]) {
    await assert.rejects(() => vault.updateEntry(added.id, bad), /an entry patch must be an object carrying only: kind, label, secret, origin/);
  }
  await assert.rejects(() => vault.updateEntry(added.id, { id: "other-id" }), /an entry patch must be an object carrying only/);
  await assert.rejects(() => vault.updateEntry(added.id, { foreign: 1 }), /an entry patch must be an object carrying only/);
  assert.deepEqual(vault.getEntry(added.id), added);
  assert.equal(storage.read(), blobBefore);
  // A well-formed patch still applies.
  const updated = await vault.updateEntry(added.id, { label: "Renamed sample" });
  assert.equal(updated.label, "Renamed sample");
  assert.equal(updated.id, added.id);
});

test("a whitespace-only passphrase is refused at create, open and change — blank is no passphrase (CLAUDE-SHROUD-106)", async () => {
  // Pre-fix the check measured raw length, so "   " sealed a vault
  // and a change to "   " re-sealed an existing vault under spaces.
  for (const blank of [" ", "   ", "\t\n "]) {
    const storage = createMemoryStorage();
    await assert.rejects(() => createVault({ passphrase: blank, storage, ...FAST }), /a non-empty passphrase is required/);
    assert.equal(storage.read(), null);
  }
  const storage = createMemoryStorage();
  const vault = await createVault({ passphrase: PASS, storage, ...FAST });
  const blobBefore = storage.read();
  await assert.rejects(() => vault.changePassphrase("   "), /a non-empty passphrase is required/);
  // The refused change seals nothing: the old passphrase still opens.
  assert.equal(storage.read(), blobBefore);
  const reopened = await openVault({ passphrase: PASS, storage });
  assert.deepEqual(reopened.listEntries(), []);
  // openVault refuses a blank passphrase with the same error, before
  // any "wrong passphrase" verdict.
  await assert.rejects(() => openVault({ passphrase: "  ", storage }), /a non-empty passphrase is required/);
});

test("a passphrase with content keeps its surrounding spaces — never trimmed for key derivation (CLAUDE-SHROUD-106)", async () => {
  const storage = createMemoryStorage();
  await createVault({ passphrase: " spaced pass ", storage, ...FAST });
  const opened = await openVault({ passphrase: " spaced pass ", storage });
  assert.deepEqual(opened.listEntries(), []);
  // The trimmed string is a DIFFERENT passphrase and must fail.
  await assert.rejects(() => openVault({ passphrase: "spaced pass", storage }), /wrong passphrase or corrupted vault/);
});

test("a whitespace-only label or secret is refused at add and update — blank is no label or secret (CLAUDE-SHROUD-107)", async () => {
  // Pre-fix both checks measured raw length, so "   " listed as an
  // invisible entry and a spaces-only secret sealed as an entry
  // protecting nothing.
  const storage = createMemoryStorage();
  const vault = await createVault({ passphrase: PASS, storage, ...FAST });
  for (const blank of [" ", "   ", "\t\n "]) {
    await assert.rejects(() => vault.addEntry({ ...SAMPLE, label: blank }), /an entry needs a non-empty label/);
    await assert.rejects(() => vault.addEntry({ ...SAMPLE, secret: blank }), /an entry needs a non-empty secret/);
  }
  assert.deepEqual(vault.listEntries(), []);
  const added = await vault.addEntry(SAMPLE);
  const blobBefore = storage.read();
  await assert.rejects(() => vault.updateEntry(added.id, { label: "  " }), /an entry needs a non-empty label/);
  await assert.rejects(() => vault.updateEntry(added.id, { secret: "  " }), /an entry needs a non-empty secret/);
  // The refused updates seal nothing.
  assert.deepEqual(vault.getEntry(added.id), added);
  assert.equal(storage.read(), blobBefore);
  // A label or secret with content keeps its surrounding spaces —
  // the strings themselves are never trimmed.
  const padded = await vault.addEntry({ ...SAMPLE, label: "  Padded label  ", secret: " padded secret " });
  assert.equal(padded.label, "  Padded label  ");
  assert.equal(padded.secret, " padded secret ");
});

test("an entry origin is stored trimmed, and a blank origin is stored as null (CLAUDE-SHROUD-107)", async () => {
  // Pre-fix the caller's origin was sealed verbatim: a padded
  // origin never matched the trimmed origin a presentation is
  // judged against, and a whitespace-only origin was stored as a
  // string instead of the null every other layer reads as none.
  const storage = createMemoryStorage();
  const vault = await createVault({ passphrase: PASS, storage, ...FAST });
  const padded = await vault.addEntry({ ...SAMPLE, origin: "  https://example.invalid  " });
  assert.equal(padded.origin, "https://example.invalid");
  const blank = await vault.addEntry({ ...SAMPLE, label: "Blank-origin sample", origin: "   " });
  assert.equal(blank.origin, null);
  const patched = await vault.updateEntry(padded.id, { origin: "\thttps://other.example.invalid " });
  assert.equal(patched.origin, "https://other.example.invalid");
  const cleared = await vault.updateEntry(padded.id, { origin: " " });
  assert.equal(cleared.origin, null);
  // The stored form round-trips: a reopened vault lists the same
  // trimmed origins.
  vault.lock();
  const reopened = await openVault({ passphrase: PASS, storage });
  assert.deepEqual(
    reopened.listEntries().map((e) => e.origin).sort(),
    [null, null],
  );
});

test("a stored entry origin is normalised on open — padded trimmed, blank read as null (CLAUDE-SHROUD-108)", async () => {
  // Slice 107 normalised origins at the write boundary, but a
  // blob sealed before that fix (or by another writer of this
  // format) still carries a padded or whitespace-only origin,
  // and open handed it out verbatim — and every later persist
  // re-sealed it verbatim. These payloads are hand-sealed in
  // the vault's exact format (the sealRawPayload helper above),
  // so they decrypt cleanly; only the open-side normalisation
  // can put them in stored form.
  const entries = [
    { id: "entry-padded", kind: "sign-in", label: "Padded-origin sample", secret: "invented secret", origin: "  https://example.invalid  " },
    { id: "entry-blank", kind: "note", label: "Blank-origin sample", secret: "invented secret", origin: "   " },
    { id: "entry-clean", kind: "note", label: "Clean-origin sample", secret: "invented secret", origin: "https://clean.example.invalid" },
    { id: "entry-none", kind: "note", label: "No-origin sample", secret: "invented secret", origin: null },
  ];
  const storage = createMemoryStorage();
  storage.write(await sealRawPayload({ entries }));
  const vault = await openVault({ passphrase: PASS, storage });
  assert.deepEqual(
    vault.listEntries().map((e) => [e.id, e.origin]),
    [
      ["entry-padded", "https://example.invalid"],
      ["entry-blank", null],
      ["entry-clean", "https://clean.example.invalid"],
      ["entry-none", null],
    ],
  );
  assert.equal(vault.getEntry("entry-padded").origin, "https://example.invalid");
  assert.equal(vault.getEntry("entry-blank").origin, null);
  // The normalised form is what the next persist seals: after an
  // unrelated change and a reopen, the origins are still in
  // stored form — the padded and blank forms never come back.
  await vault.addEntry({ ...SAMPLE, label: "Unrelated change" });
  vault.lock();
  const reopened = await openVault({ passphrase: PASS, storage });
  assert.equal(reopened.getEntry("entry-padded").origin, "https://example.invalid");
  assert.equal(reopened.getEntry("entry-blank").origin, null);
});
