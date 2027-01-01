// Savings Circle's second contract, the one where people really pay each other.
import assert from "node:assert/strict";
import { TEST_DOLLARS, pureCircuits, realCircle, testDollars } from "../../../apps/rosca/src/contracts.mjs";
import { fromHex, readContract } from "../../../apps/rosca/src/chain.mjs";
import * as page from "../../../apps/rosca/src/send.mjs";
import { choose, isFresh, makeSeat, nameNumber, places, quotient, readCircle, receiptsOf, sealNumber, secretNumber, titleBytes } from "../../../apps/rosca/src/seats.mjs";
import { loadForPage } from "../page-sender.mjs";
import { random, seconds } from "../scenario.mjs";

const color = fromHex(TEST_DOLLARS.color), MONTH = 30 * 86_400;
// The page's sender takes a list of calls.
const sender = { ...page, call: ({ circuit, privateState, args, payee, ...rest }) => page.call({ ...rest, payees: [payee], calls: [{ circuit, args, privateState: { payTo: { bytes: fromHex(payee.coinPublicKey) }, ...privateState } }] }) };

export default {
  source: "apps/rosca/contract/real-circle.compact",
  // It moves real coins of the test network, so the page's own sender runs it.
  load: (provider) => loadForPage(provider, "rosca", { contract: realCircle, pure: pureCircuits, sender, read: (address) => readContract("preview", address) }),

  async run({ deploy, pure, check, wallet, uses }) {
    // One test wallet sits in every seat, so every payment comes back to it.
    const had = await wallet.holds(TEST_DOLLARS.color);
    await uses("Took 10,000 test dollars", "take", testDollars, TEST_DOLLARS.address, "take", { freshNonce: random() }, async ({ holds }) => await holds(TEST_DOLLARS.color) > had);
    await wallet.settled();
    const start = await wallet.holds(TEST_DOLLARS.color), key = { link: secretNumber(), amount: 50n }, clock = () => BigInt(seconds() - 30);
    const people = ["Ada Moon", "Bo Night", "Cy Star"].map((name, number) => ({ name, number, secret: random(), draw: secretNumber() })), [ada, bo, cy] = people;
    const seat = (person, number = person.number) => makeSeat({ ...person, number, link: key.link, wallet: wallet.keys });

    const first = await seat(ada);
    const circle = await deploy("Ada opened a circle for three and took the first seat", [color, titleBytes("Sunday Savers"), pure.termsKey(key.amount, key.link), 3n, 3600n, pure.seatKey(first.seat), first.note, sealNumber(ada.draw, 0)]);
    await page.inspect(await readContract("preview", circle.address), { contract: realCircle, prover: circle.prover });
    assert.ok(isFresh(await circle.read()));
    check("It is this page's contract, nobody can change it, and its first record hides nothing");
    const view = async () => readCircle(await circle.read(), key);
    const joins = async (person, { number, ...more } = {}) => { const made = await seat(person, number); return [{ ...key, memberSecret: person.secret, mySeat: made.seat, myNumber: person.draw, ...more }, "join", made.note]; };
    const shows = async (person, number = person.draw) => [{ myNumber: number, quotient: quotient(await circle.read(), number) }, "show", BigInt(person.number), clock()];
    await circle.refuses("Somebody with the wrong link can't join", "This invitation is for another circle", ...await joins(bo, { link: secretNumber() }));
    await circle.does("Bo took a seat", ...await joins(bo));
    await circle.refuses("The draw can't start before everyone is here", "Not everybody has joined yet", ...await shows(ada));
    await circle.does("Cy took the last seat", ...await joins(cy));
    await circle.refuses("A fourth person doesn't fit", "This circle is full", ...await joins({ name: "Di Park", number: 3, secret: random(), draw: 1n }));
    await circle.does("Ada opened her sealed number", ...await shows(ada));
    await circle.does("Bo opened his", ...await shows(bo));
    await circle.refuses("Cy has seen the others, and can't switch to another number", "isn't the number this seat sealed", ...await shows(cy, secretNumber()));
    await circle.does("Cy opened his, and the three numbers together made the draw", ...await shows(cy));

    const order = (await view()).rounds.map(({ receiver }) => people[receiver]), [one, two, three] = order;
    check(`${one.name} has the first turn, then ${two.name}, then ${three.name}`);
    const pays = async (person, round, { to = order[round - 1], ago = 30, ...more } = {}) => {
      const { seats } = await view(), me = seats[person.number];
      return [{ ...key, memberSecret: person.secret, mySeat: me.seat, seatPath: (await circle.read()).seatTree.findPathForLeaf(me.leaf), theirSeat: seats[to.number].seat, coinNonce: random(), ...more }, "pay", BigInt(round), BigInt(seconds() - ago)];
    };
    await circle.refuses("Nobody can pay somebody whose turn it isn't", "It isn't their turn", ...await pays(two, 1, { to: three }));
    await circle.refuses("Nobody can pay less than agreed", "That isn't what this circle agreed on", ...await pays(two, 1, { amount: 1n }));
    await circle.refuses("A late payment can't be backdated", "more than fifteen minutes ago", ...await pays(two, 1, { ago: 86_400 }));
    await circle.refuses("Whoever has the turn doesn't pay", "It's your turn", ...await pays(one, 1));
    await circle.refuses("Somebody without a seat can't pay in somebody's name", "You don't have a seat in this circle", ...await pays(two, 1, { memberSecret: random() }));
    await circle.does(`Round 1: ${two.name} paid ${one.name} 50, wallet to wallet`, ...await pays(two, 1));
    await circle.refuses("Nobody pays twice for a round", "You have already paid for this round", ...await pays(two, 1));
    await circle.does(`Round 1: ${three.name} paid ${one.name}`, ...await pays(three, 1));
    await circle.does(`Round 2: ${one.name} paid ${two.name}`, ...await pays(one, 2));
    await circle.does(`Round 2: ${three.name} paid ${two.name}`, ...await pays(three, 2));
    await circle.does(`Round 3: ${one.name} paid ${three.name}`, ...await pays(one, 3));
    await circle.does(`Round 3: ${two.name} paid ${three.name}`, ...await pays(two, 3));
    const done = await view(), receipts = async (person) => receiptsOf(done, await circle.read(), done.seats[person.number]);
    assert.ok(done.rounds.every(({ payments }) => payments.every(({ at, late }) => at && !late)));
    check("Everyone has had the pot once, and every payment was on time");

    const ask = (minimum, more = {}) => ({ name: one.name, minimum, since: BigInt(seconds() - MONTH), nonce: random(), ...more }), mine = await receipts(one), loan = ask(100n);
    const proves = async ({ name, minimum, since, nonce }, picked, { secret } = one) => [{ memberSecret: secret, chosen: places(await circle.read(), picked) }, "prove", nameNumber(name), minimum, since, nonce];
    await circle.refuses("One payment isn't enough for 100", "don't add up to that much", ...await proves(loan, mine.slice(0, 1)));
    await circle.refuses("The same payment can't count twice", "A receipt counts only once", ...await proves(loan, [mine[0], mine[0]]));
    await circle.refuses("Somebody else's payment doesn't count", "That receipt isn't yours", ...await proves(loan, [mine[0], (await receipts(two))[0]]));
    await circle.refuses(`A friend can't answer as ${one.name}`, "That receipt isn't yours", ...await proves(loan, await receipts(two), two));
    assert.equal(choose(mine, ask(101n)), undefined);
    await circle.does(`${one.name} proved to a lender that at least 100 was paid in on time in the last 30 days`, ...await proves(loan, choose(mine, loan)));
    await circle.refuses("The answer can't be used again", "already been answered", ...await proves(loan, mine));

    const { answers } = await circle.read(), keyOf = ({ name, minimum, since, nonce }) => pure.questionKey(nameNumber(name), minimum, since, nonce);
    assert.ok(answers.member(keyOf(loan)) && !answers.member(keyOf({ ...loan, minimum: 99n })) && !answers.member(keyOf({ ...loan, name: two.name })));
    check("The lender finds a yes to exactly that question, and to no other amount or name");
    await wallet.settled();
    assert.equal(await wallet.holds(TEST_DOLLARS.color), start);
    check("Every test dollar that was paid arrived");
  },
};
