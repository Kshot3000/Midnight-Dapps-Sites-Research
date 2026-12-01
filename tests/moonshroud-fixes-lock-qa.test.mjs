import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { test } from "node:test";

// GROK-80: guards for research/moonshroud-fixes-lock-qa.md. Values come
// from the project brief and the Moonshroud source, independently of the brief file.
const root = fileURLToPath(new URL("../", import.meta.url));
const briefPath = "research/moonshroud-fixes-lock-qa.md";
const addresses = {
  cardano: "addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
  midnight: "mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
};
const affiliation = "Independent builder — not affiliated with the Midnight Foundation or IOG.";
const read = (path) => readFileSync(join(root, path), "utf8");
const brief = () => read(briefPath);
const exact = (address) => new RegExp("(?<![\\w-])" + address + "(?![\\w-])");
const code = (path) => read(path).split("\n").filter((l) => !/^\s*\/\//.test(l)).join("\n");
const fn = (src, decl) => {
  const from = src.indexOf(decl);
  assert.notEqual(from, -1, decl + " is missing");
  return src.slice(from, src.indexOf("\n}\n", from));
};
const core = "apps/moonshroud/src/vault.mjs";
const adapter = "apps/moonshroud/src/chrome-storage.mjs";
const popupVault = "apps/moonshroud/extension/popup-vault.js";
const LOCKED = /the vault was locked while the change was being sealed; nothing was written/;

test("the Moonshroud fixes-lock QA brief exists and has exactly one row in the research reading guide and the launch audit", () => {
  assert.ok(existsSync(join(root, briefPath)), briefPath + " is missing");
  const rows = [...read("research/README.md").matchAll(/^\| \[`moonshroud-fixes-lock-qa\.md`\]\(moonshroud-fixes-lock-qa\.md\) \(GROK-80\)/gm)];
  assert.equal(rows.length, 1);
  const audit = [...read("research/launch-audit.md").matchAll(/^\| `research\/moonshroud-fixes-lock-qa\.md` \(GROK-80\) \|/gm)];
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

test("every Preview or Preprod mention is labelled testnet, pins match, simulated is labelled, all four slices are reported merged and no live run is claimed", () => {
  const content = brief();
  for (const line of content.split("\n").filter((l) => /Preview|Preprod/.test(l))) {
    assert.match(line, /testnet/i, "unlabelled network: " + line.slice(0, 80));
  }
  for (const pin of ["0.36.1", "0.28.0", "0.21.0", "5.0.1", "2.0.1", "4.1.0", "9.0.2", "4.4.101", "ledger 9"]) {
    assert.ok(content.includes(pin), pin);
  }
  assert.doesNotMatch(content, /Compact 0\.3[0-57-9]\b|DApp Connector (?!4\.1\.0)\d/);
  assert.ok(content.includes("No live Preview (testnet) run exists for it and none is claimed."));
  assert.match(content, /vault is a \*\*simulated\*\* local surface/);
  for (const [slice, pr, sha] of [[47, 419, "97edb05"], [48, 421, "dd6aa17"], [49, 424, "dfba22d"], [50, 427, "aa78d11"]]) {
    assert.ok(content.includes(`CLAUDE-SHROUD-${slice} (PR #${pr}, merge ${sha})`), "slice " + slice);
  }
  assert.match(content, /are all \*\*merged on `main`\*\*/);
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
  for (const s of ["CLAUDE-SHROUD-47", "CLAUDE-SHROUD-50", "PR #419", "PR #427", "queued", "forgetInFlight", "Hide", "restore", "addEntry", "changePassphrase", "lock epoch", "TypeError", "external", "Sibling probe", "RESOLVED"]) {
    assert.ok(content.includes(s), s);
  }
  const notVerified = content.match(/^## NOT verified\n([\s\S]*?)(?=^## |^---$)/m);
  assert.ok(notVerified, "needs a NOT verified section");
  for (const topic of [/wallet/i, /proof server/i, /testnet/i, /browser/i, /chrome\.storage/, /audit/i, /Slices 51–53/, /unpacked/]) {
    assert.match(notVerified[1], topic);
  }
});

test("slices 47 to 50 still hold the boundaries the brief marks PASS", async () => {
  // C1: echo decisions against `queued`, on both halves.
  const a = code(adapter);
  assert.ok(a.includes("const echoPushed = next !== queued;"), "C3 write half");
  assert.ok(a.includes("const echoPushed = queued !== null;"), "C1 clear half");
  // C2: the popup Forget re-entry guard.
  assert.match(fn(code(popupVault), "async function forget()"), /^async function forget\(\) \{\s*if \(forgetInFlight\) return;\s*forgetInFlight = true;/);
  // C10: versioned core-module imports on both surfaces.
  assert.match(read("apps/moonshroud/vault-ui.js"), /from "\.\/src\/vault\.mjs\?v=\d+";/);
  assert.match(read(popupVault), /from "\.\/src\/vault\.mjs\?v=\d+";/);
  // C11-C14: the core and its extension copy are identical, and the lock epoch holds live.
  assert.equal(read("apps/moonshroud/extension/src/vault.mjs"), read(core));
  assert.equal(read("apps/moonshroud/extension/src/chrome-storage.mjs"), read(adapter));
  const { createVault, openVault, createMemoryStorage } = await import(pathToFileURL(join(root, core)).href);
  const PASS = "an invented guard passphrase";
  for (const m of ["add", "update", "remove", "change"]) {
    const storage = createMemoryStorage();
    const v = await createVault({ passphrase: PASS, storage, iterations: 1_000 });
    const e = await v.addEntry({ kind: "note", label: "Guard", secret: "invented guard secret" });
    const before = storage.read();
    const p = m === "add" ? v.addEntry({ kind: "note", label: "X", secret: "y" })
      : m === "update" ? v.updateEntry(e.id, { label: "X" })
      : m === "remove" ? v.removeEntry(e.id)
      : v.changePassphrase("another invented guard passphrase");
    v.lock();
    await assert.rejects(p, LOCKED, "C12 " + m);
    assert.equal(storage.read(), before, "C12 nothing written " + m);
    assert.throws(() => v.listEntries(), /locked/, "C12 no entry map re-installed " + m);
  }
  // C11: persist-first on every mutating method against a throwing write.
  for (const m of ["add", "update", "remove", "change"]) {
    const inner = createMemoryStorage();
    let armed = false;
    const storage = { read: () => inner.read(), write: (n) => { if (armed) throw new Error("simulated quota"); inner.write(n); }, clear: () => inner.clear() };
    const v = await createVault({ passphrase: PASS, storage, iterations: 1_000 });
    const e = await v.addEntry({ kind: "note", label: "Guard", secret: "invented guard secret" });
    armed = true;
    const call = m === "add" ? () => v.addEntry({ kind: "note", label: "X", secret: "y" })
      : m === "update" ? () => v.updateEntry(e.id, { label: "X" })
      : m === "remove" ? () => v.removeEntry(e.id)
      : () => v.changePassphrase("another invented guard passphrase");
    await assert.rejects(call, /simulated quota/);
    armed = false;
    assert.deepEqual(v.listEntries().map((x) => x.label), ["Guard"], "C11 memory unchanged " + m);
    await v.addEntry({ kind: "note", label: "After", secret: "z" });
    const re = await openVault({ passphrase: PASS, storage });
    assert.deepEqual(re.listEntries().map((x) => x.label).sort(), ["After", "Guard"], "C11 " + m);
  }
});

test("F1-F5 are marked RESOLVED exactly while the code and tests no longer behave as probed", async () => {
  const content = brief();
  const resolved = (n) => new RegExp("^\\| F" + n + " \\| (High|Medium|Low) \\|.*RESOLVED", "m").test(content);
  const readme = read("apps/moonshroud/README.md");
  const status = readme.slice(readme.indexOf("**Status:"), readme.indexOf("## What the core does"));
  // F1 was open while slice 50 had no README section and no Status entry.
  const f1Open = !/^## .*\(slice 50\)/m.test(readme) || !status.includes("(slice 50)");
  assert.equal(resolved(1), !f1Open);
  // F2 was open while no app or browser test named for it drove a second Forget while one is in flight.
  const tests = ["vault-popup.test.mjs", "surfaces.browser.mjs"].map((f) => read("apps/moonshroud/tests/" + f)).join("\n");
  const f2Open = !/GROK-80 F2/.test(tests);
  assert.equal(resolved(2), !f2Open);
  // F3 was open while a failed write on an empty area, then an unrefreshed clear, left a stale null echo (probe AP2).
  const { createChromeStorageCache, POPUP_VAULT_KEY: K } = await import(pathToFileURL(join(root, adapter)).href);
  const map = new Map();
  const listeners = [];
  let failNext = 0;
  const fire = (o, n) => { if (o !== n) setTimeout(() => listeners.forEach((l) => l({ [K]: { newValue: n } })), 0); };
  const area = {
    get: async (k) => (map.has(k) ? { [k]: map.get(k) } : {}),
    set: async (o) => { await null; if (failNext > 0) { failNext--; throw new Error("simulated quota"); } for (const [k, v] of Object.entries(o)) { const old = map.get(k); map.set(k, v); fire(old, v); } },
    remove: async (k) => { await null; const had = map.has(k); const old = map.get(k); map.delete(k); if (had) fire(old, undefined); },
  };
  const onChanged = { addListener: (l) => listeners.push(l) };
  const seen = [];
  const first = await createChromeStorageCache({ area, onChanged, onExternalChange: (v) => seen.push(v) });
  const second = await createChromeStorageCache({ area, onChanged });
  const tick = () => new Promise((r) => setTimeout(r, 5));
  failNext = 1;
  first.write("sealed-x");
  await first.flush().catch(() => {});
  first.clear();
  await first.flush();
  await tick();
  second.write("sealed-y");
  await second.flush();
  await tick();
  second.clear();
  await second.flush();
  await tick();
  await tick();
  assert.deepEqual(seen, ["sealed-y", null], "AP2 holds on shipped code");
  // ...and while no adapter test named for it pins the failure reset.
  const f3Open = !/GROK-80 F3/.test(read("apps/moonshroud/tests/chrome-storage.test.mjs"));
  assert.equal(resolved(3), !f3Open);
  // F4 was open while a flush-failure branch in the popup called vault.lock() with no null guard.
  const pv = code(popupVault);
  const f4Open = ["async function saveEdit()", "async function removeEntry(id)", "async function addEntry()", "async function changePassphrase()"]
    .some((d) => /\n {4}vault\.lock\(\);/.test(fn(pv, d)));
  assert.equal(resolved(4), !f4Open);
  // F5 was open while two mutations started together both fulfilled and the first was lost.
  const { createVault, createMemoryStorage } = await import(pathToFileURL(join(root, core)).href);
  const v = await createVault({ passphrase: "an invented guard passphrase", storage: createMemoryStorage(), iterations: 1_000 });
  const results = await Promise.allSettled([
    v.addEntry({ kind: "note", label: "first", secret: "a" }),
    v.addEntry({ kind: "note", label: "second", secret: "b" }),
  ]);
  const f5Open = results.every((r) => r.status === "fulfilled") && v.listEntries().length === 1;
  assert.equal(resolved(5), !f5Open);
});
