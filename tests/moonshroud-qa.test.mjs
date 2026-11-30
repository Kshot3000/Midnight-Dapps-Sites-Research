import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { REVIEWED_METHODS, reviewRequest } from "../apps/moonshroud/src/review.mjs";
import { SAMPLE_REQUESTS } from "../apps/moonshroud/src/samples.mjs";

// GROK-57: guards for research/moonshroud-qa.md. Values come from the
// project brief and the Moonshroud source, independently of the brief file.
const root = fileURLToPath(new URL("../", import.meta.url));
const briefPath = "research/moonshroud-qa.md";
const guidePath = "research/README.md";
const addresses = {
  cardano: "addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
  midnight: "mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
};
const affiliation = "Independent builder — not affiliated with the Midnight Foundation or IOG.";
const read = (path) => readFileSync(join(root, path), "utf8");
const brief = () => read(briefPath);
const exact = (address) => new RegExp("(?<![\\w-])" + address + "(?![\\w-])");
const ORIGIN = "https://a.example";

test("the Moonshroud QA brief exists and has exactly one row in the research reading guide and the launch audit", () => {
  assert.ok(existsSync(join(root, briefPath)), briefPath + " is missing");
  const rows = [...read(guidePath).matchAll(/^\| \[`moonshroud-qa\.md`\]\(moonshroud-qa\.md\) \(GROK-57\)/gm)];
  assert.equal(rows.length, 1);
  const audit = [...read("research/launch-audit.md").matchAll(/^\| `research\/moonshroud-qa\.md` \(GROK-57\) \|/gm)];
  assert.equal(audit.length, 1);
});

test("the Moonshroud QA brief ends with the byte-exact footer, says Tip and has no personal info", () => {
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

test("every Preview or Preprod mention is labelled testnet, pins match, and no live run is claimed", () => {
  const content = brief();
  for (const line of content.split("\n").filter((l) => /Preview|Preprod/.test(l))) {
    assert.match(line, /testnet/i, "unlabelled network: " + line.slice(0, 80));
  }
  for (const pin of ["0.36.1", "0.28.0", "0.21.0", "5.0.1", "2.0.1", "4.1.0", "9.0.2", "4.4.101", "ledger 9"]) {
    assert.ok(content.includes(pin), pin);
  }
  assert.doesNotMatch(content, /Compact 0\.3[0-57-9]\b|DApp Connector (?!4\.1\.0)\d/);
  assert.ok(content.includes("No live Preview (testnet) run exists for it and none is claimed."));
  assert.match(content, /\*\*simulated\*\* review core plus a \*\*simulated\*\* review screen/);
});

test("the Moonshroud QA brief is proposal-only, numbers findings and fixes, and has a NOT verified section", () => {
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
  for (const topic of [/wallet/i, /proof server/i, /testnet/i, /browser/i]) assert.match(notVerified[1], topic);
});

test("the Moonshroud surfaces still carry the honesty lines the brief cites, with byte-exact footers", () => {
  const readme = read("apps/moonshroud/README.md");
  const page = read("apps/moonshroud/index.html");
  for (const [name, content] of Object.entries({ readme, page })) {
    for (const address of Object.values(addresses)) assert.match(content, exact(address), name + " footer address");
    assert.match(content, /@kshot9000\b/, name + " tag");
    assert.ok(content.includes(affiliation), name + " independence line");
    assert.doesNotMatch(content, /\bDonate\b/, name);
    for (const line of content.split("\n").filter((l) => /Preview|Preprod/.test(l))) {
      assert.match(line, /testnet/i, name + " unlabelled network: " + line.slice(0, 80));
    }
  }
  assert.ok(page.includes("Simulated review screen — no wallet, no network, no browser yet"));
  assert.ok(page.includes("Approve (simulated)"));
  assert.match(readme, /`presentCredential` review are \*\*invented\*\* surface/);
  assert.match(readme, /A presentation hides the credential, not the contract/);
  // Default-reject holds and the presentation stays marked invented in the core.
  for (const s of SAMPLE_REQUESTS) assert.equal(reviewRequest(s.request).defaultAction, "reject", s.id);
  for (const s of SAMPLE_REQUESTS.filter((x) => x.request.method === "presentCredential")) {
    assert.ok(reviewRequest(s.request).invented.some((i) => i.includes("not a DApp Connector 4.1.0 method")), s.id);
  }
  for (const ui of ["apps/moonshroud/shroud-ui.js", "apps/moonshroud/vault-ui.js"]) {
    assert.doesNotMatch(read(ui), /innerHTML|insertAdjacentHTML|\bfetch\s*\(|XMLHttpRequest|WebSocket/, ui);
  }
});

test("F1–F3 stay honest: they are listed exactly while the core still behaves as probed", () => {
  const content = brief();
  // F1 is open while the core still reviews method names that are not in DApp Connector 4.1.0.
  const f1Open = ["balanceTransaction", "transferTransaction", "proveTransaction"].some((m) => REVIEWED_METHODS.includes(m))
    && reviewRequest({ method: "balanceUnsealedTransaction", origin: ORIGIN, network: "preview" }).risk === "blocked";
  assert.equal(/^\| F1 \| High \| `apps\/moonshroud\/src\/review\.mjs:79-115, 173`/m.test(content), f1Open);
  // F2 is open while an inherited Object key as a method throws instead of reviewing as blocked.
  let f2Open = false;
  try { reviewRequest({ method: "constructor", origin: ORIGIN, network: "preview" }); } catch { f2Open = true; }
  assert.equal(/^\| F2 \| Medium \| `apps\/moonshroud\/src\/review\.mjs:49, 154, 170-173`/m.test(content), f2Open);
  // F3 is open while a presentation with no origin but a self-asserted tab match is only medium risk.
  const p2 = reviewRequest({ method: "presentCredential", network: "preview", params: { claim: "c", challenge: "x", challengeFresh: true, originMatchesTab: true } });
  assert.equal(/^\| F3 \| Medium \| `apps\/moonshroud\/src\/review\.mjs:140-145/m.test(content), p2.risk === "medium");
});
