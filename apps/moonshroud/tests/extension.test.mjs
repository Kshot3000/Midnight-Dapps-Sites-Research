import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");
const ADA = "addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v";
const MIDNIGHT = "mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q";
const DISCLAIMER = "Independent builder — not affiliated with the Midnight Foundation or IOG.";

test("the manifest is a permissionless MV3 shell with no site or wallet access", async () => {
  const m = JSON.parse(await read("../extension/manifest.json"));
  assert.equal(m.manifest_version, 3);
  assert.equal(m.action.default_popup, "popup.html");
  assert.equal(m.permissions, undefined, "shell requests no permissions");
  assert.equal(m.host_permissions, undefined, "shell requests no host access");
  assert.equal(m.content_scripts, undefined, "shell injects nothing into pages");
  assert.equal(m.background, undefined, "shell runs no background worker");
});

test("the popup carries the exact footer and the honest simulated labelling", async () => {
  const html = await read("../extension/popup.html");
  assert.ok(html.includes(ADA));
  assert.ok(html.includes(MIDNIGHT));
  assert.ok(html.includes("@kshot9000"));
  assert.ok(html.includes(DISCLAIMER));
  assert.match(html, /Simulated extension shell — no wallet, no network, no site access/);
  assert.match(html, /does not intercept/);
  assert.match(html, /default is always reject/);
  for (const line of html.split("\n").filter((l) => /Preview|Preprod/.test(l))) {
    assert.match(line, /testnet/i, "unlabelled network: " + line.slice(0, 80));
  }
});

test("the popup wires the real core and samples, textContent only, no network or storage", async () => {
  const js = await read("../extension/popup.js");
  assert.match(js, /from "\.\.\/src\/review\.mjs"/);
  assert.match(js, /from "\.\.\/src\/samples\.mjs"/);
  assert.match(js, /textContent/);
  assert.doesNotMatch(js, /innerHTML/);
  assert.doesNotMatch(js, /\bfetch\s*\(/);
  assert.doesNotMatch(js, /chrome\.storage|localStorage|sessionStorage/);
  assert.doesNotMatch(js, /window\.midnight/);
});

test("the popup runs decisions through the slice-4 mediator and renders its log (CLAUDE-SHROUD-5)", async () => {
  const js = await read("../extension/popup.js");
  assert.match(js, /from "\.\.\/src\/mediate\.mjs"/);
  assert.match(js, /createMediator/);
  assert.match(js, /createSimulatedWallet/);
  assert.match(js, /mediator\.log/);
  assert.doesNotMatch(js, /\bfetch\s*\(/);
  assert.doesNotMatch(js, /chrome\.storage|localStorage|sessionStorage/);
  const html = await read("../extension/popup.html");
  assert.match(html, /src="\.\/popup\.js\?v=2"/);
  assert.match(html, /id="log"/);
  assert.match(html, /simulated mediation layer/);
});
