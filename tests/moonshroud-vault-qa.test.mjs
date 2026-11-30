import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { createMediator, createSimulatedWallet } from "../apps/moonshroud/src/mediate.mjs";
import { SAMPLE_REQUESTS } from "../apps/moonshroud/src/samples.mjs";
import { createMemoryStorage, createVault, openVault } from "../apps/moonshroud/src/vault.mjs";

// GROK-59: guards for research/moonshroud-vault-qa.md. Values come from the
// project brief and the Moonshroud source, independently of the brief file.
const root = fileURLToPath(new URL("../", import.meta.url));
const briefPath = "research/moonshroud-vault-qa.md";
const addresses = {
  cardano: "addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
  midnight: "mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
};
const affiliation = "Independent builder — not affiliated with the Midnight Foundation or IOG.";
const read = (path) => readFileSync(join(root, path), "utf8");
const brief = () => read(briefPath);
const exact = (address) => new RegExp("(?<![\\w-])" + address + "(?![\\w-])");
const byId = (id) => structuredClone(SAMPLE_REQUESTS.find((s) => s.id === id).request);
const FAST = { iterations: 1000 };
const code = (path) => read(path).split("\n").filter((l) => !/^\s*\/\//.test(l)).join("\n");

test("the Moonshroud vault QA brief exists and has exactly one row in the research reading guide and the launch audit", () => {
  assert.ok(existsSync(join(root, briefPath)), briefPath + " is missing");
  const rows = [...read("research/README.md").matchAll(/^\| \[`moonshroud-vault-qa\.md`\]\(moonshroud-vault-qa\.md\) \(GROK-59\)/gm)];
  assert.equal(rows.length, 1);
  const audit = [...read("research/launch-audit.md").matchAll(/^\| `research\/moonshroud-vault-qa\.md` \(GROK-59\) \|/gm)];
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

test("every Preview or Preprod mention is labelled testnet, pins match, the vault boundary is held and no live run is claimed", () => {
  const content = brief();
  for (const line of content.split("\n").filter((l) => /Preview|Preprod/.test(l))) {
    assert.match(line, /testnet/i, "unlabelled network: " + line.slice(0, 80));
  }
  for (const pin of ["0.36.1", "0.28.0", "0.21.0", "5.0.1", "2.0.1", "4.1.0", "9.0.2", "4.4.101", "ledger 9"]) {
    assert.ok(content.includes(pin), pin);
  }
  assert.doesNotMatch(content, /Compact 0\.3[0-57-9]\b|DApp Connector (?!4\.1\.0)\d/);
  assert.ok(content.includes("No live Preview (testnet) run exists for it and none is claimed."));
  assert.match(content, /\*\*simulated\*\* mediation flow over a \*\*simulated\*\* wallet stub/);
  assert.match(content, /local security claim, not on-chain privacy, and not an audited password manager/);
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
  for (const topic of [/wallet/i, /proof server/i, /testnet/i, /browser/i, /real mediation/i, /audit/i]) assert.match(notVerified[1], topic);
});

test("the mediator, manifest and vault still hold the boundaries the brief marks PASS", async () => {
  const manifest = JSON.parse(read("apps/moonshroud/extension/manifest.json"));
  assert.equal(manifest.manifest_version, 3);
  // CLAUDE-SHROUD-17 flip: the manifest now declares exactly one
  // permission, "storage", for popup vault persistence — the other
  // keys stay undeclared.
  assert.deepEqual(manifest.permissions, ["storage"], "manifest declares storage only");
  for (const key of ["host_permissions", "optional_permissions", "content_scripts", "background"]) {
    assert.equal(manifest[key], undefined, "manifest must not declare " + key);
  }
  for (const f of ["src/vault.mjs", "src/mediate.mjs", "shroud-ui.js", "extension/popup.js"]) {
    assert.doesNotMatch(code("apps/moonshroud/" + f), /window\.midnight|chrome\.|innerHTML|\bfetch\s*\(|XMLHttpRequest|WebSocket|localStorage|sessionStorage|indexedDB/, f);
  }
  // Blocked never forwarded under approve-all; reject-all forwards nothing.
  const wallet = createSimulatedWallet();
  const approveAll = createMediator({ wallet, decide: () => "approve" });
  assert.equal((await approveAll.request(byId("submit-mainnet"))).outcome, "blocked");
  assert.equal(wallet.calls.length, 0);
  const rejectAll = createMediator({ wallet, decide: () => "reject" });
  for (const s of SAMPLE_REQUESTS) assert.notEqual((await rejectAll.request(structuredClone(s.request))).outcome, "forwarded", s.id);
  assert.equal(wallet.calls.length, 0);
  // Sealed blob: header fields only, no plaintext; wrong passphrase and tamper rejected; list is metadata only.
  const storage = createMemoryStorage();
  const vault = await createVault({ passphrase: "guard pass", storage, ...FAST });
  await vault.addEntry({ kind: "sign-in", label: "GuardLabel", secret: "GuardSecret", origin: "https://guard.example" });
  const raw = storage.read();
  const blob = JSON.parse(raw);
  assert.deepEqual(Object.keys(blob).sort(), ["iterations", "kdf", "payload", "salt", "verifier", "version"]);
  for (const leak of ["GuardLabel", "GuardSecret", "guard.example"]) assert.ok(!raw.includes(leak), leak);
  await assert.rejects(openVault({ passphrase: "wrong", storage }), /wrong passphrase or corrupted vault/);
  const bytes = Buffer.from(blob.payload.data, "base64");
  bytes[3] ^= 1;
  const tampered = createMemoryStorage();
  tampered.write(JSON.stringify({ ...blob, payload: { ...blob.payload, data: bytes.toString("base64") } }));
  await assert.rejects(openVault({ passphrase: "guard pass", storage: tampered }), /wrong passphrase or corrupted vault/);
  assert.deepEqual(Object.keys(vault.listEntries()[0]).sort(), ["id", "kind", "label", "origin"]);
  vault.lock();
  assert.throws(() => vault.listEntries(), /locked/);
  await assert.rejects(createVault({ passphrase: "x", storage, ...FAST }), /already holds a vault/);
  assert.match(read("apps/moonshroud/src/vault.mjs"), /const DEFAULT_ITERATIONS = 210_000;/);
});

test("F1, F2 and F6 stay honest: they are listed exactly while the code still behaves as probed", async () => {
  const content = brief();
  // F1 is open while the vault core relies on Node's Buffer (absent in browsers).
  const f1Open = /\bBuffer\b/.test(code("apps/moonshroud/src/vault.mjs"));
  assert.equal(/^\| F1 \| High \| `apps\/moonshroud\/src\/vault\.mjs:49-50`/m.test(content), f1Open);
  // F2 is open while the payload length tracks the entry count and the README still claims it reveals nothing.
  const storage = createMemoryStorage();
  const vault = await createVault({ passphrase: "p", storage, ...FAST });
  await vault.addEntry({ kind: "note", label: "a", secret: "b" });
  const one = JSON.parse(storage.read()).payload.data.length;
  await vault.addEntry({ kind: "note", label: "c", secret: "d" });
  await vault.addEntry({ kind: "note", label: "e", secret: "f" });
  const three = JSON.parse(storage.read()).payload.data.length;
  const f2Open = one !== three && /reveals nothing about how many entries exist/.test(read("apps/moonshroud/README.md"));
  assert.equal(/^\| F2 \| Medium \| `apps\/moonshroud\/README\.md:143-144`/m.test(content), f2Open);
  // F6 is open while an uncloneable request throws with no log entry.
  const m = createMediator({ wallet: createSimulatedWallet(), decide: () => "approve" });
  await m.request({ ...byId("connect-workshop"), extra: () => 1 }).catch(() => {});
  assert.equal(/^\| F6 \| Low \| `apps\/moonshroud\/src\/mediate\.mjs:67`/m.test(content), m.log.length === 0);
});
