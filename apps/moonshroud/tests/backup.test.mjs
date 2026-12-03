import assert from "node:assert/strict";
import { test } from "node:test";

import { exportSealedBackup, importSealedBackup, parseSealedBackup } from "../src/backup.mjs";
import { createMemoryStorage, createVault, openVault } from "../src/vault.mjs";

const FAST = { iterations: 1_000 };

async function makeVaultStorage() {
  const storage = createMemoryStorage();
  const vault = await createVault({ passphrase: "invented backup passphrase", storage, ...FAST });
  await vault.addEntry({
    kind: "note",
    label: "Invented backup label",
    secret: "invented backup secret",
    origin: "https://example.invalid",
  });
  vault.lock();
  return storage;
}

test("a backup round-trips: export, restore into fresh storage, open with the passphrase", async () => {
  const source = await makeVaultStorage();
  const backup = await exportSealedBackup(source);
  assert.equal(typeof backup, "string");

  const target = createMemoryStorage();
  const written = await importSealedBackup(target, backup);
  assert.equal(written, backup);
  assert.equal(target.read(), backup);

  const reopened = await openVault({ passphrase: "invented backup passphrase", storage: target });
  const [entry] = reopened.listEntries();
  assert.equal(entry.label, "Invented backup label");
  assert.equal(reopened.getEntry(entry.id).secret, "invented backup secret");
  await assert.rejects(
    () => openVault({ passphrase: "wrong invented passphrase", storage: target }),
    /wrong passphrase/,
  );
});

test("the backup text is the sealed blob only — no passphrase, label, secret or origin in plaintext", async () => {
  const backup = await exportSealedBackup(await makeVaultStorage());
  for (const plain of ["invented backup passphrase", "Invented backup label", "invented backup secret", "example.invalid"]) {
    assert.ok(!backup.includes(plain), `backup must not contain: ${plain}`);
  }
  assert.deepEqual(Object.keys(JSON.parse(backup)).sort(), ["iterations", "kdf", "payload", "salt", "verifier", "version"]);
});

test("export refuses a storage with no vault, and import refuses to overwrite one", async () => {
  await assert.rejects(() => exportSealedBackup(createMemoryStorage()), /no vault to back up/);
  const occupied = await makeVaultStorage();
  const backup = await exportSealedBackup(occupied);
  await assert.rejects(() => importSealedBackup(occupied, backup), /already holds a vault/);
  // The refused import left the original vault untouched and openable.
  const stillThere = await openVault({ passphrase: "invented backup passphrase", storage: occupied });
  assert.equal(stillThere.listEntries().length, 1);
});

test("parseSealedBackup refuses anything that is not a well-formed sealed blob", async () => {
  const good = JSON.parse(await exportSealedBackup(await makeVaultStorage()));
  assert.equal(parseSealedBackup(JSON.stringify(good)), JSON.stringify(good));
  // Extra fields are refused, not dropped (CLAUDE-SHROUD-121):
  // until slice 121 they were silently dropped by the canonical
  // rebuild; the core's exact-shape rule (slices 89–91) governs
  // the backup too — see the slice-121 test at the end of this file.
  assert.throws(() => parseSealedBackup(JSON.stringify({ ...good, note: "drop me" })), /carries fields a sealed vault blob does not/);

  assert.throws(() => parseSealedBackup(""), /sealed-blob text/);
  assert.throws(() => parseSealedBackup("not json"), /not valid JSON/);
  assert.throws(() => parseSealedBackup("[]"), /not a sealed vault blob/);
  assert.throws(() => parseSealedBackup(JSON.stringify({ ...good, version: 3 })), /unsupported vault format/);
  // Format version 1 (pre-CLAUDE-SHROUD-19, unbound parts) is refused too.
  assert.throws(() => parseSealedBackup(JSON.stringify({ ...good, version: 1 })), /unsupported vault format/);
  assert.throws(() => parseSealedBackup(JSON.stringify({ ...good, kdf: "argon2" })), /unsupported KDF/);
  assert.throws(() => parseSealedBackup(JSON.stringify({ ...good, iterations: 0 })), /iteration count/);
  assert.throws(() => parseSealedBackup(JSON.stringify({ ...good, salt: "" })), /no salt/);
  assert.throws(() => parseSealedBackup(JSON.stringify({ ...good, verifier: { iv: "x" } })), /no verifier/);
  assert.throws(() => parseSealedBackup(JSON.stringify({ ...good, payload: null })), /no payload/);
  // GROK-66 F1 (fixed in CLAUDE-SHROUD-26): restore refuses what open
  // refuses — a part too short to hold a GCM tag and a non-canonical
  // base64 salt fail validation instead of being written into the
  // vault slot, where they would open nothing and block later restores.
  assert.throws(() => parseSealedBackup(JSON.stringify({ ...good, payload: { ...good.payload, data: "AA==" } })), /unsupported vault format/);
  assert.throws(() => parseSealedBackup(JSON.stringify({ ...good, salt: `${good.salt.slice(0, 4)} ${good.salt.slice(4)}` })), /unsupported vault format/);
});

