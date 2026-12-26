import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  buildOrgTree,
  capsuleKey,
  createInsiderCredential,
  incidentTag,
  insiderLeaf,
  insiderRootHash,
  pathFromRoster,
  pointerKey,
  reportNullifier,
} from "../src/credentials.mjs";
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
const leavesFor = (id) => insiders.map((secret) => insiderLeaf(secret, id));

async function setup(threshold = 2) {
  const sim = await openSimulator({ adminSecret });
  const org = await sim.registerOrg(orgId, {
    insiderLeaves: leavesFor(orgId),
    investigatorKeyHash,
    threshold,
  });
  return { sim, org };
}

const pointer = bytes(50);
const capsule = bytes(60);

test("registration validates the org record and rejects duplicates", async () => {
  const sim = await openSimulator({ adminSecret });
  const tree = buildOrgTree(leavesFor(orgId));
  await assert.rejects(
    sim.registerOrg(otherOrgId, { insiderLeaves: leavesFor(otherOrgId), investigatorKeyHash, threshold: 1 }),
    /Threshold must be at least 2/,
  );
  assert.equal(sim.ledger().organizations.member(otherOrgId), false);
  await sim.registerOrg(orgId, { insiderLeaves: leavesFor(orgId), investigatorKeyHash, threshold: 2 });
  const record = sim.ledger().organizations.lookup(orgId);
  assert.equal(record.threshold, 2n);
  assert.equal(record.active, true);
  assert.equal(record.investigatorKeyHash.join(), investigatorKeyHash.join());
  assert.notDeepEqual(record.insiderRoot, bytes(0));
  assert.equal(tree.root.field > 0n, true);
  await assert.rejects(
    sim.registerOrg(orgId, { insiderLeaves: leavesFor(orgId), investigatorKeyHash, threshold: 2 }),
    /already registered/,
  );
});

test("a report against an unregistered organization is rejected", async () => {
  const sim = await openSimulator({ adminSecret });
  const org = await sim.registerOrg(orgId, { insiderLeaves: leavesFor(orgId), investigatorKeyHash, threshold: 2 });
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
    /Your leaf is not in the organization's list/,
  );
  // Borrowing a member's path gets past the lookup, so the contract itself has to refuse.
  const borrowed = { ...sim.reporter(insiders[0], org), reporterSecret: outsider };
  await assert.rejects(
    sim.submitReport(borrowed, orgId, category, targetA, pointer, capsule),
    /Path does not match the insider leaf/,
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

test("an administrator who keeps everything enrolment gives them cannot tell who reported", async () => {
  const sim = await openSimulator({ adminSecret });
  const people = [1, 2, 3].map(() => createInsiderCredential(orgId));
  const org = await sim.registerOrg(orgId, {
    insiderLeaves: people.map(({ leaf }) => leaf),
    investigatorKeyHash,
    threshold: 2,
  });
  await sim.submitReport(sim.reporter(people[1].secret, org), orgId, category, targetA, pointer, capsule);

  const tag = incidentTag(orgId, category, targetA); // public inputs, so the administrator can compute it
  const { usedNullifiers } = sim.ledger();
  const suspects = (known) => known.flatMap((value, i) => (usedNullifiers.member(reportNullifier(value, tag)) ? [i] : []));
  // The attack this enrolment prevents: a list of secrets names the reporter.
  assert.deepEqual(suspects(people.map(({ secret }) => secret)), [1]);
  // What the administrator really holds is the leaf list, and it names nobody.
  assert.deepEqual(suspects(org.leaves), []);
  for (const { leaf } of people) assert.equal(usedNullifiers.member(leaf), false);
  assert.deepEqual(Object.keys(org).sort(), ["leaves", "orgId"], "enrolment hands over no secret");
});

test("a new credential is random every time and its leaf is the one the contract checks", () => {
  const a = createInsiderCredential(orgId);
  const b = createInsiderCredential(orgId);
  assert.equal(a.secret.length, 32);
  assert.notDeepEqual(a.secret, b.secret);
  assert.deepEqual(a.leaf, insiderLeaf(a.secret, orgId));
});

test("an insider works out their own path, and a list that is not the registered one is refused", async () => {
  const { sim, org } = await setup(2);
  const registered = sim.ledger().organizations.lookup(orgId).insiderRoot;
  const [mine] = org.leaves;
  assert.deepEqual(pathFromRoster(org.leaves, mine, registered).leaf, mine);
  assert.throws(() => pathFromRoster(org.leaves.slice(0, 2), mine, registered), /not the one registered/);
  assert.throws(() => pathFromRoster(org.leaves, insiderLeaf(outsider, orgId), registered), /Your leaf is not in/);
});

test("the leaf list refuses duplicates, empty and malformed leaves, and too many insiders", () => {
  const leaves = leavesFor(orgId);
  assert.throws(() => buildOrgTree([]), /Pass the list/);
  assert.throws(() => buildOrgTree(orgId, insiders), /Pass the list/, "the old call that took secrets must fail");
  assert.throws(() => buildOrgTree([...leaves, leaves[0]]), /listed twice/);
  assert.throws(() => buildOrgTree([bytes(0)]), /nonzero/);
  assert.throws(() => buildOrgTree([new Uint8Array(31).fill(1)]), /32 bytes/);
  const many = Array.from({ length: 1025 }, (_, i) => new Uint8Array(32).fill(1).with(0, i % 256).with(1, i >> 8));
  assert.throws(() => buildOrgTree(many), /at most 1024/);
  assert.equal(insiderRootHash(buildOrgTree(many.slice(0, 1024)).root).length, 32);
});
