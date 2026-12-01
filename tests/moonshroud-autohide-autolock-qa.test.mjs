import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// GROK-76: guards for research/moonshroud-autohide-autolock-qa.md. Values come
// from the project brief and the Moonshroud source, independently of the brief file.
const root = fileURLToPath(new URL("../", import.meta.url));
const briefPath = "research/moonshroud-autohide-autolock-qa.md";
const addresses = {
  cardano: "addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
  midnight: "mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
};
const affiliation = "Independent builder — not affiliated with the Midnight Foundation or IOG.";
const read = (path) => readFileSync(join(root, path), "utf8");
const brief = () => read(briefPath);
const exact = (address) => new RegExp("(?<![\\w-])" + address + "(?![\\w-])");
const code = (path) => read(path).split("\n").filter((l) => !/^\s*\/\//.test(l)).join("\n");
// The body of a top-level function: from its declaration to the next top-level closing brace.
const fn = (src, decl) => {
  const from = src.indexOf(decl);
  assert.notEqual(from, -1, decl + " is missing");
  return src.slice(from, src.indexOf("\n}\n", from));
};
const page = "apps/moonshroud/vault-ui.js";
const popup = "apps/moonshroud/extension/popup-vault.js";
const core = "apps/moonshroud/src/vault.mjs";

test("the Moonshroud auto-hide + idle-lock QA brief exists and has exactly one row in the research reading guide and the launch audit", () => {
  assert.ok(existsSync(join(root, briefPath)), briefPath + " is missing");
  const rows = [...read("research/README.md").matchAll(/^\| \[`moonshroud-autohide-autolock-qa\.md`\]\(moonshroud-autohide-autolock-qa\.md\) \(GROK-76\)/gm)];
  assert.equal(rows.length, 1);
  const audit = [...read("research/launch-audit.md").matchAll(/^\| `research\/moonshroud-autohide-autolock-qa\.md` \(GROK-76\) \|/gm)];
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

test("every Preview or Preprod mention is labelled testnet, pins match, simulated is labelled, all three slices are reported merged and no live run is claimed", () => {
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
  assert.match(content, /CLAUDE-SHROUD-36 is \*\*merged on `main`\*\* \(PR #391, merge c304a30\)/);
  assert.match(content, /CLAUDE-SHROUD-37 is \*\*merged on `main`\*\* \(PR #395, merge db28ff8\)/);
  assert.match(content, /CLAUDE-SHROUD-38 is \*\*merged on `main`\*\* \(PR #401, merge 99c3f29\)/);
  // The popup storage is a fake area and the timers ran on a fake clock; the probes must say so.
  assert.match(content, /\*\*Popup probe \(fake `chrome\.storage\.local`, fake clock\)/);
  assert.match(content, /Playwright's fake clock/);
});

test("the brief is proposal-only, numbers findings and fixes, covers the packet's checks and has a NOT verified section", () => {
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
  for (const s of ["CLAUDE-SHROUD-36", "CLAUDE-SHROUD-37", "CLAUDE-SHROUD-38", "PR #391", "PR #395", "PR #401"]) assert.ok(content.includes(s), s);
  for (const m of ["M2", "M3", "M4", "M5", "M6", "M7", "M8", "M9", "M14", "M15", "M16"]) assert.match(content, new RegExp("\\b" + m + "\\b"), m);
  assert.match(content, /drift check is clean/);
  const notVerified = content.match(/^## NOT verified\n([\s\S]*?)(?=^## |^---$)/m);
  assert.ok(notVerified, "needs a NOT verified section");
  for (const topic of [/wallet/i, /proof server/i, /testnet/i, /browser/i, /real mediation/i, /audit/i, /Slices 39–48/, /unpacked/, /Real timing/]) {
    assert.match(notVerified[1], topic);
  }
});

test("slices 36, 37 and 38 still hold the boundaries the brief marks PASS", () => {
  for (const f of [page, popup]) {
    const src = code(f);
    // C1 / C4: one 30-second timer on clearRevealed, armed by a successful reveal; clearRevealed cancels it and never locks.
    assert.ok(src.includes("const REVEAL_AUTO_HIDE_MS = 30_000;"), f + " C1");
    assert.equal(src.split("revealAutoHideTimer = setTimeout(clearRevealed, REVEAL_AUTO_HIDE_MS);").length, 2, f + " C1 one timer");
    assert.ok(src.includes("if (full) scheduleRevealAutoHide();"), f + " C5");
    const clear = fn(src, "function clearRevealed()");
    assert.match(clear, /^function clearRevealed\(\) \{\s*cancelRevealAutoHide\(\);/, f + " C3");
    assert.doesNotMatch(clear, /lock\(|renderEntries|storage\./, f + " C4");
    // C6 / C7 / C9: a 60-second timer on lock(true); activity re-arms only while unlocked.
    assert.ok(src.includes("const IDLE_AUTO_LOCK_MS = 60_000;"), f + " C6");
    assert.equal(src.split("idleAutoLockTimer = setTimeout(() => lock(true), IDLE_AUTO_LOCK_MS);").length, 2, f + " C9");
    assert.match(fn(src, "function noteVaultActivity()"), /if \(vault && vault\.isUnlocked\(\)\) scheduleIdleAutoLock\(\);/, f + " C7");
    assert.ok(src.includes('document.addEventListener("pointerdown", noteVaultActivity);') && src.includes('document.addEventListener("keydown", noteVaultActivity);'), f + " C7");
    // C8: Create and Open each arm the timer (pinned separately — F2).
    for (const decl of ["async function create()", "async function open()"]) {
      assert.match(fn(src, decl), /renderEntries\(\);\s*scheduleIdleAutoLock\(\);/, f + " C8 " + decl);
    }
    // C10: lock() cancels first; the locked render branch cancels again.
    assert.match(fn(src, "function lock(auto = false)"), /^function lock\(auto = false\) \{\s*cancelIdleAutoLock\(\);/, f + " C10");
    assert.match(fn(src, "function renderEntries()"), /if \(!vault \|\| !vault\.isUnlocked\(\)\) \{\s*cancelIdleAutoLock\(\);/, f + " C10");
    // C12: startEdit disarms and re-renders; Confirm checks the armed id.
    assert.match(fn(src, "function startEdit(full)"), /removeConfirmId = null;\s*renderEntries\(\);/, f + " C12");
    assert.ok(src.includes("if (removeConfirmId === entry.id) removeEntry(entry.id);"), f + " C12");
  }
  // C11: the core persists the next map before committing it, in both copies.
  for (const f of [core, "apps/moonshroud/extension/src/vault.mjs"]) {
    const src = code(f);
    for (const decl of ["async updateEntry(id, patch = {})", "async removeEntry(id)"]) {
      const body = src.slice(src.indexOf(decl), src.indexOf("\n    },\n", src.indexOf(decl)));
      const write = body.indexOf("await persist(key, header, nextEntries, epochAtStart);");
      assert.ok(write > 0 && write < body.indexOf("entries = nextEntries;"), f + " C11 " + decl);
    }
  }
  // C15: all six GROK-72 findings carry a CLAUDE-SHROUD-38 RESOLVED mark.
  const marks = [...read("research/moonshroud-entry-edit-remove-qa.md").matchAll(/^\| F\d+ \| (High|Medium|Low) \|.*RESOLVED.*CLAUDE-SHROUD-38/gm)];
  assert.equal(marks.length, 6, "C15");
  // C16: the cache-key history records slices 36, 37 and 38; the bundled cores match.
  const keys = read("tests/moonshroud-cache-keys.test.mjs");
  assert.match(keys, /CLAUDE-SHROUD-36 changed vault-ui\.js and popup-vault\.js again\n\/\/ \(revealed-secret auto-hide timer\) -> keys 13 and 13\./);
  assert.match(keys, /CLAUDE-SHROUD-37 changed vault-ui\.js and popup-vault\.js again\n\/\/ \(idle auto-lock timer\) -> keys 14 and 14\./);
  assert.match(keys, /CLAUDE-SHROUD-38 changed vault-ui\.js and popup-vault\.js again\n\/\/ \(GROK-72 F2 startEdit re-render\) -> keys 15 and 15\./);
  for (const f of ["review.mjs", "samples.mjs", "mediate.mjs", "vault.mjs", "backup.mjs", "chrome-storage.mjs"]) {
    assert.equal(read("apps/moonshroud/extension/src/" + f), read("apps/moonshroud/src/" + f), f);
  }
});

test("F1-F4 are marked RESOLVED exactly while the code, tests and board no longer behave as probed", () => {
  const content = brief();
  const resolved = (n) => new RegExp("^\\| F" + n + " \\| (High|Medium|Low) \\|.*RESOLVED", "m").test(content);
  const coreSrc = read(core);
  const uiTest = read("apps/moonshroud/tests/vault-ui.test.mjs");
  const popupTest = read("apps/moonshroud/tests/vault-popup.test.mjs");
  // F1 was open while the core committed after persist with no lock check around the write.
  const f1Open = coreSrc.includes("await persist(key, header, nextEntries);\n      entries = nextEntries;") && !/lockEpoch|epoch|generation/i.test(coreSrc);
  assert.equal(resolved(1), !f1Open);
  // F2 was open while the only idle-arming pin was the shared Create/Open string.
  const f2Open = !/async function open\(\)[\s\S]{0,200}scheduleIdleAutoLock/.test(uiTest + popupTest) && !/open\(\)"\)[\s\S]{0,200}scheduleIdleAutoLock/.test(uiTest + popupTest);
  assert.equal(resolved(2), !f2Open);
  // F3 was open while neither app test pinned the Confirm armed-id check.
  const f3Open = !(uiTest + popupTest).includes("removeConfirmId === entry.id");
  assert.equal(resolved(3), !f3Open);
  // F4 was open while the CLAUDE-SHROUD-37 board row still quoted slice 36's counts.
  const row = read("council/board.md").split("\n").find((l) => l.startsWith("| CLAUDE-SHROUD-37 |")) ?? "";
  const f4Open = row.includes("app 128/128 + browser 23/23");
  assert.equal(resolved(4), !f4Open);
});
