import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { BuildError, readBuild } from "../src/build.mjs";
import { ChainError, decodeState, fetchState, parseHex } from "../src/chain.mjs";
import { checkControl, checkUpgrade, compareLedger, headline, judgeAuthority, upgradeCode } from "../src/check.mjs";
import { NEW, OLD, build, chain, committeeKey, files, fixtures, keysOf, runtime, stateBytes } from "./helpers.mjs";

const statuses = ({ circuits }) => Object.fromEntries(circuits.map(({ name, status }) => [name, status]));
const text = (value) => async () => new TextEncoder().encode(typeof value === "string" ? value : JSON.stringify(value));

test("reads circuits, key versions and ledger from real compiler output", async () => {
  const [old, next] = [await build(OLD), await build(NEW)];
  assert.equal(old.compiler, "0.31.1");
  assert.deepEqual(Object.keys(old.circuits), ["increment1", "increment2", "reset"]);
  assert.equal(old.circuits.reset.keyTag, "verifier-key[v6]");
  assert.equal(next.circuits.reset.keyTag, "verifier-key[v7]");
  assert.deepEqual(next.ledger.map(({ name }) => name), ["ticker1", "ticker2"]);
  assert.deepEqual([old.problems, next.problems], [[], []]);
});

test("a manifest alone gives the same keys as the whole folder", async () => {
  const all = await files(NEW);
  const manifest = all.find(({ path }) => path.endsWith("contract-manifest.json"));
  const [whole, alone] = [await readBuild(all), await readBuild([{ ...manifest, path: "contract-manifest.json" }])];
  for (const name of Object.keys(whole.circuits)) assert.equal(alone.circuits[name].keyHash, whole.circuits[name].keyHash);
});

test("reports files that do not belong to the same compile", async () => {
  const mixed = (await files(NEW)).map((file) => file.path.endsWith("reset.verifier") ? { ...file, bytes: text("stale") } : file);
  const next = await readBuild(mixed);
  assert.match(next.problems[0], /keys\/reset\.verifier does not match/);
  assert.equal(checkUpgrade({ next, previous: await build(OLD) }).verdict, "unsure");
});

test("an interrupted compile is reported, not treated as a key", async () => {
  const next = await readBuild((await files(OLD)).map((file) => file.path.endsWith("reset.verifier") ? { ...file, bytes: async () => new Uint8Array() } : file));
  assert.equal(next.circuits.reset.keyHash, null);
  assert.match(next.problems[0], /is empty/);
});

test("rejects folders that are not one compiled contract", async () => {
  await assert.rejects(readBuild([{ path: "a/readme.md", bytes: text("") }]), BuildError);
  await assert.rejects(readBuild([{ path: "a/compiler/contract-info.json", bytes: text("{") }]), /not valid JSON/);
  const two = ["a", "b"].map((name) => ({ path: `${name}/compiler/contract-info.json`, bytes: text({ circuits: [] }) }));
  await assert.rejects(readBuild(two), /more than one compiled contract/);
});

test("every key changed: replace each one, removal first", async () => {
  const result = checkUpgrade({ next: await build(NEW), previous: await build(OLD), chain: await chain({ keys: keysOf(OLD) }) });
  assert.equal(result.verdict, "update");
  assert.equal(result.exact, true);
  assert.deepEqual(result.steps.slice(0, 2), [{ action: "remove", circuit: "increment1" }, { action: "insert", circuit: "increment1" }]);
  assert.match(headline(result).text, /6 maintenance transactions/);
  const code = upgradeCode(result, "ab".repeat(32));
  assert.ok(code.indexOf("getVerifierKey") < code.indexOf("await submitRemoveVerifierKeyTx"), "the new key is loaded before the old one is removed");
  assert.match(code, /\["increment1","increment2","reset"\]/);
});

test("same keys on chain: nothing to do, even if locked", async () => {
  const result = checkUpgrade({ next: await build(NEW), chain: await chain({ keys: keysOf(NEW), committee: [] }) });
  assert.deepEqual([result.verdict, result.exact, result.steps.length], ["none", true, 0]);
  assert.equal(upgradeCode(result), null);
});

test("no go-ahead for new keys until the stored data was compared", async () => {
  const [previous, next, onChain] = [await build(OLD), await build(NEW), await chain({ keys: keysOf(OLD) })];
  const chainOnly = checkUpgrade({ next, chain: onChain });
  assert.equal(chainOnly.verdict, "unchecked");
  assert.equal(chainOnly.steps.length, 6);
  assert.equal(upgradeCode(chainOnly), null);
  assert.match(headline(chainOnly).text, /^3 circuits need a new key, but/);
  assert.ok(!/keeps its address and its data/.test(headline(chainOnly).text));
  for (const input of [{ next, previous: { ...previous, ledger: null } }, { next: { ...next, ledger: null }, previous }]) {
    const result = checkUpgrade({ ...input, chain: onChain });
    assert.equal(result.verdict, "unchecked");
    assert.ok(result.notes.some((note) => /has no contract-info\.json/.test(note)));
  }
});

