import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { copyFile, mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { NEW, fixtures, setup } from "./helpers.mjs";

const cli = fileURLToPath(new URL("../cli.mjs", import.meta.url));
let world;
let server;
let folder;
let indexer;

before(async () => {
  world = await setup();
  folder = await mkdtemp(join(tmpdir(), "keyholders-"));
  // Stands in for an indexer, serving the in-memory contract.
  server = createServer((request, response) => {
    response.setHeader("content-type", "application/json");
    response.end(JSON.stringify({ data: { block: { height: 1 }, contract: { state: Buffer.from(world.chain.state()).toString("hex") } } }));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  indexer = `http://127.0.0.1:${server.address().port}/`;
});
after(async () => { server.close(); await rm(folder, { recursive: true }); });

const run = (args, env = {}) => new Promise((resolve) => {
  const child = execFile(process.execPath, [cli, ...args], { cwd: folder, env: { ...process.env, KEYHOLDERS_PASSPHRASE: "a long passphrase", ...env } }, (error, stdout, stderr) => resolve({ code: error?.code ?? 0, stdout, stderr }));
  child.stdin.end();
});

test("carries a change from proposal to a transaction a wallet can take", async () => {
  const net = ["--network", "undeployed", "--indexer", indexer];
  for (const [index, name] of ["ana.json", "ben.json"].entries()) {
    const saved = await run(["import-key", name], { KEYHOLDERS_IMPORT: world.people[index].secret.value });
    assert.match(saved.stdout, new RegExp(world.people[index].publicKey.value));
  }
  assert.match((await run(["show", "--address", world.chain.address, ...net])).stdout, /Changes need 2 of 3 keyholders/);

  const made = await run(["propose", "change.json", "--address", world.chain.address, "--build", join(fixtures, NEW), ...net]);
  assert.match(made.stdout, /Replace the code behind reset/);
  await copyFile(join(folder, "change.json"), join(folder, "ben-copy.json"));

  const asked = await run(["sign", "change.json", "--key", "ana.json", "--indexer", indexer]);
  assert.equal(asked.code, 1, "never signs without an answer");
  assert.match(asked.stderr, /no terminal to ask in/);

  const signed = await run(["sign", "change.json", "--key", "ana.json", "--build", join(fixtures, NEW), "--yes", "--indexer", indexer]);
  assert.match(signed.stdout, /\(you\)[\s\S]*Signed\. Send/);
  assert.match((await run(["transaction", "change.json", "tx.hex", "--indexer", indexer])).stderr, /needs 2 signatures and has 1/);
  await run(["sign", "ben-copy.json", "--key", "ben.json", "--yes", "--indexer", indexer]);
  assert.match((await run(["join", "change.json", "ben-copy.json"])).stdout, /2 signatures/);
  assert.match((await run(["review", "change.json", "--build", join(fixtures, NEW), "--indexer", indexer])).stdout, /Matches your own build[\s\S]*Signed: 2 of the 2 needed/);
  assert.equal((await run(["transaction", "change.json", "tx.hex", "--indexer", indexer])).code, 0);
  assert.match(Buffer.from(await readFile(join(folder, "tx.hex"), "utf8"), "hex").toString("latin1"), /^midnight:transaction/);
});

test("never overwrites a key and never touches mainnet", async () => {
  await run(["new-key", "own.json"]);
  const first = await readFile(join(folder, "own.json"), "utf8");
  const again = await run(["new-key", "own.json"]);
  assert.match(again.stderr, /already exists/);
  assert.equal(await readFile(join(folder, "own.json"), "utf8"), first);
  assert.match((await run(["show", "--address", world.chain.address, "--network", "mainnet", "--indexer", indexer])).stderr, /test networks only/);
});
