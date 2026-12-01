import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// GROK-69: guards for research/moonshroud-cache-validation-qa.md. Values come
// from the project brief and the Moonshroud source, independently of the brief file.
const root = fileURLToPath(new URL("../", import.meta.url));
const briefPath = "research/moonshroud-cache-validation-qa.md";
const addresses = {
  cardano: "addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
  midnight: "mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
};
const affiliation = "Independent builder — not affiliated with the Midnight Foundation or IOG.";
const read = (path) => readFileSync(join(root, path), "utf8");
const brief = () => read(briefPath);
const exact = (address) => new RegExp("(?<![\\w-])" + address + "(?![\\w-])");
const code = (path) => read(path).split("\n").filter((l) => !/^\s*\/\//.test(l)).join("\n");
const body = (src, start) => {
  const from = src.indexOf(start);
  const rest = src.slice(from + start.length);
  const next = rest.search(/\n(async )?function /);
  return src.slice(from, next < 0 ? undefined : from + start.length + next);
};
const guardPath = "tests/moonshroud-cache-keys.test.mjs";
const popup = "apps/moonshroud/extension/popup-vault.js";

test("the Moonshroud cache + validation QA brief exists and has exactly one row in the research reading guide and the launch audit", () => {
  assert.ok(existsSync(join(root, briefPath)), briefPath + " is missing");
  const rows = [...read("research/README.md").matchAll(/^\| \[`moonshroud-cache-validation-qa\.md`\]\(moonshroud-cache-validation-qa\.md\) \(GROK-69\)/gm)];
  assert.equal(rows.length, 1);
  const audit = [...read("research/launch-audit.md").matchAll(/^\| `research\/moonshroud-cache-validation-qa\.md` \(GROK-69\) \|/gm)];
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
  assert.doesNotMatch(content.replace("neither says Donate", ""), /\bDonate\b/);
  assert.doesNotMatch(content, /\bKyle\b/, "no personal names");
  assert.doesNotMatch(content, /[\w.+-]+@[\w-]+\.[a-z]{2,}/i, "no email address");
  assert.doesNotMatch(content, /:6300\b/, "proof server is :6301 only");
});

test("every Preview or Preprod mention is labelled testnet, pins match, simulated is labelled, both slices are reported merged and no live run is claimed", () => {
  const content = brief();
  for (const line of content.split("\n").filter((l) => /Preview|Preprod/.test(l))) {
    assert.match(line, /testnet/i, "unlabelled network: " + line.slice(0, 80));
  }
  for (const pin of ["0.36.1", "0.28.0", "0.21.0", "5.0.1", "2.0.1", "4.1.0", "9.0.2", "4.4.101", "ledger 9"]) {
    assert.ok(content.includes(pin), pin);
  }
  assert.doesNotMatch(content, /Compact 0\.3[0-57-9]\b|DApp Connector (?!4\.1\.0)\d/);
  assert.ok(content.includes("No live Preview (testnet) run exists for it and none is claimed."));
  assert.match(content, /the vault is a \*\*simulated\*\* local-vault surface over invented sample entries/);
  assert.match(content, /^\*\*Checked:\*\* 2026-11-30, about \d{2}:\d{2}–\d{2}:\d{2} CT \(America\/Chicago, UTC-6\)\.$/m);
  assert.match(content, /both are \*\*merged on `main`\*\*/);
  assert.match(content, /PR #355 \(merge 7326f40\)/);
  assert.match(content, /it has since \*\*merged\*\* \(PR #358, merge 267fb1c/);
  // The real unpacked load was the packet's ask for the popup; it must be reported as own observation.
  assert.match(content, /\*\*real unpacked load\*\* of `apps\/moonshroud\/extension\/`/);
});

test("the brief is proposal-only, numbers findings and fixes, notes later slices and has a NOT verified section", () => {
  const content = brief();
  assert.match(content, /proposals? only/i);
  assert.match(content, /^## 7\. Fix list/m);
  const fixes = [...content.matchAll(/^(\d+)\. \*\*File:\*\*/gm)].map((m) => Number(m[1]));
  assert.ok(fixes.length >= 3);
  assert.deepEqual(fixes, fixes.map((_, i) => i + 1));
  const findings = [...content.matchAll(/^\| F(\d+) \| (High|Medium|Low) \|/gm)];
  assert.ok(findings.length >= 1);
  assert.deepEqual(findings.map((m) => Number(m[1])), findings.map((_, i) => i + 1));
  const count = (level) => findings.filter((m) => m[2] === level).length;
  const summary = findings.length + " findings: " + count("High") + " High, " + count("Medium") + " Medium, " + count("Low") + " Low.";
  assert.ok(content.includes(summary), "summary must read: " + summary);
  for (const s of ["CLAUDE-SHROUD-27", "CLAUDE-SHROUD-28", "CLAUDE-SHROUD-29", "CLAUDE-SHROUD-30", "PR #373"]) assert.ok(content.includes(s), s);
  const notVerified = content.match(/^## NOT verified\n([\s\S]*?)(?=^## |^---$)/m);
  assert.ok(notVerified, "needs a NOT verified section");
  for (const topic of [/wallet/i, /proof server/i, /testnet/i, /browser/i, /real caching/i, /real mediation/i, /audit/i, /Slices 27–31/, /Guard mutations on GitHub/]) {
    assert.match(notVerified[1], topic);
  }
});

test("slices 25-26 still hold the boundaries the brief marks PASS", () => {
  // C1-C5, C9: the shipped keys, read from the HTML (not from the cache-key guard's table).
  const keys = (path) => Object.fromEntries([...read(path).matchAll(/([\w.-]+\.(?:js|css))\?v=(\d+)/g)].map((m) => [m[1], Number(m[2])]));
  const page = keys("apps/moonshroud/index.html");
  const ext = keys("apps/moonshroud/extension/popup.html");
  assert.ok(page["shroud.css"] >= 2, "shroud.css was key 2 at slice 25 and must not go backwards");
  assert.ok(page["shroud-ui.js"] >= 2, "shroud-ui.js was key 2 at slice 25 and must not go backwards (CLAUDE-SHROUD-39 moved it to 3)");
  assert.ok(page["vault-ui.js"] >= 8, "vault-ui.js changed in slice 29 at key 8");
  assert.ok(ext["popup.css"] >= 2, "popup.css was key 2 at slice 25 and must not go backwards");
  assert.ok(ext["popup.js"] >= 3, "popup.js was key 3 at slice 25 and must not go backwards (CLAUDE-SHROUD-41 moved it to 4)");
  assert.ok(ext["popup-vault.js"] >= 7, "popup-vault.js changed in slice 30 at key 7");
  // C7: the guard compares the HTML against its table in both directions.
  assert.match(read(guardPath), /assert\.deepEqual\(found, assets\)/);
  // C10, C11: canonical base64 and the 16-byte GCM-tag floor, in both copies.
  for (const path of ["apps/moonshroud/src/vault.mjs", "apps/moonshroud/extension/src/vault.mjs"]) {
    const core = code(path);
    assert.match(core, /if \(toB64\(bytes\) !== text\) \{\n\s*return null;/, path);
    assert.match(core, /iv\.length === 12 && data !== null && data\.length >= 16/, path);
  }
  // Restore runs the core's validation (C10-C12).
  assert.match(code("apps/moonshroud/src/backup.mjs"), /validateBlob\(canonical\);/);
  // C14: the review-page Forget reads before clearing and picks its status from that read.
  const forget = body(code("apps/moonshroud/vault-ui.js"), "function forget()");
  assert.ok(forget.indexOf("const hadStoredBlob = webStorage.read() !== null;") < forget.indexOf("webStorage.clear();"));
  assert.match(forget, /setStatus\(hadStoredBlob\n?\s*\? "The vault stored on this device was removed\./);
  // C16: the README Status line names slices 18-19 and 24-26.
  const status = read("apps/moonshroud/README.md").match(/\*\*Status:[\s\S]*?\*\*/)[0];
  for (const s of ["(slice 18)", "(slice 19)", "(slice 24)", "(slice 25)", "(slice 26)"]) assert.ok(status.includes(s), s);
  // C17: the dangling fragment stays gone. C19: every bundled module byte-identical to its source.
  assert.ok(!read("apps/moonshroud/src/vault.mjs").includes("slice's decision, not this core's."));
  for (const f of ["review.mjs", "samples.mjs", "mediate.mjs", "vault.mjs", "backup.mjs", "chrome-storage.mjs"]) {
    assert.equal(read("apps/moonshroud/extension/src/" + f), read("apps/moonshroud/src/" + f), f);
  }
});

test("F1-F6 are marked RESOLVED exactly while the code no longer behaves as probed", () => {
  const content = brief();
  const resolved = (n) => new RegExp("^\\| F" + n + " \\| (High|Medium|Low) \\|.*RESOLVED", "m").test(content);
  const guard = read(guardPath);
  // F1 was open while the cache-key guard read only key numbers, never asset content.
  const f1Open = !/createHash|sha256|git log/i.test(guard);
  assert.equal(resolved(1), !f1Open);
  // F2 was open while the keyed scripts imported ./src modules with no key and the guard did not cover them.
  const f2Open = /from "\.\/src\/vault\.mjs";/.test(read("apps/moonshroud/vault-ui.js")) && !/src\/[\w-]+\.mjs/.test(guard);
  assert.equal(resolved(2), !f2Open);
  // F3 was open while the guard's history comment did not mention slice 30.
  const f3Open = !/CLAUDE-SHROUD-30/.test(guard);
  assert.equal(resolved(3), !f3Open);
  // F4 was open while the popup's Forget cleared without reading first and always claimed a removal.
  const f4Open = !/read\(\)/.test(body(code(popup), "async function forget()"));
  assert.equal(resolved(4), !f4Open);
  // F5 was open while no browser test drove Forget on the review page.
  const f5Open = !/#vault-forget/.test(read("apps/moonshroud/tests/surfaces.browser.mjs"));
  assert.equal(resolved(5), !f5Open);
  // F6 was open while the validator's only data floor was the 16-byte tag.
  const f6Open = /data\.length >= 16;/.test(code("apps/moonshroud/src/vault.mjs")) && !/37|VERIFIER_DATA|BUCKET/.test(body(code("apps/moonshroud/src/vault.mjs"), "function isSealedPart("));
  assert.equal(resolved(6), !f6Open);
});
