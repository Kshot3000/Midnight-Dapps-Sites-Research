import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// GROK-61: guards for research/moonshroud-fixes-qa.md. Values come
// from the project brief and the Moonshroud source, independently of the brief file.
const root = fileURLToPath(new URL("../", import.meta.url));
const briefPath = "research/moonshroud-fixes-qa.md";
const addresses = {
  cardano: "addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
  midnight: "mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
};
const affiliation = "Independent builder — not affiliated with the Midnight Foundation or IOG.";
const read = (path) => readFileSync(join(root, path), "utf8");
const brief = () => read(briefPath);
const exact = (address) => new RegExp("(?<![\\w-])" + address + "(?![\\w-])");
const code = (path) => read(path).split("\n").filter((l) => !/^\s*\/\//.test(l)).join("\n");
const review = "apps/moonshroud/src/review.mjs";
const mediate = "apps/moonshroud/src/mediate.mjs";

test("the Moonshroud fixes QA brief exists and has exactly one row in the research reading guide and the launch audit", () => {
  assert.ok(existsSync(join(root, briefPath)), briefPath + " is missing");
  const rows = [...read("research/README.md").matchAll(/^\| \[`moonshroud-fixes-qa\.md`\]\(moonshroud-fixes-qa\.md\) \(GROK-61\)/gm)];
  assert.equal(rows.length, 1);
  const audit = [...read("research/launch-audit.md").matchAll(/^\| `research\/moonshroud-fixes-qa\.md` \(GROK-61\) \|/gm)];
  assert.equal(audit.length, 1);
});

test("the brief ends with the byte-exact footer, says Tip and has no personal info", () => {
  const content = brief();
  for (const [network, address] of Object.entries(addresses)) {
    assert.match(content, exact(address), "the " + network + " address must be complete");
  }
  const footer = content.slice(content.lastIndexOf("\n---\n"));
  assert.ok(footer.includes("- **Cardano (ADA):** " + addresses.cardano + "\n"));
  assert.ok(footer.includes("- **Midnight (shielded):** " + addresses.midnight + "\n"));
  assert.match(footer, /@kshot9000\b/);
  assert.ok(footer.includes(affiliation));
  assert.match(content, /\bTip\b/);
  assert.doesNotMatch(content, /\bDonate\b/);
  assert.doesNotMatch(content, /\bKyle\b/, "no personal names");
  assert.doesNotMatch(content, /[\w.+-]+@[\w-]+\.[a-z]{2,}/i, "no email address");
  assert.doesNotMatch(content, /:6300\b/, "proof server is :6301 only");
});

test("every Preview or Preprod mention is labelled testnet, pins match, simulated is labelled and no live run is claimed", () => {
  const content = brief();
  for (const line of content.split("\n").filter((l) => /Preview|Preprod/.test(l))) {
    assert.match(line, /testnet/i, "unlabelled network: " + line.slice(0, 80));
  }
  for (const pin of ["0.36.1", "0.28.0", "0.21.0", "5.0.1", "2.0.1", "4.1.0", "9.0.2", "4.4.101", "ledger 9"]) {
    assert.ok(content.includes(pin), pin);
  }
  assert.doesNotMatch(content, /Compact 0\.3[0-57-9]\b|DApp Connector (?!4\.1\.0)\d/);
  assert.ok(content.includes("No live Preview (testnet) run exists for it and none is claimed."));
  assert.match(content, /a \*\*simulated\*\* request reviewer and a \*\*simulated\*\* mediation layer in front of a simulated wallet stub/);
  assert.match(content, /@midnight-ntwrk\/dapp-connector-api-4\.1\.0\.tgz/);
});

test("the brief is proposal-only, numbers findings and fixes, and has a NOT verified section", () => {
  const content = brief();
  assert.match(content, /proposals? only/i);
  assert.match(content, /^## 6\. Fix list/m);
  const fixes = [...content.matchAll(/^(\d+)\. \*\*File:\*\*/gm)].map((m) => Number(m[1]));
  assert.ok(fixes.length >= 5);
  assert.deepEqual(fixes, fixes.map((_, i) => i + 1));
  const findings = [...content.matchAll(/^\| F(\d+) \| (High|Medium|Low) \|/gm)];
  assert.ok(findings.length >= 1);
  assert.deepEqual(findings.map((m) => Number(m[1])), findings.map((_, i) => i + 1));
  const count = (level) => findings.filter((m) => m[2] === level).length;
  const summary = findings.length + " findings: " + count("High") + " High, " + count("Medium") + " Medium, " + count("Low") + " Low.";
  assert.ok(content.includes(summary), "summary must read: " + summary);
  const notVerified = content.match(/^## NOT verified\n([\s\S]*?)(?=^## |^---$)/m);
  assert.ok(notVerified, "needs a NOT verified section");
  for (const topic of [/wallet/i, /proof server/i, /testnet/i, /browser/i, /real mediation/i, /audit/i]) assert.match(notVerified[1], topic);
});

test("the manifest, the bundled copies and the review core still hold the boundaries the brief marks PASS", () => {
  const manifest = JSON.parse(read("apps/moonshroud/extension/manifest.json"));
  assert.equal(manifest.manifest_version, 3);
  // CLAUDE-SHROUD-17 flip: the manifest now declares exactly one
  // permission, "storage", for popup vault persistence — the other
  // keys stay undeclared.
  assert.deepEqual(manifest.permissions, ["storage"], "manifest declares storage only");
  for (const key of ["host_permissions", "optional_permissions", "content_scripts", "background"]) {
    assert.equal(manifest[key], undefined, "manifest must not declare " + key);
  }
  // Every bundled copy is byte-identical to its src/ source (C9).
  for (const name of ["review.mjs", "samples.mjs", "mediate.mjs", "vault.mjs", "backup.mjs"]) {
    assert.equal(read("apps/moonshroud/extension/src/" + name), read("apps/moonshroud/src/" + name), name);
  }
  for (const f of ["apps/moonshroud/extension/popup.js", "apps/moonshroud/extension/popup-vault.js"]) {
    const src = code(f);
    // CLAUDE-SHROUD-17 flip: popup-vault.js may touch chrome.storage only.
    const ban = f.endsWith("popup-vault.js")
      ? /window\.midnight|innerHTML|\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon/
      : /window\.midnight|chrome\.|innerHTML|\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon/;
    assert.doesNotMatch(src, ban, f);
    assert.doesNotMatch(src, /from\s+"\.\.\//, f + " must import only inside the extension root");
  }
  const core = code(review);
  // Real lookup, old names gone, connect shares no address (C2, C4, C5).
  assert.match(core, /Object\.hasOwn\(REVIEWERS, req\.method\)/);
  for (const old of ["balanceTransaction", "transferTransaction", "proveTransaction"]) assert.ok(!core.includes(old), old);
  assert.match(core, /export const CONNECTOR_VERSION = "4\.1\.0";/);
  // The mediator snapshots before review and logs a throwing decider (C10, C11).
  const med = code(mediate);
  assert.match(med, /reviewed = structuredClone\(req\);\s*review = reviewRequest\(reviewed\);/);
  assert.match(med, /entry\.decision = "error";/);
  assert.match(med, /return Object\.freeze\(entries\.slice\(\)\);/);
});

test("F1, F2 and F4 stay honest: they are listed exactly while the code still behaves as probed", () => {
  const content = brief();
  // F1 is open while the no-origin checks only catch null / undefined.
  const f1Open = /if \(req\.origin == null\) \{\s*r\.warnings\.push\("no origin at all/.test(code(review));
  assert.equal(/^\| F1 \| Low \| `apps\/moonshroud\/src\/review\.mjs:228-230, 265-267, 281`/m.test(content), f1Open);
  // F2 is open while the snapshot and review run outside any try that logs.
  const f2Open = /async request\(req\) \{\s*const reviewed = structuredClone\(req\);/.test(code(mediate));
  assert.equal(/^\| F2 \| Low \| `apps\/moonshroud\/src\/mediate\.mjs:67-68`/m.test(content), f2Open);
  // F4 is open while the decider gets the returned review object and the wallet the snapshot itself.
  const f4Open = /await decide\(review, /.test(code(mediate)) && /await wallet\.handle\(reviewed\)/.test(code(mediate));
  assert.equal(/^\| F4 \| Low \| `apps\/moonshroud\/src\/mediate\.mjs:63-66, 85, 101`/m.test(content), f4Open);
});