test("a tampered backup restores as bytes but fails at open — never silently", async () => {
  const backup = JSON.parse(await exportSealedBackup(await makeVaultStorage()));
  const data = backup.payload.data;
  backup.payload.data = (data.startsWith("A") ? "B" : "A") + data.slice(1);
  const target = createMemoryStorage();
  await importSealedBackup(target, JSON.stringify(backup));
  await assert.rejects(
    () => openVault({ passphrase: "invented backup passphrase", storage: target }),
    /wrong passphrase or corrupted vault/,
  );
});

test("parseSealedBackup refuses blobs the core would refuse at open (CLAUDE-SHROUD-20, GROK-63 F2)", async () => {
  const good = JSON.parse(await exportSealedBackup(await makeVaultStorage()));
  // A 1-byte salt and a short IV pass a shape-only check but fail the
  // core's header validation; restore must refuse them up front, so a
  // restored blob can never occupy the slot and block later restores.
  const oneByteSalt = Buffer.from([7]).toString("base64");
  assert.throws(() => parseSealedBackup(JSON.stringify({ ...good, salt: oneByteSalt })), /unsupported vault format/);
  assert.throws(() => parseSealedBackup(JSON.stringify({ ...good, salt: "x" })), /unsupported vault format/);
  const shortIv = { ...good.verifier, iv: Buffer.from([1, 2, 3]).toString("base64") };
  assert.throws(() => parseSealedBackup(JSON.stringify({ ...good, verifier: shortIv })), /unsupported vault format/);
  // And a refused restore writes nothing.
  const target = createMemoryStorage();
  await assert.rejects(() => importSealedBackup(target, JSON.stringify({ ...good, salt: "x" })), /unsupported vault format/);
  assert.equal(target.read(), null);
});

// CLAUDE-SHROUD-59: two concurrent imports into empty storage both
// fulfilled on the pre-fix module — each read "no vault" before
// either wrote, so the second silently overwrote the first despite
// the module's "restore never overwrites" rule. The gated adapter
// below snapshots read() at call time and holds it until released
// (the slices 53/56/58 gated-get pattern), so both imports provably
// pass their emptiness check before either write lands.
function gatedBackupStorage() {
  let value = null;
  let gate = null;
  let releaseGate = null;
  let reads = 0;
  return {
    blockReads: () => { gate = new Promise((r) => { releaseGate = r; }); },
    releaseReads: () => { if (releaseGate) releaseGate(); },
    readsStarted: () => reads,
    held: () => value,
    storage: {
      read: async () => {
        const snapshot = value;
        reads++;
        if (gate) await gate;
        return snapshot;
      },
      write: async (next) => { value = next; },
      clear: async () => { value = null; },
    },
  };
}

async function makeBackup(passphrase, label) {
  const storage = createMemoryStorage();
  const vault = await createVault({ passphrase, storage, ...FAST });
  await vault.addEntry({ kind: "note", label, secret: "invented race secret", origin: "https://example.invalid" });
  vault.lock();
  return exportSealedBackup(storage);
}

