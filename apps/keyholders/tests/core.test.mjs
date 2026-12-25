import assert from "node:assert/strict";
import { test } from "node:test";
import { createKey, importKey, lockKey, unlockKey } from "../src/keys.mjs";
import { buildTransaction, createProposal, finishUpdate, formatProposal, mergeProposals, parseProposal, parsePublicKey, proposalCode, signProposal } from "../src/proposal.mjs";
import { describeControl, reviewProposal } from "../src/review.mjs";
import { NEW, OLD, build, keysOf, setup } from "./helpers.mjs";

const on = async ({ chain, contract }, options) => createProposal({ network: "practice", address: chain.address, contract: await contract(), ...options });
const send = async ({ chain, contract }, proposal) => chain.apply(await buildTransaction(proposal, await contract(), "practice"));
const resend = (proposal, change) => parseProposal(formatProposal({ ...proposal, ...change }));

test("two of three holders replace every key in one transaction", async () => {
  const world = await setup();
  const proposal = await on(world, { keys: await keysOf(NEW) });
  const before = await world.contract();
  // Holders sign their own copy of the file, apart from each other.
  const copies = [2, 0].map((index) => parseProposal(formatProposal(signProposal(parseProposal(formatProposal(proposal)), before, world.people[index]))));
  await assert.rejects(send(world, copies[0]), /needs 2 signatures and has 1/);
  await send(world, mergeProposals(...copies));
  const after = await world.contract();
  const own = await build(NEW);
  for (const circuit of ["increment1", "increment2", "reset"]) {
    assert.equal(after.circuits[circuit].hash, own.circuits[circuit].keyHash);
    assert.equal(after.circuits[circuit].more, false);
  }
  assert.equal(after.counter, 1);
});

test("a used proposal cannot be sent again", async () => {
  const world = await setup({ threshold: 1 });
  const signed = signProposal(await on(world, { remove: ["reset"] }), await world.contract(), world.people[0]);
  const again = await buildTransaction(signed, await world.contract(), "practice");
  await send(world, signed);
  await assert.rejects(send(world, signed), /has changed since/);
  assert.throws(() => world.chain.apply(again), /replay/);
});

