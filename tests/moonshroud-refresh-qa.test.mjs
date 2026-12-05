import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { test } from "node:test";

// GROK-84: guards for research/moonshroud-refresh-qa.md. Values come
// from the project brief and the Moonshroud source, independently of the brief file.
const root = fileURLToPath(new URL("../", import.meta.url));
const briefPath = "research/moonshroud-refresh-qa.md";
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
const vaultCore = app + "src/vault.mjs";

// A chrome.storage.local-shaped hub whose get snapshots at call time and can be gated; onChanged fires only on a real value change, as Chrome does.
function hub() {
  const map = new Map();
  const listeners = [];
  const getGates = [];
  let gets = 0;
  const fire = (k) => {
    const change = { [k]: { newValue: map.has(k) ? map.get(k) : undefined } };
    for (const fn of listeners) fn(change, "local");
  };
  return {
    map,
    gets: () => gets,
    blockGet: () => { let release; getGates.push(new Promise((r) => { release = r; })); return release; },
    external(k, v) { const had = map.get(k); map.set(k, v); if (had !== v) fire(k); },
    onChanged: { addListener: (fn) => listeners.push(fn) },
    area: {
      get: async (k) => {
        gets++;
        const snap = map.has(k) ? { [k]: map.get(k) } : {};
        if (getGates.length) await getGates.shift();
        return snap;
      },
      set: async (obj) => {
        for (const [k, v] of Object.entries(obj)) { const had = map.get(k); map.set(k, v); if (had !== v) fire(k); }
      },
      remove: async (k) => { if (map.delete(k)) fire(k); },
    },
  };
}
const ticks = async (n = 10) => { for (let i = 0; i < n; i++) await new Promise((r) => setTimeout(r, 0)); };

test("the Moonshroud refresh QA brief exists and has exactly one row in the research reading guide and the launch audit", () => {
  assert.ok(existsSync(join(root, briefPath)), briefPath + " is missing");
  const rows = [...read("research/README.md").matchAll(/^\| \[`moonshroud-refresh-qa\.md`\]\(moonshroud-refresh-qa\.md\) \(GROK-84\)/gm)];
  assert.equal(rows.length, 1);
  const audit = [...read("research/launch-audit.md").matchAll(/^\| `research\/moonshroud-refresh-qa\.md` \(GROK-84\) \|/gm)];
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
  assert.ok(footer.includes("*" + affiliation + "*"));
  assert.ok(content.endsWith("*" + affiliation + "*\n"), "the affiliation line closes the brief");
  assert.match(content, /\bTip\b/);
  assert.doesNotMatch(content, /\bDonate\b/i);
  assert.doesNotMatch(content, /\bKyle\b/, "no personal names");
  assert.doesNotMatch(content, /[\w.+-]+@[\w-]+\.[a-z]{2,}/i, "no email address");
  assert.doesNotMatch(content, /:6300\b/, "proof server is :6301 only");
});

