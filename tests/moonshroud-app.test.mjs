import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { reviewRequest } from "../apps/moonshroud/src/review.mjs";
import { SAMPLE_REQUESTS } from "../apps/moonshroud/src/samples.mjs";

// CLAUDE-SHROUD-1 guards: the Moonshroud slice-1 app exists, carries
// the byte-exact attribution footer, keeps its honesty boundary in
// the README, and its core blocks what it must block.
const root = fileURLToPath(new URL("../", import.meta.url));
const app = "apps/moonshroud/";
const addresses = {
  cardano: "addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
  midnight: "mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
};
const affiliation = "Independent builder — not affiliated with the Midnight Foundation or IOG.";
const read = (path) => readFileSync(join(root, path), "utf8");
const exact = (address) => new RegExp("(?<![\\w-])" + address + "(?![\\w-])");

test("the Moonshroud app files exist", () => {
  for (const f of ["README.md", "package.json", "src/review.mjs", "src/samples.mjs", "tests/review.test.mjs", "index.html", "shroud-ui.js", "shroud.css", "tests/ui.test.mjs", "extension/manifest.json", "extension/popup.html", "extension/popup.js", "extension/popup.css", "tests/extension.test.mjs"]) {
    assert.ok(existsSync(join(root, app + f)), app + f + " is missing");
  }
});

test("the Moonshroud README ends with the byte-exact footer and no personal info", () => {
  const content = read(app + "README.md");
  for (const [network, address] of Object.entries(addresses)) {
    assert.match(content, exact(address), "the " + network + " address must be complete");
  }
  assert.match(content, /@kshot9000\b/);
  assert.ok(content.includes(affiliation));
  assert.doesNotMatch(content, /\bKyle\b/, "no personal names");
});

test("the README keeps the honesty boundary and labels testnets and the simulated status", () => {
  const content = read(app + "README.md");
  assert.match(content, /cannot see — and never claims/);
  assert.match(content, /\*\*invented\*\*/);
  assert.match(content, /local security claim, not on-chain/);
  assert.match(content, /extension\nshell that reviews fixed sample requests only/);
  for (const line of content.split("\n").filter((l) => /Preview|Preprod/.test(l))) {
    assert.match(line, /testnet/i, "unlabelled network: " + line.slice(0, 80));
  }
});

test("the review-screen UI page carries the byte-exact footer and wires the real core (CLAUDE-SHROUD-2)", () => {
  const html = read(app + "index.html");
  for (const [network, address] of Object.entries(addresses)) {
    assert.match(html, exact(address), "the " + network + " address must be complete");
  }
  assert.match(html, /@kshot9000\b/);
  assert.ok(html.includes(affiliation));
  assert.match(html, /Simulated review screen — no wallet, no network, no browser yet/);
  const manifest = JSON.parse(read(app + "extension/manifest.json"));
  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual(manifest.permissions, ["storage"]); // CLAUDE-SHROUD-17: storage only, for popup vault persistence
  const ui = read(app + "shroud-ui.js");
  assert.match(ui, /from "\.\/src\/review\.mjs\?v=12"/);
  assert.match(ui, /from "\.\/src\/samples\.mjs\?v=1"/);
  assert.doesNotMatch(ui, /innerHTML/);
  assert.doesNotMatch(ui, /\bfetch\s*\(/);
});

test("the core blocks non-testnet submissions and unknown methods from the root suite too", () => {
  assert.equal(reviewRequest({ method: "submitTransaction", origin: "https://x.example", network: "mainnet" }).risk, "blocked");
  assert.equal(reviewRequest({ method: "exportSeedPhrase", origin: "https://x.example", network: "preview" }).risk, "blocked");
  assert.ok(SAMPLE_REQUESTS.length >= 6);
});
