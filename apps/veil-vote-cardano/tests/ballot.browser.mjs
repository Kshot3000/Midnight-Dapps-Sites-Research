// Ballots that people start, on their own page, against a small network in this process
// that checks every proof. Needs `npm run keys && npm run build`. Set
// VEILVOTE_SCREENSHOTS to keep pictures.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { chromium } from "playwright";
import { preview } from "vite";
import { MAINNET } from "../src/cardano.mjs";
import { ballotLink } from "../src/links.mjs";
import { LISTS, packList, sizeOf } from "../src/lists.mjs";
import { cardanoWallet } from "./ballot-on.mjs";
import { walletSign } from "./helpers.mjs";
import { rigged, smallNetwork } from "./small-network.mjs";

const shots = process.env.VEILVOTE_SCREENSHOTS, INDEXER = "https://indexer.preview.midnight.network/";
const phone = { viewport: { width: 375, height: 800 }, deviceScaleFactor: 2 };
let server, browser, url;
before(async () => {
  server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
  url = `http://127.0.0.1:${server.httpServer.address().port}/`;
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  if (shots) await mkdir(shots, { recursive: true });
});
after(async () => { await browser?.close(); await server?.close(); });

/** One person's browser. wallet: their Cardano wallet. list: what stands in for both lists, as name and bytes. */
async function open(t, network, { link, wallet, list, ...options } = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce", ...options });
  const page = await context.newPage(), errors = [], asked = [], room = page.locator("#room");
  page.setDefaultTimeout(60_000);
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => { if (!/^(data|blob):/.test(request.url()) && !request.url().startsWith(url)) asked.push(request); });
  t.after(async () => { await context.close(); assert.deepEqual(errors, []); });
  await page.clock.install({ time: network.time() });
  await page.route(`${INDEXER}**`, (route) => route.fulfill({ json: network.answer(route.request().postDataJSON().variables.address), headers: { "access-control-allow-origin": "*" } }));
  await page.exposeFunction("submitForTest", (tx) => { network.submit(tx); });
  if (list) {
    await page.route("**/lists/*/*", (route) => route.fulfill({ body: Buffer.from(list[route.request().url().split("/").at(-1)]), contentType: "application/octet-stream" }));
    // The page knows its lists by fingerprint, so the stand-in needs its own.
    await page.route("**/assets/*.js", async (route) => { const response = await route.fetch(); await route.fulfill({ response, body: (await response.text()).replace(new RegExp(Object.values(LISTS).flatMap(({ fingerprint }) => fingerprint ?? []).join("|"), "g"), createHash("sha256").update(list["about.json"]).digest("hex")) }); });
  }
  if (wallet) {
    const address = Buffer.from([wallet.tag, ...wallet.hash]);
    await page.exposeFunction("signForTest", (hex) => wallet.refuses ? null : walletSign(wallet.secretKey, address, Buffer.from(hex, "hex").toString(), { lace: wallet.lace }));
    await page.addInitScript((reward) => {
      globalThis.cardano = { test: { name: "Ada Wallet", enable: async () => ({
        getRewardAddresses: async () => [reward],
        signData: async (_, payload) => { const answer = await globalThis.signForTest(payload); if (!answer) throw { code: 3, info: "User declined" }; return answer; },
      }) } };
    }, address.toString("hex"));
  }
  await page.addInitScript(() => {
    navigator.clipboard.writeText = async (text) => { globalThis.copied = text; };
    globalThis.midnight = { test: { name: "Night Wallet", connect: async () => ({
      getConfiguration: async () => ({ networkId: "preview" }), balanceUnsealedTransaction: async (tx) => ({ tx }), submitTransaction: (tx) => globalThis.submitForTest(tx),
    }) } };
  });
  await page.goto(`${url}ballot/${link ? new URL(link).hash : ""}`);
  return {
    page, asked, room, sees: (text) => room.getByText(text).first().waitFor(), press: (name) => room.getByRole("button", { name, exact: true }).click(),
    pick: (answer) => page.locator("#booth label", { hasText: answer }).click(),
    copy: async (name) => { await room.getByRole("button", { name, exact: true }).first().click(); return page.evaluate(() => globalThis.copied); },
    later: (seconds) => page.clock.fastForward(seconds * 1000),
    shoot: async (name) => { if (shots) { await page.waitForTimeout(50); await room.screenshot({ path: join(shots, `${name}.png`) }); } },
    fits: async () => assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0),
  };
}
/** What make-list.mjs would write for these wallets. */
function listFor(people) {
  const parts = packList(people.map(({ hash, ada }) => ({ hash, size: sizeOf(ada) })));
  return { "about.json": Buffer.from(JSON.stringify({ parts: parts.map((bytes) => createHash("sha256").update(bytes).digest("hex")) })), ...Object.fromEntries(parts.map((bytes, i) => [`${i.toString(16).padStart(2, "0")}.bin`, bytes])) };
}
const allLater = async (network, seconds, people) => { network.advance(seconds * 1000); await Promise.all(people.map((who) => who.later(seconds))); };

