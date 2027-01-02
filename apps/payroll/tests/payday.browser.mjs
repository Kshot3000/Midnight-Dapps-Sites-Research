// The part of the page that really pays, against a small network in this process.
// Needs `npm run keys && npm run build`. Set PAYROLL_SCREENSHOTS to keep pictures.
import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { chromium } from "playwright";
import { preview } from "vite";
import { readContract } from "../src/chain.mjs";
import { TEST_DOLLARS, employerKey, holderKey, payday } from "../src/contracts.mjs";
import { answerLink, askLink, payCode, payrollLink, readPayCode } from "../src/links.mjs";
import { openProver } from "../src/prover.mjs";
import { deploy, prepare } from "../src/send.mjs";
import { choose, findSlips, lockSlip, nameNumber, places, publicBox } from "../src/slips.mjs";
import { nodeWorker } from "./node-worker.mjs";
import { rigged, smallNetwork } from "./small-network.mjs";

const shots = process.env.PAYROLL_SCREENSHOTS, INDEXER = "https://indexer.preview.midnight.network/";
const keys = new URL("../public/keys/", import.meta.url).href;
const opened = await readFile(new URL("test-dollars-on-preview.hex", import.meta.url), "utf8");
const random = () => crypto.getRandomValues(new Uint8Array(32)), realNow = Date.now.bind(Date);
const pack = (_, value) => typeof value === "bigint" ? { int: String(value) } : value instanceof Uint8Array ? { hex: Buffer.from(value).toString("hex") } : value;
const phone = { viewport: { width: 375, height: 800 }, deviceScaleFactor: 2 };
let server, browser, url, prover;

before(async () => {
  prover = openProver({ start: nodeWorker, from: keys, most: 2 });
  server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
  url = `http://127.0.0.1:${server.httpServer.address().port}/`;
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  if (shots) await mkdir(shots, { recursive: true });
});
after(async () => { prover.close(); await browser?.close(); await server?.close(); });

/** One person: a browser with a wallet. knows: what their browser kept from before. */
async function open(t, network, { link, hash = link ? new URL(link).hash : "", knows, ...options } = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce", ...options });
  const page = await context.newPage(), errors = [], asked = [], wallet = network.wallet(prover);
  page.setDefaultTimeout(Number(process.env.WAIT ?? 300_000));
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => { if (!/^(data|blob):/.test(request.url()) && !request.url().startsWith(url)) asked.push(request); });
  t.after(async () => { await context.close(); assert.deepEqual(errors, []); });
  await page.clock.install({ time: network.time() });
  await page.route(`${INDEXER}**`, (route) => route.fulfill({ json: network.answer(route.request().postDataJSON().variables.address), headers: { "access-control-allow-origin": "*" } }));
  await page.exposeFunction("balanceForTest", (tx) => wallet.api.balanceUnsealedTransaction(tx));
  await page.exposeFunction("submitForTest", (tx) => wallet.api.submitTransaction(tx));
  await page.exposeFunction("holdsForTest", () => String(wallet.holds(TEST_DOLLARS.color)));
  await page.addInitScript(({ keys: { coinPublicKey, encryptionPublicKey }, color, book }) => {
    if (book && !localStorage.length) localStorage.setItem("payday:book:v1", book);
    navigator.clipboard.writeText = async (text) => { globalThis.copied = text; };
    globalThis.midnight = { test: { name: "Night Wallet", connect: async () => ({
      getConfiguration: async () => ({ networkId: "preview" }), balanceUnsealedTransaction: globalThis.balanceForTest, submitTransaction: globalThis.submitForTest,
      getShieldedAddresses: async () => ({ shieldedCoinPublicKey: coinPublicKey, shieldedEncryptionPublicKey: encryptionPublicKey }),
      getShieldedBalances: async () => ({ [color]: BigInt(await globalThis.holdsForTest()) }),
    }) } };
  }, { keys: wallet.keys, color: TEST_DOLLARS.color, book: knows && JSON.stringify(knows, pack) });
  await page.goto(`${url}${hash}`);
  const real = page.locator("#real");
  return {
    page, asked, wallet, real, sees: (text) => real.getByText(text).first().waitFor(), press: (name) => real.getByRole("button", { name, exact: true }).click(),
    shoot: async (name) => { if (shots) { await page.waitForTimeout(50); await real.screenshot({ path: join(shots, `${name}.png`) }); } }, copied: () => page.evaluate(() => globalThis.copied),
    fits: async () => assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0),
  };
}

