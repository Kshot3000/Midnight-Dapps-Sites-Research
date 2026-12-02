import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// GROK-62: guards for research/moonshroud-storage-qa.md. Values come
// from the project brief and the Moonshroud source, independently of the brief file.
const root = fileURLToPath(new URL("../", import.meta.url));
const briefPath = "research/moonshroud-storage-qa.md";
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
const storage = "apps/moonshroud/src/storage.mjs";
const vaultUi = "apps/moonshroud/vault-ui.js";

test("the Moonshroud storage QA brief exists and has exactly one row in the research reading guide and the launch audit", () => {
  assert.ok(existsSync(join(root, briefPath)), briefPath + " is missing");
  const rows = [...read("research/README.md").matchAll(/^\| \[`moonshroud-storage-qa\.md`\]\(moonshroud-storage-qa\.md\) \(GROK-62\)/gm)];
  assert.equal(rows.length, 1);
  const audit = [...read("research/launch-audit.md").matchAll(/^\| `research\/moonshroud-storage-qa\.md` \(GROK-62\) \|/gm)];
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

test("the vault core, the storage adapter and the bundled copies still hold the boundaries the brief marks PASS", () => {
  // No Node-only Buffer in the shipped sources (C3).
  for (const dir of ["apps/moonshroud/src/", "apps/moonshroud/extension/src/"]) {
    for (const name of readdirSync(join(root, dir)).filter((n) => n.endsWith(".mjs"))) {
      assert.doesNotMatch(code(dir + name), /\bBuffer\b/, dir + name);
    }
  }
  // Every bundled copy is byte-identical to its src/ source (C8).
  for (const name of readdirSync(join(root, "apps/moonshroud/extension/src/"))) {
    assert.equal(read("apps/moonshroud/extension/src/" + name), read("apps/moonshroud/src/" + name), name);
  }
  const core = code(vault);
  // 4 KiB bucket padding and shared add/update validation (C4, C7).
  assert.match(core, /const PAYLOAD_BUCKET_BYTES = 4096;/);
  assert.equal((core.match(/validateEntryFields\(/g) ?? []).length, 4, "defined once, used by add, update and open (CLAUDE-SHROUD-89)");
  assert.match(core, /typeof origin !== "string"/);
  // One key, sealed blob only, the passphrase never reaches the adapter (C9, C11).
  const store = code(storage);
  assert.match(store, /export const VAULT_STORAGE_KEY = "moonshroud\.vault\.v1";/);
  assert.doesNotMatch(store, /passphrase/i);
  // In-memory by default; Web Storage only behind the opt-in (C10, C12).
  const ui = code(vaultUi);
  assert.match(ui, /let activeStorage = memoryStorage;/);
  assert.match(ui, /persistCheckbox\.checked \? \(getWebStorage\(\) \?\? memoryStorage\) : memoryStorage/);
  assert.match(ui, /webStorage\.clear\(\);/);
});

test("F1 and F2 are marked RESOLVED exactly while the code no longer behaves as probed", () => {
  const content = brief();
  // F1 was open while the bucket target was measured in bytes but padded with padEnd (code units);
  // CLAUDE-SHROUD-18 pads in bytes, so the row must carry its RESOLVED mark.
  const f1Open = /text = text\.padEnd\(target, " "\);/.test(code(vault));
  assert.equal(/^\| F1 \| Medium \|.*RESOLVED in CLAUDE-SHROUD-18/m.test(content), !f1Open);
  // F2 was open while the backup buttons re-picked (and rebound) the page's storage;
  // CLAUDE-SHROUD-18 gives them backupStorage(), so the row must carry its RESOLVED mark.
  const f2Open = /exportSealedBackup\(pickStorage\(\)\)/.test(code(vaultUi));
  assert.equal(/^\| F2 \| Low \|.*RESOLVED in CLAUDE-SHROUD-18/m.test(content), !f2Open);
});
