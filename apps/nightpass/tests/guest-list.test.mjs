// Real guest lists, against a small network that runs the ledger's own code.
// Needs `npm run keys`.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { ContractMaintenanceAuthority, ContractState, createCircuitContext, createConstructorContext } from "@midnight-ntwrk/compact-runtime";
import { Contract } from "../managed/guest-list/contract/index.js";
import { openBook } from "../src/book.mjs";
import { readContract, readFirst } from "../src/chain.mjs";
import { doorLink, invitationLink, readLink } from "../src/links.mjs";
import { codesFor, contract, hasPass, isInside, isUnused, ledger, lockTitle, newDoorCode, newLinkKey, newSecret, passCode, passStamp, placeOf, questionFor, readList, readNames, startedWith } from "../src/list.mjs";
import { checkStart, inspect } from "../src/send.mjs";
import { remembers, swapped, uncounted, withTree } from "./hidden-pass.mjs";
import { listOn } from "./list-on.mjs";
import { smallNetwork } from "./small-network.mjs";

const keys = new URL("../public/keys/", import.meta.url), prover = { verifierKey: async (circuit) => new Uint8Array(await readFile(new URL(`${circuit}.verifier`, keys))) };
const options = { skip: !existsSync(keys) && "needs npm run keys" };

test("an invitation gets one pass, and a pass gets in once", options, async (t) => {
  const network = smallNetwork(), list = await listOn(t, network, prover), [ben, cleo, dev] = list.guests;
  let view = await list.view();
  assert.deepEqual([view.title, view.size, view.taken, view.inside, view.closed], ["Ada’s birthday", 3, 0, 0, false]);
  assert.ok(list.guests.every(({ invitation }) => isUnused(view, invitation)));
  await assert.rejects(list.enter(ben), /isn't on the list/);

  await list.take(ben);
  await list.take(cleo);
  await assert.rejects(list.take({ secret: newSecret() }, ben.invitation), /used already/);
  await assert.rejects(list.take({ secret: newSecret() }, newSecret()), /used already/);
  view = await list.view();
  assert.deepEqual([view.taken, isUnused(view, ben.invitation), isUnused(view, dev.invitation), hasPass(view, cleo.secret), hasPass(view, dev.secret)], [2, false, true, true, false]);

  const code = newDoorCode();
  await list.enter(cleo, `${code.slice(0, 3).toLowerCase()} ${code.slice(3)}`);
  view = await list.view();
  assert.ok(view.record.answered.member(await questionFor(list.address, code)));
  assert.deepEqual([view.inside, isInside(view, cleo.secret), isInside(view, ben.secret)], [1, true, false]);
  await assert.rejects(list.enter(cleo), /came in already/);
  await assert.rejects(list.enter(ben, code), /on this code already/);
  await assert.rejects(list.enter(dev), /isn't on the list/);
  // Somebody can still pick up a pass while the party is going.
  await list.take(dev);
  await list.enter(dev);
  await list.enter(ben);
  assert.equal((await list.view()).inside, 3);
  // A contract that had all of this in it from the start, without anybody asking its rules, is no good.
  await checkStart(await readFirst("preview", list.address), { prover, args: startedWith });
  await assert.rejects(checkStart(await readContract("preview", list.address), { prover, args: startedWith }), /isn’t a guest list from this page/);
  assert.deepEqual(network.refused, []);
});

test("coming in says nothing about who it was", options, async (t) => {
  const network = smallNetwork(), list = await listOn(t, network, prover), [ben, cleo] = list.guests;
  await list.take(ben);
  await list.take(cleo);
  // Everything that is public in the transaction, as text.
  const code = newDoorCode(), seen = await list.enter(cleo, code, async (transaction) => transaction.toString(true));
  const inHex = (number) => Buffer.from(number.toString(16).padStart(64, "0"), "hex"), ways = (bytes) => [Buffer.from(bytes).toString("hex"), Buffer.from(bytes).reverse().toString("hex")];
  assert.ok(ways(inHex(passStamp(cleo.secret))).some((hex) => seen.includes(hex.slice(2, -2))), "the stamp is public");
  for (const secret of [passCode(cleo.secret), passCode(ben.secret), inHex(cleo.secret), inHex(cleo.invitation)]) for (const hex of ways(secret)) assert.ok(!seen.includes(hex.slice(2, -2)));
  assert.ok(!seen.includes(code));
});

test("the list closes on time, and holds up to twenty-four guests", options, async (t) => {
  const network = smallNetwork(), list = await listOn(t, network, prover, { names: Array.from({ length: 24 }, (_, i) => `Guest ${i + 1}`) });
  for (const guest of list.guests.slice(0, 23)) await list.take(guest);
  await list.enter(list.guests[22]);
  await list.enter(list.guests[0]);
  assert.deepEqual([(await list.view()).taken, (await list.view()).inside], [23, 2]);
  network.advance(3_601_000);
  assert.equal((await list.view()).closed, true);
  await assert.rejects(list.take(list.guests[23]), /list is closed/);
  await assert.rejects(list.enter(list.guests[5]), /list is closed/);
});

test("the page turns away lists that aren't what they say", options, async (t) => {
  const network = smallNetwork(), list = await listOn(t, network, prover);
  const good = await readContract("preview", list.address);
  await inspect(good, prover);
  await assert.rejects(list.view(newLinkKey()), /doesn’t belong to this list/);
  const doctored = (edit) => { const state = ContractState.deserialize(good.bytes); edit(state); return { bytes: state.serialize() }; };
  await assert.rejects(inspect(doctored((state) => { state.maintenanceAuthority = new ContractMaintenanceAuthority([], 0, 0n); }), prover), /isn’t a guest list from this page/);
  await assert.rejects(inspect(doctored((state) => { const operation = state.operation("take"); state.setOperation("enter", operation); }), prover), /isn’t a guest list from this page/);
  // A host who sneaks a pass in before the first invitation is used.
  const link = newLinkKey(), secrets = [newSecret(), newSecret()], made = async (args) => ledger((await contract.initialState(createConstructorContext({}, "00".repeat(32)), ...args)).currentContractState.data);
  const args = [await lockTitle("x", link), 2n, 9_999_999_999n, codesFor(secrets)], record = await made(args);
  assert.equal((await readList(record, link)).taken, 0);
  const more = { ...Object.fromEntries(["title", "size", "closes", "invitations", "stamps", "answered"].map((key) => [key, record[key]])) };
  await assert.rejects(readList({ ...more, passes: { firstFree: () => 1n } }, link), /doesn’t add up/);
  await assert.rejects(readList({ ...more, passes: { firstFree: () => 0n }, stamps: { size: () => 1n } }, link), /doesn’t add up/);
  await assert.rejects(made([args[0], 2n, args[2], codesFor([secrets[0], secrets[0]])]), /has to be different/);
  await assert.rejects(made([args[0], 1n, args[2], args[3]]), /two to twenty-four/);
});

test("nobody can start a list with a pass nobody sees", options, async (t) => {
  const network = smallNetwork(), list = await listOn(t, network, prover), other = await listOn(t, network, prover), secret = newSecret();
  await other.take({ secret }, other.guests[0].invitation);
  const honest = await readContract("preview", list.address), theirs = await readContract("preview", other.address), path = placeOf(theirs.ledger.passes, secret);
  const sneak = new Contract({ invitation: () => [{}, 0n], passSecret: () => [{}, secret], place: () => [{}, path] });
  for (const trick of [remembers, swapped, uncounted]) {
    const forged = withTree(honest, theirs, trick), record = ledger(forged.state.data);
    assert.deepEqual([record.passes.firstFree(), record.invitations.size()], [0n, 3n]);
    // It has this page's rules, and the contract opens the door. Only the page can tell.
    await inspect(forged, prover);
    await sneak.impureCircuits.enter(createCircuitContext({ circuitId: "enter", contractAddress: list.address, coinPublicKeyOrZswapState: "00".repeat(32), contractState: forged.state, privateState: {}, time: Math.floor(Date.now() / 1000) }), await questionFor(list.address, newDoorCode()));
    await assert.rejects(readList(record, list.link), /doesn’t add up/);
  }
  // Every honest list passes, from the first guest to the last.
  for (const guest of list.guests) { await list.take(guest); await list.view(); }
});

test("names, door codes and links", async () => {
  assert.deepEqual(readNames("  Ben \n\nCleo  Smith\n"), ["Ben", "Cleo Smith"]);
  assert.throws(() => readNames("Ben"), /at least two/);
  assert.throws(() => readNames(Array(25).fill("x").join("\n")), /25 names/);
  for (let i = 0; i < 50; i++) assert.match(newDoorCode(), /^[A-HJKMNP-Z2-9]{6}$/);
  const address = "ab".repeat(32);
  assert.deepEqual(await questionFor(address, "k7f-2qx"), await questionFor(address, "K7F 2QX"));
  assert.notDeepEqual(await questionFor(address, "K7F2QX"), await questionFor("cd".repeat(32), "K7F2QX"));
  for (const wrong of ["", "K7F2Q", "K7F2Q0", "K7F2QXX"]) await assert.rejects(questionFor(address, wrong), /six letters/);

  const link = newLinkKey(), invitation = newSecret(), hash = (url) => new URL(url).hash;
  assert.deepEqual(readLink(hash(invitationLink("http://x/", address, link, invitation))), { address, link, door: false, invitation });
  assert.deepEqual(readLink(hash(doorLink("http://x/", address, link))), { address, link, door: true, invitation: undefined });
  assert.equal(readLink("#real"), undefined);
  for (const bad of [hash(invitationLink("http://x/", address, link, invitation)).slice(0, -3), `#list=${address}`, hash(doorLink("http://x/", address, link)).replace("&door", ""), `#list=12&key=x&door`]) assert.deepEqual(readLink(bad), { broken: true });

  const kept = new Map(), book = openBook({ getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value) });
  book.note(address, { title: "Party", link, secret: invitation });
  assert.deepEqual(book.lists(), { [address]: { title: "Party", link, secret: invitation } });
  book.note(address, { secret: undefined });
  assert.equal(book.lists()[address].secret, undefined);
});
