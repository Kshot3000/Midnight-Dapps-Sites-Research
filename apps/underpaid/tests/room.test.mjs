import assert from "node:assert/strict";
import { test } from "node:test";
import { canClaim, money, standing, yearly } from "../src/pay.mjs";
import { COWORKERS, openPractice } from "../src/practice.mjs";
import { inviteHash, readInvite, recall, Room } from "../src/room.mjs";
import { seatName, sharedNames } from "../src/names.mjs";
import { openSimulator } from "../src/simulator.mjs";

const shelf = () => { const items = new Map(); return { getItem: (key) => items.get(key) ?? null, setItem: (key, value) => items.set(key, value), removeItem: (key) => items.delete(key), items }; };

test("pay is read the way people type it", () => {
  for (const [text, unit, want] of [["58000", "year", 58_000], ["$58,000", "year", 58_000], ["4 500", "month", 54_000], ["27.50", "hour", 57_200], ["£40,000.49", "year", 40_000]]) assert.equal(yearly(text, unit), want);
  for (const text of ["", "abc", "-5", "5k", "1.234", "1e5"]) assert.ok(Number.isNaN(yearly(text)), text);
});

test("the answer in words", () => {
  assert.equal(standing(58_000, 344_700, 5).words, "You’re paid 16% less than average");
  assert.equal(standing(90_000, 344_700, 5).words, "You’re paid 31% more than average");
  assert.equal(standing(50_100, 150_300, 3).words, "You’re paid about the average");
  assert.equal(money(68_940.4, "USD"), "$68,940");
  assert.ok(canClaim(89_999, 300_000, 3, 10) && !canClaim(90_000, 300_000, 3, 10));
});

test("practice: five coworkers, and you complete the average", async () => {
  const room = await openPractice();
  assert.equal(room.group.seats.length, 5);
  await room.join(52_000);
  await room.everyoneIsHere();
  await room.refresh();
  assert.equal(room.number, 5);
  assert.equal(room.total, undefined);
  await room.add();
  await room.coworkersAdd();
  await room.refresh();
  assert.equal(room.total, COWORKERS.reduce((a, b) => a + b) + 52_000);
  assert.deepEqual(room.group.claims, { 0: 2, 10: 1, 20: 0 });
  await room.speakUp(10);
  assert.equal((await room.refresh()).claims[10], 2);
});

test("a real group: the invite link and what the browser keeps are enough to go on", async () => {
  const contract = await openSimulator();
  const backend = { call: (circuit, secrets, args) => contract.call(circuit, secrets, ...args), ledger: async () => contract.ledger() };
  const shelves = [shelf(), shelf(), shelf()];
  const opened = await Room.open(backend, { lowest: 20_000, highest: 200_000, currency: "EUR" }, shelves[0]);
  const hash = inviteHash(opened.mine);
  // Each step starts from nothing but the link and that browser's storage.
  const at = async (i) => { const room = new Room(backend, recall(readInvite(hash), shelves[i]), shelves[i]); await room.refresh(); return room; };
  const pays = [40_000, 50_000, 61_000];
  for (const i of [0, 1, 2]) await (await at(i)).join(pays[i]);
  assert.ok((await at(0)).isOpener && !(await at(1)).isOpener);
  await (await at(0)).close();
  for (const i of [2, 0, 1]) await (await at(i)).add();
  // Nobody has opened the total on the chain yet, but everyone can already read it.
  const room = await at(0);
  assert.deepEqual([room.group.stage, room.total, room.mine.currency], ["adding", 151_000, "EUR"]);
  await room.speakUp(20);
  await room.refresh();
  assert.deepEqual([room.group.stage, room.group.claims[20]], ["done", 1]);
  assert.deepEqual((await at(0)).mine.spoke, [20]);
  await assert.rejects((await at(2)).speakUp(0), /not that far below/);
});

test("a broken link is not an invite", () => {
  for (const hash of ["", "#group=12&invite=34&money=USD", `#group=${"a".repeat(64)}&invite=${"b".repeat(64)}&money=XXX`, "#support"]) assert.equal(readInvite(hash), undefined);
});

test("names repeat only when seats share one", () => {
  assert.match(seatName(12345678901234567890n), /^[A-Z][a-z]+ [A-Z][a-z]+$/);
  assert.equal(new Set(Array.from({ length: 4096 }, (_, i) => seatName(BigInt(i)))).size, 4096);
  assert.deepEqual(sharedNames(["Calm Fox", "Bold Owl", "Calm Fox"]), ["Calm Fox"]);
});
