// Everything built here stays open source (Kshot, 2026-12-25): the repository
// license stays Apache-2.0, every package of our own declares it, and every
// copied project carries an open-source license file.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const APACHE = /Apache License\s+Version 2\.0, January 2004/;
const MIT = /Permission is hereby granted, free of charge/;

// The original has no license file, and part of it follows other contestants'
// public entries. projects/README.md says so. Remove it here once that is settled.
const UNLICENSED_COPIES = ["sha256-challenge"];

function* packages(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".git") continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (path !== join(root, "projects")) yield* packages(path);
    } else if (entry.name === "package.json") yield path;
  }
}

test("the repository license is Apache-2.0", () => {
  assert.match(readFileSync(join(root, "LICENSE"), "utf8"), APACHE);
});

test("every package of our own declares Apache-2.0", () => {
  const found = [...packages(root)];
  assert.ok(found.length > 20, `only ${found.length} package.json files found`);
  const missing = found.filter((path) => JSON.parse(readFileSync(path, "utf8")).license !== "Apache-2.0");
  assert.deepEqual(missing.map((path) => path.slice(root.length)), []);
});

test("every copied project has an open-source license file", () => {
  const dir = join(root, "projects");
  const missing = readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .filter((slug) => {
      const path = join(dir, slug, "LICENSE");
      if (!existsSync(path)) return true;
      const text = readFileSync(path, "utf8");
      return !APACHE.test(text) && !MIT.test(text);
    });
  assert.deepEqual(missing, UNLICENSED_COPIES);
});
