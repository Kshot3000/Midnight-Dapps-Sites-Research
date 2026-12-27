import assert from "node:assert/strict";
import { test } from "node:test";
import { compareLooks, readLook, takeLook } from "../src/watch.mjs";
import { NEW, OLD, chain, committeeKey, keysOf } from "./helpers.mjs";

const [a, b] = [committeeKey(), committeeKey()];
const look = async (options) => readLook(JSON.parse(JSON.stringify(takeLook(await chain({ keys: keysOf(OLD), committee: [a], ...options })))));
const compare = async (before, now) => compareLooks(await look(before), await look(now), "Monday");

test("an untouched contract has not changed", async () => {
  const { outcome, title, changes } = await compare({ counter: 3n }, { counter: 3n });
  assert.deepEqual([outcome, title, changes], ["same", "No change since Monday", []]);
});

test("lists new rules, opened and closed circuits", async () => {
  const { reset, ...two } = keysOf(OLD);
  const { outcome, text, changes } = await compare(
    { keys: { ...two, reset: null } },
    { keys: { increment1: keysOf(NEW).increment1, reset }, counter: 2n });
  assert.equal(outcome, "changed");
  assert.match(text, /changed 2 times/);
  assert.deepEqual(changes, [
    "Rules replaced: increment1.",
    "People can call this now, and could not before: reset.",
    "People can no longer call this: increment2.",
  ]);
});

test("says when control moved to other hands", async () => {
  assert.deepEqual((await compare({}, { committee: [b], counter: 1n })).changes, ["Keys in control: 1 added, 1 removed."]);
  assert.deepEqual((await compare({}, { committee: [a, b], threshold: 2, counter: 1n })).changes, [
    "Keys in control: 1 added, 0 removed.",
    "Signatures needed for a change: 1 before, 2 now.",
    "Before: One key can change this contract. Now: It takes 2 keys to change this contract.",
  ]);
  assert.deepEqual((await compare({}, { committee: [], counter: 1n })).changes, [
    "Keys in control: 0 added, 1 removed.",
    "Before: One key can change this contract. Now: Nobody can change this contract.",
  ]);
  assert.match((await compare({ committee: [a, b], threshold: 2 }, { committee: [a, a, b], threshold: 2, counter: 1n })).changes[0], /listed more or less often/);
});

test("a change that left no trace is still reported", async () => {
  const { outcome, changes } = await compare({}, { counter: 2n });
  assert.equal(outcome, "changed");
  assert.match(changes[0], /look the same as before/);
});

test("two different contracts are not reported as one that changed", async () => {
  assert.equal((await compare({ counter: 2n }, { counter: 1n })).outcome, "other");
  assert.equal((await compare({}, { committee: [b] })).outcome, "other");
});

test("refuses a saved look that is damaged", async () => {
  const good = await look();
  for (const bad of [null, 7, {}, { ...good, format: "x" }, { ...good, savedAt: "soon" }, { ...good, address: "12" }, { ...good, circuits: [{ name: "a", keyHash: 1 }] }, { ...good, authority: { committee: [], threshold: -1, counter: 0 } }]) {
    assert.throws(() => readLook(bad), /not a contract saved by Upgrade Check/);
  }
});
