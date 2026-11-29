import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { projects, runExample } from "../apps/idea-lab/projects.mjs";

test("the lab covers every backlog entry once and points to existing work", () => {
  const backlog = readFileSync(new URL("../ideas/backlog.md", import.meta.url), "utf8");
  const ids = [...backlog.matchAll(/^\| (\d+) \|/gm)].map((match) => Number(match[1]));
  assert.deepEqual(projects.map(({ id }) => id), ids);
  assert.equal(new Set(projects.map(({ slug }) => slug)).size, ids.length);
  assert.deepEqual(projects.filter(({ link }) => link).map(({ id }) => id), [1, 9, 10]);
  assert.ok(projects.every(({ next }) => next.length > 20));
  assert.equal(projects[9].link.href, "../dust-planner/index.html");
});

const expected = [
  [2, [true, false, false]],
  [3, [true, true, false, false]],
  [4, [true, false, false]],
  [5, [true, false, false]],
  [6, [true, false, false]],
  [7, [true, false, false]],
  [8, [true, false, false]],
  [11, [true, false, false]],
  [12, [true, false, false]],
  [13, [true, false, false]],
  [14, [true, false, false]],
  [15, [true, false, false, false]],
];

for (const [id, outcomes] of expected) {
  const project = projects.find((entry) => entry.id === id);
  test(project.name + " runs its synthetic pass and stop scenarios", () => {
    assert.ok(project.publicOutput && project.privatePlan);
    const results = project.examples.map((_, index) => runExample(project, index));
    assert.deepEqual(results.map(({ accepted }) => accepted), outcomes);
    assert.ok(results.every(({ message }) => message.length > 0));
    assert.throws(() => runExample(project, -1), RangeError);
  });
}

test("Silent Gavel picks whichever equal bid was accepted first and omits amounts", () => {
  const project = projects.find(({ slug }) => slug === "silent-gavel");
  assert.equal(runExample(project, 1).message, "Winning bid reference: SG-01.");
  const before = structuredClone(project.examples[1].input);
  const after = { ...before, bids: before.bids.toReversed() };
  assert.equal(project.evaluate(after).message, "Winning bid reference: SG-02.");
  assert.deepEqual(project.examples[1].input.bids, before.bids);
});

test("unknown evidence stays distinct from contradictory evidence", () => {
  const auditor = projects.find(({ slug }) => slug === "dapp-privacy-auditor");
  const directory = projects.find(({ slug }) => slug === "privacy-directory");
  assert.match(runExample(auditor, 1).message, /Unexpected disclosed fields: birthDate/);
  assert.match(runExample(auditor, 2).message, /Insufficient evidence/);
  assert.match(runExample(directory, 1).message, /Evidence incomplete/);
  assert.match(runExample(directory, 2).message, /contradicts/);
});

test("Moonshroud reports which request check stopped the synthetic flow", () => {
  const project = projects.find(({ slug }) => slug === "moonshroud");
  assert.match(runExample(project, 1).message, /origin differs/);
  assert.match(runExample(project, 2).message, /already been used/);
  assert.match(runExample(project, 3).message, /user declined/);
});
