import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// GROK-66: guards for research/moonshroud-vault-fixes-qa.md. Values come
// from the project brief and the Moonshroud source, independently of the brief file.
const root = fileURLToPath(new URL("../", import.meta.url));
const briefPath = "research/moonshroud-vault-fixes-qa.md";
const addresses = {
  cardano: "addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
  midnight: "mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
};
const affiliation = "Independent builder — not affiliated with the Midnight Foundation or IOG.";
const read = (path) => readFileSync(join(root, path), "utf8");
const brief = () => read(briefPath);
const exact = (address) => new RegExp("(?<![\\w-])" + address + "(?![\\w-])");
const code = (path) => read(path).split("\n").filter((l) => !/^\s*\/\//.test(l)).join("\n");
const vault = "apps/moonshroud/src/vault.mjs";
const backup = "apps/moonshroud/src/backup.mjs";
const page = "apps/moonshroud/vault-ui.js";

test("the Moonshroud vault-fixes QA brief exists and has exactly one row in the research reading guide and the launch audit", () => {
  assert.ok(existsSync(join(root, briefPath)), briefPath + " is missing");
  const rows = [...read("research/README.md").matchAll(/^\| \[`moonshroud-vault-fixes-qa\.md`\]\(moonshroud-vault-fixes-qa\.md\) \(GROK-66\)/gm)];
  assert.equal(rows.length, 1);
  const audit = [...read("research/launch-audit.md").matchAll(/^\| `research\/moonshroud-vault-fixes-qa\.md` \(GROK-66\) \|/gm)];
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
  assert.match(content, /site storage denied — \*\*simulated\*\*/);
  // CLAUDE-SHROUD-20 merged before this sweep; the brief must say so, not call it in flight.
  assert.match(content, /it has since \*\*merged\*\* \(PR #339, merge 785b141/);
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
  for (const s of ["CLAUDE-SHROUD-21", "CLAUDE-SHROUD-24", "CLAUDE-SHROUD-25"]) assert.ok(content.includes(s), s);
  const notVerified = content.match(/^## NOT verified\n([\s\S]*?)(?=^## |^---$)/m);
  assert.ok(notVerified, "needs a NOT verified section");
  for (const topic of [/wallet/i, /proof server/i, /testnet/i, /browser/i, /real mediation/i, /audit/i, /Slices 21–25/]) assert.match(notVerified[1], topic);
});

test("slices 18-20 still hold the boundaries the brief marks PASS", () => {
  const core = code(vault);
  // C1: the bucket is padded in bytes, never with padEnd.
  assert.match(core, /padded\.fill\(0x20, bytes\.length\)/);
  assert.doesNotMatch(core, /padEnd\(/);
  // C7 / C10: format version 2 with the header (and verifier) as AES-GCM additional data.
  assert.match(core, /const FORMAT_VERSION = 2;/);
  assert.match(core, /encryptJson\(key, VERIFIER_PLAINTEXT, headerAad\(fields\)\)/);
  assert.match(core, /decryptJson\(candidate, blob\.payload, payloadAad\(blob\)\)/);
  assert.match(core.slice(core.indexOf("function payloadAad"), core.indexOf("async function encryptJson")), /verifier: header\.verifier/);
  // C9: validation runs before derivation, with the iteration ceiling.
  const unlock = core.slice(core.indexOf("async unlockWith"));
  assert.ok(unlock.indexOf("validateBlob(blob)") < unlock.indexOf("deriveKey("));
  assert.match(core, /const MAX_ITERATIONS = 10_000_000;/);
  // C13: restore runs the core's validation; both copies at version 2.
  const restore = code(backup);
  assert.match(restore, /import \{ claimVaultSlot, requireStorage, validateBlob \} from "\.\/vault\.mjs";/);
  assert.match(restore, /validateBlob\(canonical\);/);
  assert.match(restore, /const FORMAT_VERSION = 2;/);
  // C6: extension copies byte-identical.
  for (const f of ["vault.mjs", "backup.mjs"]) assert.equal(read("apps/moonshroud/extension/src/" + f), read("apps/moonshroud/src/" + f), f);
  // C2 / C12: no pickStorage(); create/open bind activeStorage after vault = next.
  const ui = code(page);
  assert.doesNotMatch(ui, /pickStorage/);
  for (const [fn, end] of [["async function create", "async function open"], ["async function open", "function forget"]]) {
    const body = ui.slice(ui.indexOf(fn), ui.indexOf(end));
    assert.ok(body.indexOf("vault = next") > -1 && body.indexOf("vault = next") < body.indexOf("activeStorage = target"), fn);
  }
  const exportBody = ui.slice(ui.indexOf("async function exportBackup"), ui.indexOf("getWebStorage();\n\ncreateButton"));
  assert.doesNotMatch(exportBody, /activeStorage =/);
  // C14: storage probed at load; the denial note re-attached by setStatus.
  assert.match(ui, /\ngetWebStorage\(\);\n/);
  assert.match(ui, /webStorageDenied && !text\.includes\("denied"\) \? `\$\{text\} \$\{DENIAL_NOTE\}` : text/);
});

test("F1-F5 are marked RESOLVED exactly while the code no longer behaves as probed", () => {
  const content = brief();
  const resolved = (n) => new RegExp("^\\| F" + n + " \\| (High|Medium|Low) \\|.*RESOLVED", "m").test(content);
  const core = code(vault);
  // F1 was open while a sealed part's data needed only to decode, with no GCM-tag minimum.
  const f1Open = /decodeB64Field\(value\.data\) !== null/.test(core);
  assert.equal(resolved(1), !f1Open);
  // F2 was open while Forget cleared site storage without reading whether a blob was there.
  const ui = code(page);
  const forget = ui.slice(ui.indexOf("function forget"), ui.indexOf("function lock"));
  const f2Open = !/\.read\(\)|getItem\(/.test(forget);
  assert.equal(resolved(2), !f2Open);
  // F3 was open while the README Status line did not name slice 19.
  const readme = read("apps/moonshroud/README.md");
  const status = readme.slice(readme.indexOf("**Status:"), readme.indexOf(".**", readme.indexOf("**Status:")));
  const f3Open = !/slice 19/.test(status);
  assert.equal(resolved(3), !f3Open);
  // F4 was open while the dangling comment fragment followed the slice-18 sentence.
  const f4Open = /\(slices 11 \/ 17\)\.\n\/\/ slice's decision, not this core's\./.test(read(vault));
  assert.equal(resolved(4), !f4Open);
  // F5 was open while no app test names this sweep's findings.
  const tests = ["vault", "backup", "vault-ui"].map((n) => read("apps/moonshroud/tests/" + n + ".test.mjs")).join("\n");
  const f5Open = !/GROK-66/.test(tests);
  assert.equal(resolved(5), !f5Open);
});
