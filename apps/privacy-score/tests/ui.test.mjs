import { sceneHash } from "../../../sites/world/build-tools.mjs";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { DIRECTORY } from "../src/directory.mjs";
import { provesHeading, scoreDirectory } from "../src/score.mjs";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

const ADA = "addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v";
const MIDNIGHT = "mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q";
const DISCLAIMER = "Independent builder — not affiliated with the Midnight Foundation or IOG.";

test("the page carries the exact attribution footer", async () => {
  const html = await read("../index.html");
  assert.ok(html.includes(ADA), "ADA address must be byte-exact");
  assert.ok(html.includes(MIDNIGHT), "Midnight shielded address must be byte-exact");
  assert.ok(html.includes("@kshot9000"));
  assert.ok(html.includes(DISCLAIMER));
});

test("the page states the honesty boundary before any card", async () => {
  const html = await read("../index.html");
  assert.match(html, /Self-assessed from each app's README — not a third-party audit/);
  assert.match(html, /Runs entirely in your browser/);
  assert.match(html, /Preview and Preprod are testnets/);
  assert.match(html, /No external dApp is rated yet/);
});

test("the UI wires the real dataset and scorer and renders with textContent only", async () => {
  const ui = await read("../directory-ui.js");
  assert.match(ui, /from "\.\/src\/directory\.mjs"/);
  assert.match(ui, /from "\.\/src\/score\.mjs"/);
  assert.match(ui, /textContent/);
  assert.match(ui, /createElement/);
  assert.doesNotMatch(ui, /innerHTML/);
  assert.doesNotMatch(ui, /\bfetch\s*\(/);
  assert.doesNotMatch(ui, /XMLHttpRequest|WebSocket/);
});

test("the page loads the UI as a local module with the cache-bust key", async () => {
  const html = await read("../index.html");
  assert.match(html, /src="\.\/directory-ui\.js\?v=5"/);
  assert.match(html, /href="\.\/directory\.css\?v=5"/);
});

test("the scored directory the page renders is sorted best-first and covers every entry", () => {
  const scored = scoreDirectory(DIRECTORY);
  assert.equal(scored.length, DIRECTORY.length);
  assert.ok(scored.length >= 7);
  for (let i = 1; i < scored.length; i++) {
    assert.ok(scored[i - 1].result.score >= scored[i].result.score, "not sorted by score");
  }
  assert.equal(scored[0].result.score, 100, "a local-only app that exposes nothing tops the directory");
});

test("a verified Preview run counts only for the contract version that ran", async () => {
  let checked = 0;
  for (const entry of DIRECTORY) {
    const evidence = await read(`../../../${entry.evidence}`);
    if (!/^\*\*(?:Done — )?verified on Preview \(testnet\)/im.test(evidence)) continue;
    checked++;
    const current = !/current contract[^.]*has not been proven or deployed/i.test(evidence);
    assert.equal(entry.network, current ? "Preview testnet" : "local simulator", entry.id);
  }
  assert.equal(checked, 2, "NightAttest and Silent Gavel record a verified run");
});

test("a contract app's label follows whether its current version ran on Preview", async () => {
  const labels = Object.fromEntries(DIRECTORY.map((entry) => [entry.id, entry.network]));
  for (const id of ["eligibility", "payroll", "nightward", "rosca", "escrow", "nightattest", "silent-gavel"]) {
    assert.match(await read(`../../${id}/README.md`), /The current contract[^.]*has not been proven or deployed/i, id);
    assert.equal(labels[id], "local simulator", id);
  }
  for (const id of ["blackbox"]) {
    assert.match(await read(`../../${id}/README.md`), /completed a \[live run on Preview \(testnet\)\]\(RUNBOOK-LIVE-PREVIEW\.md\)\s+on 2026-11-29/, id);
    assert.equal(labels[id], "Preview testnet", id);
  }
  assert.match(await read("../../veil-vote/README.md"), /Nothing is deployed/);
  assert.equal(labels["veil-vote"], "local simulator");
});

test("an app rated on its testnet run has a record of that run in the repo", async () => {
  for (const id of ["same-price", "renters-pass", "signed-nobody", "underpaid", "veil-vote-cardano"]) {
    const { network, address } = JSON.parse(await read(`../../${id}/live/last-run-preview.json`));
    assert.equal(network, "preview", id);
    assert.ok((await read(`../../${id}/README.md`)).includes(address), id);
    assert.equal(DIRECTORY.find((entry) => entry.id === id).network, "Preview testnet", id);
  }
});

test("every link to an app goes to a page that the hub publishes", async () => {
  const build = await read("../../../scripts/build-idea-pages.mjs");
  const hub = await read("../../../sites/hub/index.html");
  for (const { id, page } of DIRECTORY.filter((entry) => entry.page)) {
    const path = page.replace("https://midnight.kshot.tech/", "");
    const idea = path.match(/^ideas\/([a-z-]+)\/simulator\/$/)?.[1];
    const published = idea
      ? new RegExp(`^  "?${idea}"?: "${id}",$`, "m").test(build)
      : hub.includes(`href="./${path}"`);
    assert.ok(published, `${id}: ${page}`);
  }
});

test("a simulator's card never says that it proves something today", () => {
  for (const { entry, result } of scoreDirectory(DIRECTORY)) {
    const simulated = entry.network === "local simulator";
    assert.equal(/simulated/.test(provesHeading(entry)), simulated, entry.id);
    if (simulated) assert.ok(!result.findings.some((f) => f.startsWith("Proves without revealing")), entry.id);
  }
  assert.ok(DIRECTORY.some((entry) => entry.network === "local simulator" && entry.proves.length > 0));
});

test("every network in the dataset is an option the filter can offer", () => {
  const networks = [...new Set(DIRECTORY.map((entry) => entry.network))];
  assert.ok(networks.includes("local-only"));
  assert.ok(networks.includes("Preview testnet"));
  for (const network of networks) {
    assert.ok(DIRECTORY.some((entry) => entry.network === network && scoreDirectory([entry]).length === 1));
  }
});

test("the page ships its 3D opening, built from the current sources and fed by the real scores", async () => {
  const html = await read("../index.html");
  assert.match(html, /<script src="\.\/check-3d\.js\?v=5"><\/script>/);
  assert.match(html, /src="\.\/opening\.js\?v=5"/);
  assert.match(await read("../opening.js"), /scoreDirectory\(DIRECTORY\)/);
  assert.ok((await read("../scene.js")).slice(0, 160).includes(`(${sceneHash("windows")})`), "Run npm ci && node build-tools.mjs in sites/world");
});
