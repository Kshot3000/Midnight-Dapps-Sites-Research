// The rules of the contract that really pays, on a simulated ledger, and what the page packs for it.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ContractState, createCircuitContext, createConstructorContext } from "@midnight-ntwrk/compact-runtime";
import { TEST_DOLLARS, employerKey, holderKey, ledger, payday, questionKey } from "../src/contracts.mjs";
import { openBook } from "../src/book.mjs";
import { answerLink, askLink, payCode, payrollLink, readLink, readPayCode } from "../src/links.mjs";
import { choose, findSlips, lockSlip, nameBytes, nameNumber, openSlip, places, publicBox } from "../src/slips.mjs";

const random = () => crypto.getRandomValues(new Uint8Array(32)), NOBODY = "00".repeat(32), ADDRESS = "11".repeat(32);
const color = Buffer.from(TEST_DOLLARS.color, "hex"), DAY = 86_400, TODAY = 1_800_000_000;
const person = (name) => ({ name, secret: random(), box: random() });

async function office() {
  const boss = random(), title = nameBytes("Moonrise Bakery");
  let { currentContractState: state } = await payday.initialState(createConstructorContext({}, NOBODY), color, employerKey(boss), title);
  const run = async (circuit, privateState, args, time) => {
    const context = createCircuitContext({ circuitId: circuit, contractAddress: ADDRESS, coinPublicKeyOrZswapState: NOBODY, contractState: state, privateState, time });
    const { context: { callContext, callProofDataTrace: [trace] } } = await payday.impureCircuits[circuit](context, ...args);
    const next = ContractState.deserialize(state.serialize());
    next.data = callContext.currentQueryContext.state;
    state = next;
    return { coins: callContext.currentZswapLocalState.outputs, trace };
  };
  return {
    record: () => ledger(state.data),
    async pay(who, amount, { as = boss, time = TODAY, now = time, memo } = {}) {
      const salt = BigInt(Math.floor(Math.random() * 1e15)), payment = { to: { bytes: random() }, holder: holderKey(who.secret), name: nameNumber(who.name), amount, nonce: random(), salt };
      return { ...await run("pay", { employerSecret: as, payment }, [BigInt(time), await lockSlip(await publicBox(who.box), { amount, salt, memo })], now), payment };
    },
    prove: (who, { name, minimum, since, nonce }, chosen) => run("prove", { holderSecret: who.secret, chosen }, [nameNumber(name), minimum, since, nonce], TODAY),
  };
}
const ask = (name, minimum, more) => ({ name, minimum, since: BigInt(TODAY - 30 * DAY), nonce: random(), ...more });
const answered = ({ answers }, { name, minimum, since, nonce }) => answers.member(questionKey(nameNumber(name), minimum, since, nonce));

test("a payslip says exactly what the coin is worth, and neither is public", async () => {
  const { pay, record } = await office(), sam = person("Sam Rivera");
  const { coins: [coin], trace, payment } = await pay(sam, 4_200n);
  assert.deepEqual([coin.coinInfo.value, Buffer.from(coin.coinInfo.color).toString("hex"), coin.recipient.is_left], [4_200n, TEST_DOLLARS.color, true]);
  assert.deepEqual(coin.recipient.left.bytes, payment.to.bytes);
  const [slip] = await findSlips(record(), sam);
  assert.equal(slip.amount, 4_200n);
  const transcript = JSON.stringify(trace.publicTranscript, (_, value) => typeof value === "bigint" ? `${value}n` : value instanceof Uint8Array ? Buffer.from(value).toString("hex") : value);
  for (const secret of [payment.nonce, payment.to.bytes, sam.secret]) assert.ok(!transcript.includes(Buffer.from(secret).toString("hex")));
});

