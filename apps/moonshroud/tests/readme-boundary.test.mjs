import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// CLAUDE-SHROUD-27: the README honesty boundary claimed the popup
// "still persists nothing" — false since slice 17. Pin the boundary
// claim against the shipped manifest so it cannot go stale again.
// CLAUDE-SHROUD-35 (GROK-70 F1–F3): the boundary still mis-stated
// the DEFAULT — "in-memory by default … the popup does the same"
// read as opt-in, while the popup persists by default — and the
// pin was phrase-only, so a contradicting sentence inside the
// boundary (GROK-70's B5/B7 mutations) passed every suite. The
// pins below state the popup's default and forbid the false
// wordings outright.
const root = fileURLToPath(new URL("../", import.meta.url));
const readme = readFileSync(join(root, "README.md"), "utf8");
const manifest = JSON.parse(readFileSync(join(root, "extension/manifest.json"), "utf8"));
const boundary = readme.slice(readme.indexOf("## The honesty boundary"), readme.indexOf("## Run it"));
const section = (heading) => {
  const from = readme.indexOf(heading);
  const next = readme.indexOf("\n## ", from + heading.length);
  return readme.slice(from, next < 0 ? undefined : next);
};

test("the honesty boundary no longer claims the popup persists nothing", () => {
  assert.doesNotMatch(boundary, /still persists nothing/);
  assert.doesNotMatch(readme, /while the popup still persists nothing/);
});

test("the honesty boundary states the popup's slice-17 persistence, matching the manifest", () => {
  assert.deepEqual(manifest.permissions, ["storage"]);
  assert.match(boundary, /since slice 17 the popup persists/);
  assert.match(boundary, /single\s+`storage` permission/);
});

test("the honesty boundary states the two surfaces' defaults as built (CLAUDE-SHROUD-35, GROK-70 F1)", () => {
  const flat = boundary.replace(/\s+/g, " ");
  // The review page persists only on explicit opt-in.
  assert.match(flat, /review page persists the sealed blob only on explicit opt-in/);
  assert.match(flat, /since slice 11 the review page can persist/);
  // The popup persists BY DEFAULT in the extension storage area,
  // in-memory only as the fallback — not "the same" as the page.
  assert.match(flat, /popup persists the sealed blob by default in the extension's own storage area/);
  assert.match(flat, /in-memory adapter is only its fallback/);
  assert.doesNotMatch(flat, /in-memory adapter by default/);
  assert.doesNotMatch(flat, /popup does the same/);
});

test("the honesty boundary carries no popup-memory-only, never-persists or host-access wording (CLAUDE-SHROUD-35, GROK-70 F3)", () => {
  const flat = boundary.replace(/\s+/g, " ");
  // GROK-70 mutation B5: a contradicting sentence added inside
  // the boundary must fail, not pass beside the pinned phrases.
  assert.doesNotMatch(flat, /popup (keeps|stores|holds|runs)[^.]*in memory only/i);
  assert.doesNotMatch(flat, /popup[^.]*never (writes|persists)/i);
  assert.doesNotMatch(flat, /popup[^.]*memory-only/i);
  assert.doesNotMatch(flat, /persists nothing/);
  // GROK-70 mutation B7: no host-access claim beside the pinned
  // single-permission phrase — the manifest grants none.
  assert.doesNotMatch(flat, /host access/i);
  assert.equal(manifest.host_permissions, undefined);
});

test("the slice-8 section carries its slice-17 as-built note (CLAUDE-SHROUD-35, GROK-70 F2)", () => {
  const s8 = section("## The vault surface in the extension popup (slice 8)");
  // The section's as-built wording claims memory-only storage
  // and no permissions, in the present tense — it may stand only
  // alongside the marker that slice 17 superseded it.
  assert.match(s8, /in-memory storage adapter only/);
  assert.match(s8, /slice 17 gave the popup persistent storage/,
    "a section claiming the popup is memory-only or permissionless must carry its slice-17 marker");
});

test("the Status line names slice 27", () => {
  assert.match(readme, /honesty-boundary persistence-claim correction \(slice 27\)/);
});

test("the Status line names slice 35", () => {
  assert.match(readme, /\(slice 35\)/);
});
