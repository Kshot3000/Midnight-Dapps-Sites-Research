import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// CLAUDE-SHROUD-27: the README honesty boundary claimed the popup
// "still persists nothing" — false since slice 17. Pin the boundary
// claim against the shipped manifest so it cannot go stale again.
const root = fileURLToPath(new URL("../", import.meta.url));
const readme = readFileSync(join(root, "README.md"), "utf8");
const manifest = JSON.parse(readFileSync(join(root, "extension/manifest.json"), "utf8"));
const boundary = readme.slice(readme.indexOf("## The honesty boundary"), readme.indexOf("## Run it"));

test("the honesty boundary no longer claims the popup persists nothing", () => {
  assert.doesNotMatch(boundary, /still persists nothing/);
  assert.doesNotMatch(readme, /while the popup still persists nothing/);
});

test("the honesty boundary states the popup's slice-17 persistence, matching the manifest", () => {
  assert.deepEqual(manifest.permissions, ["storage"]);
  assert.match(boundary, /since slice 17 the popup does the same/);
  assert.match(boundary, /single\s+`storage` permission/);
});

test("the Status line names slice 27", () => {
  assert.match(readme, /honesty-boundary persistence-claim correction \(slice 27\)/);
});
