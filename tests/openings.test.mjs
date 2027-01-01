import assert from "node:assert/strict";
import { existsSync, globSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = (path) => readFileSync(join(root, path), "utf8");
const exclude = ["**/node_modules", "**/dist"];
const pages = globSync(["apps/*/index.html", "apps/blackbox/ui/index.html", "sites/nightsage/index.html", "sites/hub/android-prover/index.html"], { cwd: root, exclude })
  .filter((path) => read(path).includes("check-3d.js"));

test("every app with a 3D opening also has it as pictures, for phones that can't draw it", () => {
  assert.equal(pages.length, 22);
  for (const page of pages) {
    const names = read(page).match(/<canvas [^>]*data-pictures="([^"]+)"/)?.[1].split(" ");
    assert.ok(names?.length >= 3 && names[0] === "words", page + " needs data-pictures. Run node shoot-scenes.mjs in sites/world");
    const folder = [join(dirname(page), "public"), dirname(page)].find((path) => existsSync(join(root, path, "scene")));
    for (const name of names) for (const shape of ["tall", "wide"]) assert.ok(existsSync(join(root, folder, "scene", `${name}-${shape}.webp`)), `${page} ${name}-${shape}`);
    // One source for the check, copied to each app.
    assert.equal(read(join(folder, "check-3d.js")), read("sites/world/check-3d.js"), page);
  }
});

test("saving data never hides an opening", () => {
  assert.doesNotMatch(read("sites/world/check-3d.js") + read("sites/hub/index.html"), /saveData/);
});

test("every app on the hub has a poster", () => {
  const hub = read("sites/hub/index.html");
  const slugs = [...hub.matchAll(/class="(?:app|tool|idea) poster" data-project="([^"]+)"/g)].map(([, slug]) => slug);
  assert.equal(slugs.length, [...hub.matchAll(/data-project="/g)].length);
  for (const slug of slugs) {
    assert.ok(hub.includes(`src="./assets/worlds/${slug}.webp"`), slug);
    assert.ok(read("sites/hub/assets/hub.css").includes(`[data-project="${slug}"] { --paper`), slug + " needs its colours in hub.css");
  }
});
