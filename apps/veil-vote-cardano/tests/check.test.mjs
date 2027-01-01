import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { bytesToHex } from "@noble/hashes/utils.js";
import { readLedger } from "../src/chain.mjs";
import { ballotsAddUp, listMatches, practiceLines, totalsFit } from "../src/check.mjs";
import { readTotals } from "../src/tally.mjs";
import { person, start } from "./helpers.mjs";

const json = async (path) => JSON.parse(await readFile(new URL(path, import.meta.url), "utf8"));
const people = [person(1, 1250n), person(2, 48_000n), person(3, 310n)];
const lines = people.map(({ hash, ada }) => [bytesToHex(hash), String(ada)]);
const moved = (ballot) => ({ answers: ballot.answers.map((answer, k) => k ? answer : { ...answer, byPair: [answer.byPair[1], answer.byPair[0], answer.byPair[2]] }) });

async function counted([first, second]) {
  const vote = await start(people);
  await vote.ready();
  for (const [i, who] of people.entries()) { await vote.prove(who); await vote.signIn(who); await vote.vote(who, ["yes", "no", "abstain"][i]); }
  vote.close();
  await vote.addAll();
  await vote.open(first);
  await vote.open(second);
  const { totals, keepers } = readTotals(vote.poll.ledger());
  await vote.poll.call("publish", {}, totals, ...keepers);
  return vote.poll.ledger();
}

for (const pair of [[0, 1], [0, 2], [1, 2]]) {
  test(`an honest count passes, opened by keepers ${pair.map((slot) => slot + 1).join(" and ")}`, async () => {
    const state = await counted(pair);
    assert.ok(ballotsAddUp(state));
    assert.ok(totalsFit(state));
    for (const choice of ["yes", "no", "abstain"]) assert.ok(!totalsFit(state, { ...state.result.value, [choice]: state.result.value[choice] + 1n }), choice);
  });
}

test("a changed record fails", async () => {
  const state = await counted([0, 1]);
  const all = [...state.ballots];
  const has = (list) => ({ size: () => BigInt(list.length), member: (marker) => list.some(([each]) => each === marker), [Symbol.iterator]: () => list[Symbol.iterator]() });
  const record = { signedIn: state.signedIn, sum: state.sum, opened: state.opened, result: state.result, snapshotRoot: state.snapshotRoot, ballots: has(all), added: has(all) };
  assert.ok(ballotsAddUp(record));
  assert.ok(!ballotsAddUp({ ...record, added: has(all.slice(1)) }), "a ballot that was never added");
  assert.ok(!ballotsAddUp({ ...record, ballots: has(all.slice(1)), added: has(all.slice(1)) }), "a ballot missing from the record");
  assert.ok(!ballotsAddUp({ ...record, ballots: has([[all[0][0], moved(all[0][1])], ...all.slice(1)]) }), "a swapped ballot");
  assert.ok(!ballotsAddUp({ ...record, signedIn: has(all.slice(1)) }), "more ballots than voters");
  assert.ok(!totalsFit({ ...record, opened: { member: (slot) => slot === 0n, lookup: state.opened.lookup } }), "one keeper");

  assert.ok(listMatches(record, lines));
  assert.ok(!listMatches(record, lines.slice(1)), "a voter missing from the list");
  assert.ok(!listMatches(record, lines.map(([hash, ada], i) => [hash, i ? ada : "1251"])), "another amount");
  assert.ok(!listMatches(record, [...lines, ["00".repeat(28), "5"]]), "an extra wallet");
});

test("the testnet run's own record passes", async () => {
  const { state: hex } = await json("./preview-state.json");
  const run = await json("../live/last-run-preview.json");
  const state = await readLedger(run.address, async () => Response.json({ data: { contract: { state: hex } } }));
  const { accounts } = await json("../data/preprod-333.json");
  assert.equal(accounts.length, run.realWallets);
  assert.ok(ballotsAddUp(state));
  assert.ok(totalsFit(state));
  const progress = [];
  assert.ok(listMatches(state, [...accounts, ...practiceLines(run.practiceVoters)], (share) => progress.push(share)));
  assert.ok(progress.at(-1) > 0.98 && progress.every((share, i) => share <= 1 && share >= (progress[i - 1] ?? 0)));
});
