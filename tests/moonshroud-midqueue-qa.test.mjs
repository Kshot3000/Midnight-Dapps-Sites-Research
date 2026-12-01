import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { test } from "node:test";

// GROK-82: guards for research/moonshroud-midqueue-qa.md. Values come
// from the project brief and the Moonshroud source, independently of the brief file.
const root = fileURLToPath(new URL("../", import.meta.url));
const briefPath = "research/moonshroud-midqueue-qa.md";
const addresses = {
  cardano: "addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
  midnight: "mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
};
const affiliation = "Independent builder — not affiliated with the Midnight Foundation or IOG.";
const read = (path) => readFileSync(join(root, path), "utf8");
const brief = () => read(briefPath);
const exact = (address) => new RegExp("(?<![\\w-])" + address + "(?![\\w-])");
const code = (path) => read(path).split("\n").filter((l) => !/^\s*\/\//.test(l)).join("\n");
const app = "apps/moonshroud/";
const adapter = app + "src/chrome-storage.mjs";
const RECONCILE = /cache = actual;\s*persisted = actual;\s*queued = actual;/;

// A gated chrome.storage.local-shaped hub: onChanged fires only on a real value change, as Chrome does.
function hub() {
  const map = new Map();
  const listeners = [];
  const gates = [];
  let failSets = false;
  const fire = (k) => {
    const change = { [k]: { newValue: map.has(k) ? map.get(k) : undefined } };
    for (const fn of listeners) fn(change, "local");
  };
  return {
    map,
    block() { let release; gates.push(new Promise((r) => { release = r; })); return release; },
    setFail(v) { failSets = v; },
    external(k, v) { const had = map.get(k); map.set(k, v); if (had !== v) fire(k); },
    onChanged: { addListener: (fn) => listeners.push(fn) },
    area: {
      get: async (k) => (map.has(k) ? { [k]: map.get(k) } : {}),
      set: async (obj) => {
        if (gates.length) await gates.shift();
        if (failSets) throw new Error("storage unavailable (simulated)");
        for (const [k, v] of Object.entries(obj)) { const had = map.get(k); map.set(k, v); if (had !== v) fire(k); }
      },
      remove: async (k) => { if (map.delete(k)) fire(k); },
    },
  };
}
const tick = () => new Promise((r) => setTimeout(r, 0));

test("the Moonshroud mid-queue QA brief exists and has exactly one row in the research reading guide and the launch audit", () => {
  assert.ok(existsSync(join(root, briefPath)), briefPath + " is missing");
  const rows = [...read("research/README.md").matchAll(/^\| \[`moonshroud-midqueue-qa\.md`\]\(moonshroud-midqueue-qa\.md\) \(GROK-82\)/gm)];
  assert.equal(rows.length, 1);
  const audit = [...read("research/launch-audit.md").matchAll(/^\| `research\/moonshroud-midqueue-qa\.md` \(GROK-82\) \|/gm)];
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

test("every Preview or Preprod mention is labelled testnet, pins match, simulated is labelled, slice 52 is reported merged and swept on current main", () => {
  const content = brief();
  for (const line of content.split("\n").filter((l) => /Preview|Preprod/.test(l))) {
    assert.match(line, /testnet/i, "unlabelled network: " + line.slice(0, 80));
  }
  for (const pin of ["0.36.1", "0.28.0", "0.21.0", "5.0.1", "2.0.1", "4.1.0", "9.0.2", "4.4.101", "ledger 9"]) {
    assert.ok(content.includes(pin), pin);
  }
  assert.doesNotMatch(content, /Compact 0\.3[0-57-9]\b|DApp Connector (?!4\.1\.0)\d/);
  assert.ok(content.includes("No live Preview (testnet) run exists for it and none is claimed."));
  assert.match(content, /are a \*\*simulated\*\* local surface/);
  assert.ok(content.includes("CLAUDE-SHROUD-52 (PR #432, merge 86a5d26) is **merged on `main`**"));
  assert.ok(content.includes("**every slice-52 claim below was swept on current `main`, not on 86a5d26**"));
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
  for (const s of ["onExternalChange", "landed", "all-failed", "pre-fix divergence", "chrome-storage.mjs?v=2", "popup-vault.js?v=20", "CORE_FINGERPRINT", "byte-identical", "GROK-79 F1–F5", "CLAUDE-SHROUD-54", "PR #432", "slices 53", "RESOLVED"]) {
    assert.ok(content.includes(s), s);
  }
  const notVerified = content.match(/^## NOT verified\n([\s\S]*?)(?=^## |^---$)/m);
  assert.ok(notVerified, "needs a NOT verified section");
  for (const topic of [/wallet/i, /proof server/i, /testnet/i, /browser/i, /audit/i, /Slices 53–56/, /unpacked/, /PR #432/, /chrome\.storage/]) {
    assert.match(notVerified[1], topic);
  }
});

test("slice 52 still holds the boundaries the brief marks PASS", async () => {
  // C1 / C2: mid-queue changes are flagged, not adopted, and the surface is still told.
  const src = code(adapter);
  assert.match(src, /if \(pendingOps > 0 \|\| reconciling\) \{\s*midQueueExternal = true;\s*\} else \{\s*cache = next;/);
  assert.match(src, /while \(pendingOps === 0 && midQueueExternal\) \{/);
  assert.match(src, RECONCILE);
  // C7 / C8: cache keys agree across the popup, the app pin and the root guard; the extension copy is byte-identical.
  const importKey = read(app + "extension/popup-vault.js").match(/from "\.\/src\/chrome-storage\.mjs\?v=(\d+)"/)[1];
  const htmlKey = read(app + "extension/popup.html").match(/popup-vault\.js\?v=(\d+)/)[1];
  assert.ok(Number(importKey) >= 2 && Number(htmlKey) >= 20, "slice 52's keys only ever move forward");
  assert.match(read("tests/moonshroud-cache-keys.test.mjs"), new RegExp('"chrome-storage\\.mjs": ' + importKey + ","));
  const pins = read(app + "tests/vault-popup.test.mjs");
  assert.ok(pins.includes("chrome-storage.mjs\\?v=" + importKey) && pins.includes("popup-vault.js\\?v=" + htmlKey), "app pins match");
  assert.equal(read(adapter), read(app + "extension/src/chrome-storage.mjs"));
  // C3 / C4 / C5: live adapter behaviour on both drains and the pre-fix probe.
  const { createChromeStorageCache, POPUP_VAULT_KEY: K } = await import(pathToFileURL(join(root, adapter)).href);
  {
    const h = hub();
    const seen = [];
    const a = await createChromeStorageCache({ area: h.area, onChanged: h.onChanged, onExternalChange: (v) => seen.push(v) });
    const release = h.block();
    a.write("sealed-mine");
    h.external(K, "sealed-elsewhere");
    assert.deepEqual(seen, ["sealed-elsewhere"]);
    assert.equal(a.read(), "sealed-mine");
    release();
    await a.flush();
    await tick();
    assert.equal(h.map.get(K), "sealed-mine");
    assert.equal(a.read(), "sealed-mine", "pre-fix divergence");
  }
  {
    const h = hub();
    const a = await createChromeStorageCache({ area: h.area, onChanged: h.onChanged });
    const release = h.block();
    a.write("sealed-mine");
    h.external(K, "sealed-elsewhere");
    h.setFail(true);
    release();
    await assert.rejects(() => a.flush(), /storage unavailable/);
    h.setFail(false);
    assert.equal(a.read(), "sealed-elsewhere");
    assert.equal(h.map.get(K), "sealed-elsewhere");
  }
});

test("F1-F3 are marked RESOLVED exactly while the app tests no longer leave the probed gaps", () => {
  const content = brief();
  const resolved = (n) => new RegExp("^\\| F" + n + " \\| (High|Medium|Low) \\|.*RESOLVED", "m").test(content);
  const tests = read(app + "tests/chrome-storage.test.mjs");
  // F1 was open while no app test names GROK-82 F1 (the drain's queued = actual pin).
  assert.equal(resolved(1), /GROK-82 F1/.test(tests));
  // F2 was open while no app test names GROK-82 F2 (the drain's own cache reconcile, before flush).
  assert.equal(resolved(2), /GROK-82 F2/.test(tests));
  // F3 was open while no app test names GROK-82 F3 (the failed reconcile read).
  assert.equal(resolved(3), /GROK-82 F3/.test(tests));
});
