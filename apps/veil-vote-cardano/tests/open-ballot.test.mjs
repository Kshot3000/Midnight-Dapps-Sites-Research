import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { ecMulGenerator } from "@midnight-ntwrk/compact-runtime";
import { bytesToHex, hexToBytes } from "@noble/hashes/utils.js";
import { MAINNET, TESTNET } from "../src/cardano.mjs";
import { ballotLink, readLink } from "../src/links.mjs";
import { LISTS, findIn, openList, packList, sizeOf, weightOf } from "../src/lists.mjs";
import { buildRoll, checkTerms, hasVoted, keeperSlot, placeOf, termsId } from "../src/open-ballot.mjs";
import { ballotMarker, rollLine, rollNode } from "../src/open-contract.mjs";
import { publicKeyOf, randomScalar } from "../src/tally.mjs";
import { SIGNING, VOTING, cardanoWallet, newTicket, random, signInFor, startBallot } from "./ballot-on.mjs";

const byAda = { question: "Should we fund it?", list: "preprod-333", byAda: true, least: 6 };
const eachOnce = { ...byAda, byAda: false };
const wallets = (...ada) => ada.map((each, i) => cardanoWallet(each, { lace: i % 2 === 1 }));

async function ready(terms, people) {
  const ballot = await startBallot({ terms, people });
  await ballot.keeper(1);
  await ballot.keeper(2);
  for (const who of people) await ballot.signIn(who);
  ballot.wait(SIGNING);
  return ballot;
}

test("a ballot that counts ADA, from signing in to the totals", async () => {
  const people = wallets(150n, 7_800n, 49_999n, 120n);
  const ballot = await ready(byAda, people);
  let view = await ballot.look();
  assert.equal(view.stage, "voting");
  assert.deepEqual(people.map(({ ticket }) => placeOf(view.voters, ticket).weight), [100n, 5_000n, 20_000n, 100n]);

  for (const [i, choice] of ["yes", "no", "yes", "abstain"].entries()) await ballot.vote(people[i], choice);
  view = await ballot.look();
  assert.equal(view.ballots.length, 4);
  assert.ok(hasVoted(view, people[0].ticket) && !hasVoted(view, newTicket()));

  ballot.wait(VOTING);
  assert.equal((await ballot.look()).stage, "opening");
  await ballot.open(2);
  assert.equal((await ballot.look()).stage, "opening");
  await ballot.open(0);
  view = await ballot.look();
  assert.equal(view.stage, "done");
  assert.deepEqual(view.totals, { yes: 20_100n, no: 5_000n, abstain: 100n });
});

test("any two keepers open the same totals, and one alone opens nothing", async () => {
  const people = wallets(100n, 100n, 100n);
  const ballot = await ready(eachOnce, people);
  for (const [i, choice] of ["yes", "no", "no"].entries()) await ballot.vote(people[i], choice);
  ballot.wait(VOTING);
  for (const pair of [[0, 1], [0, 2], [1, 2]]) {
    const again = Object.assign(Object.create(ballot), {});
    for (const slot of pair) await again.open(slot);
    // Each keeper's part replaces the same one, so blank out the third by opening it wrongly.
    const third = [0, 1, 2].find((slot) => !pair.includes(slot));
    await again.open(third, { hints: [1n, 2n, 3n].map(ecMulGenerator) });
    const view = await ballot.look();
    assert.deepEqual([...view.opened].sort(), pair);
    assert.deepEqual(view.totals, { yes: 1n, no: 2n, abstain: 0n });
  }
  await ballot.open(0, { hints: [1n, 2n, 3n].map(ecMulGenerator) });
  await ballot.open(1, { hints: [1n, 2n, 3n].map(ecMulGenerator) });
  assert.equal((await ballot.look()).totals, undefined);
});

test("only real sign-ins get into the roll, once for each wallet", async () => {
  const [anna, ben, cleo, poor] = wallets(500n, 500n, 500n, 20n), stranger = cardanoWallet(undefined), mainnet = cardanoWallet(900n, { tag: MAINNET });
  const ballot = await startBallot({ terms: eachOnce, people: [anna, ben, cleo, poor, mainnet] });
  const good = signInFor(anna, ballot.address);
  await ballot.signIn(anna, good);
  await ballot.signIn(ben, signInFor(ben, bytesToHex(random())));                          // for another ballot
  await ballot.signIn(ben, { ...signInFor(ben, ballot.address), ticket: good.ticket });     // another ticket than it signed
  await ballot.signIn(ben, { ...signInFor(ben, ballot.address), lace: !ben.lace });         // the wrong envelope
  await ballot.signIn(cleo, { key: random(), r: random(), s: random(), lace: false, ticket: random() }); // noise
  for (const who of [poor, stranger, mainnet]) await ballot.signIn(who);                    // too little, not listed, another network
  let view = await ballot.look();
  assert.deepEqual([view.voters.length, view.refused], [1, 7]);
  // The same wallet with a second ticket still counts once, and everybody picks the same one.
  const second = { ...anna, ticket: newTicket() };
  await ballot.signIn(second);
  view = await ballot.look();
  assert.deepEqual([view.voters.length, view.refused], [1, 8]);
  const smaller = [anna, second].map(({ ticket }) => bytesToHex(signInFor({ ...anna, ticket }, ballot.address).ticket)).sort()[0];
  assert.equal(view.voters[0].ticket, smaller);
});

