import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// GROK-50: guards for research/rosca-qa.md. Values come from the project
// brief, the ROSCA contract, README, page copy and tests, independently of the brief file.
const root = fileURLToPath(new URL("../", import.meta.url));
const briefPath = "research/rosca-qa.md";
const guidePath = "research/README.md";
const app = "apps/rosca/";
const addresses = {
  cardano: "addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
  midnight: "mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
};
const affiliation = "Independent builder — not affiliated with the Midnight Foundation or IOG.";
const read = (path) => readFileSync(join(root, path), "utf8");
const brief = () => read(briefPath);
const exact = (address) => new RegExp("(?<![\\w-])" + address + "(?![\\w-])");

test("the ROSCA QA brief exists and has exactly one row in the research reading guide and the launch audit", () => {
  assert.ok(existsSync(join(root, briefPath)), briefPath + " is missing");
  const rows = [...read(guidePath).matchAll(/^\| \[`rosca-qa\.md`\]\(rosca-qa\.md\) \(GROK-50\)/gm)];
  assert.equal(rows.length, 1);
  const audit = [...read("research/launch-audit.md").matchAll(/^\| `research\/rosca-qa\.md` \(GROK-50\) \|/gm)];
  assert.equal(audit.length, 1);
});

test("the ROSCA QA brief ends with the byte-exact footer, says Tip and has no personal info", () => {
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
  assert.ok(content.includes("no live Preview run exists for this app"));
  assert.ok(content.includes("The trust-circle honesty boundary is held."));
  assert.ok(content.includes("HERMES-2 gap 7") && content.includes("gap 6"));
});

test("the ROSCA QA brief is proposal-only, numbers findings and fixes, and has a NOT verified section", () => {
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
  for (const topic of [/wallet/i, /proof server/i, /testnet/i, /settlement/i, /legal/i]) assert.match(notVerified[1], topic);
});

test("the documented circuit surface matches the contract the brief checked", () => {
  const contract = read(app + "contract/rosca.compact");
  for (const circuit of ["join", "startCircle", "contribute", "commitDraw", "revealDraw", "draw", "claim"]) {
    assert.match(contract, new RegExp("^export circuit " + circuit + "\\(", "m"), circuit);
  }
  assert.ok(contract.includes("pragma language_version 0.28;"));
  assert.ok(contract.includes('pad(32, "rosca:contrib"), roundHash, secret'), "per-round contribution nullifier");
  assert.ok(contract.includes("(contributed as Uint<64>) * (contributionUnits as Uint<64>)"), "pot = contributions x units");
  assert.ok(contract.includes("the private contribution ledger (HERMES-2 gap 7)"));
  assert.ok(contract.includes("the multi-party draw (HERMES-2 gap 6)"));
  assert.ok(contract.includes("forfeiting that round's draw, not the"));
  assert.doesNotMatch(contract, /receiveShielded|sendShielded|insertCoin|sendUnshielded|receiveUnshielded/, "the slice moves no tokens");
  assert.equal(JSON.parse(read(app + "package.json")).dependencies["@midnight-ntwrk/compact-runtime"], "0.21.0");
});

test("the ROSCA surfaces still carry the honesty lines the brief cites, with byte-exact footers", () => {
  const readme = read(app + "README.md");
  const page = read(app + "index.html");
  for (const [name, content] of Object.entries({ readme, page })) {
    for (const address of Object.values(addresses)) assert.match(content, exact(address), name + " footer address");
    assert.match(content, /@kshot9000\b/, name + " tag");
    assert.ok(content.includes(affiliation), name + " independence line");
    assert.doesNotMatch(content, /\bDonate\b/, name);
    assert.doesNotMatch(content, /guaranteed (payout|return)|earn interest|\bAPY\b/i, name);
  }
  assert.ok(readme.includes("**A ROSCA is a trust circle, not a bank.**"));
  assert.ok(readme.includes("No yield and no interest"));
  assert.ok(readme.includes("still lets them choose between two outcomes"));
  assert.ok(readme.includes("ran live on Preview (testnet) on 2026-11-30"));
  assert.ok(readme.includes("This private contribution ledger is **invented** (HERMES-2 gap 7)"));
  assert.ok(readme.includes("This multi-party draw is **invented** (HERMES-2 gap 6)"));
  assert.ok(page.includes("Local simulation"));
  assert.ok(page.includes("a ROSCA is a trust circle, not a bank"));
  assert.ok(page.includes("moves no assets"));
  assert.ok(existsSync(join(root, app + "RUNBOOK-LIVE-PREVIEW.md")), "the live runbook exists (CLAUDE-LIVE-7): the brief's live status was updated with it");
});

test("F1 and F2 stay honest: they are listed exactly while the slot disclosure and highest-seed rule remain", () => {
  const content = brief();
  const contract = read(app + "contract/rosca.compact");
  const f1Open = contract.includes("const slot = disclose(memberSlot());") && contract.match(/^export circuit contribute\([\s\S]*?^}/m)[0].includes("requireMember()");
  assert.equal(/^\| F1 \| High \| `apps\/rosca\/contract\/rosca\.compact:106-113, 136-147`/m.test(content), f1Open);
  const f2Open = contract.includes("seed > best.seed");
  assert.equal(/^\| F2 \| High \| `apps\/rosca\/contract\/rosca\.compact:12-15, 179-198`/m.test(content), f2Open);
});
