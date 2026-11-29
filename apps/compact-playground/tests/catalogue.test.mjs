import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { byCategory, getEntry, loadCatalogue, readSnippet, search } from "../src/catalogue.mjs";

const appRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = join(appRoot, "..", "..");
const cardsDir = join(repoRoot, "research", "compact-patterns");
const catalogue = loadCatalogue();

const cardFiles = readdirSync(cardsDir).filter((f) => f.endsWith(".md") && f !== "README.md").sort();

test("catalogue covers every pattern card exactly once", () => {
  assert.equal(catalogue.cardCount, cardFiles.length);
  assert.equal(catalogue.entries.length, cardFiles.length);
  const slugs = new Set(catalogue.entries.map((e) => e.slug));
  for (const f of cardFiles) assert.ok(slugs.has(f.replace(/\.md$/, "")), `missing card ${f}`);
});

test("every snippet byte-matches the first compact block of its card", () => {
  for (const entry of catalogue.entries) {
    const card = readFileSync(join(repoRoot, entry.cardPath), "utf8");
    const block = card.match(/```compact\n([\s\S]*?)```/);
    if (!block) {
      assert.equal(entry.hasSnippet, false, `${entry.id} has no code block but catalogue claims a snippet`);
      assert.equal(readSnippet(entry), null);
      continue;
    }
    assert.equal(entry.hasSnippet, true, `${entry.id} has a code block but no snippet`);
    const expected = block[1].endsWith("\n") ? block[1] : block[1] + "\n";
    assert.equal(readSnippet(entry), expected, `${entry.id} snippet drifted from its card`);
  }
});

test("reference-only cards carry no snippet and say so in their status", () => {
  const noSnippet = catalogue.entries.filter((e) => !e.hasSnippet);
  assert.ok(noSnippet.length > 0, "expected at least one reference-only card");
  for (const e of noSnippet) assert.match(e.status, /reference-only/, `${e.id} lacks a snippet but is not labelled reference-only`);
});

test("every snippet pins language 0.28 and the catalogue pins compactc 0.36.1", () => {
  assert.equal(catalogue.toolchain.compactc, "0.36.1");
  assert.equal(catalogue.toolchain.language, "0.28.0");
  for (const entry of catalogue.entries.filter((e) => e.hasSnippet)) {
    assert.match(readSnippet(entry), /^pragma language_version 0\.28;/m, `${entry.id} snippet does not pin language 0.28`);
  }
});

test("snippet files on disk are exactly the catalogued snippets", () => {
  const onDisk = readdirSync(join(appRoot, "snippets")).filter((f) => f.endsWith(".compact")).sort();
  const expected = catalogue.entries.filter((e) => e.hasSnippet).map((e) => `${e.slug}.compact`).sort();
  assert.deepEqual(onDisk, expected);
});

test("lookup and search behave", () => {
  const a1 = getEntry(catalogue, "a1");
  assert.ok(a1 && a1.id === "A1");
  assert.equal(getEntry(catalogue, "NOPE"), null);
  assert.ok(byCategory(catalogue, "E").length > 0);
  assert.ok(search(catalogue, "commit").length > 0);
  assert.equal(search(catalogue, "").length, catalogue.entries.length);
  assert.ok(existsSync(join(appRoot, "catalogue.json")));
});
