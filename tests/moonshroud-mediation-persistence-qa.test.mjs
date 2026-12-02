import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// GROK-65: guards for research/moonshroud-mediation-persistence-qa.md. Values come
// from the project brief and the Moonshroud source, independently of the brief file.
const root = fileURLToPath(new URL("../", import.meta.url));
const briefPath = "research/moonshroud-mediation-persistence-qa.md";
const addresses = {
  cardano: "addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
  midnight: "mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
};
const affiliation = "Independent builder — not affiliated with the Midnight Foundation or IOG.";
const read = (path) => readFileSync(join(root, path), "utf8");
const brief = () => read(briefPath);
const exact = (address) => new RegExp("(?<![\\w-])" + address + "(?![\\w-])");
const code = (path) => read(path).split("\n").filter((l) => !/^\s*\/\//.test(l)).join("\n");
const popup = "apps/moonshroud/extension/popup-vault.js";
const cache = "apps/moonshroud/src/chrome-storage.mjs";
const mediate = "apps/moonshroud/src/mediate.mjs";

test("the Moonshroud mediation + persistence QA brief exists and has exactly one row in the research reading guide and the launch audit", () => {
  assert.ok(existsSync(join(root, briefPath)), briefPath + " is missing");
  const rows = [...read("research/README.md").matchAll(/^\| \[`moonshroud-mediation-persistence-qa\.md`\]\(moonshroud-mediation-persistence-qa\.md\) \(GROK-65\)/gm)];
  assert.equal(rows.length, 1);
  const audit = [...read("research/launch-audit.md").matchAll(/^\| `research\/moonshroud-mediation-persistence-qa\.md` \(GROK-65\) \|/gm)];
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
  assert.match(content, /the vault is a \*\*simulated\*\* local-vault surface over invented sample entries/);
  assert.match(content, /forwards to a \*\*simulated\*\* wallet stub/);
  assert.match(content, /\(\*\*simulated\*\* quota error\)/);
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
  // Later slices are named as out of scope, never failed silently.
  for (const s of ["CLAUDE-SHROUD-18", "CLAUDE-SHROUD-22", "CLAUDE-SHROUD-23"]) assert.ok(content.includes(s), s);
  const notVerified = content.match(/^## NOT verified\n([\s\S]*?)(?=^## |^---$)/m);
  assert.ok(notVerified, "needs a NOT verified section");
  for (const topic of [/wallet/i, /proof server/i, /testnet/i, /browser/i, /real mediation/i, /audit/i, /Slices 18–23/]) assert.match(notVerified[1], topic);
});

test("slices 16-17 still hold the boundaries the brief marks PASS", () => {
  // C1: blank origins normalise to absent.
  assert.match(code("apps/moonshroud/src/review.mjs"), /typeof origin === "string" && origin\.trim\(\) \? origin\.trim\(\) : null/);
  // C2 / C4: pre-review error entry, decider and wallet on copies.
  const med = code(mediate);
  assert.match(med, /decision: "error"/);
  assert.match(med, /decide\(structuredClone\(review\), structuredClone\(reviewed\)\)/);
  assert.match(med, /wallet\.handle\(structuredClone\(reviewed\)\)/);
  // C3: the drift test derives its set.
  assert.match(read("apps/moonshroud/tests/extension.test.mjs"), /readdir\(new URL\("src\/", extRoot\)\)/);
  // C7: exactly one permission, no host access, content scripts or background.
  const manifest = JSON.parse(read("apps/moonshroud/extension/manifest.json"));
  assert.deepEqual(manifest.permissions, ["storage"]);
  assert.equal(manifest.host_permissions, undefined);
  assert.equal(manifest.content_scripts, undefined);
  assert.equal(manifest.background, undefined);
  // C8 / C13: one key, and the adapter never sees a passphrase.
  const adapter = code(cache);
  assert.match(adapter, /POPUP_VAULT_KEY = "moonshroud\.vault\.v1"/);
  assert.doesNotMatch(adapter, /passphrase/);
  // C9 / C10: flush rethrows, Forget clears; no network in the popup.
  assert.match(adapter, /throw error;/);
  const ui = code(popup);
  const forget = ui.slice(ui.indexOf("async function forget"), ui.indexOf("createButton.addEventListener"));
  assert.match(forget, /storage\.clear\(\);/);
  assert.doesNotMatch(ui, /\bfetch\s*\(|XMLHttpRequest|WebSocket|localStorage|sessionStorage|indexedDB/);
  assert.match(ui, /extension storage unavailable here/);
});

test("F1-F5 are marked RESOLVED exactly while the code no longer behaves as probed", () => {
  const content = brief();
  const resolved = (n) => new RegExp("^\\| F" + n + " \\| (High|Medium|Low) \\|.*RESOLVED", "m").test(content);
  const ui = code(popup);
  // F1 was open while no popup instance learned of another instance's writes.
  const f1Open = !/onChanged/.test(code(cache) + ui);
  assert.equal(resolved(1), !f1Open);
  // F2 was open while Create bound the new vault before its flush landed.
  const create = ui.slice(ui.indexOf("async function create"), ui.indexOf("async function open"));
  const f2Open = create.indexOf("vault = next") < create.indexOf("storage.flush");
  assert.equal(resolved(2), !f2Open);
  // F3 was open while the pre-review entry re-read req.method unguarded.
  const f3Open = /method: String\(req\?\.method \?\? "\(none\)"\)/.test(code(mediate));
  assert.equal(resolved(3), !f3Open);
  // F4 was open while the fallback load-time status did not name the fallback.
  const initial = ui.slice(ui.lastIndexOf("setStatus(persistent"));
  const f4Open = !/unavailable/.test(initial);
  assert.equal(resolved(4), !f4Open);
  // F5 was open while no app test names this sweep's findings.
  const tests = ["chrome-storage", "vault-popup", "mediate"].map((n) => read("apps/moonshroud/tests/" + n + ".test.mjs")).join("\n");
  const f5Open = !/GROK-65/.test(tests);
  assert.equal(resolved(5), !f5Open);
});