test("the contract holds people to the rules", async () => {
  const people = wallets(200n, 2_000n, 20_000n);
  const ballot = await startBallot({ terms: byAda, people });
  await assert.rejects(ballot.vote(people[0], "yes"), /still signing in/);
  await assert.rejects(ballot.keeper(1, { invitation: random() }), /not this keeper's invitation/);
  await assert.rejects(ballot.keeper(1, { invitation: ballot.invitations[1] }), /not this keeper's invitation/);
  await assert.rejects(ballot.call("beKeeper", { invitation: random(), keeperSecret: 1n }, 0n), /Only two keepers/);
  await ballot.keeper(1);
  await assert.rejects(ballot.keeper(1), /has been used/);
  for (const who of people) await ballot.signIn(who);
  ballot.wait(SIGNING);
  assert.equal((await ballot.look()).stage, "keepers");
  await assert.rejects(ballot.signIn(people[0]), /has ended/);
  await assert.rejects(ballot.vote(people[0], "yes"), /keepers are not ready/);
  await ballot.keeper(2);

  await ballot.vote(people[0], "yes");
  await assert.rejects(ballot.vote(people[0], "no"), /already voted/);
  await assert.rejects(ballot.open(0), /still open/);
  // More ADA than the roll says gives another roll, which nobody counts.
  await ballot.vote(people[1], "yes", { ticketWeight: 1_000_000n });
  await ballot.vote({ ticket: newTicket() }, "yes");
  assert.equal(ballot.record().ballots.size(), 3n);
  assert.equal((await ballot.look()).ballots.length, 1);

  ballot.wait(VOTING);
  await assert.rejects(ballot.vote(people[2], "yes"), /Voting has ended/);
  await assert.rejects(ballot.open(0, { key: randomScalar() }), /not this keeper's key/);
  assert.equal((await ballot.look()).stage, "over", "one vote is too few to open");
});

test("nothing public says how somebody voted", async () => {
  const people = wallets(500n, 500n, 500n), ballot = await ready(eachOnce, people), { voters, roll } = await ballot.look(), place = placeOf(voters, people[0].ticket);
  const transcript = await ballot.vote(people[0], "no");
  const said = JSON.stringify(transcript, (_, value) => typeof value === "bigint" ? String(value) : value instanceof Uint8Array ? bytesToHex(value) : value);
  for (const secret of [bytesToHex(people[0].hash), place.ticket, String(people[0].ticket), people[0].ticket.toString(16)]) assert.ok(!said.includes(secret));
  const [[marker, { roll: named, answers }]] = ballot.record().ballots;
  assert.deepEqual([marker, named], [ballotMarker(people[0].ticket), roll.root]);
  // No answer is left unlocked, and no two locks look alike.
  const plain = [0n, 1n].map((amount) => ecMulGenerator(amount).x);
  const points = answers.flatMap(({ hint, spare, body }) => [hint.x, spare.x, body.x]);
  assert.ok(points.every((x) => !plain.includes(x)));
  assert.equal(new Set(points).size, 9);
});

test("people see why there is no result", async () => {
  const people = wallets(500n, 500n, 500n);
  const empty = await startBallot({ terms: eachOnce });
  empty.wait(SIGNING);
  assert.equal((await empty.look()).stage, "over");
  const keyless = await startBallot({ terms: eachOnce, people });
  for (const who of people) await keyless.signIn(who);
  keyless.wait(VOTING);
  assert.deepEqual((({ stage, keepers }) => [stage, keepers.size])(await keyless.look()), ["over", 1]);
  const quiet = await ready(eachOnce, people);
  await quiet.vote(people[0], "yes");
  await quiet.vote(people[1], "yes");
  quiet.wait(VOTING);
  assert.equal((await quiet.look()).stage, "over");
  const view = await quiet.look();
  assert.equal(keeperSlot(view, quiet.keepers[2]), 2n);
  assert.equal(keeperSlot(view, randomScalar()), undefined);
});

test("a roll's paths lead to its root, whatever its size", () => {
  const roots = [0, 1, 2, 3, 5, 8].map((size) => {
    const voters = Array.from({ length: size }, (_, i) => ({ ticket: bytesToHex(new Uint8Array(32).fill(i + 1)), weight: BigInt(i + 1) })), { root, path } = buildRoll(voters);
    for (const [i, { ticket, weight }] of voters.entries()) {
      const { siblings, right } = path(i);
      assert.equal(siblings.length, 12);
      assert.equal(siblings.reduce((node, sibling, depth) => right[depth] ? rollNode(sibling, node) : rollNode(node, sibling), rollLine(hexToBytes(ticket), weight)), root);
    }
    return root;
  });
  assert.equal(new Set(roots).size, roots.length);
});

test("sizes round down to 1, 2, 5, 10 and so on", () => {
  for (const [ada, weight] of [[1n, 1n], [4n, 2n], [5n, 5n], [99n, 50n], [100n, 100n], [7_800n, 5_000n], [1_000_000n, 1_000_000n], [45_000_000_000n, 20_000_000_000n]]) assert.equal(weightOf(sizeOf(ada)), weight);
  assert.throws(() => sizeOf(0n));
});

test("a list finds its wallets and notices a changed file", async () => {
  const people = Array.from({ length: 600 }, () => ({ hash: crypto.getRandomValues(new Uint8Array(28)), size: Math.floor(Math.random() * 30) })), parts = packList(people);
  for (const { hash, size } of people) assert.equal(findIn(parts[hash[0]], hash), size);
  assert.equal(findIn(parts[1], new Uint8Array(28).fill(1)), undefined);
  const hex = async (bytes) => bytesToHex(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)));
  const about = new TextEncoder().encode(JSON.stringify({ parts: await Promise.all(parts.map(hex)) })), loaded = [];
  const files = { "about.json": about, ...Object.fromEntries(parts.map((bytes, i) => [`${i.toString(16).padStart(2, "0")}.bin`, bytes])) };
  const load = async (name) => { loaded.push(name); return files[name]; }, list = openList(await hex(about), load);
  assert.equal(await list.find(people[0].hash), people[0].size);
  await list.find(people[0].hash);
  assert.equal(loaded.length, 2, "only the pieces it needs, once");
  const name = loaded[1];
  files[name] = files[name].slice().fill(0);
  await assert.rejects(openList(await hex(about), load).find(people[0].hash), /isn’t the one/);
});

test("the lists on the page are the ones it names", async () => {
  for (const [key, { fingerprint, tag, least }] of Object.entries(LISTS)) {
    if (!fingerprint) continue;
    const load = (name) => readFile(new URL(`../public/lists/${key}/${name}`, import.meta.url)).then((bytes) => new Uint8Array(bytes)), about = await openList(fingerprint, load).about();
    assert.equal(`${about.network}-${about.epoch}`, key);
    assert.equal(tag, about.network === "mainnet" ? MAINNET : TESTNET);
    assert.equal(weightOf(least), BigInt(about.least));
    let rows = 0;
    for (const [i, hash] of about.parts.entries()) {
      const bytes = await load(`${i.toString(16).padStart(2, "0")}.bin`);
      assert.equal(bytesToHex(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))), hash);
      for (let at = 15; at < bytes.length; at += 16) { rows++; if (bytes[at] < least) assert.fail("A wallet is too small for this list."); }
    }
    assert.equal(rows, about.wallets);
  }
});

