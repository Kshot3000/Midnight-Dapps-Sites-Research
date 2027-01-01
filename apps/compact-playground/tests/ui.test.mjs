import { sceneHash } from "../../../sites/world/build-tools.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { BROWSER_DATA } from "../src/browser-data.mjs";
import { loadCatalogue, PORTABLE_PRAGMA, readSnippet } from "../src/catalogue.mjs";

const appRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path) => readFileSync(join(appRoot, path), "utf8");

const ADA = "addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v";
const MIDNIGHT = "mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q";
const DISCLAIMER = "Independent builder — not affiliated with the Midnight Foundation or IOG.";

test("the page carries the exact attribution footer", () => {
  const html = read("index.html");
  assert.ok(html.includes(ADA), "ADA address must be byte-exact");
  assert.ok(html.includes(MIDNIGHT), "Midnight shielded address must be byte-exact");
  assert.ok(html.includes("@kshot9000"));
  assert.ok(html.includes(DISCLAIMER));
});

test("the page states the honesty boundary before the library", () => {
  const html = read("index.html");
  assert.match(html, /not deployed and not audited/);
  assert.match(html, /nothing is compiled or proven here/);
  assert.match(html, /No wallet, no network, no chain/);
  assert.match(html, /reference-only cards \(D4, D5, D9\)/);
});

test("the UI wires the generated browser data and renders with textContent only", () => {
  const ui = read("playground-ui.js");
  assert.match(ui, /from "\.\/src\/browser-data\.mjs\?v=3"/);
  assert.match(ui, /textContent/);
  assert.match(ui, /createElement/);
  assert.doesNotMatch(ui, /innerHTML/);
  assert.doesNotMatch(ui, /\bfetch\s*\(/);
  assert.doesNotMatch(ui, /XMLHttpRequest|WebSocket/);
});

test("the page loads the UI as a local module with the cache-bust key", () => {
  const html = read("index.html");
  assert.match(html, /src="\.\/playground-ui\.js\?v=3"/);
  assert.match(html, /href="\.\/playground\.css\?v=3"/);
});

test("browser data is a faithful snapshot of the catalogue and snippets", () => {
  const catalogue = loadCatalogue();
  assert.equal(BROWSER_DATA.entries.length, catalogue.entries.length);
  assert.equal(BROWSER_DATA.cardCount, catalogue.cardCount);
  for (const entry of catalogue.entries) {
    const snap = BROWSER_DATA.entries.find((e) => e.id === entry.id);
    assert.ok(snap, `browser data missing ${entry.id}`);
    assert.equal(snap.title, entry.title);
    assert.equal(snap.privacy, entry.privacy);
    assert.equal(snap.traps, entry.traps);
    // Only the version line may differ from the snippet file.
    const expected = entry.hasSnippet ? readSnippet(entry).replace("pragma language_version 0.28;", PORTABLE_PRAGMA) : null;
    assert.equal(snap.source, expected, `${entry.id}: snapshot source must match the snippet file`);
  }
  assert.equal(BROWSER_DATA.entries.filter((e) => e.source !== null).length, 51);
  assert.deepEqual(
    BROWSER_DATA.entries.filter((e) => e.source === null).map((e) => e.id),
    ["D4", "D5", "D9"],
  );
});

test("every pattern says what stays private and what can go wrong", () => {
  for (const entry of BROWSER_DATA.entries) {
    assert.ok(entry.privacy.length > 20, `${entry.id}: privacy`);
    assert.ok(entry.traps.length > 20, `${entry.id}: traps`);
  }
});

test("no card says that a sealed field hides its value", () => {
  for (const entry of BROWSER_DATA.entries) {
    const text = [entry.invariant, entry.privacy, entry.traps].join(" ");
    assert.doesNotMatch(text, /hidden value|sealed \(opaque\)|any sealed value/i, entry.id);
  }
});

test("the page ships its 3D opening, built from the current sources, with a brick for each pattern", () => {
  const html = read("index.html");
  assert.match(html, /<script src="\.\/check-3d\.js\?v=3"><\/script>/);
  assert.match(html, /src="\.\/opening\.js\?v=3"/);
  assert.ok(html.includes(`${BROWSER_DATA.entries.length} patterns, one for each brick. ${BROWSER_DATA.entries.filter((e) => e.source !== null).length} come with code`));
  const scene = readFileSync(join(appRoot, "../../sites/world/tools/bricks.mjs"), "utf8");
  const rows = scene.slice(scene.indexOf("const ROWS"), scene.indexOf("const EARS")).match(/"[a-z]"/g).length;
  assert.equal(rows + 2 + 5 + 5, BROWSER_DATA.entries.length, "two ears, and five bricks in each arm");
  assert.ok(read("scene.js").slice(0, 160).includes(`(${sceneHash("bricks")})`), "Run npm ci && node build-tools.mjs in sites/world");
});
