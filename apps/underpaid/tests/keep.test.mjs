import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanGroups, keepGroup, lockCopy, mergeGroups, openCopy, pack, savedGroups, unpack } from "../src/keep.mjs";
import { inviteHash, readInvite, recall, Room } from "../src/room.mjs";
import { openSimulator } from "../src/simulator.mjs";

const shelf = () => { const items = new Map(); return { getItem: (key) => items.get(key) ?? null, setItem: (key, value) => items.set(key, value), key: (i) => [...items.keys()][i], get length() { return items.size; } }; };
const hex = (digit) => digit.repeat(64);
const seat = (digit) => ({ secret: hex(digit), scalar: "123", pay: "58000" });
const id = hex("f");
const entry = { invite: hex("a"), currency: "USD", at: 5, opener: hex("b"), seat: seat("1"), spoke: [10] };

test("a copy opens with its password and nothing else", async () => {
  const file = await lockCopy({ [id]: entry }, "correct horse battery");
  assert.deepEqual(await openCopy(file, "correct horse battery"), { [id]: entry });
  await assert.rejects(openCopy(file, "correct horse batterx"), /doesn’t open/);
  const changed = JSON.parse(file);
  changed.locked = `${changed.locked[0] === "A" ? "B" : "A"}${changed.locked.slice(1)}`;
  await assert.rejects(openCopy(JSON.stringify(changed), "correct horse battery"), /doesn’t open/);
  await assert.rejects(lockCopy({ [id]: entry }, "short"), /at least 12/);
  for (const other of ["", "{}", "null", '{"kind":"renters-pass:copy:v1"}']) await assert.rejects(openCopy(other, "x"), /isn’t a copy/);
});

test("only entries this page would write are kept", () => {
  assert.deepEqual(unpack(id, entry).seat.pay, 58_000n);
  assert.deepEqual(pack(unpack(id, entry)), entry);
  const bad = { "../x": entry, [hex("1")]: { ...entry, currency: "XXX" }, [hex("2")]: null, [hex("3")]: { ...entry, seat: { ...seat("1"), scalar: "1; no" }, opener: 5, extra: 1 } };
  assert.deepEqual(cleanGroups(bad), { [hex("3")]: { invite: hex("a"), currency: "USD", at: 5 } });
});

test("opening a copy never replaces a seat that is in the group", () => {
  const here = { [id]: { ...entry, opener: undefined, seat: seat("2"), spoke: [0] } };
  delete here[id].opener;
  const only = (digit) => (_, { secret }) => secret === hex(digit);
  const merged = (joined, mine = here) => mergeGroups(mine, { [id]: entry }, joined)[id];
  assert.deepEqual([merged(only("2")).seat, merged(only("2")).spoke, merged(only("2")).opener], [seat("2"), [0], hex("b")]);
  assert.deepEqual(merged(only("9")).seat, seat("2"));
  assert.deepEqual([merged(only("1")).seat, merged(only("1")).spoke], [seat("1"), [10]]);
  assert.deepEqual(merged(only("1"), {}), entry);
  const { seat: _seat, spoke: _spoke, ...noSeat } = entry;
  assert.deepEqual(merged(only("9"), { [id]: noSeat }), entry);
  assert.deepEqual(mergeGroups({ [id]: entry }, { [id]: noSeat }, only("1"))[id], entry);
  assert.deepEqual(merged(only("1"), { [id]: { ...entry, spoke: [0] } }).spoke, [0, 10]);
});

test("a group whose start seemed to fail can still be found and closed", async () => {
  const contract = await openSimulator(), store = shelf();
  const backend = { ledger: async () => contract.ledger(), call: async (circuit, secrets, args) => { await contract.call(circuit, secrets, ...args); throw new Error("connection lost"); } };
  await assert.rejects(Room.open(backend, { lowest: 20_000, highest: 200_000, currency: "EUR" }, store), /connection lost/);
  const [[key, kept]] = Object.entries(savedGroups(store));
  const room = new Room(backend, recall(readInvite(inviteHash(unpack(key, kept))), store), store);
  assert.equal((await room.refresh()).stage, "seating");
  assert.ok(room.isOpener);
});

test("a seat moved to another device can still add its pay", async () => {
  const contract = await openSimulator(), shelves = [shelf(), shelf(), shelf(), shelf()];
  const backend = { call: (circuit, secrets, args) => contract.call(circuit, secrets, ...args), ledger: async () => contract.ledger() };
  const { mine } = await Room.open(backend, { lowest: 20_000, highest: 200_000, currency: "USD" }, shelves[0]);
  const at = async (i) => { const room = new Room(backend, recall(readInvite(inviteHash(mine)), shelves[i]), shelves[i]); await room.refresh(); return room; };
  for (const i of [0, 1, 2]) await (await at(i)).join(40_000 + i);
  await (await at(0)).close();
  const copy = await openCopy(await lockCopy(savedGroups(shelves[1]), "correct horse battery"), "correct horse battery");
  for (const [key, kept] of Object.entries(copy)) keepGroup(shelves[3], key, kept);
  for (const i of [0, 3, 2]) await (await at(i)).add();
  assert.equal((await at(3)).total, 120_003);
});