test("the layout of a build that is not on chain is not used", async () => {
  const [previous, next, onChain] = [await build(OLD), await build(NEW), await chain({ keys: keysOf(OLD) })];
  const stale = structuredClone(previous);
  stale.circuits.reset.keyHash = "00".repeat(32);
  const extra = [...next.ledger, { name: "extra", index: 2, exported: true, storage: "Counter" }];
  for (const ledger of [next.ledger, extra]) {
    const result = checkUpgrade({ next, previous: { ...stale, ledger }, chain: onChain });
    assert.deepEqual([result.verdict, result.ledger.known], ["unchecked", false]);
    assert.ok(result.notes.some((note) => /not the one on chain.*: reset\./.test(note)));
  }
  const other = await build("nightpass/toolchain-0.36.1");
  const unrelated = checkUpgrade({ next, previous: { ...other, ledger: next.ledger }, chain: onChain });
  assert.equal(unrelated.verdict, "unchecked");
  assert.ok(unrelated.notes.some((note) => /None of the keys on chain/.test(note)));
});

test("a half-finished upgrade still gets its remaining steps", async () => {
  const [previous, next] = [await build(OLD), await build(NEW)];
  const halfway = { ...keysOf(OLD), increment1: keysOf(NEW).increment1, increment2: null };
  for (const keys of [halfway, { ...keysOf(NEW), reset: null }, {}]) {
    const result = checkUpgrade({ next, previous, chain: await chain({ keys }) });
    assert.equal(result.verdict, "update");
    assert.deepEqual(result.notes.filter((note) => /not used/.test(note)), []);
    assert.ok(upgradeCode(result));
  }
});

test("a locked contract that needs new keys cannot be upgraded", async () => {
  const result = checkUpgrade({ next: await build(NEW), chain: await chain({ keys: keysOf(OLD), committee: [] }) });
  assert.equal(result.verdict, "locked");
  assert.equal(upgradeCode(result), null);
});

test("resuming a half-finished upgrade only inserts what is missing", async () => {
  const keys = { ...keysOf(NEW), increment2: null };
  const result = checkUpgrade({ next: await build(NEW), chain: await chain({ keys }) });
  assert.deepEqual(statuses(result), { increment1: "same", increment2: "blank", reset: "same" });
  assert.deepEqual(result.steps, [{ action: "insert", circuit: "increment2" }]);
});

test("added circuits are inserted and dropped ones are only mentioned", async () => {
  const { reset, ...rest } = keysOf(NEW);
  const result = checkUpgrade({ next: await build(NEW), chain: await chain({ keys: { ...rest, legacy: reset } }) });
  assert.deepEqual(statuses(result), { increment1: "same", increment2: "same", legacy: "drop", reset: "add" });
  assert.deepEqual(result.steps, [{ action: "insert", circuit: "reset" }]);
  assert.ok(result.notes.some((note) => /still callable.*legacy/.test(note)));
});

const withoutKeys = (value) => ({ ...value, circuits: Object.fromEntries(Object.entries(value.circuits).map(([name, circuit]) => [name, { ...circuit, keyHash: null }])) });

test("a contract on Preview keeps its keys from toolchain 0.36.1 to 0.37.0", async () => {
  const state = parseHex(await readFile(join(fixtures, "nightpass/preview-state.hex"), "utf8"));
  const result = checkUpgrade({ previous: await build("nightpass/toolchain-0.36.1"), next: await build("nightpass/toolchain-0.37.0"), chain: await decodeState(runtime, state) });
  assert.deepEqual([result.verdict, result.exact, result.circuits.length, result.notes], ["none", true, 4, []]);
  assert.equal(result.authority.kind, "single");
});

test("without key files, identical circuits are only probably unchanged", async () => {
  const [previous, next] = [await build("nightpass/toolchain-0.36.1"), await build("nightpass/toolchain-0.37.0")];
  const result = checkUpgrade({ previous, next: withoutKeys(next) });
  assert.deepEqual(new Set(Object.values(statuses(result))), new Set(["likely-same"]));
  assert.deepEqual([result.verdict, result.exact], ["none", false]);
  assert.match(headline(result).title, /Probably/);
});

test("changed circuits without keys get no generated code", async () => {
  const result = checkUpgrade({ previous: withoutKeys(await build(OLD)), next: withoutKeys(await build(NEW)) });
  assert.deepEqual([result.verdict, result.exact], ["update", false]);
  assert.equal(upgradeCode(result), null);
});

test("a changed data layout blocks the swap; a rename does not", async () => {
  const [previous, next] = [await build(NEW), await build(NEW)];
  next.ledger = [{ ...next.ledger[0], name: "renamed" }, next.ledger[1]];
  assert.equal(checkUpgrade({ previous, next }).verdict, "none");
  next.ledger = [...previous.ledger, { name: "extra", index: 2, exported: true, storage: "Counter" }];
  const result = checkUpgrade({ previous, next });
  assert.equal(result.verdict, "layout");
  assert.match(headline(result).text, /extra is new/);
  assert.deepEqual(compareLedger([{ name: "a", index: 0, storage: "Counter" }], [{ name: "a", index: 0, storage: "Set" }]).changes, ["a changed type or position"]);
});

