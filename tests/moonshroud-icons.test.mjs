import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// GROK-77: the Midnight symbol and the original Moonshroud icon are
// local SVG (and PNG) assets. They must stay in the tree, stay free
// of external fetches, and the two copies (review-page assets/ and
// the self-contained extension icons/) must match byte for byte.
const root = fileURLToPath(new URL("../", import.meta.url));
const read = (path) => readFileSync(join(root, path), "utf8");
const readBin = (path) => readFileSync(join(root, path));

const SVGS = [
  "apps/moonshroud/assets/midnight-symbol.svg",
  "apps/moonshroud/assets/moonshroud-icon.svg",
  "apps/moonshroud/extension/icons/midnight-symbol.svg",
  "apps/moonshroud/extension/icons/moonshroud-icon.svg",
];

const PNGS = [16, 32, 48, 128].flatMap((size) => [
  `apps/moonshroud/assets/moonshroud-icon-${size}.png`,
  `apps/moonshroud/extension/icons/moonshroud-${size}.png`,
]);

test("Moonshroud SVG marks exist, are SVG, and have no external references", () => {
  for (const path of SVGS) {
    assert.ok(existsSync(join(root, path)), path + " is missing");
    const svg = read(path);
    assert.match(svg, /<svg\b/, path);
    assert.match(svg, /viewBox="0 0 128 128"/, path);
    assert.doesNotMatch(svg, /<script\b/i, path + " must not contain a script");
    assert.doesNotMatch(svg, /<foreignObject\b/i, path);
    assert.doesNotMatch(svg, /<image\b/i, path);
    assert.doesNotMatch(svg, /@import/, path);
    assert.doesNotMatch(svg, /\b(?:href|xlink:href)="https?:/i, path);
    assert.doesNotMatch(svg, /\bsrc="https?:/i, path);
    // xmlns="http://www.w3.org/2000/svg" is a namespace, not a fetch.
    const withoutNs = svg.replaceAll("http://www.w3.org/2000/svg", "");
    assert.doesNotMatch(withoutNs, /https?:\/\//, path + " has a non-namespace URL");
  }
});

test("the review-page and extension copies of each SVG mark are byte-identical", () => {
  assert.equal(
    read("apps/moonshroud/assets/midnight-symbol.svg"),
    read("apps/moonshroud/extension/icons/midnight-symbol.svg"),
  );
  assert.equal(
    read("apps/moonshroud/assets/moonshroud-icon.svg"),
    read("apps/moonshroud/extension/icons/moonshroud-icon.svg"),
  );
});

test("Moonshroud icon PNG exports exist at 16, 32, 48 and 128", () => {
  for (const path of PNGS) {
    const buf = readBin(path);
    assert.ok(buf.length > 8, path + " is empty");
    assert.equal(buf.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", path + " is not a PNG");
  }
});

test("the review page and the popup inline both marks, and the page has a local favicon", () => {
  const page = read("apps/moonshroud/index.html");
  const popup = read("apps/moonshroud/extension/popup.html");
  for (const html of [page, popup]) {
    assert.match(html, /class="icon-moonshroud"/);
    assert.match(html, /class="icon-midnight"/);
    assert.match(html, /Built for Midnight/);
    assert.match(html, /Independent builder — not affiliated with the Midnight Foundation or IOG/);
    assert.doesNotMatch(html, /src="https?:/);
    assert.doesNotMatch(html, /href="https:\/\/(?!github\.com\/Kshot3000\/)/);
  }
  assert.match(page, /rel="icon" href="\.\/assets\/moonshroud-icon\.svg"/);
  assert.match(page, /rel="icon" href="\.\/assets\/moonshroud-icon-32\.png"/);
});

test("the extension manifest points at the local PNG icons only", () => {
  const manifest = JSON.parse(read("apps/moonshroud/extension/manifest.json"));
  assert.deepEqual(manifest.icons, {
    "16": "icons/moonshroud-16.png",
    "32": "icons/moonshroud-32.png",
    "48": "icons/moonshroud-48.png",
    "128": "icons/moonshroud-128.png",
  });
  assert.deepEqual(manifest.action.default_icon, {
    "16": "icons/moonshroud-16.png",
    "32": "icons/moonshroud-32.png",
  });
  assert.deepEqual(manifest.permissions, ["storage"]);
});