test("control moves to a new committee, and the old one loses it", async () => {
  const world = await setup({ holders: 1, threshold: 1 });
  const team = [createKey(), createKey(), createKey()];
  const authority = { committee: team.map(({ publicKey }) => publicKey), threshold: 2 };
  await send(world, signProposal(await on(world, { authority }), await world.contract(), world.people[0]));
  const now = await world.contract();
  assert.deepEqual([now.committee, now.threshold], [authority.committee, 2]);
  const next = await on(world, { remove: ["reset"] });
  assert.throws(() => signProposal(next, now, world.people[0]), /not one of this contract's keyholders/);
  await send(world, signProposal(signProposal(next, now, team[0]), now, team[1]));
  assert.equal((await world.contract()).circuits.reset, undefined);
});

test("keys and keyholders can change together", async () => {
  const world = await setup();
  const contract = await world.contract();
  let proposal = await on(world, { keys: await keysOf(NEW), authority: { committee: contract.committee.slice(0, 2), threshold: 2 } });
  for (const person of world.people.slice(1)) proposal = signProposal(proposal, contract, person);
  await send(world, proposal);
  assert.equal((await world.contract()).committee.length, 2);
});

test("only changed keys go into a proposal", async () => {
  const world = await setup();
  const keys = { ...await keysOf(OLD), ...await keysOf(NEW, ["reset"]) };
  assert.deepEqual((await on(world, { keys })).changes.map(({ type, circuit }) => [type, circuit]), [["remove", "reset"], ["insert", "reset"]]);
  await assert.rejects(on(world, { keys: await keysOf(OLD) }), /Nothing would change/);
  await assert.rejects(on(world, { remove: ["nope"] }), /no key on chain/);
});

test("signatures over anything else are dropped", async () => {
  const world = await setup();
  const contract = await world.contract();
  const [first, second] = world.people;
  const remove = signProposal(await on(world, { remove: ["reset"] }), contract, first);
  const other = signProposal(await on(world, { remove: ["increment1"] }), contract, second);
  assert.throws(() => mergeProposals(remove, other), /different changes/);

  const stranger = createKey();
  const moved = { key: second.publicKey, signature: other.signatures[0].signature };
  const forged = resend(remove, { signatures: [...remove.signatures, moved, { key: stranger.publicKey, signature: moved.signature }] });
  const review = await reviewProposal({ proposal: forged, contract });
  assert.deepEqual([review.have, review.ready], [1, false]);
  assert.match(review.warnings.join(), /2 signatures in this file are not valid/);
  assert.throws(() => finishUpdate(forged, contract), /has 1/);
  // Repeating a signature does not count twice either.
  assert.equal((await reviewProposal({ proposal: resend(remove, { signatures: [...remove.signatures, ...remove.signatures] }), contract })).have, 1);
  assert.equal(mergeProposals(remove, remove).signatures.length, 1);
});

test("editing a signed proposal voids its signatures", async () => {
  const world = await setup();
  const contract = await world.contract();
  const signed = signProposal(await on(world, { remove: ["reset"] }), contract, world.people[0]);
  const edited = resend(signed, { changes: [{ type: "remove", circuit: "increment1", slot: "v3" }] });
  assert.equal((await reviewProposal({ proposal: edited, contract })).have, 0);
  assert.notEqual(await proposalCode(edited), await proposalCode(signed));
  assert.equal(await proposalCode(signed), await proposalCode(await on(world, { remove: ["reset"] })));
});

test("review compares new keys with the holder's own build", async () => {
  const world = await setup();
  const contract = await world.contract();
  const proposal = await on(world, { keys: await keysOf(NEW) });
  const look = (own) => reviewProposal({ proposal, contract, build: own });
  const good = await look(await build(NEW));
  assert.deepEqual(good.changes.map(({ match }) => match), ["yes", "yes", "yes"]);
  assert.deepEqual(good.warnings, []);
  assert.match((await look(await build(OLD))).warnings[0], /3 new keys do not match your own build/);
  assert.match((await look(null)).warnings.join(), /cannot tell from a key/);
});

test("review warns about risky changes of control", async () => {
  const world = await setup();
  const contract = await world.contract();
  const [a, b, c] = contract.committee;
  const warn = async (committee, threshold, you = a) =>
    (await reviewProposal({ proposal: await on(world, { authority: { committee, threshold } }), contract, you })).warnings.join(" ");
  assert.match(await warn([], 1), /nobody can ever change this contract again/);
  assert.match(await warn([a, b], 3), /nobody can ever change/);
  assert.match(await warn([a, b, c], 0), /no signature is needed/);
  assert.match(await warn([b, c], 2), /removes your own key/);
  assert.doesNotMatch(await warn([b, c], 2, b), /removes your own key/);
  assert.match(await warn([a, b, c], 1), /1 instead of 2.*Any one keyholder alone/);
  assert.match(await warn([a], 1), /One person alone/);
  assert.match(await warn([a, a, b], 2), /listed more than once/);
  assert.match(await warn([a, b, c], 3), /If one key is lost/);
});

test("what review calls a problem, the ledger refuses too", async () => {
  const cases = [
    [{ type: "remove", circuit: "missing", slot: "v3" }],
    [{ type: "remove", circuit: "reset", slot: "v4" }],
    [{ type: "insert", circuit: "reset", slot: "v3", key: Buffer.from((await keysOf(OLD, ["increment1"])).increment1).toString("hex") }],
  ];
  for (const changes of cases) {
    const world = await setup({ threshold: 1 });
    const contract = await world.contract();
    const proposal = signProposal(resend(await on(world, { remove: ["reset"] }), { changes }), contract, world.people[0]);
    const review = await reviewProposal({ proposal, contract });
    assert.equal(review.problems.length, 1);
    assert.equal(review.ready, false);
    await assert.rejects(send(world, proposal));
    assert.equal((await world.contract()).counter, 0);
  }
});

test("a second key left behind on a circuit is reported", async () => {
  const world = await setup({ threshold: 1, circuits: ["reset"] });
  const contract = await world.contract();
  const key = Buffer.from((await keysOf(NEW, ["reset"])).reset).toString("hex");
  const add = signProposal(resend(await on(world, { remove: ["reset"] }), { changes: [{ type: "insert", circuit: "reset", slot: "v4", key }] }), contract, world.people[0]);
  assert.match((await reviewProposal({ proposal: add, contract })).warnings.join(), /keeps its old key too/);
  await send(world, add);
  const after = await world.contract();
  assert.equal(after.circuits.reset.more, true);
  assert.match((await reviewProposal({ proposal: await on(world, { remove: ["reset"] }), contract: after })).warnings.join(), /also holds an older key/);
});

test("a contract nobody controls cannot be changed", async () => {
  const world = await setup({ holders: 2, threshold: 3 });
  const contract = await world.contract();
  let proposal = await on(world, { remove: ["reset"] });
  for (const person of world.people) proposal = signProposal(proposal, contract, person);
  assert.match((await reviewProposal({ proposal, contract })).problems[0], /Nobody can change/);
  assert.throws(() => finishUpdate(proposal, contract), /Nobody can change/);
  assert.equal(describeControl(contract), "Nobody can change this contract.");
});

test("damaged or hostile proposal files are refused", async () => {
  const world = await setup();
  const good = await on(world, { remove: ["reset"], authority: { committee: [], threshold: 1 } });
  for (const [change, why] of [
    [{ format: "other" }, /not a Keyholders proposal/],
    [{ address: "12" }, /contract address/],
    [{ counter: -1 }, /change number/],
    [{ changes: [] }, /changes nothing/],
    [{ changes: [{ type: "ir" }] }, /does not know/],
    [{ changes: [{ type: "remove", circuit: "re\u202Eset", slot: "v3" }] }, /not a Compact name/],
    [{ changes: [{ type: "insert", circuit: "reset", slot: "v3", key: "00" }] }, /does not fit its slot/],
    [{ changes: [good.changes[1], good.changes[0]] }, /must come last/],
    [{ changes: [good.changes[0], good.changes[0]] }, /changed twice/],
    [{ signatures: [{ key: { tag: "schnorr", value: "zz" }, signature: "00".repeat(64) }] }, /not a public key/],
  ]) assert.throws(() => resend(good, change), why);
  assert.throws(() => parseProposal("{"), /not a Keyholders proposal/);
  assert.equal("extra" in resend(good, { extra: 1 }), false);
});

test("keys are saved encrypted and open only with the passphrase", async () => {
  const key = createKey();
  const file = await lockKey(key, "a long passphrase");
  assert.equal(file.includes(key.secret.value), false);
  assert.deepEqual(await unlockKey(file, "a long passphrase"), key);
  await assert.rejects(unlockKey(file, "another passphrase"), /Wrong passphrase/);
  const swapped = JSON.stringify({ ...JSON.parse(file), publicKey: createKey().publicKey });
  await assert.rejects(unlockKey(swapped, "a long passphrase"), /Wrong passphrase/);
  await assert.rejects(lockKey(key, "short"), /at least 10/);
});

test("takes over the signing key Midnight.js made", () => {
  const { secret, publicKey } = createKey();
  assert.deepEqual(importKey(secret.value).publicKey, publicKey);
  assert.deepEqual(importKey(JSON.stringify(secret)).publicKey, publicKey);
  assert.throws(() => importKey("hello"), /64 hexadecimal/);
  assert.throws(() => importKey("00".repeat(32)), /not a valid/);
  assert.deepEqual(parsePublicKey(` schnorr:${publicKey.value.toUpperCase()} `), publicKey);
  assert.throws(() => parsePublicKey("12"), /not a public key/);
});
