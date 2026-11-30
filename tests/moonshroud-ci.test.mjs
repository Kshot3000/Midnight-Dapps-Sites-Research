import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// CLAUDE-SHROUD-21: Moonshroud was the only app with no CI workflow —
// the gap the Grok QA briefs kept flagging (GROK-60 F6 / GROK-63 G1:
// "the app test, which no CI runs"). These guards pin the workflow so
// it cannot silently disappear or lose a step.
const root = fileURLToPath(new URL("../", import.meta.url));
const workflowPath = ".github/workflows/moonshroud.yml";
const read = (path) => readFileSync(join(root, path), "utf8");

test("the Moonshroud CI workflow exists, is path-scoped to the app, its guards and itself, and pins Node 24", () => {
  assert.ok(existsSync(join(root, workflowPath)), workflowPath + " is missing");
  const workflow = read(workflowPath);
  assert.match(workflow, /name: Moonshroud checks/);
  assert.match(workflow, /- 'apps\/moonshroud\/\*\*'/);
  assert.match(workflow, /- 'tests\/moonshroud-\*\.test\.mjs'/);
  assert.match(workflow, /- '\.github\/workflows\/moonshroud\.yml'/);
  assert.match(workflow, /node-version: '24'/);
  assert.match(workflow, /permissions:\n  contents: read/);
});

test("the workflow runs the Moonshroud app suite in the app directory", () => {
  const workflow = read(workflowPath);
  assert.match(workflow, /working-directory: apps\/moonshroud/);
  assert.match(workflow, /- name: Moonshroud app suite\n        run: npm test/);
});

test("the workflow runs the Moonshroud DOM browser tests (CLAUDE-SHROUD-23)", () => {
  const workflow = read(workflowPath);
  assert.match(workflow, /playwright install --with-deps --only-shell chromium/);
  assert.match(workflow, /- name: Moonshroud DOM browser tests\n        run: npm run test:browser/);
  const pkg = JSON.parse(read("apps/moonshroud/package.json"));
  assert.equal(pkg.scripts["test:browser"], "node --test tests/surfaces.browser.mjs");
  assert.ok(existsSync(join(root, "apps/moonshroud/tests/surfaces.browser.mjs")));
});

test("the workflow re-syncs the extension sources and fails on drift, and runs the root guard suite", () => {
  const workflow = read(workflowPath);
  assert.match(workflow, /node apps\/moonshroud\/scripts\/sync-extension-src\.mjs/);
  assert.match(workflow, /git diff --exit-code -- apps\/moonshroud\/extension\/src/);
  assert.match(workflow, /- name: Root guard suite \(includes the Moonshroud QA guards\)\n        run: npm test/);
});
