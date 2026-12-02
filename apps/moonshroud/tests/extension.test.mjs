import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");
const ADA = "addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v";
const MIDNIGHT = "mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q";
const DISCLAIMER = "Independent builder — not affiliated with the Midnight Foundation or IOG.";

test("the manifest is an MV3 shell whose only permission is storage (CLAUDE-SHROUD-17), with no site or wallet access", async () => {
  const m = JSON.parse(await read("../extension/manifest.json"));
  assert.equal(m.manifest_version, 3);
  assert.equal(m.action.default_popup, "popup.html");
  // Slice 17 flip: the manifest's first permission, taken deliberately
  // for popup vault persistence — exactly ["storage"], nothing else.
  assert.deepEqual(m.permissions, ["storage"], "shell requests storage and nothing else");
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
  assert.match(js, /from "\.\/src\/review\.mjs\?v=12"/);
  assert.match(js, /from "\.\/src\/samples\.mjs\?v=1"/);
  assert.match(js, /textContent/);
  assert.doesNotMatch(js, /innerHTML/);
  assert.doesNotMatch(js, /\bfetch\s*\(/);
  assert.doesNotMatch(js, /chrome\.storage|localStorage|sessionStorage/);
  assert.doesNotMatch(js, /window\.midnight/);
});

test("the popup runs decisions through the slice-4 mediator and renders its log (CLAUDE-SHROUD-5)", async () => {
  const js = await read("../extension/popup.js");
  assert.match(js, /from "\.\/src\/mediate\.mjs\?v=2"/);
  assert.match(js, /createMediator/);
  assert.match(js, /createSimulatedWallet/);
  assert.match(js, /mediator\.log/);
  assert.doesNotMatch(js, /\bfetch\s*\(/);
  assert.doesNotMatch(js, /chrome\.storage|localStorage|sessionStorage/);
  const html = await read("../extension/popup.html");
  assert.match(html, /src="\.\/popup\.js\?v=17"/);
  assert.match(html, /id="log"/);
  assert.match(html, /simulated mediation layer/);
});

test("the extension package is self-contained: every import resolves inside extension/ and bundled sources match src/ byte for byte (CLAUDE-SHROUD-10, GROK-58 F1/F6)", async () => {
  const { readdir, readFile: rf } = await import("node:fs/promises");
  const extRoot = new URL("../extension/", import.meta.url);
  for (const f of ["popup.js", "popup-vault.js"]) {
    const js = await rf(new URL(f, extRoot), "utf8");
    for (const m of js.matchAll(/from\s+"(\.[^"]+)"/g)) {
      // CLAUDE-SHROUD-48 (GROK-74 F7): imports may carry a ?v=
      // cache key — the FILE it names must still resolve inside
      // the package, so strip the query before resolving.
      const target = new URL(m[1].split("?")[0], new URL(f, extRoot));
      assert.ok(target.href.startsWith(extRoot.href), f + " imports outside the extension root: " + m[1]);
      await rf(target, "utf8"); // must exist inside the package
    }
  }
  // The bundled set is derived, never hard-coded (CLAUDE-SHROUD-16,
  // GROK-61 F3): every file actually present under extension/src/ is
  // byte-compared with its src/ source (a stale extra with no source
  // fails the read), and the set must equal the transitive closure of
  // the src/ modules the popup entry points import — so a newly
  // bundled module is drift-guarded the moment it lands.
  const bundledNames = (await readdir(new URL("src/", extRoot))).filter((n) => n.endsWith(".mjs")).sort();
  const needed = new Set();
  const queue = [];
  for (const f of ["popup.js", "popup-vault.js"]) {
    const js = await rf(new URL(f, extRoot), "utf8");
    // CLAUDE-SHROUD-48: strip any ?v= cache key — the bundled set
    // is the set of FILES, not of versioned URLs.
    for (const m of js.matchAll(/from\s+"\.\/src\/([^"]+)"/g)) queue.push(m[1].split("?")[0]);
  }
  while (queue.length > 0) {
    const name = queue.pop();
    if (needed.has(name)) continue;
    needed.add(name);
    const src = await rf(new URL("../src/" + name, import.meta.url), "utf8");
    for (const m of src.matchAll(/from\s+"\.\/([^"]+)"/g)) queue.push(m[1]);
  }
  assert.deepEqual(bundledNames, [...needed].sort(), "extension/src/ must bundle exactly the modules the popup imports (directly or transitively)");
  for (const name of bundledNames) {
    const bundled = await rf(new URL("src/" + name, extRoot), "utf8");
    const source = await rf(new URL("../src/" + name, import.meta.url), "utf8");
    assert.equal(bundled, source, "extension/src/" + name + " drifted from src/" + name + " — run scripts/sync-extension-src.mjs");
  }
});

test("the popup reviews a pasted request locally and never mediates it (CLAUDE-SHROUD-41)", async () => {
  const html = await read("../extension/popup.html");
  assert.match(html, /id="custom-request-text"/);
  assert.match(html, /id="custom-review-button"/);
  assert.match(html, /id="custom-review-error"/);
  assert.match(html, /never forwarded — the approve \/ reject mediation runs on the fixed samples only/);
  const js = await read("../extension/popup.js");
  // The pasted text is parsed and run through the same core...
  assert.match(js, /JSON\.parse\(customText\.value\)/);
  assert.match(js, /review = reviewRequest\(parsed\)/);
  // ...and the custom path clears the decision buttons BEFORE the
  // reviewed-only note renders, so no button can act on a pasted
  // request, and the mediator is never touched on this path.
  const customBody = js.slice(js.indexOf("function reviewCustom()"), js.indexOf("customButton.addEventListener"));
  assert.ok(customBody.indexOf("decisionEl.replaceChildren()") !== -1, "custom review clears the decision buttons");
  assert.ok(customBody.indexOf("decisionEl.replaceChildren()") < customBody.indexOf("reviewed only"), "the buttons are cleared before the note renders");
  assert.doesNotMatch(customBody, /mediator\.request/);
  assert.match(customBody, /not valid JSON/);
  assert.match(customBody, /not a reviewable request/);
});
