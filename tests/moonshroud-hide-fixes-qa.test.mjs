import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// GROK-74: guards for research/moonshroud-hide-fixes-qa.md. Values come
// from the project brief and the Moonshroud source, independently of the brief file.
const root = fileURLToPath(new URL("../", import.meta.url));
const briefPath = "research/moonshroud-hide-fixes-qa.md";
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
const adapter = "apps/moonshroud/src/chrome-storage.mjs";
const core = "apps/moonshroud/src/vault.mjs";

test("the Moonshroud hide + fixes QA brief exists and has exactly one row in the research reading guide and the launch audit", () => {
  assert.ok(existsSync(join(root, briefPath)), briefPath + " is missing");
  const rows = [...read("research/README.md").matchAll(/^\| \[`moonshroud-hide-fixes-qa\.md`\]\(moonshroud-hide-fixes-qa\.md\) \(GROK-74\)/gm)];
  assert.equal(rows.length, 1);
  const audit = [...read("research/launch-audit.md").matchAll(/^\| `research\/moonshroud-hide-fixes-qa\.md` \(GROK-74\) \|/gm)];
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

test("every Preview or Preprod mention is labelled testnet, pins match, simulated is labelled, both slices are reported merged and no live run is claimed", () => {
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
  assert.match(content, /CLAUDE-SHROUD-34 is \*\*merged on `main`\*\* \(PR #383, merge ddc39db\)/);
  assert.match(content, /CLAUDE-SHROUD-35 is \*\*merged on `main`\*\* \(PR #387, merge c1ca39f\)/);
  // The popup storage is a fake area; the probe must say so.
  assert.match(content, /\*\*Popup probe \(fake `chrome\.storage\.local`/);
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
  for (const s of ["CLAUDE-SHROUD-34", "CLAUDE-SHROUD-35", "CLAUDE-SHROUD-36", "PR #383", "PR #387"]) assert.ok(content.includes(s), s);
  const notVerified = content.match(/^## NOT verified\n([\s\S]*?)(?=^## |^---$)/m);
  assert.ok(notVerified, "needs a NOT verified section");
  for (const topic of [/wallet/i, /proof server/i, /testnet/i, /browser/i, /real mediation/i, /audit/i, /Slices 36–46/, /unpacked/]) {
    assert.match(notVerified[1], topic);
  }
});

test("slices 34 and 35 still hold the boundaries the brief marks PASS", () => {
  for (const [f, html, id] of [[page, "apps/moonshroud/index.html", "vault"], [popup, "apps/moonshroud/extension/popup.html", "pv"]]) {
    const src = code(f);
    // C1: one Hide button, inside the revealed box.
    const markup = read(html);
    const box = markup.slice(markup.indexOf('id="' + id + '-revealed"'), markup.indexOf("</p>", markup.indexOf('id="' + id + '-revealed"')));
    assert.match(box, new RegExp('id="' + id + '-revealed-hide"'), f + " C1");
    assert.equal(markup.split('id="' + id + '-revealed-hide"').length, 2, f + " C1 one button");
    // C2: Hide is wired straight to clearRevealed, and clearRevealed neither locks nor re-renders.
    assert.equal(src.split('revealedHideButton.addEventListener("click", clearRevealed);').length, 2, f + " C2 wiring");
    const clear = fn(src, "function clearRevealed()");
    assert.match(clear, /revealedText\.textContent = "";\s*revealedBox\.hidden = true;/, f + " C2");
    assert.doesNotMatch(clear, /lock\(|renderEntries|storage\./, f + " C2");
  }
  // C6: the core assigns the new key/header only after the re-seal write.
  for (const f of [core, "apps/moonshroud/extension/src/vault.mjs"]) {
    const src = code(f);
    const change = src.slice(src.indexOf("async changePassphrase(nextPassphrase)"));
    const write = change.indexOf("await persist(nextKey, nextHeader, entriesAtStart, epochAtStart);");
    assert.ok(write > 0 && write < change.indexOf("key = nextKey;") && write < change.indexOf("header = nextHeader;"), f + " C6");
  }
  // C7: no echo is queued for a clear of an absent value; a failed op drops its entry.
  // CLAUDE-SHROUD-47 (GROK-74 F1): the comparison is now against
  // `queued` — the value the area will hold after the queued ops
  // run — not `persisted`; the no-unechoable-echo rule itself holds.
  const a = code(adapter);
  assert.match(a, /const echoPushed = queued !== null;\s*if \(echoPushed\) pendingEchoes\.push\(null\);/, "C7 clear");
  // CLAUDE-SHROUD-79: the failed op's entry now TRANSFERS to a
  // still-queued duplicate carrying the same landed value (that
  // duplicate's set fires the echo the entry was counting) and
  // is dropped only when no such operation exists — the C7
  // no-swallowed-genuine-change rule itself holds either way.
  // CLAUDE-SHROUD-80: the transfer is now one case of a full
  // recomputation — the failure path walks every still-queued
  // operation from `persisted` in queue order, keeping/gaining
  // an entry exactly when its landed value differs from the
  // running expectation and dropping it when it no longer
  // differs (a rewrite of the persisted value behind a failed
  // clear fires no echo at all) — the C7 rule holds either way.
  assert.match(a, /let expected = persisted;\s*for \(const r of opRecords\) \{\s*const willEcho = r\.landed !== expected;/, "C7 failed op");
  // C8: the popup Forget reads what is stored before it clears.
  const forget = fn(code(popup), "async function forget()");
  assert.ok(forget.indexOf("hadStoredBlob = storage.read() !== null;") > 0 && forget.indexOf("hadStoredBlob = storage.read() !== null;") < forget.indexOf("storage.clear();"), "C8");
  assert.ok(forget.includes("Forgotten: nothing was stored, so nothing was removed."), "C8");
  // C12 / C15: the workflow keeps the failing test -z; cache-key history and bundled copies.
  const wf = read(".github/workflows/moonshroud.yml");
  assert.ok(wf.includes('test -z "$(git status --porcelain -- apps/moonshroud/extension/src)"'), "C12");
  const keys = read("tests/moonshroud-cache-keys.test.mjs");
  assert.match(keys, /CLAUDE-SHROUD-34 changed vault-ui\.js and popup-vault\.js again\n\/\/ \(hide-revealed-secret control\) -> keys 12 and 11\./);
  assert.match(keys, /CLAUDE-SHROUD-35 changed popup-vault\.js again \(Forget reads the\n\/\/ stored blob before clearing, GROK-71 F3\) -> key 12\./);
  for (const f of ["review.mjs", "samples.mjs", "mediate.mjs", "vault.mjs", "backup.mjs", "chrome-storage.mjs"]) {
    assert.equal(read("apps/moonshroud/extension/src/" + f), read("apps/moonshroud/src/" + f), f);
  }
  for (const [briefFile, n] of [["research/moonshroud-boundary-ci-fixes-qa.md", 7], ["research/moonshroud-passphrase-grok68-fixes-qa.md", 5]]) {
    const marks = [...read(briefFile).matchAll(/^\| F\d+ \| (High|Medium|Low) \|.*RESOLVED 2026-11-30 by CLAUDE-SHROUD-35/gm)];
    assert.equal(marks.length, n, briefFile + " C15");
  }
});

test("F1-F9 are marked RESOLVED exactly while the code and tests no longer behave as probed", () => {
  const content = brief();
  const resolved = (n) => new RegExp("^\\| F" + n + " \\| (High|Medium|Low) \\|.*RESOLVED", "m").test(content);
  const a = read(adapter);
  const popupSrc = read(popup);
  const uiTest = read("apps/moonshroud/tests/vault-ui.test.mjs");
  const popupTest = read("apps/moonshroud/tests/vault-popup.test.mjs");
  const hubTest = read("apps/moonshroud/tests/chrome-storage.test.mjs");
  const b = read("apps/moonshroud/tests/surfaces.browser.mjs");
  const readmeTest = read("apps/moonshroud/tests/readme-boundary.test.mjs");
  // F1 was open while the adapter pushed echoes against `persisted` and the popup Forget had no re-entry guard.
  const f1Open = a.includes("const echoPushed = persisted !== null;") && !/forgetInFlight|forgetting/.test(popupSrc);
  assert.equal(resolved(1), !f1Open);
  // F2 was open while the Hide DOM tests never compared the rest of the surface across Hide.
  const f2Open = !/revealed-hide[\s\S]{0,400}entries"\)\.innerHTML\(\)/.test(b);
  assert.equal(resolved(2), !f2Open);
  // F3 was open while the box pins sliced up to the entry-label field.
  const f3Open = uiTest.includes("html.indexOf('id=\"vault-entry-label\"')") || popupTest.includes("html.indexOf('id=\"pv-entry-label\"')");
  assert.equal(resolved(3), !f3Open);
  // F4 was open while the R1 test modelled the catch instead of running popup-vault.js.
  const f4Open = popupTest.includes("modelled exactly as popup-vault.js ships it");
  assert.equal(resolved(4), !f4Open);
  // F5 was open while no hub test wrote the already-persisted value.
  const f5Open = !/already persisted|same value/i.test(hubTest);
  assert.equal(resolved(5), !f5Open);
  // F6 was open while no DOM test read the popup's nothing-stored Forget status.
  const f6Open = !b.includes("nothing was stored, so nothing was removed");
  assert.equal(resolved(6), !f6Open);
  // F7 was open while the surfaces imported the cores without a cache key.
  const f7Open = popupSrc.includes('from "./src/vault.mjs";') || read(page).includes('from "./src/vault.mjs";');
  assert.equal(resolved(7), !f7Open);
  // F8 was open while the boundary pin did not forbid "destroys" wording next to the popup.
  const f8Open = !/destroy/.test(readmeTest);
  assert.equal(resolved(8), !f8Open);
  // F9 was open while the README Status line did not name slice 34.
  const status = read("apps/moonshroud/README.md").split("\n").find((l) => l.includes("(slice 35)")) ?? "";
  const f9Open = !status.includes("(slice 34)");
  assert.equal(resolved(9), !f9Open);
});
