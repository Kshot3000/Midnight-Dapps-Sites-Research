import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// CLAUDE-SHROUD-7 guards: the Moonshroud vault surface exists on the
// review page, wires the real slice-6 core over the in-memory adapter
// only, renders metadata only until an explicit reveal, and the
// README states the slice and its honesty boundary exactly.
const root = fileURLToPath(new URL("../", import.meta.url));
const app = "apps/moonshroud/";
const read = (path) => readFileSync(join(root, path), "utf8");

test("the Moonshroud vault surface files exist", () => {
  for (const f of ["vault-ui.js", "tests/vault-ui.test.mjs"]) {
    assert.ok(existsSync(join(root, app + f)), app + f + " is missing");
  }
});

test("the vault surface wires the core in-memory only, with no storage or network", () => {
  const ui = read(app + "vault-ui.js");
  assert.match(ui, /createMemoryStorage/);
  assert.match(ui, /listEntries\(\)/);
  assert.match(ui, /getEntry\(entry\.id\)/);
  assert.doesNotMatch(ui, /localStorage|sessionStorage|indexedDB/);
  assert.doesNotMatch(ui, /\bfetch\s*\(/);
  assert.doesNotMatch(ui, /innerHTML/);
  const html = read(app + "index.html");
  assert.match(html, /vault-ui\.js\?v=1/);
  assert.match(html, /Local vault \(simulated surface\)/);
  assert.match(html, /Never type a real credential into this simulator/);
});

test("the README states the vault surface slice and its honesty boundary", () => {
  const content = read(app + "README.md");
  assert.match(content, /vault surface \(slice 7\)/);
  assert.match(content, /in-memory storage adapter only/);
  assert.match(content, /metadata only/);
  assert.match(content, /not an audited password manager/);
});
