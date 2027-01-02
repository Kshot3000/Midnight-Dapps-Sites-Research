// Real boxes, against a small network that runs the ledger's own code. Needs `npm run keys`.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { ContractMaintenanceAuthority, ContractState, createCircuitContext, createConstructorContext } from "@midnight-ntwrk/compact-runtime";
import { Contract } from "../managed/real-box/contract/index.js";
import { openBook } from "../real/src/book.mjs";
import { codesFor, contract, envelopeStamp, hasPut, hasSeat, isUnused, ledger, lockTitle, newLinkKey, newSecret, placeOf, readBox, readNames, seatCode, startedWith } from "../real/src/box.mjs";
import { readContract, readFirst } from "../real/src/chain.mjs";
import { ENVELOPE, LONGEST, fill, newLock, newPair, open, readerCode, sizeOf } from "../real/src/envelope.mjs";
import { askLink, boxLink, invitationLink, readLink, readerLink } from "../real/src/links.mjs";
import { checkStart, inspect } from "../real/src/send.mjs";
import { boxOn } from "./box-on.mjs";
import { remembers, swapped, uncounted, withTree } from "./hidden-seat.mjs";
import { smallNetwork } from "./small-network.mjs";

const keys = new URL("../real/public/keys/", import.meta.url), prover = { verifierKey: async (circuit) => new Uint8Array(await readFile(new URL(`${circuit}.verifier`, keys))) };
const options = { skip: !existsSync(keys) && "needs npm run keys" };

