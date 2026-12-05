import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { test } from "node:test";

// GROK-83: guards for research/moonshroud-reconcile-qa.md. Values come
// from the project brief and the Moonshroud source, independently of the brief file.
const root = fileURLToPath(new URL("../", import.meta.url));
const briefPath = "research/moonshroud-reconcile-qa.md";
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
const review = app + "src/review.mjs";

// A chrome.storage.local-shaped hub with gateable set AND get: onChanged fires only on a real value change, as Chrome does.
function hub() {
  const map = new Map();
  const listeners = [];
  const setGates = [];
  const getGates = [];
  const fire = (k) => {
    const change = { [k]: { newValue: map.has(k) ? map.get(k) : undefined } };
    for (const fn of listeners) fn(change, "local");
  };
  const gate = (list) => { let release; list.push(new Promise((r) => { release = r; })); return release; };
  return {
    map,
    blockSet: () => gate(setGates),
    blockGet: () => gate(getGates),
    external(k, v) { const had = map.get(k); map.set(k, v); if (had !== v) fire(k); },
    onChanged: { addListener: (fn) => listeners.push(fn) },
    area: {
      get: async (k) => {
        const snap = map.has(k) ? { [k]: map.get(k) } : {};
        if (getGates.length) await getGates.shift();
        return snap;
      },
      set: async (obj) => {
        if (setGates.length) await setGates.shift();
        for (const [k, v] of Object.entries(obj)) { const had = map.get(k); map.set(k, v); if (had !== v) fire(k); }
      },
      remove: async (k) => { if (map.delete(k)) fire(k); },
    },
  };
}
const ticks = async (n = 10) => { for (let i = 0; i < n; i++) await new Promise((r) => setTimeout(r, 0)); };

