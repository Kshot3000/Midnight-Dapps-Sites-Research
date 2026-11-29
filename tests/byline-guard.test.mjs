// Byline guard (Kyle's order, 2026-11-29): public surfaces credit the
// work to "kshot" — the owner's full name never appears as a byline on
// anything the public reads. Scans the Pages sources (sites/), every
// app's shipped files (apps/), the repo README, and the research
// briefs. Internal records (council/, tests/, .github/) are out of
// scope: board history records what was asked and decided, verbatim.
// If this fails, replace the full name with "kshot" — do not weaken
// the guard to make it pass.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname;
const NAME = /Kyle\s+Cox/i;
const TEXT_EXT = new Set([".html", ".md", ".mjs", ".js", ".css", ".json", ".txt"]);

function* walk(dir) {
  for (const entry of readdirSync(dir)) {
    if (entry === "node_modules" || entry === "managed" || entry.startsWith(".")) continue;
    const p = join(dir, entry);
    if (statSync(p).isDirectory()) yield* walk(p);
    else if ([...TEXT_EXT].some((e) => entry.endsWith(e))) yield p;
  }
}

test("no full-name byline on public surfaces (credit is 'kshot')", () => {
  const offenders = [];
  const targets = [
    ...walk(join(ROOT, "sites")),
    ...walk(join(ROOT, "apps")),
    ...walk(join(ROOT, "research")),
    join(ROOT, "README.md"),
  ];
  for (const file of targets) {
    const content = readFileSync(file, "utf8");
    if (NAME.test(content)) offenders.push(file.replace(ROOT, ""));
  }
  assert.deepEqual(offenders, [], `full name found in: ${offenders.join(", ")} — credit the work to "kshot"`);
});
