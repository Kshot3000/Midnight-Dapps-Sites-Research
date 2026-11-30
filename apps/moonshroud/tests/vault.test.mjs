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