test("the Moonshroud reconcile QA brief exists and has exactly one row in the research reading guide and the launch audit", () => {
  assert.ok(existsSync(join(root, briefPath)), briefPath + " is missing");
  const rows = [...read("research/README.md").matchAll(/^\| \[`moonshroud-reconcile-qa\.md`\]\(moonshroud-reconcile-qa\.md\) \(GROK-83\)/gm)];
  assert.equal(rows.length, 1);
  const audit = [...read("research/launch-audit.md").matchAll(/^\| `research\/moonshroud-reconcile-qa\.md` \(GROK-83\) \|/gm)];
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

test("every Preview or Preprod mention is labelled testnet, pins match, simulated is labelled, slices 53-54 are reported merged and swept on current main", () => {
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
  assert.ok(content.includes("CLAUDE-SHROUD-53 (PR #437, merge fdd2a6c) and CLAUDE-SHROUD-54 (PR #439, merge abed058) are both **merged on `main`**"));
  assert.ok(content.includes("**every slice-53 and slice-54 claim below was swept on current `main`, not on fdd2a6c or abed058**"));
});

test("the brief is proposal-only, numbers findings and fixes, covers the packet's checks and has a NOT verified section", () => {
  const content = brief();
  assert.match(content, /proposals? only/i);
  assert.match(content, /^## 7\. Fix list/m);
  const fixes = [...content.matchAll(/^(\d+)\. \*\*File:\*\*/gm)].map((m) => Number(m[1]));
  assert.ok(fixes.length >= 4);
  assert.deepEqual(fixes, fixes.map((_, i) => i + 1));
  const findings = [...content.matchAll(/^\| F(\d+) \| (High|Medium|Low) \|/gm)];
  assert.ok(findings.length >= 1);
  assert.deepEqual(findings.map((m) => Number(m[1])), findings.map((_, i) => i + 1));
  const count = (level) => findings.filter((m) => m[2] === level).length;
  const summary = findings.length + " findings: " + count("High") + " High, " + count("Medium") + " Medium, " + count("Low") + " Low.";
  assert.ok(content.includes(summary), "summary must read: " + summary);
  for (const s of ["onExternalChange", "mid-queue", "not clobbered", "chrome-storage.mjs?v=3", "popup-vault.js?v=21", "popup.js?v=6", "review.mjs?v=2", "byte-identical", "presentCredential", "hintUsage", "reviewed-only note", "custom-review error", "GROK-79 F1–F5", "GROK-80", "CLAUDE-SHROUD-55", "PR #437", "PR #439", "RESOLVED"]) {
    assert.ok(content.includes(s), s);
  }
  const notVerified = content.match(/^## NOT verified\n([\s\S]*?)(?=^## |^---$)/m);
  assert.ok(notVerified, "needs a NOT verified section");
  for (const topic of [/wallet/i, /proof server/i, /testnet/i, /browser/i, /audit/i, /Slice 55/, /unpacked/, /PR #437/, /chrome\.storage/]) {
    assert.match(notVerified[1], topic);
  }
});

test("slices 53-54 still hold the boundaries the brief marks PASS", async () => {
  // C1-C3: the drain reconcile reads under `reconciling`, defers when a write queued during the read, re-reads after an external change.
  const src = code(adapter);
  assert.match(src, /while \(pendingOps === 0 && midQueueExternal\) \{\s*midQueueExternal = false;\s*reconciling = true;/);
  assert.match(src, /if \(pendingOps !== 0\) \{\s*midQueueExternal = true;\s*break;\s*\}/);
  assert.match(src, /if \(pendingOps > 0 \|\| reconciling\) \{\s*midQueueExternal = true;/);
  assert.equal(read(adapter), read(app + "extension/src/chrome-storage.mjs"));
  assert.equal(read(review), read(app + "extension/src/review.mjs"));
  // C5 / C12: cache keys only move forward from slices 53-54 and agree with the app pins and the root guard.
  const csKey = Number(read(app + "extension/popup-vault.js").match(/from "\.\/src\/chrome-storage\.mjs\?v=(\d+)"/)[1]);
  const html = read(app + "extension/popup.html");
  const pvKey = Number(html.match(/popup-vault\.js\?v=(\d+)/)[1]);
  const popupKey = Number(html.match(/popup\.js\?v=(\d+)/)[1]);
  const reviewKey = Number(read(app + "extension/popup.js").match(/from "\.\/src\/review\.mjs\?v=(\d+)"/)[1]);
  assert.ok(csKey >= 3 && pvKey >= 21 && popupKey >= 6 && reviewKey >= 2, "slice 53-54 keys only ever move forward");
  assert.match(read("tests/moonshroud-cache-keys.test.mjs"), new RegExp('"chrome-storage\\.mjs": ' + csKey + ","));
  assert.match(read("tests/moonshroud-cache-keys.test.mjs"), new RegExp('"review\\.mjs": ' + reviewKey + ","));
  // C6 / C7: show() hides the stale error; both refusal branches drop the reviewed-only note.
  const popup = code(app + "extension/popup.js");
  assert.match(popup, /function show\(sample\) \{\s*customError\.hidden = true;/);
  assert.equal([...popup.matchAll(/reviewedOnlyNote\?\.remove\(\);\s*reviewedOnlyNote = null;/g)].length, 2);
  // C9 / C10: contract and methods are listed only when the request names them.
  const { reviewRequest } = await import(pathToFileURL(join(root, review)).href);
  const pc = (params) => reviewRequest({ method: "presentCredential", origin: "https://verifier.example", network: "preview", params }).shares;
  const base = { claim: "age over 18", challenge: "c-1", challengeFresh: true };
  assert.ok(pc(base).some((s) => /contract .*not shown in this request/.test(s)));
  assert.ok(pc({ ...base, contract: "   " }).every((s) => !/belongs to: /.test(s)));
  assert.ok(pc({ ...base, contract: "nightpass-sample" }).some((s) => s.includes("belongs to: nightpass-sample (public)")));
  const hu = (params) => reviewRequest({ method: "hintUsage", origin: "https://site.example", network: "preview", params });
  assert.ok(hu({ methods: ["connect", "submitTransaction"] }).shares.some((s) => s.includes("connect, submitTransaction")));
  assert.ok(hu({}).shares.some((s) => /no method list is shown/.test(s)));
  assert.equal(hu({}).risk, "low");
  // C1 / C2 live: the PR #437 window and an external change during the reconcile read.
  const { createChromeStorageCache, POPUP_VAULT_KEY: K } = await import(pathToFileURL(join(root, adapter)).href);
  {
    const h = hub();
    const a = await createChromeStorageCache({ area: h.area, onChanged: h.onChanged });
    const releaseSet = h.blockSet();
    a.write("sealed-mine");
    h.external(K, "sealed-elsewhere");
    const releaseGet = h.blockGet();
    releaseSet();
    await ticks();
    a.write("sealed-second");
    releaseGet();
    await a.flush();
    await ticks();
    assert.equal(h.map.get(K), "sealed-second");
    assert.equal(a.read(), "sealed-second", "a write queued during the reconcile read is not clobbered");
  }
  {
    const h = hub();
    const seen = [];
    const a = await createChromeStorageCache({ area: h.area, onChanged: h.onChanged, onExternalChange: (v) => seen.push(v) });
    const releaseSet = h.blockSet();
    a.write("sealed-mine");
    h.external(K, "ext-1");
    const releaseGet = h.blockGet();
    releaseSet();
    await ticks();
    const before = a.read();
    h.external(K, "ext-2");
    assert.ok(seen.includes("ext-2"), "the surface is told");
    assert.equal(a.read(), before, "not adopted mid-read");
    releaseGet();
    await ticks(20);
    assert.equal(a.read(), "ext-2");
    assert.equal(h.map.get(K), "ext-2");
  }
});

test("F1-F4 are marked RESOLVED exactly while the app no longer leaves the probed gaps", () => {
  const content = brief();
  const resolved = (n) => new RegExp("^\\| F" + n + " \\| (High|Medium|Low) \\|.*RESOLVED", "m").test(content);
  // F1 was open while no app test names GROK-83 F1 (the drain's deferral re-arm).
  assert.equal(resolved(1), /GROK-83 F1/.test(read(app + "tests/chrome-storage.test.mjs")));
  const browser = read(app + "tests/surfaces.browser.mjs");
  // F2 was open while no browser step names GROK-83 F2 (a paste over a sample's live buttons).
  assert.equal(resolved(2), /GROK-83 F2/.test(browser));
  // F3 was open while no browser step names GROK-83 F3 (the not-reviewable refusal clears the note).
  assert.equal(resolved(3), /GROK-83 F3/.test(browser));
  // F4 was open while the popup does not name GROK-83 F4 (a refusal clears the stale review card).
  assert.equal(resolved(4), /GROK-83 F4/.test(read(app + "extension/popup.js")));
});
