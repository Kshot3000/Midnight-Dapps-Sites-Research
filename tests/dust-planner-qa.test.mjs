import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// GROK-38: guards for research/dust-planner-qa.md. Values come
// from the project brief and the official DUST docs, independently of the brief file.
const root = fileURLToPath(new URL("../", import.meta.url));
const briefPath = "research/dust-planner-qa.md";
const guidePath = "research/README.md";
const addresses = {
  cardano: "addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
  midnight: "mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
};
const affiliation = "Independent builder — not affiliated with the Midnight Foundation or IOG.";
const read = (path) => readFileSync(join(root, path), "utf8");
const brief = () => read(briefPath);
const exact = (address) => new RegExp("(?<![\\w-])" + address + "(?![\\w-])");

test("the DUST Planner QA brief exists and has exactly one row in the research reading guide and the launch audit", () => {
  assert.ok(existsSync(join(root, briefPath)), briefPath + " is missing");
  const rows = [...read(guidePath).matchAll(/^\| \[`dust-planner-qa\.md`\]\(dust-planner-qa\.md\) \(GROK-38\)/gm)];
  assert.equal(rows.length, 1);
  const audit = [...read("research/launch-audit.md").matchAll(/^\| `research\/dust-planner-qa\.md` \(GROK-38\) \|/gm)];
  assert.equal(audit.length, 1);
});

test("the DUST Planner QA brief ends with the byte-exact footer, says Tip and has no personal info", () => {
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
  assert.doesNotMatch(content, /[\w.+-]+@[\w-]+\.[a-z]{2,}/i, "no email address");
  assert.doesNotMatch(content, /\(?\b\d{3}\)?[-. ]\d{3}[-. ]\d{4}\b/, "no phone number");
  assert.doesNotMatch(content, /\bKyle\b/, "no personal names");
});

test("the DUST Planner QA brief pins the current stack, labels testnets and uses proof-server port 6301 only", () => {
  const content = brief();
  for (const pin of ["0.36.1", "0.28.0", "0.21.0", "5.0.1", "2.0.1", "4.1.0", "9.0.2", "4.4.101", "ledger 9"]) {
    assert.ok(content.includes(pin), "missing pin " + pin);
  }
  assert.match(content, /Preview and Preprod are \*\*testnets\*\*/);
  assert.match(content, /:6301/);
  assert.doesNotMatch(content, /6300/);
  for (const source of ["guides/manage-dust", "concepts/dust-architecture", "relnotes/ledger-9", "relnotes/support-matrix"]) {
    assert.ok(content.includes("https://docs.midnight.network/" + source), "missing source " + source);
  }
});

test("the hand-worked examples in the brief match the official formulas and the planner model", async () => {
  const model = await import("../apps/dust-planner/dust-model.js");
  // Official ledger 9 parameters (manage-dust / dust-architecture), stated here independently.
  const ratio = 5_000_000_000n, rate = 8267n;
  assert.equal(model.NIGHT_DUST_RATIO, ratio);
  assert.equal(model.GENERATION_DECAY_RATE, rate);
  assert.equal(model.TIME_TO_CAP_SECONDS, (ratio + rate - 1n) / rate);
  const content = brief();
  const e1 = model.plan({ nightStars: 100_000_000n, registered: true, secondsElapsed: 604_800n, plannedSpendSpecks: 0n });
  assert.equal(model.formatDust(e1.currentSpecks), "499.98816");
  assert.equal(model.formatDust(e1.generationPerDaySpecks), "71.42688");
  assert.equal(e1.secondsToCap, 15n);
  const e2 = model.plan({ nightStars: 1_000_000n, registered: true, secondsElapsed: 302_400n, plannedSpendSpecks: 10n ** 15n });
  assert.equal(model.formatDust(e2.remainingAfterSpendSpecks), "1.4999408");
  assert.equal(e2.secondsToCapAfterSpend, 423_378n);
  const e3 = model.plan({ nightStars: 250_000_000n, registered: false, secondsElapsed: 172_800n, plannedSpendSpecks: 0n });
  assert.equal(e3.currentSpecks, 0n);
  assert.equal(model.formatDust(e3.capSpecks), "1250");
  const e4 = model.plan({ nightStars: 10_000_000n, registered: true, secondsElapsed: 1_209_600n, plannedSpendSpecks: 0n });
  assert.equal(e4.decaySecondsIfNightSpentNow, 604_815n);
  for (const figure of ["499.98816", "71.42688", "1.4999408", "423,378", "1250", "604,815"]) {
    assert.ok(content.includes(figure), "brief must show " + figure);
  }
  for (const id of ["E1", "E2", "E3", "E4"]) assert.match(content, new RegExp("^\\| " + id + " \\|.*\\| PASS \\|$", "m"));
});

test("the DUST Planner QA brief is proposal-only, numbers its fixes 1..n and has a NOT verified section", () => {
  const content = brief();
  assert.match(content, /proposals? only/i);
  assert.match(content, /^## 5\. Fix list/m);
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
  for (const topic of [/live parameters/i, /wallet/i, /testnet/i]) assert.match(notVerified[1], topic);
});

test("the DUST Planner surfaces still carry the lines the brief cites and their byte-exact footers", () => {
  const readme = read("apps/dust-planner/README.md");
  const page = read("apps/dust-planner/index.html");
  for (const [name, content] of Object.entries({ readme, page })) {
    for (const address of Object.values(addresses)) assert.match(content, exact(address), name + " footer address");
    assert.match(content, /@kshot9000\b/, name + " tag");
    assert.ok(content.includes(affiliation), name + " independence line");
    assert.doesNotMatch(content, /\bDonate\b/, name);
  }
  assert.match(readme, /Preview and Preprod are testnets/);
  assert.match(readme, /not a delay before decay/);
  assert.ok(page.includes("not a live wallet or network balance"));
  assert.ok(page.includes("Unregistered NIGHT generates nothing"));
  // F1 stays open while the planner footer still says "donation".
  const f1Open = /donation/i.test(page);
  assert.equal(/^\| F1 \| Medium \| `apps\/dust-planner\/index\.html:174, 180, 187`/m.test(brief()), f1Open);
});