/** A payroll on the network, run without proofs, which other tests check. */
async function payrollOn(t, network, title = "Moonrise Bakery") {
  t.mock.method(globalThis, "fetch", async (_, { body }) => Response.json(network.answer(JSON.parse(body).variables.address)));
  const secret = random(), name = new Uint8Array(64);
  name.set(new TextEncoder().encode(title));
  let address;
  await deploy({
    api: { balanceUnsealedTransaction: async (tx) => ({ tx }), submitTransaction: async (tx) => network.submit(tx) }, network: "preview", contract: payday, prover, onAddress: (made) => { address = made; },
    args: [Buffer.from(TEST_DOLLARS.color, "hex"), employerKey(secret), name],
  });
  const verifier = { lookupKey: async (circuit) => ({ verifierKey: await prover.verifierKey(circuit) }) };
  const does = async (calls, payees) => {
    const time = network.time() - realNow();
    t.mock.method(Date, "now", () => realNow() + time);
    try { network.submitUnproven((await prepare(await readContract("preview", address), { network: "preview", contract: payday, address, calls, payees, prover: verifier })).unproven); } finally { Date.now.mock?.restore(); }
  };
  return {
    address, secret, title, read: async () => (await readContract("preview", address)).ledger,
    pay: async (...people) => does(await Promise.all(people.map(async ({ code, amount, memo }) => {
      const to = readPayCode(code), salt = BigInt(`0x${Buffer.from(random().slice(1)).toString("hex")}`);
      return { circuit: "pay", args: [BigInt(Math.floor(network.time() / 1000)), await lockSlip(to.box, { amount, salt, memo })], privateState: { employerSecret: secret, payment: { to: { bytes: Buffer.from(to.coinPublicKey, "hex") }, holder: to.holder, name: nameNumber(to.name), amount, nonce: random(), salt } } };
    })), people.map(({ code }) => readPayCode(code))),
    prove: async (job, question) => {
      const now = (await readContract("preview", address)).ledger;
      await does([{ circuit: "prove", args: [nameNumber(question.name), question.minimum, question.since, question.nonce], privateState: { holderSecret: job.secret, chosen: places(now, choose(await findSlips(now, job), question)) } }]);
    },
  };
}
const codeFor = async ({ name, secret, box }, wallet) => payCode({ name, holder: holderKey(secret), box: await publicBox(box), ...wallet.keys });

test("a payslip reaches only its owner, and a landlord gets one word", { timeout: 240_000 }, async (t) => {
  const network = smallNetwork(), payroll = await payrollOn(t, network), link = payrollLink("http://x/", payroll.address);
  const sam = { name: "Sam Rivera", secret: random(), box: random(), title: payroll.title }, ada = { name: "Ada Moon", secret: random(), box: random(), title: payroll.title };
  const employee = await open(t, network, { link, knows: { jobs: { [payroll.address]: sam } }, ...phone }), colleague = await open(t, network, { link, knows: { jobs: { [payroll.address]: ada } } });
  await employee.sees("No payslips yet");
  await payroll.pay({ code: await codeFor(sam, employee.wallet), amount: 4200n, memo: "January pay" }, { code: await codeFor(ada, colleague.wallet), amount: 3100n, memo: "January pay" });
  await employee.sees("You’ve been paid.");
  await employee.sees("4,200 test dollars so far");
  await colleague.sees("3,100 test dollars so far");
  assert.doesNotMatch(await colleague.real.innerText(), /4,200/);
  await employee.shoot("20-real-payslips-phone");
  await employee.fits();

  const landlord = await open(t, network);
  await landlord.press("I need proof");
  await landlord.page.getByLabel("Who wants to rent from you?").fill("sam rivera");
  await landlord.page.getByLabel("What should they have been paid, at least?").fill("3000");
  await landlord.press("Copy the question as a link");
  const ask = await landlord.copied();
  await landlord.shoot("21-real-landlord-asks");
  await employee.page.goto(`${url}${new URL(ask).hash}`);
  await employee.sees("Was sam rivera paid at least 3,000 test dollars since");
  await employee.press("Connect Night Wallet");
  await employee.real.getByRole("button", { name: "Answer yes" }).waitFor();
  await employee.shoot("22-real-question-phone");
  await colleague.page.goto(`${url}${new URL(ask).hash}`);
  await colleague.sees("This question is about sam rivera, and your payslips say Ada Moon.");

  const question = { name: "Sam Rivera", minimum: 4000n, since: BigInt(Math.floor(network.time() / 1000) - 86_400), nonce: random() };
  await landlord.page.goto(`${url}${new URL(answerLink("http://x/", payroll.address, question)).hash}`);
  await landlord.sees("No answer");
  await payroll.prove(sam, question);
  await landlord.page.reload();
  await landlord.page.locator("#pay-yes", { hasText: /^Yes$/ }).waitFor();
  await landlord.sees("You didn’t ask this from this browser.");
  await landlord.sees("The payroll calls itself “Moonrise Bakery” and has filed 2 payslips.");
  assert.doesNotMatch(await landlord.real.innerText(), /4,200|3,100/);
  await landlord.shoot("23-real-verdict");
  // The same yes counts for nothing in a payroll that started with it.
  const wary = await open(t, rigged(network), { link: landlord.page.url() });
  await wary.sees("This isn’t a payroll from this page");
  assert.equal(await wary.page.locator("#pay-yes", { hasText: /^Yes$/ }).count(), 0);

  // A question that already has its yes only gives the link again.
  await employee.page.goto(`${url}${new URL(askLink("http://x/", question)).hash}`);
  await employee.press("Copy the link to your answer");
  assert.equal(new URL(await employee.copied()).hash, new URL(answerLink("http://x/", payroll.address, question)).hash);

  // Asking for more than was paid, and a link that lost its end.
  await employee.page.goto(`${url}${new URL(askLink("http://x/", { ...question, minimum: 5000n })).hash}`);
  await employee.sees("Your payslips since that date don’t add up to that much");
  await employee.page.goto(`${url}${new URL(ask).hash.slice(0, -9)}`);
  await employee.sees("This link is damaged.");
});

