import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { sceneHash } from "../sites/world/build-tools.mjs";

const read = (file) => readFileSync(new URL(`../sites/hub/android-prover/${file}`, import.meta.url), "utf8");

test("the Android prover page ships its 3D phone, built from the current source", () => {
  assert.match(read("index.html"), /<div class="opening" id="hero">/);
  assert.match(read("launch.js"), /import\("\.\/scene\.js\?v=/);
  assert.ok(read("scene.js").slice(0, 160).includes(`(${sceneHash("phone")})`), "Run npm ci && node build-tools.mjs in sites/world");
});

test("the page says what the phone did and what the app can't do", () => {
  const page = read("index.html");
  for (const text of ["3,754,184", "1.6 s", "The app holds no keys, signs nothing and sends nothing.", "You move the data by hand"]) assert.ok(page.includes(text), text);
  // The 3D phone shows the same numbers as the page.
  const scene = readFileSync(new URL("../sites/world/tools/phone.mjs", import.meta.url), "utf8");
  for (const text of ["3,754,184", "9.0.2"]) assert.ok(scene.includes(text) && page.includes(text), text);
});
