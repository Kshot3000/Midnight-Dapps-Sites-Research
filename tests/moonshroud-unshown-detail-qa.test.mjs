import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { test } from "node:test";

// GROK-79: guards for research/moonshroud-unshown-detail-qa.md. Values come
// from the project brief and the Moonshroud source, independently of the brief file.
const root = fileURLToPath(new URL("../", import.meta.url));
const briefPath = "research/moonshroud-unshown-detail-qa.md";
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
const popup = "apps/moonshroud/extension/popup.js";
const core = "apps/moonshroud/src/review.mjs";
const loadCore = () => import(pathToFileURL(join(root, core)).href);

test("the Moonshroud unshown-detail QA brief exists and has exactly one row in the research reading guide and the launch audit", () => {
  assert.ok(existsSync(join(root, briefPath)), briefPath + " is missing");
  const rows = [...read("research/README.md").matchAll(/^\| \[`moonshroud-unshown-detail-qa\.md`\]\(moonshroud-unshown-detail-qa\.md\) \(GROK-79\)/gm)];
  assert.equal(rows.length, 1);
  const audit = [...read("research/launch-audit.md").matchAll(/^\| `research\/moonshroud-unshown-detail-qa\.md` \(GROK-79\) \|/gm)];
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

test("every Preview or Preprod mention is labelled testnet, pins match, simulated is labelled, all six slices are reported merged and no live run is claimed", () => {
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
  assert.match(content, /CLAUDE-SHROUD-41 is \*\*merged on `main`\*\* \(PR #407, merge 06d4e73\)/);
  for (const [slice, pr, sha] of [[42, 408, "f7e2697"], [43, 410, "6546f0b"], [44, 413, "c2b6723"], [45, 414, "74a8302"], [46, 416, "dcbd50f"]]) {
    assert.ok(content.includes(`CLAUDE-SHROUD-${slice} (PR #${pr}, merge ${sha})`), "slice " + slice);
  }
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
  for (const s of ["CLAUDE-SHROUD-41", "CLAUDE-SHROUD-46", "PR #407", "PR #416", "popup.js?v=4", "presentCredential", "getProvingProvider", "makeIntent", "mediation log", "sibling"]) {
    assert.ok(content.includes(s), s);
  }
  assert.match(content, /drift check is clean/);
  const notVerified = content.match(/^## NOT verified\n([\s\S]*?)(?=^## |^---$)/m);
  assert.ok(notVerified, "needs a NOT verified section");
  for (const topic of [/wallet/i, /proof server/i, /testnet/i, /browser/i, /real mediation/i, /audit/i, /Slices 47–51/, /unpacked/]) {
    assert.match(notVerified[1], topic);
  }
});

test("slices 41 to 46 still hold the boundaries the brief marks PASS", async () => {
  const src = code(popup);
  // C1-C4: the popup's pasted panel parses, reviews through the same core, clears the buttons, never mediates.
  const custom = fn(src, "function reviewCustom()");
  assert.match(custom, /^function reviewCustom\(\) \{\s*customError\.hidden = true;/, "C4 error re-hidden first");
  assert.ok(custom.includes("JSON.parse(customText.value)"), "C1 parse");
  assert.ok(custom.includes("review = reviewRequest(parsed);"), "C1 same core");
  assert.match(custom, /renderReview\(review\);\s*decisionEl\.replaceChildren\(\);/, "C2 buttons cleared");
  assert.doesNotMatch(custom, /mediator|pendingDecision/, "C3 never mediated");
  assert.equal((custom.match(/customError\.hidden = false;\s*return;/g) ?? []).length, 2, "C4 both refusals return");
  // C5: popup.js moved 3 -> 4 in slice 41 and has not gone backwards.
  assert.match(read("tests/moonshroud-cache-keys.test.mjs"), /CLAUDE-SHROUD-41 changed popup\.js \(the same panel in the\n\/\/ extension popup\) -> key 4\./);
  const key = Number(read("apps/moonshroud/extension/popup.html").match(/popup\.js\?v=(\d+)/)[1]);
  assert.ok(key >= 4, "C5");
  // C6-C10: every non-shown form of every unshown detail warns at reject level, lists nothing about it, reviews high.
  const { reviewRequest } = await loadCore();
  const forms = [undefined, null, "", "  \t", 42, 0, true, {}, ["x"], NaN];
  const R = (method, params) => reviewRequest({ method, origin: "https://x.example", network: "preview", params });
  const rejects = (r) => r.warnings.filter((w) => w.endsWith("— reject")).length;
  const cred = { claim: "holder is over 21", challenge: "sample-challenge-7f3a", challengeFresh: true, originMatchesTab: true };
  for (const v of forms) {
    const c = R("presentCredential", { ...cred, claim: v });
    assert.equal(rejects(c), 1, "C6 claim " + String(v));
    assert.equal(c.proves.length, 0, "C6");
    const h = R("presentCredential", { ...cred, challenge: v });
    assert.equal(rejects(h), 1, "C8/C9 challenge " + String(v));
    assert.ok(!h.shares.some((s) => s.includes("challenge that was answered")), "C9");
    for (const m of ["balanceUnsealedTransaction", "balanceSealedTransaction", "submitTransaction", "getProvingProvider"]) {
      const t = R(m, { transaction: v });
      assert.equal(rejects(t), 1, `C7/C10 ${m} ${String(v)}`);
      assert.deepEqual([t.shares, t.proves, t.risk], [[], [], "high"], `C7/C10 ${m} ${String(v)}`);
    }
    if (typeof v === "number" && Number.isFinite(v)) continue;
    for (const m of ["makeTransfer", "makeIntent"]) {
      const a = R(m, { recipient: "sample-recipient", amount: v });
      assert.equal(rejects(a), 1, `C8/C9 ${m} amount ${String(v)}`);
      assert.ok(!a.shares.some((s) => s.includes("amount:")), "C8/C9");
    }
  }
  // Shown forms unchanged.
  assert.equal(R("presentCredential", cred).risk, "low");
  for (const m of ["balanceUnsealedTransaction", "balanceSealedTransaction", "getProvingProvider", "submitTransaction"]) {
    assert.equal(R(m, { transaction: "sample transaction summary" }).risk, "low", m);
  }
  assert.ok(R("makeTransfer", { recipient: "r", amount: 0 }).shares.includes("the amount: 0"));
  // C11: the bundled core matches.
  assert.equal(read("apps/moonshroud/extension/src/review.mjs"), read(core));
});

test("F1-F5 are marked RESOLVED exactly while the code and tests no longer behave as probed", async () => {
  const content = brief();
  const resolved = (n) => new RegExp("^\\| F" + n + " \\| (High|Medium|Low) \\|.*RESOLVED", "m").test(content);
  const src = code(popup);
  const browser = read("apps/moonshroud/tests/surfaces.browser.mjs");
  const reviewTest = read("apps/moonshroud/tests/review.test.mjs");
  const t41 = browser.slice(browser.indexOf("(CLAUDE-SHROUD-41)"), browser.indexOf("\n});\n", browser.indexOf("(CLAUDE-SHROUD-41)")));
  // F1 was open while the popup's show() left the custom error line alone.
  const f1Open = !/customError\.hidden = true/.test(fn(src, "function show(sample)"));
  assert.equal(resolved(1), !f1Open);
  // F2 was open while the slice-41 DOM test pasted before ever approving a sample.
  const f2Open = !/Approve \(simulated\)" \}\)\.click\(\)[\s\S]*custom-review-button/.test(t41);
  assert.equal(resolved(2), !f2Open);
  // F3 was open while the slice-43 test only excluded shares containing "the transaction".
  const t43 = reviewTest.slice(reviewTest.indexOf("(CLAUDE-SHROUD-43)"), reviewTest.indexOf("\n});\n", reviewTest.indexOf("(CLAUDE-SHROUD-43)")));
  const f3Open = !/shares\.length, 0|shares, \[\]|includes\("transaction"\)|proved transaction/.test(t43);
  assert.equal(resolved(3), !f3Open);
  const { reviewRequest } = await loadCore();
  const R = (method, params) => reviewRequest({ method, origin: "https://x.example", network: "preview", params });
  // F4 was open while presentCredential listed a NightPass contract the request never named.
  const f4Open = R("presentCredential", { claim: "holder is over 21", challenge: "c", challengeFresh: true, originMatchesTab: true }).shares.includes("which NightPass contract the credential belongs to (public)");
  assert.equal(resolved(4), !f4Open);
  // F5 was open while hintUsage reviewed a methods list identically to none.
  const f5Open = JSON.stringify(R("hintUsage", { methods: ["makeTransfer", "signData"] })) === JSON.stringify(R("hintUsage", undefined));
  assert.equal(resolved(5), !f5Open);
});