test("the reports open when enough people wrote one, and not before", options, async (t) => {
  const network = smallNetwork(), box = await boxOn(t, network, prover), [ana, ben, cal, dia, eli] = box.people;
  let view = await box.view();
  assert.deepEqual([view.title, view.reads, view.people, view.needed, view.seated, view.envelopes.length, view.closed], ["The Friday night shift", "Mia", 5, 3, 0, 0, false]);
  await assert.rejects(box.put(ana, "Too early"), /isn't in the group/);
  for (const who of box.people) { assert.ok(isUnused(await box.view(), box.codeOf(who))); await box.join(who); }
  await assert.rejects(box.join({ secret: newSecret() }, ana.invitation), /used already/);
  await assert.rejects(box.join({ secret: newSecret() }, newSecret()), /isn't for this box/);

  await box.put(ana, "The fire door is chained at night.");
  await box.put(ben);
  await box.put(dia, "Dia here. They lock the fire door. Call me: 555 0100");
  await assert.rejects(box.put(ana, "Again"), /put its envelope in already/);
  assert.equal(await box.opens(), undefined);
  await box.put(eli);
  assert.equal(await box.opens(), undefined);
  await box.put(cal, "Somebody put a chain on the fire exit é ✓");
  view = await box.view();
  assert.ok(hasPut(view, cal.secret) && hasSeat(view, cal.secret));
  assert.ok(view.envelopes.every(({ length }) => length === ENVELOPE));
  const { reports, unreadable } = await box.opens();
  assert.deepEqual([reports.sort(), unreadable], [["Dia here. They lock the fire door. Call me: 555 0100", "Somebody put a chain on the fire exit é ✓", "The fire door is chained at night."], 0]);
  // Nobody else's key opens it, however many reports there are.
  assert.equal(await box.opens(await newPair()), undefined);
  // A contract that had all of this in it from the start, without anybody asking its rules, is no good.
  await checkStart(await readFirst("preview", box.address), { prover, args: startedWith });
  await assert.rejects(checkStart(await readContract("preview", box.address), { prover, args: startedWith }), /isn’t a box from this page/);
  assert.deepEqual(network.refused, []);
});

test("an envelope says nothing about who put it in, or what is in it", options, async (t) => {
  const network = smallNetwork(), box = await boxOn(t, network, prover), [ana] = box.people;
  for (const who of box.people) await box.join(who);
  const seen = await box.put(ana, "The fire door is chained.", async (transaction) => transaction.toString(true));
  const inHex = (number) => Buffer.from(number.toString(16).padStart(64, "0"), "hex"), ways = (bytes) => [Buffer.from(bytes).toString("hex"), Buffer.from(bytes).reverse().toString("hex")];
  assert.ok(ways(inHex(envelopeStamp(ana.secret))).some((hex) => seen.includes(hex.slice(2, -2))), "the stamp is public");
  for (const secret of [seatCode(ana.secret), inHex(ana.secret), inHex(ana.invitation), ana.part.slice(0, 32), ana.part.slice(32), Buffer.from("The fire door")]) for (const hex of ways(secret)) assert.ok(!seen.includes(hex.slice(2, -2)));
});

test("a box holds twenty-four people and closes on time", options, async (t) => {
  const network = smallNetwork(), box = await boxOn(t, network, prover, { size: 24, needed: 5 });
  for (const who of box.people) await box.join(who);
  for (const [i, who] of box.people.slice(0, 23).entries()) await box.put(who, i % 5 === 4 ? `Report ${i}` : undefined);
  assert.equal(await box.opens(), undefined); // Four of them.
  await box.put(box.people[23], "Report 23");
  assert.deepEqual((await box.opens()).reports.sort(), ["Report 14", "Report 19", "Report 23", "Report 4", "Report 9"]);

  const late = await boxOn(t, network, prover);
  await late.join(late.people[0]);
  network.advance(3_601_000);
  assert.equal((await late.view()).closed, true);
  await assert.rejects(late.join(late.people[1]), /box is closed/);
  await assert.rejects(late.put(late.people[0], "Late"), /box is closed/);
});

test("nobody can add weight to a report, or get at one alone", async () => {
  const reader = await newPair(), { lock, check, parts } = await newLock(6, 3), box = { address: "ab".repeat(32), reader: reader.public, lock, check, needed: 3 };
  const one = await fill(box, { report: "One", part: parts[0] }), two = await fill(box, { report: "Two", part: parts[1] }), three = await fill(box, { report: "Three", part: parts[2] }), empty = await fill(box, {});
  assert.deepEqual([one, two, empty].map(({ length }) => length), [ENVELOPE, ENVELOPE, ENVELOPE]);
  const opens = (envelopes, more) => open({ ...box, ...more, envelopes }, reader);
  // The same envelope three times, one person writing twice, a made-up part.
  assert.equal(await opens([one, one, one]), undefined);
  assert.equal(await opens([one, await fill(box, { report: "Me again", part: parts[0] }), two, empty]), undefined);
  assert.equal(await opens([one, two, await fill(box, { report: "Me too", part: crypto.getRandomValues(new Uint8Array(64)) })]), undefined);
  // An envelope for another box, and noise, are passed over.
  const elsewhere = await fill({ ...box, address: "cd".repeat(32) }, { report: "Three", part: parts[2] });
  assert.equal(await opens([one, two, elsewhere, new Uint8Array(ENVELOPE)]), undefined);
  assert.deepEqual((await opens([new Uint8Array(ENVELOPE), three, empty, one, two])).reports.sort(), ["One", "Three", "Two"]);
  // A true part with a report nobody can read counts, and says so.
  const torn = await fill({ ...box, lock: (await newPair()).public }, { report: "Torn", part: parts[3] });
  assert.deepEqual(await opens([one, two, torn]).then(({ reports, unreadable }) => [reports.sort(), unreadable]), [["One", "Two"], 1]);

  await fill(box, { report: "x".repeat(LONGEST), part: parts[0] });
  await assert.rejects(fill(box, { report: "x".repeat(LONGEST + 1), part: parts[0] }), /too long/);
  await assert.rejects(fill(box, { report: "  ", part: parts[0] }), /Write something/);
  assert.equal(sizeOf(" é "), 2);
  assert.match(await readerCode(reader.public), /^[A-HJKMNP-Z2-9]{5} [A-HJKMNP-Z2-9]{5}$/);
});

test("the page turns away boxes that aren't what they say", options, async (t) => {
  const network = smallNetwork(), box = await boxOn(t, network, prover), good = await readContract("preview", box.address);
  await inspect(good, prover);
  await assert.rejects(box.view(newLinkKey()), /doesn’t belong to this box/);
  const doctored = (edit) => { const state = ContractState.deserialize(good.bytes); edit(state); return { bytes: state.serialize() }; };
  await assert.rejects(inspect(doctored((state) => { state.maintenanceAuthority = new ContractMaintenanceAuthority([], 0, 0n); }), prover), /isn’t a box from this page/);
  await assert.rejects(inspect(doctored((state) => { state.setOperation("put", state.operation("join")); }), prover), /isn’t a box from this page/);
  const link = newLinkKey(), secrets = [1, 2, 3].map(newSecret), reader = await newPair(), { lock, check } = await newLock(3, 2), made = async (args) => ledger((await contract.initialState(createConstructorContext({}, "00".repeat(32)), ...args)).currentContractState.data);
  const args = [await lockTitle("x", "Mia", link), 3n, 2n, 9_999_999_999n, reader.public, lock, check, codesFor(secrets)], record = await made(args), read = (more = {}) => readBox(box.address, { ...Object.fromEntries(Object.keys(Object.getOwnPropertyDescriptors(record)).map((key) => [key, record[key]])), ...more }, link);
  assert.equal((await read()).seated, 0);
  for (const wrong of [{ seats: { firstFree: () => 1n } }, { envelopes: [[1n, new Uint8Array(ENVELOPE)]] }, { needed: 1n }, { needed: 3n }, { reader: new Uint8Array(65) }, { lock: new Uint8Array(65) }]) await assert.rejects(read(wrong), /doesn’t add up/);
  const but = (place, value) => args.map((each, i) => i === place ? value : each);
  await assert.rejects(made(but(7, codesFor([secrets[0], secrets[0], secrets[1]]))), /has to be different/);
  await assert.rejects(made(but(1, 2n)), /three to twenty-four/);
  await assert.rejects(made(but(2, 3n)), /fewer than there are people/);
  await assert.rejects(made(but(2, 1n)), /two to five reports/);
});

test("nobody can start a box with a seat nobody sees", options, async (t) => {
  const network = smallNetwork(), box = await boxOn(t, network, prover), other = await boxOn(t, network, prover), secret = newSecret();
  await other.join({ secret }, other.people[0].invitation);
  const honest = await readContract("preview", box.address), theirs = await readContract("preview", other.address), path = placeOf(theirs.ledger.seats, secret);
  const sneak = new Contract({ invitation: () => [{}, 0n], seatSecret: () => [{}, secret], place: () => [{}, path] });
  for (const trick of [remembers, swapped, uncounted]) {
    const forged = withTree(honest, theirs, trick), record = ledger(forged.state.data);
    assert.deepEqual([record.seats.firstFree(), record.invitations.size()], [0n, 5n]);
    // It has this page's rules, and the contract takes the envelope. Only the page can tell.
    await inspect(forged, prover);
    await sneak.impureCircuits.put(createCircuitContext({ circuitId: "put", contractAddress: box.address, coinPublicKeyOrZswapState: "00".repeat(32), contractState: forged.state, privateState: {}, time: Math.floor(Date.now() / 1000) }), new Uint8Array(ENVELOPE));
    await assert.rejects(readBox(box.address, record, box.link), /doesn’t add up/);
  }
  // Every honest box passes, from the first person to the last.
  for (const who of box.people) { await box.join(who); await box.view(); }
});

test("names, links and what the browser keeps", async () => {
  assert.deepEqual(readNames(" Ana \n\nBen  B\nCal", 2), ["Ana", "Ben B", "Cal"]);
  assert.throws(() => readNames("Ana\nBen", 2), /at least three/);
  assert.throws(() => readNames("Ana\nBen\nCal", 3), /nobody to hide among/);
  assert.throws(() => readNames(Array(25).fill("x").join("\n"), 3), /25 names/);

  const address = "ab".repeat(32), link = newLinkKey(), invitation = newSecret(), part = crypto.getRandomValues(new Uint8Array(64)), { public: reader } = await newPair(), hash = (url) => new URL(url).hash;
  const seat = invitationLink("http://x/", address, link, invitation, part);
  assert.deepEqual(readLink(hash(seat)), { address, link, invitation, part });
  assert.deepEqual(readLink(hash(boxLink("http://x/", address, link))), { address, link });
  assert.deepEqual(readLink(hash(readerLink("http://x/", "Mia & Co", reader))), { reader, name: "Mia & Co" });
  assert.deepEqual(readLink(hash(askLink("http://x/"))), { ask: true });
  assert.equal(readLink("#main"), undefined);
  for (const bad of [hash(seat).slice(0, -3), `#box=${address}`, "#box=12&key=x", "#reader=abc&name=Mia", hash(readerLink("http://x/", " ", reader))]) assert.deepEqual(readLink(bad), { broken: true });

  const kept = new Map(), book = openBook({ getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value) });
  book.keepReader({ name: "Mia", public: reader });
  book.note(address, { title: "Shift", link, secret: invitation });
  book.note(address, { secret: undefined, done: true });
  assert.deepEqual([book.boxes(), book.reader()], [{ [address]: { title: "Shift", link, done: true } }, { name: "Mia", public: reader }]);
  assert.ok(![...kept.values()].join().includes(String(invitation)));
  book.forget(address);
  assert.deepEqual(book.boxes(), {});
});
