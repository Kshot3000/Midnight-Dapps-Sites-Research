// The part of the page with real circles, against a small network in this process.
// Needs `npm run keys && npm run build`. Set ROSCA_SCREENSHOTS to keep pictures.
import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { chromium } from "playwright";
import { preview } from "vite";
import { TEST_DOLLARS } from "../src/contracts.mjs";
import { answerLink, askLink, circleLink } from "../src/links.mjs";
import { openProver } from "../src/prover.mjs";
import { circleOn, random } from "./circle-on.mjs";
import { nodeWorker } from "./node-worker.mjs";
import { rigged, smallNetwork } from "./small-network.mjs";

const shots = process.env.ROSCA_SCREENSHOTS, INDEXER = "https://indexer.preview.midnight.network/";
const keys = new URL("../public/keys/", import.meta.url).href;
const opened = await readFile(new URL("test-dollars-on-preview.hex", import.meta.url), "utf8");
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
    if (book && !localStorage.length) localStorage.setItem("circle:book:v1", book);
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

const hash = (link) => new URL(link).hash;

test("a circle shows whose turn it is, who paid and who didn't, and a lender gets one word", { timeout: 240_000 }, async (t) => {
  const network = smallNetwork(), circle = await circleOn(t, network, prover, { names: ["Ada Moon", "Bo Night", "Cy Star", "Ada Park"] }), link = circleLink("http://x/", circle.address, circle.key);
  const seatOf = ({ secret, draw }) => ({ circles: { [circle.address]: { title: "Sunday Savers", key: circle.key, secret, draw } } });
  const stranger = await open(t, network, { link, ...phone });
  await stranger.sees("Ada Moon is waiting for 3 more people.");
  await stranger.shoot("20-real-invited-phone");
  await circle.start();
  const { rounds } = await circle.view(), order = rounds.map(({ receiver }) => circle.people[receiver]), [turn, me, third, fourth] = order;
  const saver = await open(t, network, { knows: seatOf(me) }), call = (person) => person.name.startsWith("Ada") ? person.name : person.name.split(" ")[0];
  await saver.sees(`Round 1 is ${call(turn)}’s.`);
  await saver.press("Connect Night Wallet");
  await saver.real.getByRole("button", { name: `Pay ${call(turn)} 50 test dollars` }).waitFor();
  await circle.pay(me, 1);
  await circle.pay(me, 3);
  await circle.pay(third, 1);
  await saver.page.clock.runFor(10_000);
  await saver.sees(`Round 4 is ${call(fourth)}’s.`);
  await saver.sees("Your record here: 2 payments on time, 100 test dollars in all.");
  await saver.shoot("21-real-circle");
  network.advance(3_700_000);
  await saver.page.clock.setSystemTime(network.time());
  await saver.page.reload();
  await saver.sees(`${call(fourth)} hasn’t paid`);
  await stranger.page.clock.setSystemTime(network.time());
  await stranger.page.reload();
  await stranger.sees("Every seat is taken.");
  await stranger.shoot("22-real-circle-phone");
  await stranger.fits();

  const lender = await open(t, network);
  await lender.press("Check a saver");
  await lender.page.getByLabel("Who wants to borrow from you?").fill(me.name.toLowerCase());
  await lender.press("Copy the question as a link");
  const ask = await lender.copied();
  await lender.shoot("23-real-lender-asks");
  await saver.page.goto(`${url}${hash(ask)}`);
  await saver.sees(`Did ${me.name.toLowerCase()} pay in at least 100 test dollars on time since`);
  await saver.press("Connect Night Wallet");
  await saver.real.getByRole("button", { name: "Answer yes" }).waitFor();
  await saver.shoot("24-real-question");
  const other = await open(t, network, { knows: seatOf(third) });
  await other.page.goto(`${url}${hash(ask)}`);
  await other.sees(`This question is about ${me.name.toLowerCase()}, and your seat says ${third.name}.`);

  const question = { name: me.name, minimum: 100n, since: BigInt(Math.floor(network.time() / 1000) - 86_400), nonce: random() };
  await lender.page.goto(`${url}${hash(answerLink("http://x/", circle.address, question))}`);
  await lender.sees("No answer");
  await circle.prove(me, question);
  await lender.page.reload();
  await lender.page.locator("#circle-yes", { hasText: /^Yes$/ }).waitFor();
  await lender.sees("You didn’t ask this from this browser.");
  await lender.sees("The circle calls itself “Sunday Savers” and has 4 seats.");
  await lender.shoot("25-real-verdict");
  // The same yes counts for nothing in a circle that started with it.
  const wary = await open(t, rigged(network), { link: lender.page.url() });
  await wary.sees("This isn’t a circle from this page");
  assert.equal(await wary.page.locator("#circle-yes", { hasText: /^Yes$/ }).count(), 0);

  await saver.page.goto(`${url}${hash(askLink("http://x/", question))}`);
  await saver.press("Copy the link to your answer");
  assert.equal(hash(await saver.copied()), hash(answerLink("http://x/", circle.address, question)));
  await saver.page.goto(`${url}${hash(askLink("http://x/", { ...question, minimum: 101n }))}`);
  await saver.sees("don’t add up to that much");
  await stranger.page.goto(`${url}${hash(link).slice(0, -5)}`);
  await stranger.sees("This link is damaged.");
});