test("two concurrent imports into empty storage cannot both land — the second is refused, not an overwrite (CLAUDE-SHROUD-59)", async () => {
  const backupA = await makeBackup("invented race passphrase A", "Invented race label A");
  const backupB = await makeBackup("invented race passphrase B", "Invented race label B");
  const gated = gatedBackupStorage();
  gated.blockReads();
  const first = importSealedBackup(gated.storage, backupA);
  const second = importSealedBackup(gated.storage, backupB);
  for (let i = 0; i < 50 && gated.readsStarted() < 1; i++) await new Promise((r) => setTimeout(r, 10));
  gated.releaseReads();
  const settled = await Promise.allSettled([first, second]);
  const fulfilled = settled.filter((s) => s.status === "fulfilled");
  const rejected = settled.filter((s) => s.status === "rejected");
  assert.equal(fulfilled.length, 1, "exactly one concurrent import may land");
  assert.equal(rejected.length, 1, "the other concurrent import must be refused");
  assert.match(rejected[0].reason.message, /already holds a vault/);
  assert.equal(gated.held(), fulfilled[0].value, "storage holds the import that landed, byte for byte");
  // The queue is not poisoned by the refusal: forget, then a fresh
  // import into the same storage still lands.
  await gated.storage.clear();
  const again = await importSealedBackup(gated.storage, backupB);
  assert.equal(gated.held(), again);
});

// CLAUDE-SHROUD-74: the import's emptiness check was the one
// check-then-write left in the vault modules with no
// re-verification. A vault landing from another surface sharing
// the storage — through a different adapter instance over the
// same backend, so outside the claim chain — while the check
// read was resolving was silently overwritten by the import's
// write (probe on main 6b9c579). The gated adapter snapshots
// read() at call time and holds it until released, so the
// replacement provably completes during the check's resolution.
test("an import refuses when a vault lands during its emptiness check — the replacement is not overwritten (CLAUDE-SHROUD-74)", async () => {
  const backup = await makeBackup("invented import race passphrase A", "Invented import race label A");
  const replacement = await makeBackup("invented import race passphrase B", "Invented import race label B");
  const gated = gatedBackupStorage();
  gated.blockReads();
  const attempt = importSealedBackup(gated.storage, backup);
  for (let i = 0; i < 50 && gated.readsStarted() < 1; i++) await new Promise((r) => setTimeout(r, 10));
  await gated.storage.write(replacement);
  gated.releaseReads();
  await assert.rejects(attempt, /already holds a vault/);
  assert.equal(gated.held(), replacement, "the replacement is left exactly as it landed");
  const opened = await openVault({ passphrase: "invented import race passphrase B", storage: { read: () => gated.held(), write: async () => {}, clear: async () => {} } });
  assert.equal(opened.listEntries()[0].label, "Invented import race label B");
});

// CLAUDE-SHROUD-74 (post-write side): a replacement landing
// while the import's write was resolving — after the write
// landed, before its resolution reached the import — left the
// import fulfilling while storage held the other vault: the
// caller was told the restore had landed and would try to open
// a vault that is not there (probe on main 6b9c579).
test("an import refuses when a replacement lands during its write's resolution (CLAUDE-SHROUD-74)", async () => {
  const backup = await makeBackup("invented import race passphrase A", "Invented import race label A");
  const replacement = await makeBackup("invented import race passphrase B", "Invented import race label B");
  let value = null;
  let releaseWrite = null;
  const writeGate = new Promise((r) => { releaseWrite = r; });
  const storage = {
    read: async () => value,
    write: async (next) => { value = next; await writeGate; },
    clear: async () => { value = null; },
  };
  const attempt = importSealedBackup(storage, backup);
  for (let i = 0; i < 50 && value !== backup; i++) await new Promise((r) => setTimeout(r, 10));
  value = replacement;
  releaseWrite();
  await assert.rejects(attempt, /not the stored vault/);
  assert.equal(value, replacement, "the replacement is left exactly as it landed");
});