test("links carry the question and, for a keeper, a secret", () => {
  const address = bytesToHex(random()), terms = { question: "Füttern wir die Katze? 🐈", list: "mainnet-677", byAda: true, least: 9 }, invitation = random();
  assert.deepEqual(readLink(new URL(ballotLink("https://a.example/", address, terms)).hash), { address, terms, keeper: undefined });
  assert.deepEqual(readLink(new URL(ballotLink("https://a.example/", address, terms, { slot: 2, invitation })).hash), { address, terms, keeper: { slot: 2, invitation } });
  assert.equal(readLink("#how"), undefined);
  for (const broken of [`#ballot=${address}`, `#ballot=${address}&asks=bm90`, ballotLink("", address, terms, { slot: 3, invitation }), ballotLink("", address, { ...terms, list: "constructor" }), ballotLink("", address, { ...terms, least: 2 }), ballotLink("", address.slice(1), terms)]) assert.deepEqual(readLink(broken), { broken: true });
  assert.notDeepEqual(termsId(terms), termsId({ ...terms, byAda: false }));
  assert.throws(() => checkTerms({ ...terms, question: " " }));
  assert.throws(() => checkTerms({ question: "Hm?", list: "anyone", byAda: true, least: 0 }), /rules/);
});

test("the recorded run on Preview used this very contract", async () => {
  const run = JSON.parse(await readFile(new URL("../live/ballot-run-preview.json", import.meta.url), "utf8"));
  const source = createHash("sha256").update(await readFile(new URL("../contract/open-ballot.compact", import.meta.url))).digest("hex");
  assert.equal(run.source, source, "The contract changed after its run. Run live/ballot-run.mjs again.");
  assert.equal(run.network, "preview");
  assert.deepEqual(run.totals, { yes: "2", no: "1", abstain: "1" });
  assert.ok(run.steps.every(({ tx, block }) => /^[0-9a-f]{64}$/.test(tx) && block > 0));
});