test("only the employer pays, today, and never nothing", async () => {
  const { pay, record } = await office(), sam = person("Sam Rivera");
  await assert.rejects(pay(sam, 10n, { as: random() }), /Only the employer can pay/);
  await assert.rejects(pay(sam, 0n), /can't be empty/);
  await assert.rejects(pay(sam, 10n, { time: TODAY - 901, now: TODAY }), /more than fifteen minutes ago/);
  await assert.rejects(pay(sam, 10n, { time: TODAY + 60, now: TODAY }), /in the future/);
  assert.equal(record().count, 0n);
});

test("payslips add up to a yes, and every shortcut is refused", async () => {
  const { pay, prove, record } = await office(), sam = person("Sam Rivera"), ada = person("Ada Moon");
  await pay(sam, 900n, { time: TODAY - 60 * DAY });
  for (const [who, amount] of [[sam, 400n], [ada, 800n], [sam, 300n], [sam, 200n], [sam, 100n], [sam, 50n], [sam, 25n]]) await pay(who, amount);
  const mine = await findSlips(record(), sam), hers = await findSlips(record(), ada), [old, a, b] = mine, show = (...slips) => places(record(), slips);
  assert.deepEqual(mine.map(({ amount }) => amount), [900n, 400n, 300n, 200n, 100n, 50n, 25n]);

  const rent = ask("Sam Rivera", 700n);
  await assert.rejects(prove(sam, rent, show(a)), /don't add up/);
  await assert.rejects(prove(sam, rent, show(a, a)), /counts only once/);
  await assert.rejects(prove(sam, rent, show(b, a)), /counts only once/, "in any other order");
  await assert.rejects(prove(sam, rent, show(a, hers[0])), /isn't yours/);
  await assert.rejects(prove(ada, rent, show(hers[0])), /isn't yours/, "a friend under Sam's name");
  await assert.rejects(prove(sam, rent, show({ ...a, amount: 700n })), /isn't yours/);
  await assert.rejects(prove(sam, rent, show(old)), /too old/);
  await assert.rejects(prove(sam, { ...rent, minimum: 0n }, show(a)), /more than nothing/);
  await assert.rejects(prove(sam, rent, show(a, b).map((place) => ({ ...place, used: false }))), /No payslips chosen/);
  // A payslip from another payroll, in an unused place or a used one.
  const other = await office();
  await other.pay(sam, 5_000n);
  const [foreign] = await findSlips(other.record(), sam), [elsewhere] = places(other.record(), [foreign]);
  await assert.rejects(prove(sam, rent, [elsewhere, ...show(a).slice(1)]), /isn't from this payroll/);

  const picked = choose(mine, rent);
  assert.deepEqual(picked.map(({ amount }) => amount), [400n, 300n], "the fewest that do it");
  await prove(sam, rent, places(record(), picked));
  assert.ok(answered(record(), rent));
  for (const change of [{ minimum: 701n }, { name: "Ada Moon" }, { since: rent.since + 1n }, { nonce: random() }]) assert.ok(!answered(record(), { ...rent, ...change }));
  await assert.rejects(prove(sam, rent, places(record(), picked)), /already been answered/);

  // All six places, and one more than there are.
  const most = ask("sam  RIVERA", 1_075n);
  await prove(sam, most, places(record(), choose(mine, most)));
  assert.ok(answered(record(), { ...most, name: "Sam Rivera" }), "a name is the same however it's typed");
  await pay(sam, 10n);
  assert.equal(choose(await findSlips(record(), sam), ask("Sam Rivera", 1_085n)), undefined);
});

test("only the right key opens a payslip", async () => {
  const sam = person("Sam Rivera"), locked = await lockSlip(await publicBox(sam.box), { amount: 4_200n, salt: 7n, memo: "Januarlohn für Büro" });
  assert.equal(locked.length, 128);
  assert.deepEqual(await openSlip(sam.box, locked), { amount: 4_200n, salt: 7n, memo: "Januarlohn für Büro" });
  assert.equal(await openSlip(random(), locked), undefined);
  assert.equal(await openSlip(sam.box, locked.with(60, locked[60] ^ 1)), undefined);
  await assert.rejects(async () => lockSlip(await publicBox(sam.box), { amount: 1n, salt: 1n, memo: "x".repeat(41) }), /up to 40 letters/);
});

test("codes and links survive the trip, and damaged ones say so", async () => {
  const card = { name: "Zoë Müller-O’Hara", holder: holderKey(random()), box: await publicBox(random()), coinPublicKey: "ab".repeat(32), encryptionPublicKey: "cd".repeat(32) };
  assert.deepEqual(readPayCode(` ${payCode(card)}\n`), card);
  for (const bad of ["", "pay-", "pay-abc", payCode(card).slice(4), payCode(card).slice(0, 120)]) assert.throws(() => readPayCode(bad), /isn’t a pay code/);
  const question = ask("Zoë Müller", 3_000n), at = (link) => readLink(new URL(link).hash), page = "https://example.com/x/";
  assert.deepEqual(at(payrollLink(page, ADDRESS)), { address: ADDRESS });
  assert.deepEqual(at(askLink(page, question)), { question });
  assert.deepEqual(at(answerLink(page, ADDRESS, question)), { address: ADDRESS, question });
  for (const bad of [askLink(page, question).slice(0, -9), `${page}#payroll=12`, `${page}#ask=`]) assert.ok(at(bad).broken ?? at(bad).question === undefined, bad);
  assert.equal(readLink("#try"), undefined);
  assert.throws(() => nameBytes("   "), /Type a name/);
  assert.throws(() => nameBytes("é".repeat(33)), /too long/);
});

test("the browser keeps payrolls, jobs and questions apart", () => {
  const kept = new Map(), book = openBook({ getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value) }), secret = random();
  book.notePayroll(ADDRESS, { title: "Moonrise Bakery", secret });
  book.notePayroll(ADDRESS, { team: [{ code: "pay-x", pay: 10, due: { amount: 10n } }] });
  book.noteJob(ADDRESS, { name: "Sam Rivera", secret });
  book.noteQuestion({ name: "Sam Rivera", minimum: 5n });
  assert.deepEqual(book.payrolls()[ADDRESS], { team: [{ code: "pay-x", pay: 10, due: { amount: 10n } }], title: "Moonrise Bakery", secret });
  assert.deepEqual([book.jobs()[ADDRESS].name, book.questions().length], ["Sam Rivera", 1]);
  book.forgetPayroll(ADDRESS);
  assert.deepEqual(book.payrolls(), {});
});