// CLAUDE-SHROUD-74 (double-read side): the first post-write
// read's snapshot can itself predate a replacement landing
// during its resolution — the slice-70 lesson — so the import
// confirms with a second read immediately before fulfilling.
test("an import refuses when a replacement lands during its first post-write read (CLAUDE-SHROUD-74)", async () => {
  const backup = await makeBackup("invented import race passphrase A", "Invented import race label A");
  const replacement = await makeBackup("invented import race passphrase B", "Invented import race label B");
  let value = null;
  let gateReads = false;
  let gatedReads = 0;
  let releaseReads = null;
  const storage = {
    read: async () => {
      const snapshot = value;
      // Gate only the FIRST post-write read; later reads pass
      // through so the confirmation read can see the replacement.
      if (gateReads && gatedReads === 0) {
        gatedReads++;
        await new Promise((r) => { releaseReads = r; });
      }
      return snapshot;
    },
    write: async (next) => { value = next; gateReads = true; },
    clear: async () => { value = null; },
  };
  const attempt = importSealedBackup(storage, backup);
  // The import's first post-write read snapshots the canonical
  // blob at call time; wait until that read is in flight, then
  // land the replacement during its resolution.
  for (let i = 0; i < 50 && !releaseReads; i++) await new Promise((r) => setTimeout(r, 10));
  value = replacement;
  releaseReads();
  await assert.rejects(attempt, /not the stored vault/);
  assert.equal(value, replacement, "the replacement is left exactly as it landed");
});

// CLAUDE-SHROUD-75: the export was the last single-read left in
// the vault modules — it read the sealed blob once and handed
// out a backup of that snapshot. A replacement landing from
// another surface sharing the storage while the read was
// resolving — a Forget + re-create or a restore that COMPLETED
// in that window — left the export fulfilling with the STALE
// blob while storage held the replacement: the user files a
// "backup" of a vault that no longer exists and never backs up
// the vault that does (probe on the slice-74 tree: read
// snapshot-gated, replacement landed during its resolution,
// release — the export returned the stale blob). The gated
// adapter snapshots read() at call time and holds the FIRST
// read until released, so the replacement provably completes
// during the read's resolution.
test("an export refuses when a vault lands during its read — no stale backup is handed out (CLAUDE-SHROUD-75)", async () => {
  const stale = await makeBackup("invented export race passphrase A", "Invented export race label A");
  const replacement = await makeBackup("invented export race passphrase B", "Invented export race label B");
  let value = stale;
  let readsStarted = 0;
  let releaseFirst = null;
  const firstGate = new Promise((r) => { releaseFirst = r; });
  const storage = {
    read: async () => {
      const snapshot = value;
      readsStarted++;
      if (readsStarted === 1) await firstGate;
      return snapshot;
    },
    write: async (next) => { value = next; },
    clear: async () => { value = null; },
  };
  const attempt = exportSealedBackup(storage);
  for (let i = 0; i < 50 && readsStarted < 1; i++) await new Promise((r) => setTimeout(r, 10));
  value = replacement;
  releaseFirst();
  await assert.rejects(attempt, /changed while it was being backed up/);
  assert.equal(value, replacement, "the replacement is left exactly as it landed");
});

// CLAUDE-SHROUD-75 (double-read side): the first re-read's
// snapshot can itself predate a replacement landing during
// ITS resolution — the slice-70 lesson — so the export
// confirms with a second re-read immediately before handing
// the backup out. Here only the SECOND read is gated: it
// snapshots the stale blob, the replacement lands during its
// resolution, and the confirmation read must see it.
test("an export refuses when a replacement lands during its first re-read (CLAUDE-SHROUD-75)", async () => {
  const stale = await makeBackup("invented export race passphrase A", "Invented export race label A");
  const replacement = await makeBackup("invented export race passphrase B", "Invented export race label B");
  let value = stale;
  let readsStarted = 0;
  let releaseSecond = null;
  const secondGate = new Promise((r) => { releaseSecond = r; });
  const storage = {
    read: async () => {
      const snapshot = value;
      readsStarted++;
      if (readsStarted === 2) await secondGate;
      return snapshot;
    },
    write: async (next) => { value = next; },
    clear: async () => { value = null; },
  };
  const attempt = exportSealedBackup(storage);
  for (let i = 0; i < 50 && readsStarted < 2; i++) await new Promise((r) => setTimeout(r, 10));
  if (readsStarted >= 2) {
    value = replacement;
    releaseSecond();
  }
  await assert.rejects(attempt, /changed while it was being backed up/);
  assert.equal(value, replacement, "the replacement is left exactly as it landed");
});

