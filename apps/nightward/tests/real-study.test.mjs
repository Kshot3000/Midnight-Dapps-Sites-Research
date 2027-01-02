// Real studies, against a small network that runs the ledger's own code.
// Needs `npm run keys`.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { ContractMaintenanceAuthority, ContractState, createCircuitContext, createConstructorContext } from "@midnight-ntwrk/compact-runtime";
import { Contract } from "../managed/real-consent/contract/index.js";
import { bars } from "../src/barcode.mjs";
import { openBook } from "../src/book.mjs";
import { readContract, readFirst } from "../src/chain.mjs";
import { invitationLink, readLink, teamLink } from "../src/links.mjs";
import { checkStart, inspect } from "../src/send.mjs";
import { answerOf, codesFor, contract, dataCode, hasSeat, isUnused, ledger, lockAbout, newLinkKey, newSecret, placeOf, readCode, readNames, readStudy, readUses, seatCode, shortCode, spaced, startedWith } from "../src/study.mjs";
import { remembers, swapped, uncounted, withTree } from "./hidden-seat.mjs";
import { smallNetwork } from "./small-network.mjs";
import { studyOn } from "./study-on.mjs";

const keys = new URL("../public/keys/", import.meta.url), prover = { verifierKey: async (circuit) => new Uint8Array(await readFile(new URL(`${circuit}.verifier`, keys))) };
const options = { skip: !existsSync(keys) && "needs npm run keys" };

