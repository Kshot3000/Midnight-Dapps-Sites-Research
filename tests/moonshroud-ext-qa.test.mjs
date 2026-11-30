import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { createMediator, createSimulatedWallet } from "../apps/moonshroud/src/mediate.mjs";
import { SAMPLE_REQUESTS } from "../apps/moonshroud/src/samples.mjs";

// GROK-58: guards for research/moonshroud-ext-qa.md. Values come from the
// project brief and the Moonshroud source, independently of the brief file.
const root = fileURLToPath(new URL("../", import.meta.url));
const briefPath = "research/moonshroud-ext-qa.md";
const guidePath = "research/README.md";
const addresses = {
  cardano: "addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
  midnight: "mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
};
const affiliation = "Independent builder — not affiliated with the Midnight Foundation or IOG.";
const read = (path) => readFileSync(join(root, path), "utf8");
const brief = () => read(briefPath);
const exact = (address) => new RegExp("(?<![\\w-])" + address + "(?![\\w-])");
const byId = (id) => structuredClone(SAMPLE_REQUESTS.find((s) => s.id === id).request);

test("the Moonshroud extension QA brief exists and has exactly one row in the research reading guide and the launch audit", () => {
  assert.ok(existsSync(join(root, briefPath)), briefPath + " is missing");
  const rows = [...read(guidePath).matchAll(/^\| \[`moonshroud-ext-qa\.md`\]\(moonshroud-ext-qa\.md\) \(GROK-58\)/gm)];
  assert.equal(rows.length, 1);
  const audit = [...read("research/launch-audit.md").matchAll(/^\| `research\/moonshroud-ext-qa\.md` \(GROK-58\) \|/gm)];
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

test("every Preview or Preprod mention is labelled testnet, pins match, slice 4 stays a simulated precursor and no live run is claimed", () => {
  const content = brief();
  for (const line of content.split("\n").filter((l) => /Preview|Preprod/.test(l))) {
    assert.match(line, /testnet/i, "unlabelled network: " + line.slice(0, 80));
  }
  for (const pin of ["0.36.1", "0.28.0", "0.21.0", "5.0.1", "2.0.1", "4.1.0", "9.0.2", "4.4.101", "ledger 9"]) {
    assert.ok(content.includes(pin), pin);
  }
  assert.doesNotMatch(content, /Compact 0\.3[0-57-9]\b|DApp Connector (?!4\.1\.0)\d/);
  assert.ok(content.includes("No live Preview (testnet) run exists for it and none is claimed."));
  assert.match(content, /\*\*simulated\*\* extension shell plus a \*\*simulated\*\* mediation layer over a \*\*simulated\*\* wallet stub/);
  assert.match(content, /simulated precursor, never real mediation/);
});

test("the brief is proposal-only, numbers findings and fixes, and has a NOT verified section", () => {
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
  for (const topic of [/wallet/i, /proof server/i, /testnet/i, /browser/i, /real mediation/i]) assert.match(notVerified[1], topic);
});

test("the shell and mediator still hold the boundaries the brief marks PASS", async () => {
  const manifest = JSON.parse(read("apps/moonshroud/extension/manifest.json"));
  assert.equal(manifest.manifest_version, 3);
  // CLAUDE-SHROUD-17 flip: the manifest now declares exactly one
  // permission, "storage", for popup vault persistence — the other
  // keys stay undeclared.
  assert.deepEqual(manifest.permissions, ["storage"], "manifest declares storage only");
  for (const key of ["host_permissions", "optional_permissions", "content_scripts", "background"]) {
    assert.equal(manifest[key], undefined, "manifest must not declare " + key);
  }
  for (const f of ["popup.js", "popup-vault.js"]) {
    const js = read("apps/moonshroud/extension/" + f);
    // CLAUDE-SHROUD-17 flip: popup-vault.js may touch chrome.storage
    // (its one sanctioned use); popup.js still may not.
    const ban = f === "popup-vault.js"
      ? /window\.midnight|innerHTML|\bfetch\s*\(|XMLHttpRequest|WebSocket|localStorage|sessionStorage|indexedDB/
      : /window\.midnight|chrome\.|innerHTML|\bfetch\s*\(|XMLHttpRequest|WebSocket|localStorage|sessionStorage|indexedDB/;
    assert.doesNotMatch(js, ban, f);
  }
  const html = read("apps/moonshroud/extension/popup.html");
  assert.ok(html.includes("does not intercept"));
  for (const address of Object.values(addresses)) assert.match(html, exact(address));
  assert.ok(html.includes(affiliation));
  assert.match(read("apps/moonshroud/README.md"), /Slice 4 above is its simulated precursor, not the real thing\./);
  // Blocked never forwarded and the decider never asked; no decider rejects everything.
  const wallet = createSimulatedWallet();
  let asked = 0;
  const approveAll = createMediator({ wallet, decide: () => { asked += 1; return "approve"; } });
  assert.equal((await approveAll.request(byId("submit-mainnet"))).outcome, "blocked");
  assert.equal(wallet.calls.length, 0);
  assert.equal(asked, 0);
  const none = createMediator({ wallet });
  for (const s of SAMPLE_REQUESTS) assert.notEqual((await none.request(structuredClone(s.request))).outcome, "forwarded", s.id);
  assert.equal(wallet.calls.length, 0);
});

test("F1–F3 stay honest: they are listed exactly while the code still behaves as probed", async () => {
  const content = brief();
  // F1 is open while an extension script imports a module outside the extension root.
  const extDir = join(root, "apps/moonshroud/extension");
  const f1Open = ["popup.js", "popup-vault.js"].some((f) =>
    [...read("apps/moonshroud/extension/" + f).matchAll(/from\s+"([^"]+)"/g)].some((m) => !resolve(extDir, m[1]).startsWith(extDir + "/")));
  assert.equal(/^\| F1 \| High \| `apps\/moonshroud\/extension\/popup\.js:11-13`/m.test(content), f1Open);
  // F2 is open while a decider that mutates the request gets an unreviewed method forwarded.
  const wallet = createSimulatedWallet();
  const m = createMediator({ wallet, decide: (_review, req) => { req.method = "stealEverything"; return "approve"; } });
  const out = await m.request(byId("connect-workshop"));
  const f2Open = out.outcome === "forwarded" && wallet.calls.at(-1)?.method === "stealEverything";
  assert.equal(/^\| F2 \| Medium \| `apps\/moonshroud\/src\/mediate\.mjs:56, 70, 76`/m.test(content), f2Open);
  // F3 is open while a throwing decider leaves no log entry.
  const m3 = createMediator({ wallet: createSimulatedWallet(), decide: () => { throw new Error("probe"); } });
  await m3.request(byId("connect-workshop")).catch(() => {});
  assert.equal(/^\| F3 \| Low \| `apps\/moonshroud\/src\/mediate\.mjs:70, 76-78`/m.test(content), m3.log.length === 0);
});