test("concurrent imports into different storages both land (CLAUDE-SHROUD-59)", async () => {
  const backupA = await makeBackup("invented race passphrase A", "Invented race label A");
  const a = createMemoryStorage();
  const b = createMemoryStorage();
  const [writtenA, writtenB] = await Promise.all([
    importSealedBackup(a, backupA),
    importSealedBackup(b, backupA),
  ]);
  assert.equal(writtenA, backupA);
  assert.equal(writtenB, backupA);
  assert.equal(a.read(), backupA);
  assert.equal(b.read(), backupA);
});

// CLAUDE-SHROUD-61: a create racing an import on the same storage
// was the SHROUD-59 hole one module over — the import's private
// chain could not exclude createVault, so both fulfilled and the
// create's seal overwrote the restored blob (and the reverse
// order loses the created vault instead). Both claims now share
// vault.mjs's claimVaultSlot chain, so exactly one lands.
test("a create racing an import on one storage cannot both land (CLAUDE-SHROUD-61)", async () => {
  const backup = await exportSealedBackup(await makeVaultStorage());
  const target = createMemoryStorage();
  const settled = await Promise.allSettled([
    createVault({ passphrase: "invented racing create passphrase", storage: target, ...FAST }),
    importSealedBackup(target, backup),
  ]);
  const fulfilled = settled.filter((s) => s.status === "fulfilled");
  const rejected = settled.filter((s) => s.status === "rejected");
  assert.equal(fulfilled.length, 1, "exactly one of the racing claims may land");
  assert.equal(rejected.length, 1, "the other racing claim must be refused");
  assert.match(rejected[0].reason.message, /already holds a vault/);
  // Whichever landed is exactly what the storage holds and opens.
  if (settled[0].status === "fulfilled") {
    await openVault({ passphrase: "invented racing create passphrase", storage: target });
  } else {
    assert.equal(target.read(), backup);
    await openVault({ passphrase: "invented backup passphrase", storage: target });
  }
});

// CLAUDE-SHROUD-82: two more unpinned backup branches, probed
// on main 6f22525 before being pinned (test-only slice). (1)
// The slot-claim chain's no-poison rule on the import side: an
// import refused because the storage already holds a vault
// leaves the chain usable — after a clear, a later import into
// the SAME storage object lands. (2) Export validates what it
// read (backup.mjs: "a corrupted store cannot be backed up
// into a file that looks valid"): a storage holding a blob the
// core would refuse at open, or a non-JSON value, is refused
// at export instead of being handed out as a backup.
test("a refused import does not poison the slot-claim chain — a later import on the same storage lands (CLAUDE-SHROUD-82)", async () => {
  const backup = await exportSealedBackup(await makeVaultStorage());
  const target = await makeVaultStorage();
  await assert.rejects(() => importSealedBackup(target, backup), /already holds a vault/);
  target.clear();
  const written = await importSealedBackup(target, backup);
  assert.equal(written, backup, "the import after the refusal landed");
  assert.equal(target.read(), backup, "the storage holds the restored blob");
});

test("export refuses a corrupted or non-JSON stored value instead of backing it up (CLAUDE-SHROUD-82)", async () => {
  const corrupted = createMemoryStorage();
  corrupted.write(JSON.stringify({
    version: 2,
    kdf: "PBKDF2-HMAC-SHA-256",
    iterations: 1_000,
    salt: "x",
    verifier: { iv: "a", data: "b" },
    payload: { iv: "a", data: "b" },
  }));
  await assert.rejects(() => exportSealedBackup(corrupted), /unsupported vault format/, "a blob the core refuses at open is refused at export");
  const notJson = createMemoryStorage();
  notJson.write("this is not a sealed blob");
  await assert.rejects(() => exportSealedBackup(notJson), /not valid JSON/, "a non-JSON stored value is refused at export");
});

