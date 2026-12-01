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

// GROK-67 F2 (CLAUDE-SHROUD-28): the slice-21 guard matched text, not
// structure — a dropped path filter, a step that lost its
// working-directory, `|| true`, `if: false` or a deleted push trigger
// all passed it. These guards pin the triggers separately, the steps
// as blocks, and forbid the semantic weakenings outright.
test("each trigger carries its own full paths block and the push trigger survives (CLAUDE-SHROUD-28)", () => {
  const workflow = read(workflowPath);
  const onBlock = workflow.slice(workflow.indexOf("\non:\n"), workflow.indexOf("\npermissions:"));
  const triggers = onBlock.split(/\n  (?=pull_request:|push:)/).filter((b) => /pull_request:|push:/.test(b));
  assert.equal(triggers.length, 2, "both pull_request and push triggers must be present");
  for (const trigger of triggers) {
    assert.match(trigger, /- 'apps\/moonshroud\/\*\*'/, "every trigger keeps the app path filter");
    assert.match(trigger, /- 'tests\/moonshroud-\*\.test\.mjs'/, "every trigger keeps the guard path filter");
    assert.match(trigger, /- '\.github\/workflows\/moonshroud\.yml'/, "every trigger keeps the workflow path filter");
  }
  const push = triggers.find((b) => b.includes("push:"));
  assert.match(push, /branches: \[main\]/, "the push trigger stays scoped to main");
});

test("the workflow contains no semantic weakening: no continue-on-error, no || true, no job-level if (CLAUDE-SHROUD-28)", () => {
  const workflow = read(workflowPath);
  assert.doesNotMatch(workflow, /continue-on-error/, "a failing step must fail the job");
  assert.doesNotMatch(workflow, /\|\|\s*true/, "no step may swallow its own failure");
  const jobBlock = workflow.slice(workflow.indexOf("\njobs:"));
  assert.doesNotMatch(jobBlock, /\n    if:/, "the job must not be conditionally skipped");
});

test("the app and browser steps are pinned as blocks with their working-directory (CLAUDE-SHROUD-28)", () => {
  const workflow = read(workflowPath);
  assert.match(workflow, /- name: Moonshroud app suite\n        run: npm test\n        working-directory: apps\/moonshroud/,
    "the app suite step must run npm test IN apps/moonshroud (without it, it silently runs the root suite)");
  assert.match(workflow, /- name: Moonshroud DOM browser tests\n        run: npm run test:browser\n        working-directory: apps\/moonshroud/,
    "the browser step must run in apps/moonshroud too");
});

// GROK-68 F5 (CLAUDE-SHROUD-30): the board and README say the
// browser tests run AFTER the app suite, but the guard pinned only
// each step's presence — moving the app suite after the browser
// step passed 94/94. Pin the full step order by index.
test("the workflow steps run in the pinned order: app suite, npm ci, Playwright install, browser tests, drift, root guards (CLAUDE-SHROUD-30)", () => {
  const workflow = read(workflowPath);
  const steps = [
    "- name: Moonshroud app suite",
    "run: npm ci",
    "playwright install --with-deps --only-shell chromium",
    "- name: Moonshroud DOM browser tests",
    "- name: Extension sources stay byte-identical to src/",
    "- name: Root guard suite (includes the Moonshroud QA guards)",
  ];
  const indices = steps.map((step) => workflow.indexOf(step));
  for (const [i, step] of steps.entries()) {
    assert.notEqual(indices[i], -1, `workflow step missing: ${step}`);
    if (i > 0) {
      assert.ok(indices[i] > indices[i - 1], `workflow step out of order: ${step} must come after ${steps[i - 1]}`);
    }
  }
});

test("the drift step also fails on untracked extension copies (CLAUDE-SHROUD-28)", () => {
  const workflow = read(workflowPath);
  assert.match(workflow, /git status --porcelain -- apps\/moonshroud\/extension\/src/,
    "git diff ignores untracked files, so the drift step must also check git status");
});

// GROK-70 F5 (CLAUDE-SHROUD-35): the hardened guard still passed
// four weakenings — a step-level `if: false` on the drift step
// (only the job-level `if:` was forbidden), the drift `test -z`
// reduced to a bare `git status --porcelain` that never fails,
// `working-directory: apps/moonshroud` on the root-guard step so
// the root guards never run, and `|| :` after the drift diff
// (only `|| true` was forbidden). Pin all four shut. The workflow
// itself needs no change for any of these.
test("no step carries an if: — steps cannot be conditionally skipped (CLAUDE-SHROUD-35, GROK-70 F5)", () => {
  const workflow = read(workflowPath);
  const stepsBlock = workflow.slice(workflow.indexOf("\n    steps:"));
  assert.doesNotMatch(stepsBlock, /\n\s+if:/, "no step under steps: may carry an if: condition");
});

test("no run: swallows its own failure with || or ; true (CLAUDE-SHROUD-35, GROK-70 F5)", () => {
  const workflow = read(workflowPath);
  assert.doesNotMatch(workflow, /\|\|/, "no step may fall back on failure (|| true, || :, || exit 0, ...)");
  assert.doesNotMatch(workflow, /;\s*true\b/, "no step may append ; true");
});

test("the drift step requires the literal failing test -z on git status (CLAUDE-SHROUD-35, GROK-70 F5)", () => {
  const workflow = read(workflowPath);
  assert.ok(
    workflow.includes('test -z "$(git status --porcelain -- apps/moonshroud/extension/src)"'),
    "the drift step must fail on untracked copies via the literal test -z \"$(git status --porcelain -- apps/moonshroud/extension/src)\" — a bare git status prints and never fails",
  );
});

test("the root-guard step is pinned as a block with no working-directory (CLAUDE-SHROUD-35, GROK-70 F5)", () => {
  const workflow = read(workflowPath);
  const rootStep = workflow.slice(workflow.indexOf("- name: Root guard suite"));
  assert.match(rootStep, /^- name: Root guard suite \(includes the Moonshroud QA guards\)\n        run: npm test\s*$/,
    "the root-guard step must be exactly name + run: npm test at the repo root");
  assert.doesNotMatch(rootStep, /working-directory/,
    "a working-directory on the root step would run the app suite instead of the root guards");
});
