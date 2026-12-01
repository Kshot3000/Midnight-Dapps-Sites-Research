import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// GROK-60: guards for research/moonshroud-vault-surface-qa.md. Values come
// from the project brief and the Moonshroud source, independently of the brief file.
const root = fileURLToPath(new URL("../", import.meta.url));
const briefPath = "research/moonshroud-vault-surface-qa.md";
const addresses = {
  cardano: "addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
  midnight: "mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
};
const affiliation = "Independent builder — not affiliated with the Midnight Foundation or IOG.";
const read = (path) => readFileSync(join(root, path), "utf8");
const brief = () => read(briefPath);
const exact = (address) => new RegExp("(?<![\\w-])" + address + "(?![\\w-])");
const code = (path) => read(path).split("\n").filter((l) => !/^\s*\/\//.test(l)).join("\n");
const page = "apps/moonshroud/vault-ui.js";
const popup = "apps/moonshroud/extension/popup-vault.js";

test("the Moonshroud vault-surface QA brief exists and has exactly one row in the research reading guide and the launch audit", () => {
  assert.ok(existsSync(join(root, briefPath)), briefPath + " is missing");
  const rows = [...read("research/README.md").matchAll(/^\| \[`moonshroud-vault-surface-qa\.md`\]\(moonshroud-vault-surface-qa\.md\) \(GROK-60\)/gm)];
  assert.equal(rows.length, 1);
  const audit = [...read("research/launch-audit.md").matchAll(/^\| `research\/moonshroud-vault-surface-qa\.md` \(GROK-60\) \|/gm)];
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

test("every Preview or Preprod mention is labelled testnet, pins match, the vault boundary is held and no live run is claimed", () => {
  const content = brief();
  for (const line of content.split("\n").filter((l) => /Preview|Preprod/.test(l))) {
    assert.match(line, /testnet/i, "unlabelled network: " + line.slice(0, 80));
  }
  for (const pin of ["0.36.1", "0.28.0", "0.21.0", "5.0.1", "2.0.1", "4.1.0", "9.0.2", "4.4.101", "ledger 9"]) {
    assert.ok(content.includes(pin), pin);
  }
  assert.doesNotMatch(content, /Compact 0\.3[0-57-9]\b|DApp Connector (?!4\.1\.0)\d/);
  assert.ok(content.includes("No live Preview (testnet) run exists for it and none is claimed."));
  assert.match(content, /\*\*simulated\*\* surface over a real local vault core with invented entries/);
  assert.match(content, /local security claim, not on-chain privacy, and not an audited password manager/);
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

test("the manifest and both vault surfaces still hold the boundaries the brief marks PASS", () => {
  const manifest = JSON.parse(read("apps/moonshroud/extension/manifest.json"));
  assert.equal(manifest.manifest_version, 3);
  // CLAUDE-SHROUD-17 flip: the manifest now declares exactly one
  // permission, "storage", for popup vault persistence — the other
  // keys stay undeclared.
  assert.deepEqual(manifest.permissions, ["storage"], "manifest declares storage only");
  for (const key of ["host_permissions", "optional_permissions", "content_scripts", "background"]) {
    assert.equal(manifest[key], undefined, "manifest must not declare " + key);
  }
  for (const f of [page, popup]) {
    const src = code(f);
    // CLAUDE-SHROUD-17 flip: the popup may touch chrome.storage (its
    // one sanctioned use, via the bundled cache adapter); the page
    // still may not touch any chrome.* surface.
    const ban = f === popup
      ? /window\.midnight|innerHTML|outerHTML|insertAdjacentHTML|\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|sessionStorage|indexedDB/
      : /window\.midnight|chrome\.|innerHTML|outerHTML|insertAdjacentHTML|\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|sessionStorage|indexedDB/;
    assert.doesNotMatch(src, ban, f);
    // List from listEntries() only; a secret only via getEntry() inside a click handler; lock() on lock.
    assert.match(src, /const entries = vault\.listEntries\(\);/, f);
    // CLAUDE-SHROUD-31 flip: slice 31's Edit control is a second
    // sanctioned getEntry() call site — it sits inside the Edit
    // button's click handler in exactly the Reveal shape below and
    // fills the edit form; the count is now 2, both click-gated.
    assert.equal([...src.matchAll(/vault\.getEntry\(/g)].length, 2, f);
    assert.match(src, /addEventListener\("click", \(\) => \{\s*const full = vault\.getEntry\(entry\.id\);/, f);
    assert.match(src, /function lock\(auto = false\) \{\s*cancelIdleAutoLock\(\);\s*if \(vault\) vault\.lock\(\);\s*passphraseInput\.value = "";/, f);
    assert.match(src, /function renderEntries\(\) \{\s*entryList\.replaceChildren\(\);\s*clearRevealed\(\);/, f);
  }
  // CLAUDE-SHROUD-17 flip: the popup now persists through the
  // chrome-storage cache adapter (sealed blob only), with the
  // in-memory adapter kept as the stated fallback — the separately
  // claimed decision the earlier slices named. Still no Web Storage
  // backend in the popup.
  const pop = code(popup);
  assert.doesNotMatch(pop, /localStorage|createWebStorage|"\.\/src\/storage\.mjs"/);
  assert.match(pop, /createChromeStorageCache/);
  assert.match(pop, /let storage = createMemoryStorage\(\);/);
  // The page is in-memory by default.
  assert.match(code(page), /let activeStorage = memoryStorage;/);
});

test("F1, F2 and F5 stay honest: they are listed exactly while the code still behaves as probed", () => {
  const content = brief();
  // F1 is open while the page's honesty list still says in-memory only while the page offers a localStorage opt-in.
  const f1Open = /runs on an in-memory adapter only: no real storage backend/.test(read("apps/moonshroud/index.html")) && /window\.localStorage/.test(code(page));
  assert.equal(/^\| F1 \| Medium \| `apps\/moonshroud\/index\.html:178`/m.test(content), f1Open);
  // F2 is open while a failed create or open leaves the passphrase field untouched.
  // CLAUDE-SHROUD-14 flip: the defect condition is the absence of a
  // finally-clear, not the catch shape (the catch still sets status).
  // CLAUDE-SHROUD-20 (GROK-63 F6): the predicate now counts — a surface
  // is open unless it carries exactly two finally clears (create + open).
  const finallyClears = (f) => (code(f).match(/\} finally \{\s*passphraseInput\.value = "";/g) ?? []).length;
  const f2Open = [page, popup].some((f) => finallyClears(f) !== 2);
  assert.equal(/^\| F2 \| Low \| `apps\/moonshroud\/vault-ui\.js:133-135, 144-146`/m.test(content), f2Open);
  // F5 is open while the page reads window.localStorage at module load.
  const f5Open = /^const webStorage = createWebStorage\(\{ backend: window\.localStorage \}\);$/m.test(code(page));
  assert.equal(/^\| F5 \| Low \| `apps\/moonshroud\/vault-ui\.js:47`/m.test(content), f5Open);
});