test("three people keep the keys, sign in, vote and open the result", { timeout: 300_000 }, async (t) => {
  const network = smallNetwork(), ada = await open(t, network);
  await ada.shoot("30-ballot-start");
  await ada.press("Connect Night Wallet");
  await ada.page.getByLabel("Your question").fill("Do we <b>open</b> a second pool?");
  await ada.page.getByText("For trying this out").click();
  await ada.page.getByLabel("Time to sign in").selectOption("600");
  await ada.press("Start the ballot");
  await ada.sees("Your ballot is open. You hold the first key.");
  const second = await ada.copy("Copy their link"), voters = await ada.copy("Copy the link");
  const third = await ada.page.locator("#links button").nth(2).click().then(() => ada.page.evaluate(() => globalThis.copied));
  assert.match(second, /&key=1\./);
  assert.match(third, /&key=2\./);
  assert.doesNotMatch(voters, /key=/);
  assert.equal(await ada.page.locator("#asked").textContent(), "Do we <b>open</b> a second pool?");

  const ben = await open(t, network, { link: second, wallet: cardanoWallet(undefined, { lace: true }), ...phone }), cleo = await open(t, network, { link: third });
  await ben.sees("You’ve been asked to keep one of the three keys.");
  await ben.press("Connect Night Wallet");
  await ben.shoot("31-ballot-keeper-phone");
  await ben.fits();
  await ben.press("Take the key");
  await ben.sees("You hold a key.");
  await cleo.press("Connect Night Wallet");
  // Somebody's key and somebody's sign-in at the same moment.
  await Promise.all([cleo.press("Take the key"), ben.press("Sign in with Ada Wallet"), ada.press("Sign in with a made-up wallet")]);
  await cleo.sees("You hold a key.");
  await ben.sees("is signed in.");
  await ada.sees("is signed in.");
  await cleo.press("Sign in with a made-up wallet");
  await cleo.sees("is signed in.");
  await ada.later(10);
  await ada.sees("3 wallets signed in");
  await ada.shoot("32-ballot-signing");

  await allLater(network, 625, [ada, ben, cleo]);
  for (const who of [ada, ben, cleo]) await who.sees("Mark one box.");
  await ada.pick("Yes");
  await ben.pick("No");
  await ada.shoot("33-ballot-voting");
  await ben.shoot("34-ballot-voting-phone");
  await Promise.all([ada, ben].map((who) => who.press("Seal it and send it")));
  for (const who of [ada, ben]) await who.sees("Your vote is in, locked.");
  await cleo.pick("Yes");
  await cleo.press("Seal it and send it");
  await cleo.sees("Your vote is in, locked.");

  await allLater(network, 600, [ada, ben, cleo]);
  await ben.press("Turn your key");
  await ben.sees("Your key is turned.");
  await cleo.later(10);
  await cleo.sees("One more key opens the result.");
  await cleo.shoot("35-ballot-opening");
  await cleo.press("Turn your key");
  await cleo.sees("The answer is yes.");
  await ben.later(10);
  await ben.sees("The answer is yes.");
  await ben.shoot("36-ballot-result-phone");
  await ben.fits();
  await cleo.shoot("37-ballot-result");
  // Anybody with the link can check it, without a wallet.
  const visitor = await open(t, network, { link: voters });
  await visitor.sees("The answer is yes.");
  assert.deepEqual(await visitor.page.locator("#totals .amount").allTextContents(), ["2 votes, 66.7%", "1 vote, 33.3%", "0 votes, 0.0%"]);
  assert.equal(await visitor.page.locator("#connect").isVisible(), false);
  // The same result counts for nothing in a ballot that started with the votes in it.
  const wary = await open(t, rigged(network), { link: voters });
  await wary.sees("This isn’t a vote from this page");
  assert.equal(await wary.page.getByText("The answer is yes.").count(), 0);
  assert.deepEqual(network.refused, []);

  // Nobody's choice is kept anywhere, and the outside world only hears which contract they look at.
  for (const { page, asked } of [ada, ben, cleo]) {
    assert.doesNotMatch(await page.evaluate(() => JSON.stringify(Object.values(localStorage))), /choice|"yes"|"no"|abstain/);
    for (const request of asked) {
      assert.ok(request.url().startsWith(INDEXER), request.url());
      assert.deepEqual(Object.keys(request.postDataJSON().variables), ["address"]);
    }
  }
});

