// Payroll Proof's second contract, the one that really pays.
import assert from "node:assert/strict";
import { TEST_DOLLARS, payday, pureCircuits, testDollars } from "../../../apps/payroll/src/contracts.mjs";
import { fromHex, readContract } from "../../../apps/payroll/src/chain.mjs";
import * as page from "../../../apps/payroll/src/send.mjs";
import { choose, findSlips, lockSlip, nameBytes, nameNumber, places, publicBox } from "../../../apps/payroll/src/slips.mjs";
import { loadForPage } from "../page-sender.mjs";
import { random, seconds } from "../scenario.mjs";

const MONTH = 30 * 86_400, color = fromHex(TEST_DOLLARS.color);
// The page's sender takes a list of calls.
const sender = { ...page, call: ({ circuit, privateState, args, payee, ...rest }) => page.call(
  rest.calls ? rest : { ...rest, payees: [payee], calls: [{ circuit, args, privateState: { payTo: { bytes: fromHex(payee.coinPublicKey) }, ...privateState } }] }) };

export default {
  source: "apps/payroll/contract/payday.compact",
  // It moves real coins of the test network, so the page's own sender runs it.
  load: (provider) => loadForPage(provider, "payroll", { contract: payday, pure: pureCircuits, sender, read: (address) => readContract("preview", address) }),

  async run({ deploy, pure, check, wallet, uses }) {
    // One test wallet plays everybody, so every payment comes back to it.
    const had = await wallet.holds(TEST_DOLLARS.color);
    await uses("Took 10,000 test dollars", "take", testDollars, TEST_DOLLARS.address, "take", { freshNonce: random() }, async ({ holds }) => await holds(TEST_DOLLARS.color) > had);
    await wallet.settled();
    const start = await wallet.holds(TEST_DOLLARS.color), to = { bytes: fromHex(wallet.keys.coinPublicKey) };

    const person = (name) => ({ name, secret: random(), box: random() });
    const [sam, ada, bo, cy] = ["Sam Rivera", "Ada Moon", "Bo Night", "Cy Star"].map(person), boss = random();
    const pays = async ({ name, secret, box }, amount, memo, { as = boss, ago = 30 } = {}) => {
      const salt = BigInt(`0x${Buffer.from(random().slice(1)).toString("hex")}`);
      const payment = { to, holder: pure.holderKey(secret), name: nameNumber(name), amount, nonce: random(), salt };
      return [{ employerSecret: as, payment }, "pay", BigInt(seconds() - ago), await lockSlip(await publicBox(box), { amount, salt, memo })];
    };
    const office = await deploy("Moonrise Bakery opened a payroll", [color, pure.employerKey(boss), nameBytes("Moonrise Bakery")]);
    await page.inspect(await readContract("preview", office.address), { contract: payday, prover: office.prover });
    check("It is this page's contract, and nobody can change it");
    await office.refuses("Somebody else can't pay from it", "Only the employer can pay", ...await pays(sam, 4_200n, "", { as: random() }));
    await office.refuses("A payday can't be backdated", "more than fifteen minutes ago", ...await pays(sam, 4_200n, "", { ago: 86_400 }));
    await office.doesTogether("Payday: four people were paid in one transaction", await pays(sam, 420n, "January pay"), await pays(ada, 310n, "January pay"), await pays(bo, 90n, "January pay"), await pays(cy, 55n, "January pay"));
    await office.does("Sam got a bonus", ...await pays(sam, 130n, "Bonus"));

    const slipsOf = async (who) => findSlips(await office.read(), who), mine = await slipsOf(sam), hers = await slipsOf(ada);
    assert.deepEqual([mine, hers].map((slips) => slips.map(({ amount, memo }) => [amount, memo])), [[[420n, "January pay"], [130n, "Bonus"]], [[310n, "January pay"]]]);
    check("Sam's browser found his two payslips, and Ada's only found hers");

    const ask = (minimum, more = {}) => ({ name: sam.name, minimum, since: BigInt(seconds() - MONTH), nonce: random(), ...more });
    const prove = async ({ name, minimum, since, nonce }, chosen, { secret } = sam) => [{ holderSecret: secret, chosen }, "prove", nameNumber(name), minimum, since, nonce];
    const shown = async (slips) => places(await office.read(), slips), rent = ask(500n);
    await office.refuses("One payslip isn't enough for 500", "don't add up to that much", ...await prove(rent, await shown(mine.slice(0, 1))));
    await office.refuses("The same payslip can't count twice", "A payslip counts only once", ...await prove(rent, await shown([mine[0], mine[0]])));
    await office.refuses("Somebody else's payslip doesn't count", "That payslip isn't yours", ...await prove(rent, await shown([mine[0], hers[0]])));
    await office.refuses("Nobody can write a higher amount on a payslip", "That payslip isn't yours", ...await prove(rent, await shown([{ ...mine[0], amount: 900n }])));
    await office.refuses("A friend can't answer in Sam's name", "That payslip isn't yours", ...await prove(ask(300n), await shown(hers), ada));
    await office.refuses("A payslip from before the date doesn't count", "too old for this question", ...await prove(ask(500n, { since: BigInt(seconds() + 60) }), await shown(mine)));
    assert.equal(choose(mine, ask(600n)), undefined);
    await office.does("Sam proved he was paid at least 500 in the last 30 days, with two payslips", ...await prove(rent, await shown(choose(mine, rent))));
    await office.refuses("The answer can't be used again", "already been answered", ...await prove(rent, await shown(mine)));

    const { answers, count } = await office.read(), key = ({ name, minimum, since, nonce }) => pure.questionKey(nameNumber(name), minimum, since, nonce);
    assert.equal(count, 5n);
    assert.ok(answers.member(key(rent)) && !answers.member(key({ ...rent, minimum: 550n })) && !answers.member(key({ ...rent, name: ada.name })));
    check("The landlord finds a yes to exactly that question, and to no other amount or name");
    await wallet.settled();
    assert.equal(await wallet.holds(TEST_DOLLARS.color), start);
    check("Every test dollar that was paid out arrived");
  },
};
