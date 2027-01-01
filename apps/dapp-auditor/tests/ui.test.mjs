import { sceneHash } from "../../../sites/world/build-tools.mjs";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { auditContract } from "../src/auditor.mjs";
import { CLEAN_SAMPLE, LEAKY_SAMPLE, TWO_FILE_SAMPLE, FAKE_OWNER_SAMPLE } from "../src/samples.mjs";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

const ADA = "addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v";
const MIDNIGHT = "mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q";
const DISCLAIMER = "Independent builder — not affiliated with the Midnight Foundation or IOG.";

test("the credential sample keeps its secrets private and proves with them", () => {
  const r = auditContract(CLEAN_SAMPLE.source, CLEAN_SAMPLE.name);
  assert.deepEqual(r.warnings, []);
  assert.ok(r.keepPrivate.includes("holderSecret"));
  assert.ok(r.keepPrivate.includes("issuerSecret"));
  assert.ok(r.prove.some((p) => p.circuit === "present"));
});

test("the leaky sample trips every warning shape", () => {
  const r = auditContract(LEAKY_SAMPLE.source, LEAKY_SAMPLE.name);
  const kinds = r.warnings.map((w) => w.kind).sort();
  assert.deepEqual(kinds, ["guessable-hash", "possible-raw-witness-to-ledger", "witness-disclosed"]);
  assert.deepEqual(r.keepPrivate, []);
  assert.deepEqual(r.inputs, [
    { circuit: "unlock", name: "password", status: "public" },
    { circuit: "sealVote", name: "vote", status: "guessable", publishedSalt: r.inputs[1].publishedSalt },
    { circuit: "sealVote", name: "salt", status: "public" },
  ]);
  assert.match(r.inputs[1].publishedSalt, /hash of input vote of circuit sealVote public.*mixed with input salt of circuit sealVote/);
});

test("the two-file sample leaks only through the file it imports", () => {
  const { name, source, files } = TWO_FILE_SAMPLE;
  const r = auditContract(source, name, { files });
  assert.deepEqual(r.warnings.map((w) => `${w.kind}:${w.circuit}`), ["witness-disclosed:SampleRoster.leave"]);
  assert.deepEqual(r.trails, [{ witness: "memberCode", circuits: ["join", "leave"] }]);
  assert.deepEqual(r.filesRead, ["SampleRoster.compact"]);
  assert.deepEqual(r.unseenImports, []);
});

test("the fake-owner sample leaks nothing but has an owner check anyone can pass", () => {
  const r = auditContract(FAKE_OWNER_SAMPLE.source, FAKE_OWNER_SAMPLE.name);
  assert.deepEqual(r.warnings.map((w) => `${w.kind}:${w.circuit}`), ["caller-can-be-faked:onlyOwner"]);
  assert.match(r.warnings[0].detail, /Circuits pause, handOver rely on it/);
});

test("the page carries the exact attribution footer", async () => {
  const html = await read("../index.html");
  assert.ok(html.includes(ADA), "ADA address must be byte-exact");
  assert.ok(html.includes(MIDNIGHT), "Midnight shielded address must be byte-exact");
  assert.ok(html.includes("@kshot9000"));
  assert.ok(html.includes(DISCLAIMER));
});

test("the page states the honesty boundary before any result", async () => {
  const html = await read("../index.html");
  assert.match(html, /Static heuristic read — not a security proof/);
  assert.match(html, /Runs entirely in your browser/);
  assert.match(html, /not a security proof/i);
});

test("the UI wires the real analyser and renders with textContent only", async () => {
  const ui = await read("../auditor-ui.js");
  assert.match(ui, /from "\.\/src\/auditor\.mjs"/);
  assert.match(ui, /from "\.\/src\/samples\.mjs"/);
  assert.match(ui, /textContent/);
  assert.doesNotMatch(ui, /innerHTML/);
  assert.doesNotMatch(ui, /\bfetch\s*\(/);
  assert.doesNotMatch(ui, /XMLHttpRequest|WebSocket/);
});

test("the page loads the UI as a local module with the cache-bust key", async () => {
  const html = await read("../index.html");
  assert.match(html, /src="\.\/auditor-ui\.js\?v=11"/);
  assert.match(html, /href="\.\/auditor\.css\?v=11"/);
});

test("the page ships its 3D opening, built from the current sources", async () => {
  const html = await read("../index.html");
  assert.match(html, /<script src="\.\/check-3d\.js\?v=11"><\/script>/);
  assert.match(html, /src="\.\/opening\.js\?v=11"/);
  assert.ok((await read("../scene.js")).slice(0, 160).includes(`(${sceneHash("sorter")})`), "Run npm ci && node build-tools.mjs in sites/world");
});
