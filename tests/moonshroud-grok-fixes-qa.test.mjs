import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { test } from "node:test";

// GROK-81: guards for research/moonshroud-grok-fixes-qa.md. Values come
// from the project brief and the Moonshroud source, independently of the brief file.
const root = fileURLToPath(new URL("../", import.meta.url));
const briefPath = "research/moonshroud-grok-fixes-qa.md";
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
const app = "apps/moonshroud/";
const pageVault = app + "vault-ui.js";
const popupVault = app + "extension/popup-vault.js";
const shroudUi = app + "shroud-ui.js";
const ARM = /renderEntries\(\);\s*scheduleIdleAutoLock\(\);/;
const CONFIRM = "if (removeConfirmId === entry.id) removeEntry(entry.id);";

test("the Moonshroud GROK-fixes QA brief exists and has exactly one row in the research reading guide and the launch audit", () => {
  assert.ok(existsSync(join(root, briefPath)), briefPath + " is missing");
  const rows = [...read("research/README.md").matchAll(/^\| \[`moonshroud-grok-fixes-qa\.md`\]\(moonshroud-grok-fixes-qa\.md\) \(GROK-81\)/gm)];
  assert.equal(rows.length, 1);
  const audit = [...read("research/launch-audit.md").matchAll(/^\| `research\/moonshroud-grok-fixes-qa\.md` \(GROK-81\) \|/gm)];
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

test("every Preview or Preprod mention is labelled testnet, pins match, simulated is labelled, slice 51 is reported merged and no live run is claimed", () => {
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
  assert.ok(content.includes("CLAUDE-SHROUD-51 (PR #429, merge 38740e2) is **merged on `main`**"));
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
  for (const s of ["GROK-76 F2", "GROK-76 F3", "GROK-78 F1", "GROK-78 F2", "GROK-78 F3", "GROK-78 F4", "PR #429", "scheduleIdleAutoLock", "removeConfirmId", "showReview()", "#custom-review-error", "shroud-ui.js?v=5", "makeIntent", "never sign what you cannot read", "No mediated requests yet", "Sibling probe", "RESOLVED"]) {
    assert.ok(content.includes(s), s);
  }
  const notVerified = content.match(/^## NOT verified\n([\s\S]*?)(?=^## |^---$)/m);
  assert.ok(notVerified, "needs a NOT verified section");
  for (const topic of [/wallet/i, /proof server/i, /testnet/i, /browser/i, /audit/i, /Slices 52–55/, /unpacked/, /PR #429/]) {
    assert.match(notVerified[1], topic);
  }
});

test("slice 51 still holds the boundaries the brief marks PASS", async () => {
  // C1: each surface arms the idle timer inside Create's and Open's own body.
  for (const path of [pageVault, popupVault]) {
    const src = code(path);
    assert.match(fn(src, "async function create()"), ARM, path + " create");
    assert.match(fn(src, "async function open()"), ARM, path + " open");
    assert.match(fn(src, "function scheduleIdleAutoLock()"), /if \(!vault \|\| !vault\.isUnlocked\(\)\) return;/, path + " I8");
  }
  // C1 / C3: the app tests pin each function separately, and the Confirm guard on both surfaces.
  for (const t of ["vault-ui.test.mjs", "vault-popup.test.mjs"]) {
    const src = read(app + "tests/" + t);
    assert.ok(src.includes('fn(ui, "async function create()")') && src.includes('fn(ui, "async function open()")'), t + " per-function pins");
    assert.ok(src.includes(CONFIRM), t + " Confirm pin");
  }
  assert.ok(code(pageVault).includes(CONFIRM));
  assert.ok(code(popupVault).includes(CONFIRM));
  // C2 / C8: the page Open auto-lock step and the sample-first paste step.
  const browser = read(app + "tests/surfaces.browser.mjs");
  const openStep = browser.slice(browser.indexOf('test("page vault: Open (not just Create) arms the idle auto-lock'));
  assert.match(openStep.slice(0, openStep.indexOf("\n});\n")), /#vault-lock[\s\S]*#vault-open[\s\S]*auto-locked after 1 minute/);
  const paste = browser.slice(browser.indexOf('test("review page: a pasted request is reviewed locally'));
  const pasteBody = paste.slice(0, paste.indexOf("\n});\n"));
  assert.ok(pasteBody.indexOf("A workshop site asks to connect") < pasteBody.indexOf("#custom-request-text"), "sample shown first");
  assert.match(pasteBody, /Approve \(simulated\)[\s\S]*No mediated requests yet[\s\S]*Reject \(simulated\)[\s\S]*No mediated requests yet/);
  // C4: showReview hides the stale error before rendering, and is the only way a sample is shown.
  const ui = code(shroudUi);
  const show = fn(ui, "function showReview(sample)");
  assert.ok(show.indexOf("customError.hidden = true;") !== -1 && show.indexOf("customError.hidden = true;") < show.indexOf("renderReview("));
  assert.equal([...ui.matchAll(/showReview\(/g)].length, 2, "one definition and one caller");
  // C5: the shroud-ui.js key in index.html matches the root guard's EXPECTED entry.
  const key = read(app + "index.html").match(/shroud-ui\.js\?v=(\d+)/)[1];
  assert.match(read("tests/moonshroud-cache-keys.test.mjs"), new RegExp('"shroud-ui\\.js": ' + key + ","));
  // C6 / C7 / sibling probe: live review-core behaviour.
  const { reviewRequest } = await import(pathToFileURL(join(root, app + "src/review.mjs")).href);
  const { SAMPLE_REQUESTS } = await import(pathToFileURL(join(root, app + "src/samples.mjs")).href);
  for (const method of ["makeTransfer", "makeIntent"]) {
    const r = reviewRequest({ method, origin: "https://x.example", network: "preview", params: { recipient: "   ", amount: "" } });
    assert.equal(r.warnings.filter((w) => /no (intended )?(recipient|amount) is shown/.test(w) && w.endsWith("— reject")).length, 2, method);
    assert.ok(!r.shares.some((s) => s.includes("recipient:")), method);
  }
  const signed = reviewRequest(SAMPLE_REQUESTS.find((s) => s.id === "sign-data").request);
  assert.ok(signed.warnings.some((w) => w.includes("never sign what you cannot read — reject")));
  assert.ok(!signed.shares.some((s) => s.includes("the message being signed")));
  const review = read(app + "src/review.mjs");
  assert.equal([...review.matchAll(/warnings\.push\("[^"]*— reject"\)/g)].length, 13, "13 reject-level warnings swept");
});

test("F1-F3 are marked RESOLVED exactly while the code and docs no longer behave as probed", () => {
  const content = brief();
  const resolved = (n) => new RegExp("^\\| F" + n + " \\| (High|Medium|Low) \\|.*RESOLVED", "m").test(content);
  // F1 was open while a refused paste on the review page left the reviewed-only note visible.
  const custom = fn(code(shroudUi), "function reviewCustom()");
  const refused = custom.split("customError.hidden = false;").slice(0, 2).map((part) => part.slice(part.lastIndexOf("catch")));
  assert.equal(refused.length, 2, "two refused branches");
  const f1Open = refused.some((branch) => !branch.includes("decisionNote.hidden = true;"));
  assert.equal(resolved(1), !f1Open);
  // F2 was open while no browser test named for it drove popup Open into the idle auto-lock.
  const f2Open = !/GROK-81 F2/.test(read(app + "tests/surfaces.browser.mjs"));
  assert.equal(resolved(2), !f2Open);
  // F3 was open while the Status line credited slice 51's stale-error fix to the popup.
  const f3Open = read(app + "README.md").includes("the popup hiding a stale custom-review error for every sample kind");
  assert.equal(resolved(3), !f3Open);
});
