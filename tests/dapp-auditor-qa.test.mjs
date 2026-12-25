import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { auditContract } from "../apps/dapp-auditor/src/auditor.mjs";

// GROK-45: guards for research/dapp-auditor-qa.md. Values come from the
// project brief and the auditor source, independently of the brief file.
const root = fileURLToPath(new URL("../", import.meta.url));
const briefPath = "research/dapp-auditor-qa.md";
const guidePath = "research/README.md";
const addresses = {
  cardano: "addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
  midnight: "mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
};
const affiliation = "Independent builder — not affiliated with the Midnight Foundation or IOG.";
const read = (path) => readFileSync(join(root, path), "utf8");
const brief = () => read(briefPath);
const exact = (address) => new RegExp("(?<![\\w-])" + address + "(?![\\w-])");
const HEADER = "pragma language_version 0.28;\nimport CompactStandardLibrary;\nexport ledger pub: Bytes<32>;\nexport ledger n: Uint<64>;\nwitness s(): Bytes<32>;\nwitness amt(): Uint<64>;\n";

test("the Dapp Auditor QA brief exists and has exactly one row in the research reading guide and the launch audit", () => {
  assert.ok(existsSync(join(root, briefPath)), briefPath + " is missing");
  const rows = [...read(guidePath).matchAll(/^\| \[`dapp-auditor-qa\.md`\]\(dapp-auditor-qa\.md\) \(GROK-45\)/gm)];
  assert.equal(rows.length, 1);
  const audit = [...read("research/launch-audit.md").matchAll(/^\| `research\/dapp-auditor-qa\.md` \(GROK-45\) \|/gm)];
  assert.equal(audit.length, 1);
});

test("the Dapp Auditor QA brief ends with the byte-exact footer, says Tip and has no personal info", () => {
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
  assert.doesNotMatch(content, /:6300\b/, "proof server is :6301 only");
});

test("every Preview or Preprod mention is labelled testnet, pins match, and the brief never calls the auditor a safety guarantee", () => {
  const content = brief();
  for (const line of content.split("\n").filter((l) => /Preview|Preprod/.test(l))) {
    assert.match(line, /testnet/i, "unlabelled network: " + line.slice(0, 80));
  }
  for (const pin of ["0.36.1", "0.28.0", "0.21.0", "5.0.1", "2.0.1", "4.1.0", "9.0.2", "4.4.101", "ledger 9"]) {
    assert.ok(content.includes(pin), pin);
  }
  assert.doesNotMatch(content, /Compact 0\.3[0-57-9]\b|compact compile \+0\.(?!36\.1)/);
  assert.ok(content.includes("No live Preview (testnet) run exists for it and none is claimed."));
  assert.ok(content.includes("there is no Compact contract and no simulator"));
  assert.ok(content.includes("Static analysis is never sold as a safety guarantee."));
});

test("the Dapp Auditor QA brief is proposal-only, numbers findings and fixes, and has a NOT verified section", () => {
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
  for (const topic of [/wallet/i, /proof server/i, /testnet/i, /heuristic/i]) assert.match(notVerified[1], topic);
});

test("the auditor surfaces still carry the honesty lines the brief cites, with byte-exact footers", () => {
  const readme = read("apps/dapp-auditor/README.md");
  const page = read("apps/dapp-auditor/index.html");
  for (const [name, content] of Object.entries({ readme, page })) {
    for (const address of Object.values(addresses)) assert.match(content, exact(address), name + " footer address");
    assert.match(content, /@kshot9000\b/, name + " tag");
    assert.ok(content.includes(affiliation), name + " independence line");
    assert.doesNotMatch(content, /\bDonate\b/, name);
    assert.doesNotMatch(content, /Preview|Preprod|mainnet/i, name + " names no network");
  }
  assert.match(readme, /never\s+"this\s+dApp\s+is\s+safe"/);
  assert.ok(page.includes("Static heuristic read — not a security proof"));
  assert.ok(page.includes("No wallet, no network, no chain"));
  assert.ok(read("apps/dapp-auditor/src/samples.mjs").includes("Neither is a shipped contract."));
});

test("F1 and F2 stay honest: they are listed exactly while the analyser still behaves as probed", () => {
  const content = brief();
  // F1 is open while a witness disclosed inside a larger expression is still listed as kept private.
  const p5 = auditContract(HEADER + "export circuit c(): [] { n = disclose(amt() + 0); }\n", "p5");
  const f1Open = p5.warnings.length === 0 && p5.keepPrivate.includes("amt");
  assert.equal(/^\| F1 \| High \| `apps\/dapp-auditor\/README\.md:12-13`/m.test(content), f1Open);
  // F2 is open while a witness comparison that ends in a bracket, as NightWard's did when probed, still trips witness-disclosed.
  const nightward = auditContract("witness holderPurpose(): Uint<64>;\nexport circuit c(purpose: Uint<64>): [] {\n  assert(disclose(holderPurpose() == disclose(purpose)), \"no\");\n}\n", "nightward");
  const f2Open = nightward.warnings.some((w) => w.kind === "witness-disclosed" && w.witness === "holderPurpose");
  assert.equal(/^\| F2 \| Medium \| `apps\/dapp-auditor\/src\/auditor\.mjs:109-115`/m.test(content), f2Open);
});