test("an employer pays two people with one approval, and one of them answers a landlord", { timeout: 900_000 }, async (t) => {
  const network = smallNetwork();
  assert.equal(network.adopt(opened), TEST_DOLLARS.address);
  const boss = await open(t, network);
  await boss.press("Connect Night Wallet");
  await boss.page.getByLabel("Who’s paying?").fill("Moonrise <b>Bakery</b>");
  await boss.shoot("24-real-open");
  await boss.press("Open the payroll");
  await boss.sees("Your payroll is open.");
  await boss.press("Get 10,000 test dollars");
  await boss.sees("You have 10,000 test dollars.");
  await boss.press("Copy the link");

  const link = await boss.copied(), team = await Promise.all([["Sam Rivera", phone], ["Ada Moon", {}]].map(async ([name, options]) => {
    const person = await open(t, network, { link, ...options });
    await person.sees("Moonrise <b>Bakery</b>");
    await person.press("Connect Night Wallet");
    await person.page.getByLabel("Your full name").fill(name);
    await person.press("Copy my pay code");
    await person.sees("Pay code copied.");
    return person;
  }));
  await boss.page.getByLabel("They send back a pay code.").fill("pay-nonsense");
  await boss.press("Add");
  await boss.sees("That isn’t a pay code.");
  for (const person of team) {
    await boss.page.getByLabel("They send back a pay code.").fill(await person.copied());
    await boss.press("Add");
  }
  await boss.page.getByLabel("Pay for Sam Rivera").fill("4200");
  await boss.page.getByLabel("Pay for Ada Moon").fill("3100");
  await boss.page.getByLabel("A line for the payslip").fill("January pay");
  await boss.shoot("25-real-payday");
  const transactions = network.landed.length;
  await boss.press("Pay 2 people 7,300 test dollars");
  await boss.sees("Payday. 7,300 test dollars went to 2 people");
  assert.equal(network.landed.length, transactions + 1, "one approval for both");
  assert.deepEqual([boss, ...team].map(({ wallet }) => wallet.holds(TEST_DOLLARS.color)), [2700n, 4200n, 3100n]);
  await boss.shoot("26-real-paid");

  const [sam] = team, question = { name: "Sam Rivera", minimum: 4000n, since: BigInt(Math.floor(network.time() / 1000) - 86_400), nonce: random() };
  await sam.sees("You’ve been paid.");
  await sam.page.evaluate((hash) => { location.hash = hash; }, new URL(askLink("http://x/", question)).hash);
  await sam.press("Answer yes");
  await sam.sees("That’s a yes.");
  const landlord = await open(t, network, { link: await sam.copied(), ...phone });
  await landlord.page.locator("#pay-yes", { hasText: /^Yes$/ }).waitFor();
  await landlord.shoot("27-real-verdict-phone");
  await landlord.fits();
  assert.deepEqual(network.refused, []);

  // Everything the pages told the outside world: which contracts they look at.
  for (const { asked } of [boss, ...team, landlord]) for (const request of asked) {
    assert.ok(request.url().startsWith(INDEXER), request.url());
    assert.deepEqual(Object.keys(request.postDataJSON().variables), ["address"]);
  }
});
