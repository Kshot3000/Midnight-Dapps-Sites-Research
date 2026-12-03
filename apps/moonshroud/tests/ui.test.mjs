import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { reviewRequest } from "../src/review.mjs";
import { SAMPLE_REQUESTS } from "../src/samples.mjs";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

const ADA = "addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v";
const MIDNIGHT = "mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q";
const DISCLAIMER = "Independent builder — not affiliated with the Midnight Foundation or IOG.";

test("every sample the UI offers reviews cleanly through the real core", () => {
  assert.ok(SAMPLE_REQUESTS.length >= 6);
  for (const s of SAMPLE_REQUESTS) {
    const r = reviewRequest(s.request);
    assert.equal(r.defaultAction, "reject", s.id);
    assert.ok(["low", "medium", "high", "blocked"].includes(r.risk), s.id);
  }
});

test("the page carries the exact attribution footer", async () => {
  const html = await read("../index.html");
  assert.ok(html.includes(ADA), "ADA address must be byte-exact");
  assert.ok(html.includes(MIDNIGHT), "Midnight shielded address must be byte-exact");
  assert.ok(html.includes("@kshot9000"));
  assert.ok(html.includes(DISCLAIMER));
});

test("the page states the simulation and the honesty boundary before any result", async () => {
  const html = await read("../index.html");
  assert.match(html, /Simulated review screen — no wallet, no network, no browser yet/);
  assert.match(html, /default is always reject/);
  assert.match(html, /cannot see what you type, paste or upload/);
  assert.match(html, /invented surface/);
  for (const line of html.split("\n").filter((l) => /Preview|Preprod/.test(l))) {
    assert.match(line, /testnet/i, "unlabelled network: " + line.slice(0, 80));
  }
});

test("the UI wires the real reviewer and samples, rendering with textContent only", async () => {
  const ui = await read("../shroud-ui.js");
  assert.match(ui, /from "\.\/src\/review\.mjs\?v=14"/);
  assert.match(ui, /from "\.\/src\/samples\.mjs\?v=2"/);
  assert.match(ui, /textContent/);
  assert.doesNotMatch(ui, /innerHTML/);
  assert.doesNotMatch(ui, /\bfetch\s*\(/);
  assert.doesNotMatch(ui, /XMLHttpRequest|WebSocket/);
});

test("the page loads the UI as a local module with the cache-bust key", async () => {
  const html = await read("../index.html");
  assert.match(html, /src="\.\/shroud-ui\.js\?v=23"/);
  assert.match(html, /href="\.\/shroud\.css\?v=4"/);
});

test("the page reviews a pasted request locally and never mediates it (CLAUDE-SHROUD-39)", async () => {
  const html = await read("../index.html");
  assert.match(html, /id="custom-request-text"/);
  assert.match(html, /id="custom-review-button"/);
  assert.match(html, /id="custom-review-error"/);
  assert.match(html, /never forwarded — the approve \/ reject mediation runs on the fixed samples only/);
  const ui = await read("../shroud-ui.js");
  // The pasted text is parsed and run through the same core...
  assert.match(ui, /JSON\.parse\(customText\.value\)/);
  assert.match(ui, /review = reviewRequest\(parsed\)/);
  // ...and the custom path clears the current sample BEFORE rendering,
  // so decide() can never act on a pasted request.
  const customBody = ui.slice(ui.indexOf("function reviewCustom()"), ui.indexOf("customButton.addEventListener"));
  assert.ok(customBody.indexOf("currentSample = null") !== -1, "custom review clears the current sample");
  assert.ok(customBody.indexOf("currentSample = null") < customBody.indexOf("renderReview(review)"), "the sample is cleared before the review renders");
  assert.doesNotMatch(customBody, /mediator\.request/);
  assert.match(customBody, /not valid JSON/);
});

test("showing a sample hides a stale custom-review error line (CLAUDE-SHROUD-51, GROK-78 F1)", async () => {
  const ui = await read("../shroud-ui.js");
  const showBody = ui.slice(ui.indexOf("function showReview(sample)"), ui.indexOf("\n}\n", ui.indexOf("function showReview(sample)")) + 2);
  assert.match(showBody, /customError\.hidden = true;/);
  assert.ok(showBody.indexOf("customError.hidden = true") < showBody.indexOf("renderReview("),
    "the error line is hidden before the sample review renders");
});

test("the UI runs decisions through the slice-4 mediator and renders its log (CLAUDE-SHROUD-5)", async () => {
  const ui = await read("../shroud-ui.js");
  assert.match(ui, /from "\.\/src\/mediate\.mjs\?v=6"/);
  assert.match(ui, /createMediator/);
  assert.match(ui, /createSimulatedWallet/);
  assert.match(ui, /mediator\.log/);
  assert.doesNotMatch(ui, /\bfetch\s*\(/);
  const html = await read("../index.html");
  assert.match(html, /id="mediation-log"/);
  assert.match(html, /Mediation log \(simulated\)/);
  assert.match(html, /simulated mediation layer/);
});

test("the popup UI carries the same identifying header and log line as the page (CLAUDE-SHROUD-103)", async () => {
  const popup = await read("../extension/popup.js");
  assert.match(popup, /import \{ reviewRequest, networkLabel \} from "\.\/src\/review\.mjs\?v=14"/, "the popup names networks through the core's networkLabel");
  assert.match(popup, /\$\{r\.method\} from \$\{r\.origin \?\? "\(no origin\)"\} on \$\{networkLabel\(r\.network, "\(no network\)"\)\}/, "the popup review carries a header naming method, origin and network label");
  assert.match(popup, /\$\{e\.method\} from \$\{e\.origin \?\? "\(no origin\)"\} on \$\{networkLabel\(e\.network, "\(no network\)"\)\}/, "the popup mediation log names method, origin and network label");
  assert.doesNotMatch(popup, /\$\{e\.network \?\?/, "the raw network is never interpolated into the popup log");
  assert.doesNotMatch(popup, /\$\{r\.network \?\?/, "the raw network is never interpolated into the popup header");
});

test("the page UI names networks by the core's networkLabel, never raw coercion (CLAUDE-SHROUD-102)", async () => {
  const ui = await read("../shroud-ui.js");
  assert.match(ui, /import \{ reviewRequest, networkLabel \} from "\.\/src\/review\.mjs\?v=14"/);
  assert.match(ui, /on \$\{networkLabel\(review\.network, "\(no network\)"\)\}/, "the review header names the network by its label");
  assert.match(ui, /on \$\{networkLabel\(entry\.network, "\(no network\)"\)\}/, "the mediation log names the network by its label");
  assert.doesNotMatch(ui, /\$\{review\.network \?\?/, "the raw network is never interpolated into the header");
  assert.doesNotMatch(ui, /\$\{entry\.network \?\?/, "the raw network is never interpolated into the log");
});