test("parseSealedBackup refuses non-string and scalar input before any field check (CLAUDE-SHROUD-88)", async () => {
  // The refusal branches rested on the earlier tests' few examples:
  // a non-string input and a whitespace-only string hit the
  // sealed-blob-text refusal, and a JSON scalar (null, number,
  // string, boolean) parses fine but is not a sealed vault blob.
  for (const bad of [42, null, undefined, {}, [], true]) {
    assert.throws(() => parseSealedBackup(bad), /sealed-blob text/, `non-string input refused: ${String(bad)}`);
  }
  assert.throws(() => parseSealedBackup("   \n\t "), /sealed-blob text/, "a whitespace-only string is refused");
  for (const scalar of ["null", "42", '"x"', "true"]) {
    assert.throws(() => parseSealedBackup(scalar), /not a sealed vault blob/, `JSON scalar refused: ${scalar}`);
  }
});

test("parseSealedBackup pins the iteration-count and part-shape branches (CLAUDE-SHROUD-88)", async () => {
  const good = JSON.parse(await exportSealedBackup(await makeVaultStorage()));
  // Iteration count: non-integer, negative, over the cap and
  // string-typed counts are all refused on the same branch the
  // zero case already pinned.
  for (const iterations of [1.5, -5, 10_000_001, "1000"]) {
    assert.throws(
      () => parseSealedBackup(JSON.stringify({ ...good, iterations })),
      /iteration count/,
      `iterations refused: ${String(iterations)}`,
    );
  }
  // Salt: a non-string salt hits the no-salt refusal, not a crash.
  assert.throws(() => parseSealedBackup(JSON.stringify({ ...good, salt: 42 })), /no salt/);
  // Sealed parts: an empty iv, an empty data, a non-object part and
  // a non-string iv are each refused on their own branch.
  assert.throws(() => parseSealedBackup(JSON.stringify({ ...good, verifier: { iv: "", data: "x" } })), /no verifier/);
  assert.throws(() => parseSealedBackup(JSON.stringify({ ...good, verifier: { iv: "x", data: "" } })), /no verifier/);
  assert.throws(() => parseSealedBackup(JSON.stringify({ ...good, verifier: "str" })), /no verifier/);
  assert.throws(() => parseSealedBackup(JSON.stringify({ ...good, payload: { iv: 7, data: "x" } })), /no payload/);
  assert.throws(() => parseSealedBackup(JSON.stringify({ ...good, payload: { iv: "x", data: "" } })), /no payload/);
});

test("parseSealedBackup canonicalises key order; extras inside the sealed parts are refused since CLAUDE-SHROUD-121 (pin CLAUDE-SHROUD-88)", async () => {
  const good = JSON.parse(await exportSealedBackup(await makeVaultStorage()));
  const shuffled = JSON.stringify({
    payload: { data: good.payload.data, iv: good.payload.iv },
    salt: good.salt,
    verifier: { data: good.verifier.data, iv: good.verifier.iv },
    iterations: good.iterations,
    kdf: good.kdf,
    version: good.version,
  });
  const canonical = parseSealedBackup(shuffled);
  assert.equal(canonical, JSON.stringify(good), "the canonical form is the six fields in the core's order");
  assert.deepEqual(Object.keys(JSON.parse(canonical)), ["version", "kdf", "iterations", "salt", "verifier", "payload"]);
  assert.deepEqual(Object.keys(JSON.parse(canonical).verifier), ["iv", "data"]);
  assert.deepEqual(Object.keys(JSON.parse(canonical).payload), ["iv", "data"]);
  // Slice 88 pinned the extras in this shuffled blob as dropped;
  // slice 121 supersedes that pin — the core's exact-shape rule
  // (slices 89–91, which postdate the slice-88 sweep) refuses
  // them, at the part level as at the top level.
  const withExtras = JSON.stringify({
    payload: { data: good.payload.data, iv: good.payload.iv, extra: "drop me" },
    salt: good.salt,
    verifier: { data: good.verifier.data, iv: good.verifier.iv, zz: 1 },
    iterations: good.iterations,
    kdf: good.kdf,
    version: good.version,
  });
  assert.throws(() => parseSealedBackup(withExtras), /carries fields a sealed part does not/);
});

