// Real votes for a group, against a small network that runs the ledger's own code.
// Needs `npm run keys`.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { ContractMaintenanceAuthority, ContractState, createConstructorContext, ecAdd, ecMulGenerator } from "@midnight-ntwrk/compact-runtime";
import { openBook } from "../src/book.mjs";
import { readContract, readFirst } from "../src/chain.mjs";
import { contract, countUp, ledger, lockName, lockQuestion, newLinkKey, newSecret, readVote, seatFor, seatKey, startedWith, weight } from "../src/group.mjs";
import { readLink, voteLink } from "../src/links.mjs";
import { checkStart, inspect } from "../src/send.mjs";
import { smallNetwork } from "./small-network.mjs";
import { voteOn } from "./vote-on.mjs";

const keys = new URL("../public/keys/", import.meta.url), prover = { verifierKey: async (circuit) => new Uint8Array(await readFile(new URL(`${circuit}.verifier`, keys))) };
const options = { skip: !existsSync(keys) && "needs npm run keys" };

test("only the total comes out, and not before the last vote is in", options, async (t) => {
  const network = smallNetwork(), vote = await voteOn(t, network, prover, { names: ["Ada", "Ben", "Cleo", "Dev"], answers: ["Pizza", "Tacos", "Sushi"] }), [ada, ben, cleo, dev] = vote.people;
  assert.equal((await vote.view()).stage, "joining");
  await assert.rejects(vote.vote(ada, 0), /Not everybody has a seat yet/);
  await vote.start();
  await assert.rejects(vote.join({ name: "Eve", secret: newSecret() }), /Every seat is taken/);

  let view = await vote.view();
  assert.deepEqual([view.question, view.answers, view.stage, view.seats.map(({ name }) => name)], ["Where do we eat?", ["Pizza", "Tacos", "Sushi"], "voting", ["Ada", "Ben", "Cleo", "Dev"]]);
  assert.equal(seatFor(view, cleo.secret).number, 2);
  await vote.vote(dev, 2);
  await vote.vote(ada, 0);
  await vote.vote(cleo, 2);
  view = await vote.view();
  assert.deepEqual([view.stage, view.counts, view.missing.map(({ name }) => name)], ["voting", undefined, ["Ben"]]);
  // What is there so far adds up to nothing that means anything.
  assert.equal(countUp([...(await vote.read()).ballots].map(([, point]) => point).reduce((a, b) => ecAdd(a, b)), 3, 3), undefined);

  await assert.rejects(vote.vote(ada, 1), /already voted/);
  await assert.rejects(vote.vote(ada, 1, 1), /isn't your seat/);
  await assert.rejects(vote.vote(ben, 3), /no such answer/);
  await assert.rejects(vote.release(ada), /People can still vote/);
  await vote.vote(ben, 1);
  view = await vote.view();
  assert.deepEqual([view.stage, view.counts], ["done", [1, 1, 2]]);
  network.advance(3_600_000);
  assert.deepEqual((await vote.view()).counts, [1, 1, 2]);
  await assert.rejects(vote.release(ada), /Everybody voted/);
  // A contract that had all of this in it from the start, without anybody asking its rules, is no good.
  await checkStart(await readFirst("preview", vote.address), { prover, args: startedWith });
  await assert.rejects(checkStart(await readContract("preview", vote.address), { prover, args: startedWith }), /isn’t a vote from this page/);
  assert.deepEqual(network.refused, []);
});

test("people who miss the deadline are taken out, by everybody who voted", options, async (t) => {
  const network = smallNetwork(), vote = await voteOn(t, network, prover, { names: ["Ada", "Ben", "Cleo", "Dev", "Eve", "Finn"] }), [ada, ben, cleo, , eve, finn] = vote.people;
  await vote.start();
  for (const [person, choice] of [[ben, 1], [cleo, 0], [eve, 1], [finn, 1]]) await vote.vote(person, choice);
  network.advance(3_601_000);
  await assert.rejects(vote.vote(ada, 0), /Voting has ended/);
  let view = await vote.view();
  assert.deepEqual([view.stage, view.counts, view.missing.map(({ name }) => name)], ["releasing", undefined, ["Ada", "Dev"]]);
  await assert.rejects(vote.release(ada), /didn't vote/);
  await assert.rejects(vote.release(ben, 2), /isn't your seat/);
  for (const person of [finn, ben, cleo]) await vote.release(person);
  await assert.rejects(vote.release(ben), /already done this/);
  assert.equal((await vote.view()).counts, undefined);
  await vote.release(eve);
  view = await vote.view();
  assert.deepEqual([view.stage, view.counts], ["done", [1, 3]]);
});

test("two votes stay sealed for good, because the total would give them away", options, async (t) => {
  const network = smallNetwork(), vote = await voteOn(t, network, prover);
  await vote.start();
  for (const person of vote.people.slice(1)) await vote.vote(person, 0);
  network.advance(3_601_000);
  assert.equal((await vote.view()).stage, "over");
  await assert.rejects(vote.release(vote.people[1]), /Too few people voted/);
  const later = smallNetwork(), empty = await voteOn(t, later, prover);
  later.advance(3_601_000);
  assert.equal((await empty.view()).stage, "over");
  await assert.rejects(empty.join(empty.people[1]), /This vote is over/);
});

test("sixteen people and four answers", options, async (t) => {
  const network = smallNetwork(), names = Array.from({ length: 16 }, (_, i) => `Voter ${i + 1}`), vote = await voteOn(t, network, prover, { names, answers: ["A", "B", "C", "D"] });
  await vote.start();
  for (const person of vote.people.slice(0, 15)) await vote.vote(person, person.number % 4);
  network.advance(3_601_000);
  for (const person of vote.people.slice(0, 15)) await vote.release(person);
  assert.deepEqual((await vote.view()).counts, [4, 4, 4, 3]);
  // Every way the answers can fall adds up to something else.
  const sums = new Set();
  for (let a = 0; a <= 16; a++) for (let b = 0; a + b <= 16; b++) for (let c = 0; a + b + c <= 16; c++) sums.add([a, b, c, 16 - a - b - c].reduce((sum, count, i) => sum + BigInt(count) * weight(BigInt(i)), 0n));
  assert.equal(sums.size, 969);
});

test("a doctored vote is refused before anybody trusts it", options, async (t) => {
  const network = smallNetwork(), vote = await voteOn(t, network, prover), real = await readContract("preview", vote.address);
  await inspect(real, prover);
  const change = async (edit) => { const state = ContractState.deserialize(real.bytes); edit(state); return { bytes: state.serialize() }; };
  await assert.rejects(inspect(await change((state) => { state.maintenanceAuthority = new ContractMaintenanceAuthority([], 0); }), prover), /isn’t a vote from this page/);
  await assert.rejects(inspect(await change((state) => { state.setOperation("vote", state.operation("join")); }), prover), /isn’t a vote from this page/);

  await assert.rejects(vote.view(newLinkKey()), /doesn’t belong to this vote/);
  const record = await vote.read(), list = (entries) => ({ member: (key) => entries.has(key), lookup: (key) => entries.get(key), isEmpty: () => !entries.size });
  const seat = record.seats.lookup(0n), now = Math.floor(network.time() / 1000), other = ecMulGenerator(5n);
  for (const doctored of [
    { ballots: list(new Map([[1n, other]])) }, { released: list(new Map([[0n, other]])) }, { keys: other }, { answers: 3n },
    { seats: list(new Map([[0n, { ...seat, before: other }]])) }, { joined: 2n }, { joined: 0n },
  ]) await assert.rejects(readVote({ ...fields(record), ...doctored }, vote.link, now), /doesn’t add up/);
});
const fields = (record) => Object.fromEntries(["question", "answers", "size", "deadline", "seats", "joined", "keys", "ballots", "released"].map((name) => [name, record[name]]));

test("the contract only opens votes that can keep a secret", async () => {
  const link = newLinkKey(), open = async ({ answers = 2n, people = 3n } = {}) => contract.initialState(createConstructorContext({}, "00".repeat(32)), await lockQuestion("Dog?", ["Yes", "No"], link), answers, people, 2_000_000_000n, seatKey(newSecret()), await lockName("Ada", link));
  assert.equal(ledger((await open()).currentContractState.data).joined, 1n);
  for (const wrong of [{ answers: 1n }, { answers: 5n }]) await assert.rejects(open(wrong), /two to four answers/);
  for (const wrong of [{ people: 2n }, { people: 17n }]) await assert.rejects(open(wrong), /three to sixteen people/);
});

test("questions, names, links and the browser's notes", async () => {
  const link = newLinkKey();
  assert.equal((await lockQuestion("  Where   to? ", ["Here", "There", ""], link)).length, 512);
  for (const [question, answers, sorry] of [["", ["a", "b"], /Type your question/], ["x", ["a", " "], /at least two answers/], ["x", ["Yes", "yes "], /are the same/], ["x".repeat(600), ["a", "b"], /too long/]]) await assert.rejects(async () => lockQuestion(question, answers, link), sorry);
  await assert.rejects(async () => lockName(" ", link), /Type your name/);
  await assert.rejects(async () => lockName("é".repeat(40), link), /too long/);

  const url = new URL(voteLink("https://example.com/", "ab".repeat(32), link));
  assert.deepEqual(readLink(url.hash), { address: "ab".repeat(32), link });
  assert.equal(readLink("#try"), undefined);
  for (const bad of ["#vote=abc&key=abc", `#vote=${"ab".repeat(32)}`, url.hash.slice(0, -5)]) assert.deepEqual(readLink(bad), { broken: true });

  const kept = new Map(), storage = { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value) }, secret = newSecret();
  openBook(storage).note("aa", { question: "Dog?", link, secret });
  assert.deepEqual(openBook(storage).votes(), { aa: { question: "Dog?", link, secret } });
  openBook(storage).forget("aa");
  assert.deepEqual(openBook(storage).votes(), {});
});
