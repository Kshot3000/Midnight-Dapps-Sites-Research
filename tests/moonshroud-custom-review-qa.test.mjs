import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// GROK-78: guards for research/moonshroud-custom-review-qa.md. Values come
// from the project brief and the Moonshroud source, independently of the brief file.
const root = fileURLToPath(new URL("../", import.meta.url));
const briefPath = "research/moonshroud-custom-review-qa.md";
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
const ui = "apps/moonshroud/shroud-ui.js";
const core = "apps/moonshroud/src/review.mjs";

test("the Moonshroud custom-review QA brief exists and has exactly one row in the research reading guide and the launch audit", () => {
  assert.ok(existsSync(join(root, briefPath)), briefPath + " is missing");
  const rows = [...read("research/README.md").matchAll(/^\| \[`moonshroud-custom-review-qa\.md`\]\(moonshroud-custom-review-qa\.md\) \(GROK-78\)/gm)];
  assert.equal(rows.length, 1);
  const audit = [...read("research/launch-audit.md").matchAll(/^\| `research\/moonshroud-custom-review-qa\.md` \(GROK-78\) \|/gm)];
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
  assert.match(content, /is a \*\*simulated\*\* review-and-mediation surface/);
  assert.match(content, /the \*\*simulated\*\* wallet stub/);
  assert.match(content, /CLAUDE-SHROUD-39 is \*\*merged on `main`\*\* \(PR #403, merge e0c82d8\)/);
  assert.match(content, /CLAUDE-SHROUD-40 is \*\*merged on `main`\*\* \(PR #405, merge 4706db0\)/);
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
  for (const s of ["CLAUDE-SHROUD-39", "CLAUDE-SHROUD-40", "PR #403", "PR #405", "shroud-ui.js?v=3", "never sign what you cannot read", "mediation log", "sign-data sample"]) {
    assert.ok(content.includes(s), s);
  }
  assert.match(content, /drift check is clean/);
  const notVerified = content.match(/^## NOT verified\n([\s\S]*?)(?=^## |^---$)/m);
  assert.ok(notVerified, "needs a NOT verified section");
  for (const topic of [/wallet/i, /proof server/i, /testnet/i, /browser/i, /real mediation/i, /audit/i, /Slices 41–49/, /unpacked/]) {
    assert.match(notVerified[1], topic);
  }
});

test("slices 39 and 40 still hold the boundaries the brief marks PASS", () => {
  const src = code(ui);
  // C1 / C2 / C3: parse -> same core -> clear the sample -> same card; never the mediator.
  const custom = fn(src, "function reviewCustom()");
  assert.match(custom, /^function reviewCustom\(\) \{\s*customError\.hidden = true;/, "C4 error re-hidden first");
  assert.ok(custom.includes("JSON.parse(customText.value)"), "C1 parse");
  assert.ok(custom.includes("review = reviewRequest(parsed);"), "C1 same core");
  assert.match(custom, /currentSample = null;\s*renderReview\(review\);/, "C2 clear before render");
  assert.doesNotMatch(custom, /mediator|decide\(/, "C3 never mediated");
  assert.equal((custom.match(/customError\.hidden = false;\s*return;/g) ?? []).length, 2, "C4 both refusals return");
  assert.match(fn(src, "function showReview(sample)"), /renderReview\(reviewRequest\(sample\.request\)\)/, "C1 same card");
  assert.match(fn(src, "async function decide(verb)"), /^async function decide\(verb\) \{\s*if \(!currentSample\) return;/, "C2 decide needs a sample");
  // C5: the cache key moved 2 -> 3 in slice 39 and has not gone backwards.
  assert.match(read("tests/moonshroud-cache-keys.test.mjs"), /CLAUDE-SHROUD-39 changed shroud-ui\.js \(review-your-own-request\n\/\/ panel on the review page\) -> key 3\./);
  const key = Number(read("apps/moonshroud/index.html").match(/shroud-ui\.js\?v=(\d+)/)[1]);
  assert.ok(key >= 3, "C5");
  // C6 / C7 / C8: blank counts as none, and every incomplete-request warning is reject level.
  const c = code(core);
  assert.equal(c.split('typeof p.recipient === "string" && p.recipient.trim()').length, 3, "C6 both methods");
  for (const w of [
    "no recipient is shown: you cannot see where this transfer would go — reject",
    "no amount is shown: you cannot see how much this transfer would move — reject",
    "no intended recipient is shown: you cannot see where this intent would send value — reject",
    "no intended amount is shown: you cannot see how much this intent would move — reject",
    "the message you would be signing is not shown: never sign what you cannot read — reject",
  ]) assert.ok(c.includes(w), w);
  assert.ok(c.includes('if (typeof p.message === "string" && p.message.trim()) r.shares.push(`the message being signed: ${p.message.trim()}`);'), "C8");
  // C9: the shipped sign-data sample still carries no message.
  const samples = read("apps/moonshroud/src/samples.mjs");
  const sign = samples.slice(samples.indexOf('id: "sign-data"'), samples.indexOf("}", samples.indexOf('method: "signData"')) + 1);
  assert.match(sign, /request: \{ method: "signData", origin: "https:\/\/forum\.example", network: "preprod" \}/, "C9");
  // C10: the bundled cores match.
  for (const f of ["review.mjs", "samples.mjs", "mediate.mjs"]) {
    assert.equal(read("apps/moonshroud/extension/src/" + f), read("apps/moonshroud/src/" + f), f);
  }
});

test("F1-F4 are marked RESOLVED exactly while the code and tests no longer behave as probed", () => {
  const content = brief();
  const resolved = (n) => new RegExp("^\\| F" + n + " \\| (High|Medium|Low) \\|.*RESOLVED", "m").test(content);
  const src = code(ui);
  const reviewTest = read("apps/moonshroud/tests/review.test.mjs");
  const browser = read("apps/moonshroud/tests/surfaces.browser.mjs");
  // F1 was open while showReview() left the custom error line alone.
  const f1Open = !/customError\.hidden = true/.test(fn(src, "function showReview(sample)") + fn(src, "function renderReview(review)"));
  assert.equal(resolved(1), !f1Open);
  // F2 was open while no app test fed makeIntent a blank recipient.
  const f2Open = !/method: "makeIntent"[^\n]*recipient: "\s+"/.test(reviewTest) && !/for \(const method of \["makeTransfer", "makeIntent"\]\)[\s\S]{0,300}recipient: "\s+"/.test(reviewTest);
  assert.equal(resolved(2), !f2Open);
  // F3 was open while no test read the never-sign warning off the shipped sign-data sample.
  const f3Open = !/"sign-data"[\s\S]{0,400}never sign what you cannot read/.test(reviewTest + browser);
  assert.equal(resolved(3), !f3Open);
  // F4 was open while the slice-39 DOM test pasted before ever showing a sample.
  const t39 = browser.slice(browser.indexOf("(CLAUDE-SHROUD-39)"), browser.indexOf("\n});\n", browser.indexOf("(CLAUDE-SHROUD-39)")));
  const f4Open = t39.indexOf("sample") === -1 || !/getByRole\("button", \{ name: \/A [^\n]*\}\)\.click\(\)[\s\S]*custom-review-button/.test(t39);
  assert.equal(resolved(4), !f4Open);
});