test("people answer by code, and only they can change their own answer", options, async (t) => {
  const network = smallNetwork(), study = await studyOn(t, network, prover), [ben, cleo, dev] = study.people;
  let view = await study.view();
  assert.deepEqual([view.title, view.uses, view.size, view.taken, view.over, view.answers], ["Sleep and heart scans", study.uses, 3, 0, false, []]);
  await assert.rejects(study.answer(ben, [true, true]), /isn't in the study/);

  await study.join(ben);
  await study.join(cleo);
  await assert.rejects(study.join({ secret: newSecret() }, ben.invitation), /used already/);
  await assert.rejects(study.join({ secret: newSecret() }, newSecret()), /used already/);
  view = await study.view();
  assert.deepEqual([view.taken, isUnused(view, ben.invitation), isUnused(view, dev.invitation), hasSeat(view, cleo.secret), hasSeat(view, dev.secret)], [2, false, true, true, false]);

  await study.answer(ben, [true, true]);
  await study.answer(cleo, [true, false]);
  const sticker = async ({ secret }) => shortCode(study.address, dataCode(secret)), says = async (who) => { const code = await sticker(who); return (await study.view()).answers.find((each) => each.code === code)?.yes; };
  assert.deepEqual([await says(ben), await says(cleo), await says(dev)], [[true, true], [true, false], undefined]);

  // Ben takes it back. The code stays, and now it says no.
  await study.answer(ben, []);
  view = await study.view();
  assert.deepEqual([await says(ben), await says(cleo), view.answers.length, view.said], [[false, false], [true, false], 2, 3]);
  assert.deepEqual([answerOf(view, ben.secret), answerOf(view, dev.secret)], [[false, false, false, false], undefined]);
  await assert.rejects(study.answer({ secret: newSecret() }, [true, true]), /isn't in the study/);
  // A contract that had all of this in it from the start, without anybody asking its rules, is no good.
  await checkStart(await readFirst("preview", study.address), { prover, args: startedWith });
  await assert.rejects(checkStart(await readContract("preview", study.address), { prover, args: startedWith }), /isn’t a study from this page/);
  assert.deepEqual(network.refused, []);
});

test("two people at the same moment both get through with the proof they have", options, async (t) => {
  const network = smallNetwork(), study = await studyOn(t, network, prover), [ben, cleo] = study.people;
  // Runs theirs between this one's proof and its turn.
  const meanwhile = (theirs) => async (transaction) => { await theirs(); return network.submitUnproven(transaction); };
  const joins = ({ invitation, secret }, theirs) => study.does("join", { invitation, seatSecret: secret }, [], meanwhile(theirs));
  await joins(ben, () => study.join(cleo));
  await study.answer(ben, [true, true], meanwhile(() => study.answer(cleo, [true])));
  await study.answer(ben, [], meanwhile(() => study.answer(cleo, [])));
  assert.deepEqual([(await study.view()).taken, (await study.view()).said, network.refused], [2, 4, []]);
});

test("an old yes can't be sent in again after a no", options, async (t) => {
  const network = smallNetwork(), study = await studyOn(t, network, prover), [ben, cleo] = study.people;
  await study.join(ben);
  await study.join(cleo);
  let yes;
  await study.answer(ben, [true, true], async (transaction) => { yes = transaction; return network.submitUnproven(transaction); });
  await study.answer(ben, []);
  assert.throws(() => network.submitUnproven(yes));
  assert.deepEqual(answerOf(await study.view(), ben.secret), [false, false, false, false]);
});

test("an answer says nothing about who gave it", options, async (t) => {
  const network = smallNetwork(), study = await studyOn(t, network, prover), [ben, cleo] = study.people;
  await study.join(ben);
  await study.join(cleo);
  // Everything that is public in the transaction, as text.
  const seen = await study.answer(cleo, [true], async (transaction) => transaction.toString(true));
  const inHex = (number) => Buffer.from(number.toString(16).padStart(64, "0"), "hex"), ways = (bytes) => [Buffer.from(bytes).toString("hex"), Buffer.from(bytes).reverse().toString("hex")];
  assert.ok(ways(inHex(dataCode(cleo.secret))).some((hex) => seen.includes(hex.slice(2, -2))), "the code is public");
  for (const secret of [seatCode(cleo.secret), seatCode(ben.secret), inHex(cleo.secret), inHex(cleo.invitation)]) for (const hex of ways(secret)) assert.ok(!seen.includes(hex.slice(2, -2)));
  // The record doesn't say what the study is about either.
  const record = Buffer.from((await readContract("preview", study.address)).bytes).toString("latin1");
  for (const word of ["Sleep", "Train", "Share"]) assert.ok(!record.includes(word));
});

test("a study ends on time, and holds up to twenty-four people", options, async (t) => {
  const network = smallNetwork(), study = await studyOn(t, network, prover, { names: Array.from({ length: 24 }, (_, i) => `Person ${i + 1}`), uses: ["a", "b", "c", "d"] });
  for (const person of study.people.slice(0, 23)) await study.join(person);
  for (const person of study.people.slice(0, 23)) await study.answer(person, [true, false, false, true]);
  const view = await study.view();
  assert.deepEqual([view.taken, view.answers.length, new Set(view.answers.map(({ code }) => code)).size], [23, 23, 23]);
  assert.ok(view.answers.every(({ yes }) => String(yes) === "true,false,false,true"));
  network.advance(3_601_000);
  assert.equal((await study.view()).over, true);
  await assert.rejects(study.join(study.people[23]), /study is over/);
  await assert.rejects(study.answer(study.people[0], []), /study is over/);
});

test("the page turns away studies that aren't what they say", options, async (t) => {
  const network = smallNetwork(), study = await studyOn(t, network, prover), good = await readContract("preview", study.address);
  await inspect(good, prover);
  await assert.rejects(study.view(newLinkKey()), /doesn’t belong to this study/);
  const doctored = (edit) => { const state = ContractState.deserialize(good.bytes); edit(state); return { bytes: state.serialize() }; };
  await assert.rejects(inspect(doctored((state) => { state.maintenanceAuthority = new ContractMaintenanceAuthority([], 0, 0n); }), prover), /isn’t a study from this page/);
  await assert.rejects(inspect(doctored((state) => { state.setOperation("answer", state.operation("join")); }), prover), /isn’t a study from this page/);

  // An asker who puts a seat or an answer of their own in before the first invitation is used.
  const address = study.address, link = newLinkKey(), secrets = [newSecret(), newSecret()], made = async (args) => ledger((await contract.initialState(createConstructorContext({}, "00".repeat(32)), ...args)).currentContractState.data);
  const args = [await lockAbout({ title: "x", uses: ["y"] }, link), 2n, 9_999_999_999n, codesFor(secrets)], record = await made(args);
  assert.equal((await readStudy(record, { address, link })).taken, 0);
  const with_ = (more) => readStudy({ ...Object.fromEntries(["about", "size", "ends", "invitations", "seats", "answers", "said"].map((key) => [key, record[key]])), ...more }, { address, link });
  await assert.rejects(with_({ seats: { firstFree: () => 1n } }), /doesn’t add up/);
  await assert.rejects(with_({ answers: [[5n, [true, true, true, true]]] }), /doesn’t add up/);
  await assert.rejects(with_({ said: 1n }), /doesn’t add up/);
  for (const bad of [{ title: "x", uses: [] }, { title: "x", uses: ["1", "2", "3", "4", "5"] }, { title: "x", uses: [7] }]) await assert.rejects(made([await lockAbout(bad, link), ...args.slice(1)]).then((broken) => readStudy(broken, { address, link })), /doesn’t add up/);
  await assert.rejects(made([args[0], 2n, args[2], codesFor([secrets[0], secrets[0]])]), /has to be different/);
  await assert.rejects(made([args[0], 1n, args[2], args[3]]), /two to twenty-four/);
});

test("nobody can start a study with a seat nobody sees", options, async (t) => {
  const network = smallNetwork(), study = await studyOn(t, network, prover), other = await studyOn(t, network, prover), secret = newSecret();
  await other.join({ secret }, other.people[0].invitation);
  const honest = await readContract("preview", study.address), theirs = await readContract("preview", other.address), path = placeOf(theirs.ledger.seats, secret);
  const sneak = new Contract({ invitation: () => [{}, 0n], seatSecret: () => [{}, secret], place: () => [{}, path] });
  for (const trick of [remembers, swapped, uncounted]) {
    const forged = withTree(honest, theirs, trick), record = ledger(forged.state.data);
    assert.deepEqual([record.seats.firstFree(), record.invitations.size()], [0n, 3n]);
    // It has this page's rules, and the contract takes the answer. Only the page can tell.
    await inspect(forged, prover);
    await sneak.impureCircuits.answer(createCircuitContext({ circuitId: "answer", contractAddress: study.address, coinPublicKeyOrZswapState: "00".repeat(32), contractState: forged.state, privateState: {}, time: Math.floor(Date.now() / 1000) }), [true, true, true, true]);
    await assert.rejects(readStudy(record, { address: study.address, link: study.link }), /doesn’t add up/);
  }
  // Every honest study passes, from the first person to the last.
  for (const person of study.people) { await study.join(person); await study.view(); }
});

test("names, uses, codes and links", async () => {
  assert.deepEqual(readNames("  Ben \n\nCleo  Smith\n"), ["Ben", "Cleo Smith"]);
  assert.throws(() => readNames("Ben"), /at least two/);
  assert.throws(() => readNames(Array(25).fill("x").join("\n")), /25 names/);
  assert.deepEqual(readUses(" Train an AI \n\n"), ["Train an AI"]);
  assert.throws(() => readUses("\n"), /Say what/);
  assert.throws(() => readUses("a\nb\nc\nd\ne"), /5 things/);
  assert.throws(() => readUses("a\na"), /twice/);
  await assert.rejects(lockAbout({ title: " ", uses: ["a"] }, newLinkKey()), /name first/);
  await assert.rejects(lockAbout({ title: "a".repeat(80), uses: Array(4).fill("ü".repeat(90)) }, newLinkKey()), /too much text/);

  const address = "ab".repeat(32), code = await shortCode(address, 7n);
  assert.match(code, /^[A-HJKMNP-Z2-9]{6}$/);
  assert.notEqual(code, await shortCode("cd".repeat(32), 7n));
  assert.equal(readCode(` ${spaced(code).toLowerCase()}`), code);

  // The start of a Code 39 label: a star, then K. Every character is 15 wide with a thin gap after it.
  const { dark, width } = bars("K7F2QX");
  assert.equal(width, 8 * 16 - 1);
  assert.deepEqual(dark.slice(0, 10), [[0, 1], [4, 1], [6, 3], [10, 3], [14, 1], [16, 3], [20, 1], [22, 1], [24, 1], [28, 3]]);

  const link = newLinkKey(), invitation = newSecret(), hash = (url) => new URL(url).hash;
  assert.deepEqual(readLink(hash(invitationLink("http://x/", address, link, invitation))), { address, link, team: false, invitation });
  assert.deepEqual(readLink(hash(teamLink("http://x/", address, link))), { address, link, team: true, invitation: undefined });
  assert.equal(readLink("#real"), undefined);
  for (const bad of [hash(invitationLink("http://x/", address, link, invitation)).slice(0, -3), `#study=${address}`, hash(teamLink("http://x/", address, link)).replace("&team", ""), "#study=12&key=x&team"]) assert.deepEqual(readLink(bad), { broken: true });

  const kept = new Map(), book = openBook({ getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value) });
  book.note(address, { title: "Sleep", link, secret: invitation });
  assert.deepEqual(book.studies(), { [address]: { title: "Sleep", link, secret: invitation } });
});
