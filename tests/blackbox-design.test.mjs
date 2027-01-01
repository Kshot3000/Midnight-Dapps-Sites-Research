import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { sceneHash } from "../sites/world/build-tools.mjs";
import { openSimulation, verifyCredential } from "../apps/blackbox/ui/simulation.mjs";

const route = { orgId: "meridian", categoryId: "procurement", targetId: "vendors" };
const sample = (label) => new Blob(["Simulated fixture " + label], { type: "image/png" });

test("BlackBox simulation enforces per-incident corroboration and gates local decryption", async () => {
  const session = await openSimulation(sample("seed"));
  const investigator = session.connectInvestigator("meridian");
  const other = session.connectInvestigator("cinder");
  const inspect = () => session.watch(investigator)[0];
  const seal = (label) => session.sealEvidence("meridian", sample(label));

  assert.deepEqual(inspect(), { ...route, count: 1, threshold: 3, unlocked: false });
  assert.deepEqual(session.monitor(), { activeOrganizations: 2, thresholdsReached: 0, sponsor: "Ready" });
  assert.deepEqual(session.watch(other), []);
  await assert.rejects(session.decrypt(investigator, route), { code: "LOCKED" });
  await assert.rejects(session.decrypt(other, route), { code: "KEY_SCOPE" });
  assert.throws(() => verifyCredential("non-member"), { code: "NON_MEMBER" });

  const first = await seal("report A");
  assert.throws(() => session.submit(route, "insider-d", first), { code: "NON_MEMBER" });
  assert.throws(() => session.submit({ ...route, targetId: "invented" }, "insider-a", first), { code: "INVALID_INCIDENT" });
  const receipt = session.submit({ ...route, threshold: 1 }, "insider-a", first);
  assert.match(receipt.reference, /^BB-[A-F0-9]{16}$/);
  assert.deepEqual(inspect(), { ...route, count: 2, threshold: 3, unlocked: false });

  const duplicate = await seal("duplicate");
  assert.throws(() => session.submit(route, "insider-a", duplicate), { code: "DUPLICATE" });
  assert.equal(inspect().count, 2);
  await assert.rejects(session.decrypt(investigator, route), { code: "LOCKED" });

  session.submit(route, "insider-b", await seal("report B"));
  assert.deepEqual(inspect(), { ...route, count: 3, threshold: 3, unlocked: true });
  assert.deepEqual(session.monitor(), { activeOrganizations: 2, thresholdsReached: 1, sponsor: "Ready" });
  const images = await session.decrypt(investigator, route);
  assert.deepEqual(await Promise.all(images.map((image) => image.text())), [
    "Simulated fixture seed", "Simulated fixture report A", "Simulated fixture report B",
  ]);
  session.disconnectInvestigator(investigator);
  assert.deepEqual(session.watch(investigator), []);
  await assert.rejects(session.decrypt(investigator, route), { code: "KEY_SCOPE" });
});

test("a BlackBox sample credential can report another structured incident with its own count", async () => {
  const session = await openSimulation(sample("seed"));
  session.submit(route, "insider-a", await session.sealEvidence("meridian", sample("first")));
  const next = { ...route, targetId: "tenders" };
  const receipt = session.submit({ ...next, threshold: 1 }, "insider-a", await session.sealEvidence("meridian", sample("second")));
  assert.deepEqual(
    { orgId: receipt.orgId, categoryId: receipt.categoryId, targetId: receipt.targetId, count: receipt.count, threshold: receipt.threshold, unlocked: receipt.unlocked },
    { ...next, count: 1, threshold: 3, unlocked: false },
  );
});

test("BlackBox ships its 3D opening, built from the current sources, under its strict content policy", () => {
  const read = (file) => readFileSync(new URL("../apps/blackbox/ui/" + file, import.meta.url), "utf8");
  const page = read("index.html");
  assert.match(page, /default-src 'self'; connect-src 'none'/);
  assert.match(page, /<script src="\.\/check-3d\.js"><\/script>/);
  assert.match(page, /src="\.\/opening\.js"/);
  assert.doesNotMatch(page, / style="/);
  assert.ok(read("scene.js").slice(0, 160).includes(`(${sceneHash("spotlights")})`), "Run npm ci && node build-tools.mjs in sites/world");
});
