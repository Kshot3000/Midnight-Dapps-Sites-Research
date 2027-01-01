import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { describeRun } from "../scripts/testnet/notes.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = (path) => readFileSync(root + path, "utf8");
const apps = readdirSync(root + "scripts/testnet/apps").map((file) => file.replace(".mjs", ""));
const contracts = { blackbox: "threshold-escrow" };

test("ten apps have a testnet run", () => {
  assert.deepEqual(apps.sort(), ["blackbox", "eligibility", "escrow", "nightattest", "nightpass", "nightward", "payroll", "rosca", "silent-gavel", "veil-vote"]);
});

for (const app of apps) {
  test(`${app}: the recorded Preview run used the contract as it is now, and every circuit in it`, () => {
    const run = JSON.parse(read(`apps/${app}/live/last-run-preview.json`));
    const source = read(`apps/${app}/contract/${contracts[app] ?? app}.compact`);
    assert.equal(run.network, "preview");
    assert.equal(run.source, createHash("sha256").update(source).digest("hex"), `${app} changed after its testnet run. Run it again with scripts/testnet/run.mjs.`);

    const circuits = [...source.matchAll(/^export circuit (\w+)/gm)].map(([, name]) => name).sort();
    assert.deepEqual(Object.keys(run.circuits).sort(), circuits);
    assert.ok(Object.values(run.circuits).every((calls) => calls > 0));

    const sent = run.steps.filter(({ transaction }) => transaction);
    assert.equal(new Set(sent.map(({ transaction }) => transaction)).size, sent.length);
    for (const { transaction, block } of sent) { assert.match(transaction, /^[0-9a-f]{64,72}$/); assert.ok(block > 334_279, "later than the November runs"); }
    for (const address of run.contracts) assert.match(address, /^(?!0{64})[0-9a-f]{64}$/);
    assert.ok(run.steps.some(({ refused }) => refused), "the contract also refused something");
    assert.equal(run.steps.at(-1).read, true, "ends by reading the result back");
    assert.ok(read(`apps/${app}/RUNBOOK-LIVE-PREVIEW.md`).includes(describeRun(run)), `Write the run into its runbook: node scripts/testnet/notes.mjs ${app}`);
  });
}
