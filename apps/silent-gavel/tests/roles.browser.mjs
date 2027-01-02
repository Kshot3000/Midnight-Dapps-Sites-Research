import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { chromium } from "playwright";
import { preview } from "vite";

let server;
let browser;
let url;
const screenshots = process.env.SILENT_GAVEL_SCREENSHOTS;

before(async () => {
  server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
  const { port } = server.httpServer.address();
  url = "http://127.0.0.1:" + port + "/";
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  if (screenshots) await mkdir(screenshots, { recursive: true });
});

after(async () => {
  await browser?.close();
  await server?.close();
});

const action = (page, name) => page.getByRole("button", { name, exact: true }).click();
const text = (page, selector) => page.locator(selector).innerText();
const squeeze = (value) => value.replace(/\s+/g, " ").trim();

async function screenshot(page, name) {
  if (screenshots) await page.screenshot({ path: join(screenshots, name), fullPage: true });
}

async function open(options = {}) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 }, ...options });
  page.asked = [];
  page.errors = [];
  page.on("request", (request) => page.asked.push(request.url()));
  page.on("pageerror", (error) => page.errors.push(error.message));
  await page.goto(url);
  await page.getByRole("button", { name: "Seal my bid", disabled: false }).waitFor();
  return page;
}

async function bid(page, amount) {
  await page.getByLabel("Your bid, in demo credits").fill(amount);
  await action(page, "Seal my bid");
  await page.getByText(`Your ${amount} is sealed.`).waitFor();
}

async function sell(page) {
  await action(page, "Close the bidding");
  await page.getByText("Now the auctioneer can read all five.").waitFor();
  await action(page, "Bring down the gavel");
  await page.getByRole("button", { name: "Hold another auction", disabled: false }).waitFor();
}

test("the highest bid wins, and only its price is ever shown", async (t) => {
  const page = await open();
  t.after(() => page.close());
  await page.locator(".hero img").evaluate((img) => img.decode());
  await page.keyboard.press("Tab");
  assert.equal(await page.evaluate(() => document.activeElement.textContent), "Skip to auction workspace");
  await page.keyboard.press("Enter");
  assert.equal(await page.evaluate(() => document.activeElement.id), "main");

  // The others bid 95 at most.
  await bid(page, "97");
  assert.equal(await page.locator("#paddles li").count(), 5);
  assert.equal(await page.locator('#paddles [data-state="sealed"]').count(), 5);
  assert.doesNotMatch(await text(page, "#floor"), /97/);
  assert.equal(await page.locator("#book").isHidden(), true);
  await screenshot(page, "silent-gavel-sealed-desktop.png");

  await sell(page);
  assert.match(await text(page, "#evening-status"), /^Sold to you for 97\./);
  assert.equal(await text(page, '#paddles [data-state="won"] .price'), "97");
  assert.equal(await text(page, "#room-knows"), "No. 5 won, at 97 credits");
  assert.equal(await page.locator('#paddles [data-state="lost"]').count(), 4);
  // The auctioneer's book has all five numbers. Nothing else on the page shows a losing one.
  await page.getByText("Look in the auctioneer’s book").click();
  const book = (await page.locator("#book-list li").allInnerTexts()).map(squeeze);
  assert.equal(book.length, 5);
  assert.equal(book[4], "You: 97");
  assert.deepEqual((await page.locator('#paddles [data-state="lost"] .price').allTextContents()).join(""), "");
  await screenshot(page, "silent-gavel-sold-desktop.png");
  assert.deepEqual(page.errors, []);
  assert.ok(page.asked.every((request) => request.startsWith(url)));
});

test("a losing bid is never read out, and a new auction starts clean, on a phone", async (t) => {
  const page = await open({ viewport: { width: 320, height: 850 }, isMobile: true, hasTouch: true, reducedMotion: "reduce" });
  t.after(() => page.close());
  await bid(page, "1");
  await sell(page);
  const winner = page.locator('#paddles [data-state="won"]');
  if (await winner.count()) {
    assert.match(await text(page, "#evening-status"), /^Sold to no\. [1-4] for \d+\. You were outbid/);
    const numbers = (await page.locator("#book-list li").allTextContents()).map((line) => Number(line.split(": ")[1]));
    assert.equal(Number(await winner.locator(".price").innerText()), Math.max(...numbers));
  } else assert.match(await text(page, "#evening-status"), /^No sale\./);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
  await screenshot(page, "silent-gavel-outbid-mobile.png");

  await action(page, "Hold another auction");
  await page.getByText("Four people have bid already.").waitFor();
  assert.equal(await page.locator("#paddles li").count(), 4);
  assert.equal(await page.getByLabel("Your bid, in demo credits").inputValue(), "");
  assert.deepEqual(page.errors, []);
});

test("every trick runs on the contract and fails", async (t) => {
  const page = await open();
  t.after(() => page.close());
  const expected = [["Raise your bid later", "Refused", "only fits the 50"], ["Bid after the close", "Refused", "the contract keeps the clock"], ["Let a friend win", "Refused", "every opened bid"],
    ["Win and walk away", "Deposit lost", "The 70 wins"], ["Never finish the sale", "Called off", "nobody loses a deposit"]];
  for (const [name, verdict, outcome] of expected) {
    const card = page.locator("[data-cheat]").filter({ has: page.getByRole("heading", { name, exact: true }) });
    await card.getByRole("button", { name: "Try it" }).click();
    await card.locator(".outcome").getByText(outcome).waitFor();
    assert.equal(await card.locator(".verdict").innerText(), verdict);
  }
  assert.equal(await page.locator("[data-cheat]").count(), expected.length);
  await screenshot(page, "silent-gavel-tricks.png");
  assert.deepEqual(page.errors, []);
});

test("the 3D opening draws, and the words stay reachable", async (t) => {
  // Drawn in software here. Visitors without a graphics chip get the plain opening instead.
  const drawn = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  t.after(() => drawn.close());
  const page = await drawn.newPage({ viewport: { width: 900, height: 600 }, reducedMotion: "reduce" });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(url + "?world=on");
  await page.locator("#hero.ready").waitFor();
  assert.equal(await page.getByRole("button", { name: "Play motion" }).isVisible(), true);
  await page.evaluate(() => { const hero = document.getElementById("hero"); scrollTo(0, hero.offsetHeight - innerHeight); });
  await page.locator('#hero[data-part="sold"]').waitFor();
  await page.evaluate(() => scrollTo(0, 0));
  await page.getByRole("link", { name: "Run a practice one" }).click();
  await page.waitForFunction(() => Math.abs(document.getElementById("try").getBoundingClientRect().top) < 60);
  assert.deepEqual(errors, []);
});
