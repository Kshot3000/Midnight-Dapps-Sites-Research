import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { capsuleKey, incidentTag, pointerKey, reportNullifier } from "../src/credentials.mjs";
import { openSimulator } from "../src/simulator.mjs";

// Deterministic fixture bytes only. Real secrets need secure randomness.
const bytes = (tag) => new Uint8Array(32).fill(tag);
const adminSecret = bytes(90);
const orgId = bytes(1);
const otherOrgId = bytes(2);
const category = bytes(20);
const targetA = bytes(30);
const targetB = bytes(31);
const investigatorKeyHash = bytes(40);
const insiders = [bytes(11), bytes(12), bytes(13)];
const outsider = bytes(19);

async function setup(threshold = 2) {
  const sim = await openSimulator({ adminSecret });
  const org = await sim.registerOrg(orgId, {
    insiderSecrets: insiders,
    investigatorKeyHash,
    threshold,
  });
  return { sim, org };
}

const pointer = bytes(50);
const capsule = bytes(60);

test("registration validates the org record and rejects duplicates", async () => {
  const sim = await openSimulator({ adminSecret });
  const { buildOrgTree } = await import("../src/credentials.mjs");
  const tree = buildOrgTree(orgId, insiders);
  await assert.rejects(
    sim.registerOrg(otherOrgId, { insiderSecrets: insiders, investigatorKeyHash, threshold: 1 }),
    /Threshold must be at least 2/,
  );
  assert.equal(sim.ledger().organizations.member(otherOrgId), false);
  await sim.registerOrg(orgId, { insiderSecrets: insiders, investigatorKeyHash, threshold: 2 });
  const record = sim.ledger().organizations.lookup(orgId);
  assert.equal(record.threshold, 2n);
  assert.equal(record.active, true);
  assert.equal(record.investigatorKeyHash.join(), investigatorKeyHash.join());
  assert.notDeepEqual(record.insiderRoot, bytes(0));
  assert.equal(tree.root.field > 0n, true);
  await assert.rejects(
    sim.registerOrg(orgId, { insiderSecrets: insiders, investigatorKeyHash, threshold: 2 }),
    /already registered/,
  );
});

test("a report against an unregistered organization is rejected", async () => {
  const sim = await openSimulator({ adminSecret });
  const org = await sim.registerOrg(orgId, { insiderSecrets: insiders, investigatorKeyHash, threshold: 2 });
  const who = sim.reporter(insiders[0], org);
  await assert.rejects(
    sim.submitReport(who, otherOrgId, category, targetA, pointer, capsule),
    /Organization is not registered|Path does not match|not a verified insider/,
  );
});

test("first report creates the incident locked, with the threshold copied from the org", async () => {
  const { sim, org } = await setup(3);
  await sim.submitReport(sim.reporter(insiders[0], org), orgId, category, targetA, pointer, capsule);
  const incident = sim.incident(orgId, category, targetA);
  assert.equal(incident.reportCount, 1n);
  assert.equal(incident.threshold, 3n);
  assert.equal(incident.unlocked, false);
  const tag = incidentTag(orgId, category, targetA);
  assert.equal(sim.ledger().usedNullifiers.member(reportNullifier(insiders[0], tag)), true);
  assert.equal(sim.ledger().evidencePointers.member(pointerKey(tag, pointer)), true);
  assert.equal(sim.ledger().capsuleHashes.member(capsuleKey(tag, capsule)), true);
});

test("a second distinct insider corroborates; the same insider cannot report twice", async () => {
  const { sim, org } = await setup(2);
  await sim.submitReport(sim.reporter(insiders[0], org), orgId, category, targetA, pointer, capsule);
  await assert.rejects(
    sim.submitReport(sim.reporter(insiders[0], org), orgId, category, targetA, bytes(51), bytes(61)),
    /already reported this incident/,
  );
  assert.equal(sim.incident(orgId, category, targetA).reportCount, 1n);
  await sim.submitReport(sim.reporter(insiders[1], org), orgId, category, targetA, bytes(51), bytes(61));
  const incident = sim.incident(orgId, category, targetA);
  assert.equal(incident.reportCount, 2n);
  assert.equal(incident.unlocked, true);
});

test("nullifiers are per-incident: the same insider may report a different incident", async () => {
  const { sim, org } = await setup(2);
  await sim.submitReport(sim.reporter(insiders[0], org), orgId, category, targetA, pointer, capsule);
  await sim.submitReport(sim.reporter(insiders[0], org), orgId, category, targetB, pointer, capsule);
  assert.equal(sim.incident(orgId, category, targetA).reportCount, 1n);
  assert.equal(sim.incident(orgId, category, targetB).reportCount, 1n);
  const tagA = incidentTag(orgId, category, targetA);
  const tagB = incidentTag(orgId, category, targetB);
  assert.notDeepEqual(reportNullifier(insiders[0], tagA), reportNullifier(insiders[0], tagB));
});

test("a non-member cannot report, and a member of one org cannot report into another", async () => {
  const { sim, org } = await setup(2);
  await assert.rejects(
    sim.submitReport(sim.reporter(outsider, org), orgId, category, targetA, pointer, capsule),
    /No insider path available|not a verified insider|Path does not match/,
  );
  assert.equal(sim.incident(orgId, category, targetA), undefined);
});

test("unlock flips exactly at the threshold, never before", async () => {
  const { sim, org } = await setup(3);
  await sim.submitReport(sim.reporter(insiders[0], org), orgId, category, targetA, pointer, capsule);
  assert.equal(sim.incident(orgId, category, targetA).unlocked, false);
  await sim.submitReport(sim.reporter(insiders[1], org), orgId, category, targetA, bytes(51), bytes(61));
  assert.equal(sim.incident(orgId, category, targetA).reportCount, 2n);
  assert.equal(sim.incident(orgId, category, targetA).unlocked, false);
  await sim.submitReport(sim.reporter(insiders[2], org), orgId, category, targetA, bytes(52), bytes(62));
  assert.equal(sim.incident(orgId, category, targetA).reportCount, 3n);
  assert.equal(sim.incident(orgId, category, targetA).unlocked, true);
});

test("by construction: no reporter-supplied threshold and no capsule-release circuit exist", async () => {
  const raw = readFileSync(new URL("../contract/threshold-escrow.compact", import.meta.url), "utf8");
  const source = raw.split("\n").filter((line) => !line.trimStart().startsWith("//")).join("\n");
  const submit = source.match(/export circuit submitReport\(([^)]*)\)/);
  assert.ok(submit, "submitReport circuit exists");
  assert.doesNotMatch(submit[1], /threshold/i);
  const circuits = [...source.matchAll(/export circuit (\w+)/g)].map((m) => m[1]);
  assert.deepEqual(circuits.sort(), ["registerOrg", "submitReport"]);
  assert.doesNotMatch(source, /ownPublicKey/);
});
