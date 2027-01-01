import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// GROK-47: guards for research/nightward-qa.md. Values come from the
// project brief and the NightWard contract source, independently of the brief file.
const root = fileURLToPath(new URL("../", import.meta.url));
const briefPath = "research/nightward-qa.md";
const guidePath = "research/README.md";
const addresses = {
  cardano: "addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
  midnight: "mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
};
const affiliation = "Independent builder — not affiliated with the Midnight Foundation or IOG.";
const read = (path) => readFileSync(join(root, path), "utf8");
const brief = () => read(briefPath);
const exact = (address) => new RegExp("(?<![\\w-])" + address + "(?![\\w-])");

test("the NightWard QA brief exists and has exactly one row in the research reading guide and the launch audit", () => {
  assert.ok(existsSync(join(root, briefPath)), briefPath + " is missing");
  const rows = [...read(guidePath).matchAll(/^\| \[`nightward-qa\.md`\]\(nightward-qa\.md\) \(GROK-47\)/gm)];
  assert.equal(rows.length, 1);
  const audit = [...read("research/launch-audit.md").matchAll(/^\| `research\/nightward-qa\.md` \(GROK-47\) \|/gm)];
  assert.equal(audit.length, 1);
});

test("the NightWard QA brief ends with the byte-exact footer, says Tip and has no personal info", () => {
  const content = brief();
  for (const [network, address] of Object.entries(addresses)) {
    assert.match(content, exact(address), "the " + network + " address must be complete");
  }
  const footer = content.slice(content.lastIndexOf("\n---\n"));
  assert.ok(footer.includes("- **Cardano (ADA):** " + addresses.cardano + "\n"));
  assert.ok(footer.includes("- **Midnight (shielded):** " + addresses.midnight + "\n"));
  assert.match(footer, /@kshot9000\b/);
  assert.ok(footer.includes(affiliation));
  assert.match(footer, /\bTip\b/);
  assert.doesNotMatch(content, /\bDonate\b/);
  assert.doesNotMatch(content, /\bKyle\b/);
  assert.doesNotMatch(content, /:6300\b/);
  for (const pin of ["0.36.1", "0.28.0", "0.21.0", "5.0.1", "2.0.1", "4.1.0", "9.0.2", "4.4.101", "ledger 9"]) {
    assert.ok(content.includes(pin), pin);
  }
  assert.ok(content.includes("No live Preview (testnet) run exists for this app and none is claimed."));
  assert.ok(content.includes("The honesty boundary is held, word for word, on all three surfaces."));
});

test("the NightWard QA brief is proposal-only, numbers findings and fixes, and has a NOT verified section", () => {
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
  for (const topic of [/wallet/i, /proof server/i, /testnet/i, /legal/i, /delivery/i]) assert.match(notVerified[1], topic);
});

test("the NightWard surfaces still carry the honesty lines the brief cites, with byte-exact footers", () => {
  const readme = read("apps/nightward/README.md");
  const page = read("apps/nightward/index.html");
  for (const [name, content] of Object.entries({ readme, page })) {
    for (const address of Object.values(addresses)) assert.match(content, exact(address), name + " footer address");
    assert.match(content, /@kshot9000\b/, name + " tag");
    assert.ok(content.includes(affiliation), name + " independence line");
    assert.doesNotMatch(content, /\bDonate\b/, name);
  }
  assert.ok(readme.includes("It does not show the consent was informed, freely given, or lawful"));
  assert.ok(readme.includes("**not legal compliance**"));
  assert.ok(readme.includes("**The records are never on Midnight.**"));
  assert.ok(readme.includes("It cannot claw back a subset already delivered"));
  assert.ok(readme.includes("There are no passive viewing keys and no silent background checks"));
  assert.ok(readme.includes("No tokens move in this slice"));
  assert.ok(readme.includes("The current contract was [verified on Preview (testnet)](RUNBOOK-LIVE-PREVIEW.md#latest-run)"));
  assert.ok(page.includes("A consent proof is NOT legal compliance"));
  assert.ok(page.includes("It generates no proofs, connects to no wallet or network, moves no tokens"));
});

test("F1 and F2 stay honest: they are listed exactly while the contract still records no asked scope", () => {
  const content = brief();
  const contract = read("apps/nightward/contract/nightward.compact");
  // F1 is open while accepted challenges are a bare set, with no asked scope bound to them.
  const f1Open = /export ledger acceptedChallenges: Set<Bytes<32>>;/.test(contract);
  assert.equal(/^\| F1 \| High \| `apps\/nightward\/contract\/nightward\.compact:128-131, 152-157, 181-186`/m.test(content), f1Open);
  // The fix holds only while each recorded key comes from the scope that circuit checks.
  for (const [circuit, record] of [
    ["presentCriteria", "recordAnswer(criteriaRequestKey(askerId, purpose, criteriaClass, nonce));"],
    ["presentAudit", "recordAnswer(auditRequestKey(askerId, purpose, criteriaClass, nonce));"],
    ["licence", "const key = licenceRequestKey(askerId, purpose, criteriaClass, payment, nonce);\n  recordAnswer(key);"],
  ]) {
    const body = contract.split("export circuit " + circuit + "(")[1].split("\n}")[0];
    assert.ok(body.includes("requireScope(purpose, criteriaClass);"), circuit + " scope check");
    assert.ok(body.includes(record), circuit + " key");
  }
  // F2 is open while a licence record carries no purpose.
  const record = contract.match(/struct LicenceRecord \{([\s\S]*?)\}/);
  const f2Open = Boolean(record) && !/purpose/.test(record[1]);
  assert.equal(/^\| F2 \| Medium \| `apps\/nightward\/contract\/nightward\.compact:15, 38-41, 171`/m.test(content), f2Open);
});
