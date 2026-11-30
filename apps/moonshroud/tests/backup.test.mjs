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
  // Extra fields are dropped, not carried into vault storage.
  const withExtra = parseSealedBackup(JSON.stringify({ ...good, note: "drop me" }));
  assert.ok(!("note" in JSON.parse(withExtra)));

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
