// Guards for projects/: every copy is recorded and indexed, its local links in
// the index work, and the copies keep the rules on names and personal email.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = fileURLToPath(new URL("../projects/", import.meta.url));
const { imported } = JSON.parse(readFileSync(join(dir, "sources.json"), "utf8"));
const index = readFileSync(join(dir, "README.md"), "utf8");

test("every project folder is pinned to a commit and listed in the index", () => {
  const folders = readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
  assert.deepEqual(folders.sort(), imported.map((p) => p.slug).sort());
  for (const { slug, repo, commit } of imported) {
    assert.match(commit, /^[0-9a-f]{40}$/, slug);
    assert.ok(index.includes(`](${slug}/`), `${slug} is missing from projects/README.md`);
    assert.ok(index.includes(`](https://github.com/Kshot3000/${repo})`), `${slug} has no link to its original`);
  }
});

test("local links in the index resolve", () => {
  for (const [, target] of index.matchAll(/\]\((?!https?:|#)([^)#]+)\)/g)) {
    assert.ok(existsSync(join(dir, target)), target);
  }
});

test("copies carry no full name, personal email or private key", () => {
  const banned = /Kyle\s+Cox|kshot9000@gmail\.com|BEGIN [A-Z ]*PRIVATE KEY/i;
  const offenders = [];
  for (const entry of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    const path = join(entry.parentPath, entry.name);
    if (!entry.isFile() || path.includes("node_modules")) continue;
    if (banned.test(readFileSync(path, "latin1"))) offenders.push(path.slice(dir.length));
  }
  assert.deepEqual(offenders, []);
});