test("export and import treat an undefined read as an empty storage (CLAUDE-SHROUD-88)", async () => {
  // The vault-core storage shape allows a read to resolve
  // undefined as well as null; export refuses it as "no vault"
  // and import accepts it as the empty slot it is.
  const undefStorage = { read: async () => undefined, write: async () => {}, clear: async () => {} };
  await assert.rejects(() => exportSealedBackup(undefStorage), /no vault to back up/);
  const backup = await exportSealedBackup(await makeVaultStorage());
  let held = undefined;
  const target = {
    read: async () => held,
    write: async (v) => { held = v; },
    clear: async () => { held = undefined; },
  };
  const written = await importSealedBackup(target, backup);
  assert.equal(written, backup);
  assert.equal(held, backup);
});

test("export and import refuse a missing or malformed storage with the vault's adapter error, never a raw TypeError (CLAUDE-SHROUD-105)", async () => {
  const backup = await exportSealedBackup(await makeVaultStorage());
  for (const bad of [null, undefined, "storage", 42, {}, { read: async () => null }, { write: async () => {} }]) {
    await assert.rejects(() => exportSealedBackup(bad), /the vault requires a storage adapter with read\/write\/clear/);
    await assert.rejects(() => importSealedBackup(bad, backup), /the vault requires a storage adapter with read\/write\/clear/);
  }
});

test("export and import refuse a storage adapter with no clear, up front (CLAUDE-SHROUD-113)", async () => {
  // The backup entry points rest on the vault core's
  // requireStorage (slice 105), whose check tested only read
  // and write while its error named read/write/clear — a
  // clear-less adapter was accepted here too, and would only
  // fail later at a surface's Forget on a raw TypeError.
  const backup = await exportSealedBackup(await makeVaultStorage());
  const inner = createMemoryStorage();
  const bad = { read: inner.read, write: inner.write };
  await assert.rejects(() => exportSealedBackup(bad), /the vault requires a storage adapter with read\/write\/clear/);
  await assert.rejects(() => importSealedBackup(bad, backup), /the vault requires a storage adapter with read\/write\/clear/);
});

test("import reports a bad backup's own error before it judges the storage (CLAUDE-SHROUD-105)", async () => {
  await assert.rejects(() => importSealedBackup(null, "not json at all"), /not valid JSON/);
  await assert.rejects(() => importSealedBackup(null, ""), /a backup must be the sealed-blob text/);
});

test("parse and import refuse a backup carrying fields a sealed blob does not, at any level (CLAUDE-SHROUD-121)", async () => {
  // Slices 89–91 made the vault core exact-shape on open: a
  // stored blob carrying a field this core never writes is
  // refused, because the alternative is "accepted, then erased,
  // with no refusal anywhere". The backup parser escaped that
  // rule — it rebuilt a canonical blob from the six named
  // fields and ran validateBlob on the REBUILT object, so an
  // extra field at the top level, or inside the verifier or
  // payload part, was silently dropped before the core's own
  // validation could ever see it: the file the user restored
  // from was not the blob that landed, and nothing said so
  // (probe on main 1916c41: all three extras accepted and
  // dropped). A backup is held to the core's exact shape.
  const backup = await exportSealedBackup(await makeVaultStorage());
  const blob = JSON.parse(backup);
  const extraTop = JSON.stringify({ ...blob, note: "a field this core never writes" });
  assert.throws(() => parseSealedBackup(extraTop), /carries fields a sealed vault blob does not/);
  const extraVerifier = JSON.parse(backup);
  extraVerifier.verifier.extra = "x";
  assert.throws(() => parseSealedBackup(JSON.stringify(extraVerifier)), /verifier carries fields a sealed part does not/);
  const extraPayload = JSON.parse(backup);
  extraPayload.payload.extra = "x";
  assert.throws(() => parseSealedBackup(JSON.stringify(extraPayload)), /payload carries fields a sealed part does not/);
  // Import refuses them too, and the refused imports write nothing.
  const target = createMemoryStorage();
  await assert.rejects(() => importSealedBackup(target, extraTop), /carries fields a sealed vault blob does not/);
  assert.equal(await target.read(), null);
  // A genuine backup still parses to itself, byte for byte.
  assert.equal(parseSealedBackup(backup), backup);
});
