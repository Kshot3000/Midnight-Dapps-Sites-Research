import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { NEW, OLD, fixtures, keysOf, stateBytes } from "./helpers.mjs";

const cli = fileURLToPath(new URL("../cli.mjs", import.meta.url));
const temp = mkdtempSync(join(tmpdir(), "upgrade-check-"));
after(() => rmSync(temp, { recursive: true, force: true }));
const run = (...args) => spawnSync(process.execPath, [cli, ...args], { encoding: "utf8" });
const at = (name) => join(fixtures, name);

async function stateFile(options) {
  const path = join(temp, `${Math.random()}.hex`);
  writeFileSync(path, Buffer.from(await stateBytes(options)).toString("hex"));
  return path;
}

test("exit codes tell a build pipeline what to do", async () => {
  assert.equal(run("--new", at(NEW), "--old", at(NEW)).status, 0);
  assert.equal(run("--new", at(NEW), "--old", at(OLD)).status, 1);
  assert.equal(run("--new", at(NEW), "--state", await stateFile({ keys: keysOf(OLD), committee: [] })).status, 2);
  const keyless = join(temp, "keyless");
  cpSync(at(OLD), keyless, { recursive: true, filter: (path) => !path.endsWith(".verifier") });
  assert.equal(run("--new", keyless, "--old", at(OLD)).status, 3, "probably fine is not a pass");
  assert.equal(run("--new", at("missing"), "--old", at(NEW)).status, 4);
  assert.equal(run("--nonsense").status, 4);
});

test("prints the result, the code and JSON", async () => {
  const state = await stateFile({ keys: keysOf(OLD) });
  const plain = run("--new", at(NEW), "--old", at(OLD), "--state", state, "--code");
  assert.match(plain.stdout, /3 circuits need a new key/);
  assert.match(plain.stdout, /One key controls this contract/);
  assert.match(plain.stdout, /submitRemoveVerifierKeyTx/);
  assert.equal(JSON.parse(run("--new", at(NEW), "--old", at(OLD), "--state", state, "--json").stdout).verdict, "update");
  const noOld = run("--new", at(NEW), "--state", state, "--code");
  assert.equal(noOld.status, 3, "new keys are not cleared until the stored data was compared");
  assert.match(noOld.stdout, /Check the stored data first/);
  assert.doesNotMatch(noOld.stdout, /submitRemoveVerifierKeyTx/);
});

test("--who needs only the contract on chain", async () => {
  const state = await stateFile({ keys: keysOf(OLD), counter: 2n });
  const plain = run("--who", "--state", state);
  assert.equal(plain.status, 0);
  assert.match(plain.stdout, /^One key can change this contract/);
  assert.match(plain.stdout, /changed 2 times/);
  assert.match(plain.stdout, /call now: increment1, increment2, reset/);
  assert.equal(JSON.parse(run("--who", "--state", state, "--json").stdout).authority.keysNeeded, 1);
  assert.equal(run("--who").status, 4);
  assert.equal(run("--who", "--state", state, "--new", at(NEW)).status, 4, "never stands in for the upgrade check");
  assert.equal(run("--state", state).status, 4, "forgetting --new is still an error");
});