test("every Preview or Preprod mention is labelled testnet, pins match, simulated is labelled, slices 55-57 are reported merged and swept on current main", () => {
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
  assert.ok(content.includes("CLAUDE-SHROUD-55 (PR #443, merge b5152aa), CLAUDE-SHROUD-56 (PR #447, merge 6e23577) and CLAUDE-SHROUD-57 (PR #451, merge 42886df) are all **merged on `main`**"));
  assert.ok(content.includes("**every slice-55, 56 and 57 claim below was swept on current `main`, not on b5152aa, 6e23577 or 42886df**"));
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
  for (const s of ["still being sealed", "last-writer-wins", "flush-failure", "external-change status", "`queued` reset", "Forget re-entry guard", "refresh()", "not clobbered", "carrying the cached value", "vault.mjs?v=4", "vault-ui.js?v=19", "popup-vault.js?v=22", "chrome-storage.mjs?v=4", "popup-vault.js?v=23", "shroud-ui.js?v=7", "byte-identical", "reviewed-only note", "Create-alone", "GROK-81 F1–F3", "GROK-78 F1 D7", "GROK-80", "CLAUDE-SHROUD-58", "PR #443", "PR #447", "PR #451", "PR #453", "RESOLVED"]) {
    assert.ok(content.includes(s), s);
  }
  const notVerified = content.match(/^## NOT verified\n([\s\S]*?)(?=^## |^---$)/m);
  assert.ok(notVerified, "needs a NOT verified section");
  for (const topic of [/wallet/i, /proof server/i, /testnet/i, /browser/i, /audit/i, /Slice 58/, /unpacked/, /PR #443/, /chrome\.storage/]) {
    assert.match(notVerified[1], topic);
  }
});

test("slices 55-57 still hold the boundaries the brief marks PASS", async () => {
  // C1: concurrent mutations are refused while another is sealing.
  assert.match(code(vaultCore), /if \(mutationBusy\) \{\s*throw new Error\("another vault change is still being sealed/);
  assert.equal(read(vaultCore), read(app + "extension/src/vault.mjs"));
  assert.equal(read(adapter), read(app + "extension/src/chrome-storage.mjs"));
  // C2: no flush-failure lock in the popup calls vault.lock() on a possibly-null vault.
  const popupVault = code(app + "extension/popup-vault.js");
  const flushFailures = [...popupVault.matchAll(/Could not (?:add|update|remove) the entry: saving|Could not change the passphrase: saving/g)];
  assert.equal(flushFailures.length, 4, "the four popup flush-failure branches");
  for (const m of flushFailures) {
    const before = popupVault.slice(Math.max(0, m.index - 80), m.index);
    assert.match(before, /if \(vault\) vault\.lock\(\);\s*setStatus\(`$/, "flush-failure lock must be vault-guarded");
  }
  // C4: the failed-operation queued reset.
  const src = code(adapter);
  assert.match(src, /queued = opRecords\.length > 0 \? opRecords\[opRecords\.length - 1\]\.landed : persisted;/);
  // C8-C10: refresh reads under the guard and adopts only when nothing queued or arrived.
  assert.match(src, /const seqAtStart = queueSeq;\s*reconciling = true;/);
  assert.match(src, /if \(pendingOps !== 0 \|\| queueSeq !== seqAtStart\) \{/);
  assert.match(src, /if \(next === cache\) \{\s*if \(reconciling\) midQueueExternal = true;\s*return;/);
  // C13: both refused-paste branches on the review page hide the note.
  const ui = code(app + "shroud-ui.js");
  const body = ui.slice(ui.indexOf("function reviewCustom()"), ui.indexOf("customButton.addEventListener"));
  assert.equal([...body.matchAll(/decisionNote\.hidden = true;\s*customError\.textContent =/g)].length, 2);
  // C15: the three slice-57 DOM steps exist.
  const browser = read(app + "tests/surfaces.browser.mjs");
  for (const name of ["page vault: Create alone", "popup vault: Create alone", "popup vault: Open (not just Create) arms the idle auto-lock (CLAUDE-SHROUD-57"]) {
    assert.ok(browser.includes(name), name);
  }
  // C7 / C12 / C17: cache keys only move forward from slices 55-57 and agree with the root guard.
  const pv = read(app + "extension/popup-vault.js");
  const csKey = Number(pv.match(/from "\.\/src\/chrome-storage\.mjs\?v=(\d+)"/)[1]);
  const vKey = Number(pv.match(/from "\.\/src\/vault\.mjs\?v=(\d+)"/)[1]);
  const pvKey = Number(read(app + "extension/popup.html").match(/popup-vault\.js\?v=(\d+)/)[1]);
  const index = read(app + "index.html");
  const shroudKey = Number(index.match(/shroud-ui\.js\?v=(\d+)/)[1]);
  const vaultUiKey = Number(index.match(/vault-ui\.js\?v=(\d+)/)[1]);
  assert.ok(csKey >= 4 && vKey >= 4 && pvKey >= 23 && shroudKey >= 7 && vaultUiKey >= 19, "slice 55-57 keys only ever move forward");
  const guard = read("tests/moonshroud-cache-keys.test.mjs");
  assert.match(guard, new RegExp('"chrome-storage\\.mjs": ' + csKey + ","));
  assert.match(guard, new RegExp('"shroud-ui\\.js": ' + shroudKey + ","));
  assert.match(guard, new RegExp('"popup-vault\\.js": ' + pvKey + ","));
  // C1 live: two adds started together — one lands, one is refused, memory and storage agree.
  const { createVault, openVault, createMemoryStorage } = await import(pathToFileURL(join(root, vaultCore)).href);
  {
    const storage = createMemoryStorage();
    const v = await createVault({ passphrase: "invented grok-84 passphrase", storage, iterations: 1_000 });
    const r = await Promise.allSettled([
      v.addEntry({ kind: "note", label: "Invented first", secret: "invented first secret" }),
      v.addEntry({ kind: "note", label: "Invented second", secret: "invented second secret" }),
    ]);
    assert.equal(r.filter((x) => x.status === "fulfilled").length, 1);
    assert.match(r.find((x) => x.status === "rejected").reason.message, /still being sealed/);
    const reopened = await openVault({ passphrase: "invented grok-84 passphrase", storage });
    assert.equal(reopened.listEntries().length, 1);
    assert.equal(v.listEntries().length, 1);
  }
  // C8-C10 live: the three refresh windows.
  const { createChromeStorageCache, POPUP_VAULT_KEY: K } = await import(pathToFileURL(join(root, adapter)).href);
  const gatedRefresh = async (h, a) => {
    const release = h.blockGet();
    const before = h.gets();
    const p = a.refresh();
    for (let i = 0; i < 100 && h.gets() === before; i++) await ticks(1);
    return { release, p };
  };
  {
    const h = hub();
    const seen = [];
    const a = await createChromeStorageCache({ area: h.area, onChanged: h.onChanged, onExternalChange: (v) => seen.push(v) });
    a.write("sealed-v1");
    await a.flush();
    const { release, p } = await gatedRefresh(h, a);
    h.external(K, "sealed-elsewhere");
    release();
    await p;
    await ticks();
    assert.deepEqual(seen, ["sealed-elsewhere"]);
    assert.equal(a.read(), "sealed-elsewhere", "an external change during a refresh read is not clobbered");
    assert.equal(h.map.get(K), "sealed-elsewhere");
  }
  {
    const h = hub();
    const a = await createChromeStorageCache({ area: h.area, onChanged: h.onChanged });
    a.write("sealed-v1");
    await a.flush();
    const { release, p } = await gatedRefresh(h, a);
    a.write("sealed-second");
    await ticks();
    release();
    await p;
    await a.flush();
    assert.equal(h.map.get(K), "sealed-second");
    assert.equal(a.read(), "sealed-second", "a write landed during a refresh read is not clobbered");
  }
  {
    const h = hub();
    const a = await createChromeStorageCache({ area: h.area, onChanged: h.onChanged });
    a.write("sealed-v1");
    await a.flush();
    h.map.set(K, "sealed-area");
    const { release, p } = await gatedRefresh(h, a);
    h.external(K, "sealed-v1");
    release();
    await p;
    assert.equal(a.read(), "sealed-v1", "a change carrying the cached value invalidates the read");
  }
});

test("F1-F3 are marked RESOLVED exactly while the app no longer leaves the probed gaps", () => {
  const content = brief();
  const resolved = (n) => new RegExp("^\\| F" + n + " \\| (High|Medium|Low) \\|.*RESOLVED", "m").test(content);
  // F1 was open while the popup does not name GROK-84 F1 (a failed flush after an external drop keeps the external-change status).
  assert.equal(resolved(1), /GROK-84 F1/.test(read(app + "extension/popup-vault.js")));
  // F2 was open while no app test names GROK-84 F2 (the Forget guard and unguarded-lock pins).
  assert.equal(resolved(2), /GROK-84 F2/.test(read(app + "tests/vault-popup.test.mjs")));
  // F3 was open while no browser step names GROK-84 F3 (the not-reviewable refusal after a good paste).
  assert.equal(resolved(3), /GROK-84 F3/.test(read(app + "tests/surfaces.browser.mjs")));
});