test("two people start a circle, draw, pay, and one of them answers a lender", { timeout: 900_000 }, async (t) => {
  const network = smallNetwork();
  assert.equal(network.adopt(opened), TEST_DOLLARS.address);
  const ada = await open(t, network);
  await ada.press("Connect Night Wallet");
  await ada.page.getByLabel("What’s your circle called?").fill("Sunday <b>Savers</b>");
  await ada.page.getByLabel("Your full name").first().fill("Ada Moon");
  await ada.page.getByLabel("Everyone pays, each round").fill("750");
  await ada.page.getByLabel("How many people, with you?").fill("2");
  await ada.shoot("26-real-open");
  await ada.press("Start the circle");
  await ada.sees("Your circle is open");
  await ada.press("Copy the circle’s link");

  const bo = await open(t, network, { link: await ada.copied(), ...phone });
  await bo.sees("Sunday <b>Savers</b>");
  await bo.press("Connect Night Wallet");
  await bo.page.locator("#circle-who").fill("Bo Night");
  await bo.shoot("27-real-join-phone");
  await bo.press("Take a seat");
  await bo.sees("You have the last seat.");
  await ada.sees("Everyone is here.");
  // Both at the same moment. One of them lands first, and the other's page makes a new proof.
  await Promise.all([ada, bo].map((who) => who.press("Open my secret number")));
  await Promise.all([ada, bo].map((who) => who.sees(/^Round \d is/)));

  await ada.press("Pay Bo 750 test dollars");
  await ada.sees("You have 0 test dollars, and this payment is 750.");
  await ada.press("Get 10,000 test dollars");
  await ada.sees("You have 10,000 test dollars.");
  await ada.press("Pay Bo 750 test dollars");
  await ada.sees("750 test dollars went straight to Bo’s wallet.");
  // Bo pays with exactly what came in.
  await bo.press("Pay Ada 750 test dollars");
  await bo.sees("750 test dollars went straight to Ada’s wallet.");
  await ada.sees("This circle is complete.");
  assert.deepEqual([ada, bo].map(({ wallet }) => wallet.holds(TEST_DOLLARS.color)), [10_000n, 0n]);
  await ada.shoot("28-real-complete");
  await bo.fits();

  const question = { name: "Bo Night", minimum: 700n, since: BigInt(Math.floor(network.time() / 1000) - 86_400), nonce: random() };
  await bo.page.evaluate((to) => { location.hash = to; }, hash(askLink("http://x/", question)));
  await bo.press("Answer yes");
  await bo.sees("That’s a yes.");
  const lender = await open(t, network, { link: await bo.copied(), ...phone });
  await lender.page.locator("#circle-yes", { hasText: /^Yes$/ }).waitFor();
  await lender.shoot("29-real-verdict-phone");
  await lender.fits();
  assert.deepEqual(network.refused, []);

  // Everything the pages told the outside world: which contracts they look at.
  for (const { asked } of [ada, bo, lender]) for (const request of asked) {
    assert.ok(request.url().startsWith(INDEXER), request.url());
    assert.deepEqual(Object.keys(request.postDataJSON().variables), ["address"]);
  }
});