test("a ballot that counts ADA takes only wallets on the list, and says when a size stands alone", { timeout: 200_000 }, async (t) => {
  const network = smallNetwork(), people = [7_800n, 320n, 20n].map((ada) => cardanoWallet(ada)), list = listFor(people);
  const [ada, ben, poor] = await Promise.all(people.map((wallet, i) => open(t, network, { wallet, list, ...(i ? phone : {}) })));
  await ada.press("Connect Night Wallet");
  await ada.page.getByLabel("Your question").fill("Should we fund the wallet again next year?");
  await ada.page.getByText("The same with test ADA").click();
  await ada.page.getByText("By ADA", { exact: true }).click();
  await ada.page.getByLabel("Time to sign in").selectOption("600");
  await ada.shoot("38-ballot-form-ada");
  await ada.press("Start the ballot");
  await ada.sees("Your ballot is open.");
  const voters = await ada.copy("Copy the link"), keepers = [await ada.copy("Copy their link")];
  keepers.push(await ada.page.locator("#links button").nth(2).click().then(() => ada.page.evaluate(() => globalThis.copied)));
  // For the test one person takes both of the other keys, in two browsers.
  for (const link of keepers) {
    const keeper = await open(t, network, { link, list });
    await keeper.press("Connect Night Wallet");
    await keeper.press("Take the key");
    await keeper.sees("You hold a key.");
  }
  const go = async (who) => { await who.page.evaluate((hash) => { location.hash = hash; }, new URL(voters).hash); await who.press("Connect Night Wallet"); await who.press("Sign in with Ada Wallet"); };
  await ada.press("Sign in with Ada Wallet");
  await ada.sees("is signed in.");
  await ada.sees("your vote will count as 5,000 ADA");
  await go(ben);
  await ben.sees("is signed in.");
  await go(poor);
  await poor.sees("can’t vote here. It takes at least 100 ADA staked when epoch 333 began.");
  await ben.press("Start another ballot");
  await allLater(network, 625, [ada, ben, poor]);
  await ada.sees("Nobody else here counts as 5,000 ADA.");
  await ada.shoot("39-ballot-alone");
  await poor.sees("2 wallets can vote until");
});

test("a mainnet wallet signs first, and sends it later with a wallet on Preview", { timeout: 200_000 }, async (t) => {
  const network = smallNetwork(), wallet = cardanoWallet(1_500n, { tag: MAINNET }), list = listFor([wallet]), ada = await open(t, network, { wallet, list });
  await ada.press("Connect Night Wallet");
  await ada.page.getByLabel("Your question").fill("Is 2% for the food bank right?");
  await ada.press("Start the ballot");
  await ada.sees("Your ballot is open.");
  const link = await ada.copy("Copy the link"), ben = await open(t, network, { link, wallet, list, ...phone }), tourist = await open(t, network, { link, wallet: cardanoWallet(1_500n), list });
  await ben.sees("sign while it’s on mainnet");
  await ben.press("Sign in with Ada Wallet");
  await ben.sees(/^stake1.* has signed\. The signature still/);
  await ben.shoot("40-ballot-signed-phone");
  await ben.fits();
  // Switching networks reloads the page in some wallets.
  await ben.page.reload();
  await ben.press("Connect Night Wallet");
  await ben.press("Send the sign-in");
  await ben.sees("is signed in.");
  assert.equal(await ben.page.evaluate(() => /signed/.test(JSON.stringify(Object.values(localStorage)))), false);
  await tourist.press("Sign in with Ada Wallet");
  await tourist.sees("This ballot is for wallets on Cardano’s main network.");
  assert.deepEqual(network.refused, []);
});

test("the page says what's wrong with a link, a wallet and a ballot", async (t) => {
  const network = smallNetwork(), address = "ab".repeat(32), terms = { question: "Is it?", list: "anyone", byAda: false, least: 0 };
  const who = await open(t, network, { link: ballotLink("http://x/", address, terms).slice(0, -6) });
  await who.sees("This link is damaged.");
  await who.page.evaluate((hash) => { location.hash = hash; }, new URL(ballotLink("http://x/", address, terms)).hash);
  await who.sees("There is no ballot at this link");
  await who.page.evaluate(() => { location.hash = ""; });
  await who.press("Connect Night Wallet");
  await who.page.getByLabel("Your question").fill("   ");
  await who.press("Start the ballot");
  await who.sees("The question should be 1 to 200 letters long.");
});
