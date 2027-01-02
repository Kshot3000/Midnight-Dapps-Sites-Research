import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// GROK-41: guards for research/escrow-qa.md. Values come from the project
// brief and the escrow contract, independently of the brief file.
const root = fileURLToPath(new URL("../", import.meta.url));
const briefPath = "research/escrow-qa.md";
const guidePath = "research/README.md";
const addresses = {
  cardano: "addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
  midnight: "mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
};
const affiliation = "Independent builder — not affiliated with the Midnight Foundation or IOG.";
const read = (path) => readFileSync(join(root, path), "utf8");
const brief = () => read(briefPath);
const exact = (address) => new RegExp("(?<![\\w-])" + address + "(?![\\w-])");
const contract = () => read("apps/escrow/contract/escrow.compact");

test("the Escrow QA brief exists and has exactly one row in the research reading guide and the launch audit", () => {
  assert.ok(existsSync(join(root, briefPath)), briefPath + " is missing");
  const rows = [...read(guidePath).matchAll(/^\| \[`escrow-qa\.md`\]\(escrow-qa\.md\) \(GROK-41\)/gm)];
  assert.equal(rows.length, 1);
  const audit = [...read("research/launch-audit.md").matchAll(/^\| `research\/escrow-qa\.md` \(GROK-41\) \|/gm)];
  assert.equal(audit.length, 1);
});

test("the Escrow QA brief ends with the byte-exact footer, says Tip and has no personal info", () => {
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

test("the brief names every exported circuit in the compiled contract and nothing that is not there", () => {
  const content = brief();
  const impure = [...contract().matchAll(/^export circuit (\w+)/gm)].map((m) => m[1]);
  const pure = [...contract().matchAll(/^export pure circuit (\w+)/gm)].map((m) => m[1]);
  // The brief audited 8; settleUndecidedDispute was added later to fix its F2, then
  // freelancerRefund so a dispute can end without the arbiter,
  // then four circuits and one commitment for an agreed split. Preview refused the
  // 14 in one deployment, so seven of them became three. Since 2027-01-01 the
  // contract holds the money, and the freelancer joins with an invitation.
  assert.equal(impure.length, 10);
  assert.equal(pure.length, 8);
  for (const name of [...impure, ...pure]) assert.ok(content.includes("`" + name + "`"), name + " missing from brief");
  assert.ok(content.includes("8 impure circuits"));
  for (const role of ["client", "freelancer", "arbiter"]) {
    assert.ok(contract().includes('"escrow:' + role + ':v2"'), role + " domain tag");
    assert.ok(content.includes("escrow:" + role + ":v1"));
  }
});

test("every Preview or Preprod mention in the brief is labelled testnet and the pins match the matrix", () => {
  const content = brief();
  for (const line of content.split("\n").filter((l) => /Preview|Preprod/.test(l))) {
    assert.match(line, /testnet/i, "unlabelled network: " + line.slice(0, 80));
  }
  for (const pin of ["0.36.1", "0.28.0", "0.21.0", "5.0.1", "2.0.1", "4.1.0", "9.0.2", "4.4.101", "ledger 9"]) {
    assert.ok(content.includes(pin), pin);
  }
  assert.doesNotMatch(content, /Compact 0\.3[0-57-9]\b|compact compile \+0\.(?!36\.1)/);
});

test("the Escrow QA brief is proposal-only, numbers findings and fixes, and has a NOT verified section", () => {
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
  for (const topic of [/wallet/i, /proof server/i, /testnet/i, /custody/i]) assert.match(notVerified[1], topic);
});

test("the escrow surfaces still carry the lines the brief cites, byte-exact footers, and F1/F2 stay honest", () => {
  const readme = read("apps/escrow/README.md");
  const page = read("apps/escrow/index.html");
  for (const [name, content] of Object.entries({ readme, page })) {
    for (const address of Object.values(addresses)) assert.match(content, exact(address), name + " footer address");
    assert.match(content, /@kshot9000\b/, name + " tag");
    assert.ok(content.includes(affiliation), name + " independence line");
    assert.doesNotMatch(content, /\bDonate\b/, name);
    assert.match(content, /moves no tokens/, name + " no-token line");
  }
  assert.ok(readme.includes("it does **not** prove the work is satisfactory"));
  assert.ok(readme.includes("Preview and Preprod are testnets"));
  assert.ok(page.includes("not that the work is satisfactory"));
  assert.ok(page.includes("This browser runs a simulated contract."));
  const content = brief();
  // F1 stays open while the hub card still says "Prove a milestone is funded".
  const f1Open = read("sites/hub/index.html").includes("Prove a milestone is funded and delivery approved");
  assert.equal(/^\| F1 \| Medium \| `sites\/hub\/index\.html:250`/m.test(content), f1Open);
  // F2 stays open while the dispute circuits have no deadline check.
  const disputes = contract().match(/circuit openDispute[\s\S]*?export circuit resolveDispute/)[0];
  const f2Open = !/blockTime/.test(disputes);
  assert.equal(/^\| F2 \| Medium \| `apps\/escrow\/README\.md:39, 49`/m.test(content), f2Open);
});
