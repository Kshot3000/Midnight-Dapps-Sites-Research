import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { createMemoryStorage, createVault, openVault } from "../apps/moonshroud/src/vault.mjs";

// CLAUDE-SHROUD-6 guards: the Moonshroud vault core exists, its sealed
// blob leaks nothing, a wrong passphrase unlocks nothing, and the
// README states the local-security honesty boundary exactly.
const root = fileURLToPath(new URL("../", import.meta.url));
const app = "apps/moonshroud/";
const read = (path) => readFileSync(join(root, path), "utf8");

test("the Moonshroud vault core files exist", () => {
  for (const f of ["src/vault.mjs", "tests/vault.test.mjs"]) {
    assert.ok(existsSync(join(root, app + f)), app + f + " is missing");
  }
});

test("the vault seals entries so the blob carries no plaintext, from the root suite too", async () => {
  const storage = createMemoryStorage();
  const vault = await createVault({ passphrase: "root guard invented passphrase", storage, iterations: 1_000 });
  await vault.addEntry({ kind: "sign-in", label: "Root guard label", secret: "root guard secret", origin: "https://example.invalid" });
  const blob = storage.read();
  for (const leaked of ["Root guard label", "root guard secret", "example.invalid"]) {
    assert.ok(!blob.includes(leaked), `sealed blob leaks: ${leaked}`);
  }
  await assert.rejects(() => openVault({ passphrase: "wrong", storage }), /wrong passphrase/);
  const reopened = await openVault({ passphrase: "root guard invented passphrase", storage });
  assert.equal(reopened.listEntries().length, 1);
  assert.deepEqual(Object.keys(reopened.listEntries()[0]).sort(), ["id", "kind", "label", "origin"]);
});

test("the README states the vault slice and its honesty boundary", () => {
  const content = read(app + "README.md");
  assert.match(content, /local vault core \(slice 6\)/);
  assert.match(content, /local security claim, not on-chain privacy/);
  assert.match(content, /not an audited password manager/);
  assert.match(content, /no real credentials/);
});
