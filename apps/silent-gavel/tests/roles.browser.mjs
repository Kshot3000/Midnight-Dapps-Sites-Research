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

function action(page, name) {
  return page.getByRole("button", { name, exact: true }).click();
}

async function expectStatus(page, text) {
  await page.getByRole("status").filter({ hasText: text }).waitFor();
}

async function screenshot(page, name) {
  if (screenshots) await page.screenshot({ path: join(screenshots, name), fullPage: true });
}

async function commit(page, amount) {
  await page.getByLabel("Bid in demo credits").fill(amount);
  await action(page, "Commit demo bid");
  await expectStatus(page, "Bid commitment recorded");
}

async function open(page, slot) {
  await page.getByLabel("Local bidder receipt").selectOption(String(slot));
  await action(page, "Open selected bid");
  await expectStatus(page, "Bid " + (slot + 1) + " opened.");
}

async function finalize(page) {
  await action(page, "Auctioneer");
  await action(page, "Advance to close");
  await expectStatus(page, "The opening window is closed.");
  await action(page, "Finalize auction");
  await expectStatus(page, "Auction finalized.");
  await action(page, "Observer");
}

test("three roles resolve a tied auction and forfeit the highest unopened bid", async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  const requests = [];
  const errors = [];
  page.on("request", (request) => requests.push(request.url()));
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    await page.goto(url);
    await page.getByRole("button", { name: "Create auction" }).waitFor();
    await page.locator(".hero img").evaluate((img) => img.decode());
    await page.keyboard.press("Tab");
    assert.equal(await page.evaluate(() => document.activeElement.textContent), "Skip to auction workspace");
    await page.keyboard.press("Enter");
    assert.equal(await page.evaluate(() => document.activeElement.id), "main");

    await screenshot(page, "silent-gavel-auctioneer-desktop.png");
    await action(page, "Create auction");
    await expectStatus(page, "Auction created");
    await action(page, "Bidder");
    await commit(page, "92");
    await commit(page, "92");
    await commit(page, "99");
    assert.equal(await page.locator("#receipt-amount").innerText(), "99 demo credits");
    assert.match(await page.locator("#receipt-commitment").innerText(), /^[0-9a-f]{64}$/);
    await screenshot(page, "silent-gavel-bidder-desktop.png");

    await action(page, "Observer");
    assert.equal(await page.evaluate(() => document.activeElement.id), "observer-title");
    assert.equal(await page.locator("#ledger-bids li").count(), 3);
    assert.doesNotMatch(await page.locator("#observer").innerText(), /(?:92|99) demo credits/);
    await action(page, "Auctioneer");
    await action(page, "Advance to opening");
    await expectStatus(page, "The opening window is active.");
    await action(page, "Bidder");
    await open(page, 1);
    await open(page, 0);
    assert.equal(await page.getByRole("button", { name: "Commit demo bid" }).isVisible(), false);
    await action(page, "Auctioneer");
    const inbox = page.locator("#inbox-list li");
    assert.deepEqual(await inbox.allInnerTexts().then((rows) => rows.map((row) => row.replace(/\s+/g, " "))),
      ["Bid 1 92 demo credits", "Bid 2 92 demo credits"]);
    await screenshot(page, "silent-gavel-opened-bids-desktop.png");

    await finalize(page);
    assert.equal(await page.locator("#result").innerText(), "Bid 1 won at 92 demo credits.");
    assert.match(await page.locator("#ledger-bids li").nth(2).innerText(), /Forfeited/);
    assert.equal(await page.locator("#forfeited-count").innerText(), "1");
    assert.doesNotMatch(await page.locator("#observer").innerText(), /99 demo credits/);
    await screenshot(page, "silent-gavel-observer-desktop.png");
    assert.deepEqual(errors, []);
    assert.ok(requests.every((request) => request.startsWith(url)));
  } finally {
    await page.close();
  }
});

test("mobile can review no-winner and clear receipts on reset", async () => {
  const page = await browser.newPage({ viewport: { width: 320, height: 850 }, isMobile: true, hasTouch: true });
  try {
    await page.goto(url);
    await action(page, "Create auction");
    await expectStatus(page, "Auction created");
    await action(page, "Bidder");
    await commit(page, "69");
    await action(page, "Auctioneer");
    await action(page, "Advance to opening");
    await expectStatus(page, "The opening window is active.");
    await action(page, "Bidder");
    await open(page, 0);
    await finalize(page);
    assert.match(await page.locator("#result").innerText(), /^No winner/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await screenshot(page, "silent-gavel-observer-mobile.png");

    await action(page, "Auctioneer");
    await action(page, "Reset simulation");
    await expectStatus(page, "Simulation reset.");
    assert.equal(await page.locator("#receipt-amount").textContent(), "");
    assert.equal(await page.locator("#count").innerText(), "0 / 8");
    assert.equal(await page.getByRole("button", { name: "Create auction" }).isVisible(), true);
  } finally {
    await page.close();
  }
});

test("bidders can end an auction the auctioneer never finalized", async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 850 }, isMobile: true, hasTouch: true });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    await page.goto(url);
    await action(page, "Create auction");
    await expectStatus(page, "Auction created");
    await action(page, "Bidder");
    await commit(page, "88");
    await action(page, "Auctioneer");
    await action(page, "Advance to opening");
    await expectStatus(page, "The opening window is active.");
    await action(page, "Bidder");
    await open(page, 0);
    await action(page, "Auctioneer");
    await action(page, "Advance to close");
    await expectStatus(page, "The opening window is closed.");
    await screenshot(page, "silent-gavel-ready-mobile.png");
    await action(page, "Miss the finalize deadline");
    await expectStatus(page, "The finalize deadline has passed.");
    assert.equal(await page.getByRole("button", { name: "Finalize auction" }).isVisible(), false);
    await action(page, "Bidder");
    await screenshot(page, "silent-gavel-late-mobile.png");
    await action(page, "Cancel the auction");
    await expectStatus(page, "Auction cancelled.");
    await action(page, "Observer");
    assert.match(await page.locator("#result").innerText(), /^Cancelled with no winner/);
    // A whole number: the random commitment can hold the digits 88 too.
    assert.doesNotMatch(await page.locator("#observer").innerText(), /\b88\b/);
    assert.equal(await page.locator("#forfeited-count").innerText(), "0");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    await screenshot(page, "silent-gavel-cancelled-mobile.png");
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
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
  await page.getByRole("link", { name: "Run a practice auction" }).click();
  await page.waitForFunction(() => Math.abs(document.getElementById("try").getBoundingClientRect().top) < 60);
  assert.deepEqual(errors, []);
});