test("says so when the build given as deployed is not the one on chain", async () => {
  const result = checkUpgrade({ previous: await build(NEW), next: await build(NEW), chain: await chain({ keys: keysOf(OLD) }) });
  assert.ok(result.notes.some((note) => /not the one on chain/.test(note)));
});

test("reads who can change the contract", async () => {
  const [a, b, c] = [committeeKey(), committeeKey(), committeeKey()];
  const kind = async (committee, threshold) => judgeAuthority((await chain({ committee, threshold })).authority).kind;
  assert.equal(await kind([], 1), "locked");
  assert.equal(await kind([a], 2), "locked");
  assert.equal(await kind([a], 1), "single");
  assert.equal(await kind([a, b], 1), "any-one");
  assert.equal(await kind([a, b, c], 2), "multi");
  assert.equal(await kind([a], 0), "open");
  const { authority } = await chain({ committee: [a], counter: 7n });
  assert.equal(authority.counter, 7);
  assert.deepEqual(authority.committee, [a]);
  const multi = checkUpgrade({ next: await build(NEW), chain: await chain({ keys: keysOf(OLD), committee: [a, b, c], threshold: 2 }) });
  assert.equal(upgradeCode(multi), null, "Midnight.js cannot collect several signatures");
});

test("tells someone without a build who can change a contract", async () => {
  const [a, b, c] = [committeeKey(), committeeKey(), committeeKey()];
  const control = async (options) => checkControl(await chain({ keys: keysOf(OLD), ...options }));
  const title = async (committee, threshold) => (await control({ committee, threshold })).title;
  assert.equal(await title([], 1), "Nobody can change this contract");
  assert.equal(await title([a, b], 3), "Nobody can change this contract");
  assert.equal(await title([a], 1), "One key can change this contract");
  assert.equal(await title([a, b], 1), "Any one of several keys can change this contract");
  assert.equal(await title([a, b, c], 2), "It takes 2 keys to change this contract");
  assert.equal(await title([a], 0), "Anyone can change this contract");

  const locked = await control({ committee: [] });
  assert.deepEqual([locked.tone, locked.authority.keysNeeded, locked.circuits], ["good", null, ["increment1", "increment2", "reset"]]);
  const blank = await control({ keys: { ...keysOf(OLD), reset: null } });
  assert.deepEqual(blank.circuits, ["increment1", "increment2"]);
  assert.ok(blank.notes.some((note) => /nobody can call them now: reset/.test(note)));
});

test("a key listed twice is not counted as two people", async () => {
  const [a, b, c] = [committeeKey(), committeeKey(), committeeKey()];
  const control = async (committee, threshold) => checkControl(await chain({ committee, threshold }));
  const alone = await control([a, b, a], 2);
  assert.deepEqual([alone.title, alone.authority.keysNeeded], ["One key can change this contract", 1]);
  assert.match(alone.authority.text, /one key alone can provide them/);
  assert.equal((await control([a, b, a, c], 3)).title, "It takes 2 keys to change this contract");
  assert.equal((await control([a, a], 1)).title, "One key can change this contract");
});

test("explains contract states it cannot read", async () => {
  await assert.rejects(decodeState(runtime, new TextEncoder().encode("midnight:contract-state[v6]:abc")), /format v6/);
  await assert.rejects(decodeState(runtime, new Uint8Array([1, 2])), /not a Midnight contract state/);
  assert.throws(() => parseHex("xyz"), ChainError);
});

test("looks a contract up through an indexer", async () => {
  const bytes = await stateBytes({ keys: keysOf(NEW) });
  const address = "AB".repeat(32);
  let sent;
  const reply = (body, status = 200) => async (url, options) => { sent = { url, body: JSON.parse(options.body) }; return new Response(JSON.stringify(body), { status }); };
  const url = "https://indexer.example/graphql";
  const good = await fetchState({ url, address: `0x${address}`, fetch: reply({ data: { block: { height: 9 }, contract: { state: Buffer.from(bytes).toString("hex") } } }) });
  assert.deepEqual([good.height, good.bytes], [9, new Uint8Array(bytes)]);
  assert.equal(sent.body.variables.address, address.toLowerCase());
  await assert.rejects(fetchState({ url, address, fetch: reply({ data: { contract: null } }) }), /No contract/);
  await assert.rejects(fetchState({ url, address, fetch: reply({ errors: [{ message: "nope" }] }) }), /nope/);
  await assert.rejects(fetchState({ url, address, fetch: reply({}, 403) }), /HTTP 403/);
  await assert.rejects(fetchState({ url: "http://indexer.example", address }), /https/);
  await assert.rejects(fetchState({ url, address: "12" }), /64 hexadecimal/);
});
