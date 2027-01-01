import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { sourceHash } from "../sites/world/build.mjs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("the hub's 3D bundle was built from the sources in the repository", () => {
  assert.ok(read("sites/hub/assets/world.js").slice(0, 120).includes(`(${sourceHash()})`), "Run npm ci && npm run build in sites/world");
});

test("every app in the walk has an object in the scene, and a place to see it from", () => {
  const hub = read("sites/hub/index.html");
  const apps = [...hub.matchAll(/<li class="app poster" data-project="([^"]+)"/g)].map(([, slug]) => slug);
  const objects = read("sites/world/src/objects.mjs").split("export const objects")[1];
  const views = read("sites/world/src/world.mjs").split("const views")[1].split("};")[0];
  assert.ok(apps.length >= 14);
  for (const slug of apps) for (const source of [objects, views]) assert.match(source, new RegExp(`(^|[\\s{"])${slug}"?[:,]`), slug);
});
