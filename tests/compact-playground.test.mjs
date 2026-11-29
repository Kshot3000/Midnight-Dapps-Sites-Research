import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// CLAUDE-PLAY-1: guards for apps/compact-playground (backlog idea #9).
const root = fileURLToPath(new URL("../", import.meta.url));
const appReadme = "apps/compact-playground/README.md";
const cataloguePath = "apps/compact-playground/catalogue.json";
const addresses = {
  cardano: "addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
  midnight: "mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
};
const affiliation = "Independent builder — not affiliated with the Midnight Foundation or IOG.";

test("the compact playground catalogue exists and covers the full HERMES-6 wave", () => {
  assert.ok(existsSync(join(root, cataloguePath)), cataloguePath + " is missing");
  const catalogue = JSON.parse(readFileSync(join(root, cataloguePath), "utf8"));
  assert.equal(catalogue.cardCount, 54);
  assert.equal(catalogue.snippetCount, 51);
  assert.equal(catalogue.toolchain.compactc, "0.36.1");
  assert.equal(catalogue.toolchain.language, "0.28.0");
});

test("the app README carries both exact addresses, @kshot9000 and the independence line", () => {
  const content = readFileSync(join(root, appReadme), "utf8");
  for (const [network, address] of Object.entries(addresses)) {
    assert.match(content, new RegExp("(?<![\\w-])" + address + "(?![\\w-])"), "the " + network + " address must be complete");
  }
  assert.match(content, /@kshot9000\b/);
  assert.ok(content.includes(affiliation));
});

test("the README keeps the honest scope: pattern cores, reference-only cards, no wallet/proof/network claims", () => {
  const content = readFileSync(join(root, appReadme), "utf8");
  assert.match(content, /pattern cores trimmed to compile standalone/);
  assert.match(content, /reference-only/);
  assert.match(content, /Nothing here connects a wallet, generates a proof, or touches a\s+network/);
});
