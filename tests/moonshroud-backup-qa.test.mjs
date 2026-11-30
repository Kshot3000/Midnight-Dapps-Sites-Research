import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// GROK-63: guards for research/moonshroud-backup-qa.md. Values come
// from the project brief and the Moonshroud source, independently of the brief file.
const root = fileURLToPath(new URL("../", import.meta.url));
const briefPath = "research/moonshroud-backup-qa.md";
const addresses = {
  cardano: "addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
  midnight: "mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
};
const affiliation = "Independent builder — not affiliated with the Midnight Foundation or IOG.";
const read = (path) => readFileSync(join(root, path), "utf8");
const brief = () => read(briefPath);
const exact = (address) => new RegExp("(?<![\\w-])" + address + "(?![\\w-])");
const code = (path) => read(path).split("\n").filter((l) => !/^\s*\/\//.test(l)).join("\n");
const backup = "apps/moonshroud/src/backup.mjs";
const vaultUi = "apps/moonshroud/vault-ui.js";
const popup = "apps/moonshroud/extension/popup-vault.js";

test("the Moonshroud backup QA brief exists and has exactly one row in the research reading guide and the launch audit", () => {
  assert.ok(existsSync(join(root, briefPath)), briefPath + " is missing");
  const rows = [...read("research/README.md").matchAll(/^\| \[`moonshroud-backup-qa\.md`\]\(moonshroud-backup-qa\.md\) \(GROK-63\)/gm)];
  assert.equal(rows.length, 1);
  const audit = [...read("research/launch-audit.md").matchAll(/^\| `research\/moonshroud-backup-qa\.md` \(GROK-63\) \|/gm)];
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
  assert.match(content, /denied \(simulated\)|\(simulated: the `localStorage` getter throws/);
});

test("the brief is proposal-only, numbers findings and fixes, and has a NOT verified section", () => {
  const content = brief();
  assert.match(content, /proposals? only/i);
  assert.match(content, /^## 7\. Fix list/m);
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
  for (const topic of [/wallet/i, /proof server/i, /testnet/i, /browser/i, /real mediation/i, /audit/i, /Slices 15–19/]) assert.match(notVerified[1], topic);
});

test("the backup core and both vault surfaces still hold the boundaries the brief marks PASS", () => {
  const core = code(backup);
  // Export is the sealed blob only, re-serialised field by field (C1).
  assert.match(core, /return JSON\.stringify\(\{\s*version: blob\.version,\s*kdf: blob\.kdf,\s*iterations: blob\.iterations,\s*salt: blob\.salt,\s*verifier: \{ iv: blob\.verifier\.iv, data: blob\.verifier\.data \},\s*payload: \{ iv: blob\.payload\.iv, data: blob\.payload\.data \},\s*\}\);/);
  assert.doesNotMatch(core, /passphrase/i);
  // Restore reads before it writes and refuses an occupied storage (C4); it never opens (C5).
  assert.match(core, /const existing = await storage\.read\(\);\s*if \(existing !== null && existing !== undefined\) \{\s*throw new Error\("storage already holds a vault/);
  assert.doesNotMatch(core, /openVault|deriveKey|decrypt/);
  // The backup buttons use backupStorage(), not pickStorage() (C2, as built since slice 18).
  const ui = code(vaultUi);
  assert.match(ui, /exportSealedBackup\(backupStorage\(\)\)/);
  assert.match(ui, /importSealedBackup\(backupStorage\(\), backupText\.value\)/);
  // GROK-60 F2–F4 as built in both surfaces (C10–C12).
  for (const file of [vaultUi, popup]) {
    const src = code(file);
    assert.equal((src.match(/\} finally \{\s*passphraseInput\.value = "";/g) ?? []).length, 2, file + ": create + open clear in finally");
    assert.equal((src.match(/if \(vault\) vault\.lock\(\);\s*vault = next;/g) ?? []).length, 2, file + ": create + open lock the old vault");
    assert.match(src, /catch \(error\) \{\s*clearRevealed\(\);\s*secretInput\.value = "";/, file + ": failed add clears secrets");
  }
  // GROK-60 F1 and F5 (C9, C13).
  assert.match(read("apps/moonshroud/index.html"), /runs on an in-memory adapter by default/);
  assert.doesNotMatch(ui, /^const webStorage = createWebStorage/m);
  assert.match(ui, /persistCheckbox\.disabled = true;/);
});

test("F1 and F2 are listed open exactly while the code still behaves as probed", () => {
  const content = brief();
  // F1 is open while create/open pick (and rebind) the storage before the attempt succeeds.
  const f1Open = /createVault\(\{ passphrase: passphraseInput\.value, storage: pickStorage\(\) \}\)/.test(code(vaultUi))
    || /openVault\(\{ passphrase: passphraseInput\.value, storage: pickStorage\(\) \}\)/.test(code(vaultUi));
  assert.equal(/^\| F1 \| Low \| `apps\/moonshroud\/vault-ui\.js:138-141, 159, 173`/m.test(content), f1Open);
  // F2 is open while the backup parser checks salt / IVs only as non-empty strings.
  const f2Open = !/validateBlob|salt\.length !== 16|=== 16/.test(code(backup));
  assert.equal(/^\| F2 \| Low \| `apps\/moonshroud\/src\/backup\.mjs:39-48, 76-84`/m.test(content), f2Open);
});
