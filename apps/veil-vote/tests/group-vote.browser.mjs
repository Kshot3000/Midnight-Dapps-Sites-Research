// Real votes on the page, against a small network in this process that checks every
// proof. Needs `npm run keys && npm run build`. Set VEIL_VOTE_SCREENSHOTS to keep pictures.
import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { chromium } from "playwright";
import { preview } from "vite";
import { voteLink } from "../src/links.mjs";
import { rigged, smallNetwork } from "./small-network.mjs";
import { voteOn } from "./vote-on.mjs";

const shots = process.env.VEIL_VOTE_SCREENSHOTS, INDEXER = "https://indexer.preview.midnight.network/";
const prover = { verifierKey: async (circuit) => new Uint8Array(await readFile(new URL(`../public/keys/${circuit}.verifier`, import.meta.url))) };
const pack = (_, value) => typeof value === "bigint" ? { int: String(value) } : value instanceof Uint8Array ? { hex: Buffer.from(value).toString("hex") } : value;
const phone = { viewport: { width: 375, height: 800 }, deviceScaleFactor: 2 };
let server, browser, url;

before(async () => {
  server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
  url = `http://127.0.0.1:${server.httpServer.address().port}/`;
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  if (shots) await mkdir(shots, { recursive: true });
});
after(async () => { await browser?.close(); await server?.close(); });

/** One person's browser. knows: what it kept from before. */
async function open(t, network, { link, knows, ...options } = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce", ...options });
  const page = await context.newPage(), errors = [], asked = [], real = page.locator("#real");
  page.setDefaultTimeout(120_000);
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => { if (!/^(data|blob):/.test(request.url()) && !request.url().startsWith(url)) asked.push(request); });
  t.after(async () => { await context.close(); assert.deepEqual(errors, []); });
  await page.clock.install({ time: network.time() });
  await page.route(`${INDEXER}**`, (route) => route.fulfill({ json: network.answer(route.request().postDataJSON().variables.address), headers: { "access-control-allow-origin": "*" } }));
  await page.exposeFunction("submitForTest", (tx) => { network.submit(tx); });
  await page.addInitScript((book) => {
    if (book && !localStorage.length) localStorage.setItem("veil-vote:groups:v1", book);
    navigator.clipboard.writeText = async (text) => { globalThis.copied = text; };
    globalThis.midnight = { test: { name: "Night Wallet", connect: async () => ({
      getConfiguration: async () => ({ networkId: "preview" }), balanceUnsealedTransaction: async (tx) => ({ tx }), submitTransaction: (tx) => globalThis.submitForTest(tx),
    }) } };
  }, knows && JSON.stringify(knows, pack));
  await page.goto(`${url}${link ? new URL(link).hash : ""}`);
  return {
    page, asked, real, sees: (text) => real.getByText(text).first().waitFor(), press: (name) => real.getByRole("button", { name, exact: true }).click(),
    pick: (answer) => real.locator("#group-options label", { hasText: answer }).click(), copied: () => page.evaluate(() => globalThis.copied),
    shoot: async (name) => { if (shots) { await page.waitForTimeout(50); await real.screenshot({ path: join(shots, `${name}.png`) }); } },
    fits: async () => assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0),
  };
}

test("three friends vote, and only the total comes out", { timeout: 400_000 }, async (t) => {
  const network = smallNetwork(), ada = await open(t, network);
  await ada.press("Connect Night Wallet");
  await ada.page.getByLabel("What do you want to ask?").fill("Where do we <b>eat</b> on Friday?");
  for (const [which, answer] of [["First", "Pizza"], ["Second", "Tacos"], ["Third", "Sushi"]]) await ada.page.getByLabel(`${which} answer`).fill(answer);
  await ada.page.getByLabel("Your name").first().fill("Ada");
  await ada.shoot("20-real-open");
  await ada.press("Open the vote");
  await ada.sees("Your vote is open");
  await ada.press("Copy the vote’s link");
  const link = await ada.copied();

  const ben = await open(t, network, { link, ...phone }), cleo = await open(t, network, { link });
  await ben.sees("Ada is waiting for 2 more people.");
  await ben.shoot("21-real-invited-phone");
  // Both want the next seat at the same moment, so one page has to make its proof again.
  await Promise.all([[ben, "Ben"], [cleo, "Cleo"]].map(async ([who, name]) => { await who.press("Connect Night Wallet"); await who.page.locator("#group-who").fill(name); await who.press("Take a seat"); }));
  await Promise.all([ada, ben, cleo].map((who) => who.sees("Vote in secret")));
  assert.equal(await cleo.page.locator("#group-name").textContent(), "Where do we <b>eat</b> on Friday?");

  await ada.pick("Tacos");
  await ben.pick("Sushi");
  await ada.shoot("22-real-voting");
  await ben.shoot("23-real-voting-phone");
  await ben.fits();
  // Two votes at the same moment don't get in each other's way.
  await Promise.all([ada, ben].map((who) => who.press("Vote in secret")));
  await Promise.all([ada, ben].map((who) => who.sees("Your vote is in.")));
  await ada.sees("Only Cleo still has to vote.");
  await ada.shoot("24-real-waiting");
  await cleo.pick("Tacos");
  await cleo.press("Vote in secret");
  await cleo.sees("Yours was the last vote");
  const line = "Tacos wins. Nobody can tell who said what.";
  await Promise.all([ada, ben, cleo].map((who) => who.sees(line)));
  assert.deepEqual(await ada.page.locator("#group-result b").allTextContents(), ["0", "2", "1"]);
  await ada.shoot("25-real-result");
  await ben.shoot("26-real-result-phone");
  await ben.fits();
  assert.deepEqual(network.refused, []);

  // Nobody's vote is kept anywhere, and the outside world only hears which contract they look at.
  for (const { page, asked } of [ada, ben, cleo]) {
    assert.doesNotMatch(await page.evaluate(() => JSON.stringify(Object.values(localStorage))), /choice|Tacos|Sushi/);
    for (const request of asked) {
      assert.ok(request.url().startsWith(INDEXER), request.url());
      assert.deepEqual(Object.keys(request.postDataJSON().variables), ["address"]);
    }
  }
});

test("when somebody misses the deadline, the others count without them", { timeout: 300_000 }, async (t) => {
  const network = smallNetwork(), vote = await voteOn(t, network, prover, { names: ["Ada", "Ben", "Cleo", "Dev"], question: "Should we get a dog?", answers: ["Yes", "No"] });
  await vote.start();
  for (const [number, choice] of [[0, 0], [1, 1], [2, 0]]) await vote.vote(vote.people[number], choice);
  network.advance(3_601_000);
  for (const number of [1, 2]) await vote.release(vote.people[number]);
  const link = voteLink("http://x/", vote.address, vote.link), ada = await open(t, network, { knows: { [vote.address]: { question: "Should we get a dog?", link: vote.link, secret: vote.people[0].secret } } });
  await ada.sees("Dev didn’t vote in time.");
  await ada.press("Connect Night Wallet");
  await ada.shoot("27-real-missed");
  await ada.press("Count without them");
  await ada.sees("Yes wins. Nobody can tell who said what.");
  // Anybody with the link can see the result, without a wallet.
  const visitor = await open(t, network, { link, ...phone });
  await visitor.sees("Yes wins.");
  assert.equal(await visitor.page.locator("#group-connect").isVisible(), false);
  await visitor.shoot("28-real-result-visitor-phone");
  // The same result counts for nothing in a vote that started with the ballots in it.
  const wary = await open(t, rigged(network), { link });
  await wary.sees("This isn’t a vote from this page");
  assert.equal(await wary.page.getByText("Yes wins.").count(), 0);
});

test("the page says what's wrong with a link, and with a vote that won't work", async (t) => {
  const network = smallNetwork(), vote = await voteOn(t, network, prover), good = voteLink("http://x/", vote.address, vote.link), page = await open(t, network, { link: good.slice(0, -4) });
  await page.sees("This link is damaged.");
  const go = (link) => page.page.evaluate((hash) => { location.hash = hash; }, new URL(link).hash);
  await go(voteLink("http://x/", "ab".repeat(32), vote.link));
  await page.sees("There is no vote at this link");
  await go(voteLink("http://x/", vote.address, new Uint8Array(32)));
  await page.sees("This link doesn’t belong to this vote.");
  await go(good);
  await page.sees("Ada is waiting for 2 more people.");
  await page.press("Connect Night Wallet");
  await page.page.locator("#group-who").fill("é".repeat(40));
  await page.press("Take a seat");
  await page.sees("That name is too long.");
});
