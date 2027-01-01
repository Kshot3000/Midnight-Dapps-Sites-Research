import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { chromium } from "playwright";
import { preview } from "vite";

let server;
let browser;
let url;
const screenshots = process.env.ESCROW_SCREENSHOTS;

before(async () => {
  server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
  const { port } = server.httpServer.address();
  url = `http://127.0.0.1:${port}/`;
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  if (screenshots) await mkdir(screenshots, { recursive: true });
});

after(async () => {
  await browser?.close();
  await server?.close();
});

function role(page, name) {
  return page.getByRole("button", { name, exact: true }).click();
}

function click(page, name) {
  return page.getByRole("button", { name, exact: true }).click();
}

function message(page, text) {
  return page.getByText(text, { exact: false }).waitFor({ state: "visible" });
}

async function screenshot(page, filename) {
  if (screenshots) await page.screenshot({ path: join(screenshots, filename), fullPage: true });
}

async function createdFunded(page) {
  await role(page, "Client");
  await click(page, "Create simulated escrow");
  await message(page, "Simulated escrow created.");
  assert.equal(await page.locator("#phase").textContent(), "Open");
  await click(page, "Fund escrow");
  await message(page, "Escrow funded in the simulated ledger.");
  assert.equal(await page.locator("#phase").textContent(), "Funded");
}

test("client and freelancer run the lifecycle to a release, and release is terminal", async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  const errors = [];
  const requests = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => requests.push(request.url()));
  try {
    await page.goto(url);
    await createdFunded(page);
    await screenshot(page, "01-simulated-client.png");
    await click(page, "Fund escrow");
    await message(page, "Escrow is not open");

    await role(page, "Freelancer");
    await click(page, "Claim delivery");
    await message(page, "Delivery claimed in the simulated ledger.");
    assert.equal(await page.locator("#phase").textContent(), "Delivered");
    await screenshot(page, "02-simulated-freelancer.png");
    await click(page, "Claim delivery");
    await message(page, "Escrow is not funded");

    await role(page, "Client");
    await click(page, "Release to the freelancer");
    await message(page, "Delivery accepted.");
    assert.equal(await page.locator("#phase").textContent(), "Released");
    await click(page, "Settle after a missed deadline");
    await page.locator("#client-status", { hasText: "Escrow has nothing to settle" }).waitFor({ state: "visible" });
    assert.equal(await page.locator("#phase").textContent(), "Released");
    assert.deepEqual(errors, []);
    assert.ok(requests.every((request) => request.startsWith(url)), "simulator made an external request");

    await page.reload();
    await page.getByRole("button", { name: "Create simulated escrow" }).waitFor();
    await page.waitForFunction(() => document.getElementById("phase").textContent === "Not created");
  } finally {
    await page.close();
  }
});

test("a dispute is resolved only by the arbiter, and the timer refund path opens at the delivery deadline", async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  try {
    await page.goto(url);
    await createdFunded(page);

    await role(page, "Arbiter");
    await click(page, "Resolve to refund");
    await message(page, "Escrow is not disputed");
    await screenshot(page, "03-simulated-arbiter.png");

    await role(page, "Freelancer");
    await click(page, "Dispute as freelancer");
    await message(page, "Escrow disputed by the freelancer.");
    assert.equal(await page.locator("#phase").textContent(), "Disputed");

    await role(page, "Arbiter");
    await click(page, "Resolve to refund");
    await message(page, "Dispute resolved to refund");
    assert.equal(await page.locator("#phase").textContent(), "Refunded");

    // Timer path on a fresh session: no delivery by the delivery deadline.
    await page.reload();
    await page.getByRole("button", { name: "Create simulated escrow" }).waitFor();
    await createdFunded(page);
    await click(page, "Settle after a missed deadline");
    await message(page, "Delivery deadline has not passed");
    await click(page, "Advance simulated time");
    await page.waitForFunction(() => document.getElementById("time").textContent === "100");
    await click(page, "Settle after a missed deadline");
    await message(page, "Escrow refunded in the simulated ledger.");
    assert.equal(await page.locator("#phase").textContent(), "Refunded");
  } finally {
    await page.close();
  }
});

test("a dispute the arbiter ignores still ends, and late disputes are refused", async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  const next = (text) => page.locator("#next-step", { hasText: text }).waitFor({ state: "visible" });
  try {
    await page.goto(url);
    await createdFunded(page);
    await next("Refunds from 100");
    await click(page, "Dispute as client");
    await next("If they do not, it can refund.");
    await role(page, "Freelancer");
    await click(page, "Claim delivery");
    await next("If they do not, it can release.");
    await role(page, "Client");
    await click(page, "Settle after a missed deadline");
    await message(page, "The arbiter still has time to decide");
    for (const time of ["100", "200", "300"]) {
      await click(page, "Advance simulated time");
      await page.locator("#time", { hasText: time }).waitFor();
    }
    await next("The arbiter ran out of time.");
    await click(page, "Settle after a missed deadline");
    await message(page, "as if nobody had disputed. Escrow released in the simulated ledger.");
    assert.equal(await page.locator("#phase").textContent(), "Released");
    await screenshot(page, "05-simulated-undecided-dispute.png");

    await page.reload();
    await createdFunded(page);
    await click(page, "Advance simulated time");
    await next("It is too late to dispute.");
    await click(page, "Dispute as client");
    await message(page, "Too late to dispute: the delivery deadline has passed");
    assert.equal(await page.locator("#phase").textContent(), "Funded");
  } finally {
    await page.close();
  }
});

test("either side can end a dispute by giving in, without the arbiter", async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  try {
    await page.goto(url);
    await role(page, "Freelancer");
    await click(page, "Refund the client");
    await message(page, "Create a simulated escrow first.");
    await createdFunded(page);
    await click(page, "Release to the freelancer");
    await message(page, "Escrow has no delivery to accept");
    await click(page, "Dispute as client");
    await message(page, "Either side can give in sooner.");
    await role(page, "Freelancer");
    await click(page, "Refund the client");
    await message(page, "You gave in and ended the dispute. Escrow refunded");
    assert.equal(await page.locator("#phase").textContent(), "Refunded");
    await screenshot(page, "06-simulated-freelancer-gives-in.png");
    await page.setViewportSize({ width: 390, height: 844 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    await screenshot(page, "07-simulated-freelancer-gives-in-mobile.png");

    await page.reload();
    await createdFunded(page);
    await role(page, "Freelancer");
    await click(page, "Claim delivery");
    await role(page, "Client");
    await click(page, "Dispute as client");
    await message(page, "Escrow disputed by the client.");
    await click(page, "Release to the freelancer");
    await message(page, "You gave in and ended the dispute. Escrow released");
    assert.equal(await page.locator("#phase").textContent(), "Released");

    await page.reload();
    await createdFunded(page);
    await role(page, "Freelancer");
    await click(page, "Refund the client");
    await message(page, "You handed the job back. Escrow refunded");
  } finally {
    await page.close();
  }
});

test("both sides can agree a split, and the ledger panel never shows the numbers", async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  try {
    await page.goto(url);
    await createdFunded(page);
    await click(page, "Dispute as client");
    await message(page, "Escrow disputed by the client.");
    await page.locator("#client-share").fill("500");
    await click(page, "Offer split");
    await message(page, "A split must leave both sides something");
    await page.locator("#client-share").fill("");
    await click(page, "Offer split");
    await message(page, "Enter the freelancer's share as a whole number.");
    await page.locator("#client-share").fill("200");
    await click(page, "Offer split");
    await message(page, "Your open offer: 200 to the freelancer, 300 back to the client");
    assert.equal(await page.getByRole("button", { name: "Accept split" }).count(), 0);
    await click(page, "Withdraw offer");
    await message(page, "Offer withdrawn.");
    assert.equal(await page.locator("#split-offer").textContent(), "None");
    await click(page, "Offer split");
    await message(page, "Split offered.");

    // A counter-offer replaces the first one.
    await role(page, "Freelancer");
    await message(page, "The client offers: 200 to the freelancer");
    await page.locator("#freelancer-share").fill("350");
    await click(page, "Offer split");
    await message(page, "Your open offer: 350 to the freelancer, 150 back to the client");
    assert.equal(await page.locator("#split-offer").textContent(), "From the freelancer");

    await role(page, "Client");
    await message(page, "The freelancer offers: 350 to the freelancer");
    assert.equal(await page.locator("#client-status").textContent(), "", "the replaced offer's message is gone");
    await screenshot(page, "08-simulated-split-offer.png");
    await page.setViewportSize({ width: 390, height: 844 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    await screenshot(page, "09-simulated-split-offer-mobile.png");
    await click(page, "Accept split");
    await message(page, "Split agreed: 350 to the freelancer, 150 back to the client.");
    assert.equal(await page.locator("#phase").textContent(), "Split");
    assert.doesNotMatch(await page.locator(".context").first().textContent(), /350|150/);
    await click(page, "Release to the freelancer");
    await message(page, "Escrow has no delivery to accept");
  } finally {
    await page.close();
  }
});

test("a narrow viewport keeps roles keyboard-accessible and attribution text exact", async () => {
  const page = await browser.newPage({ viewport: { width: 360, height: 900 }, isMobile: true, hasTouch: true });
  try {
    await page.goto(url);
    await page.keyboard.press("Tab");
    assert.equal(await page.locator(":focus").textContent(), "Skip to workspace");
    await page.getByRole("button", { name: "Arbiter", exact: true }).focus();
    await page.keyboard.press("Enter");
    assert.equal(await page.getByRole("button", { name: "Arbiter", exact: true }).getAttribute("aria-pressed"), "true");
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    const footer = await page.locator("footer p").allTextContents();
    assert.deepEqual(footer, [
      "Cardano (ADA): addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
      "Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
      "@kshot9000 · Independent builder — not affiliated with the Midnight Foundation or IOG.",
    ]);
    await screenshot(page, "04-simulated-arbiter-mobile.png");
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
  await page.locator('#hero[data-part="paid"]').waitFor();
  await page.evaluate(() => scrollTo(0, 0));
  await page.getByRole("link", { name: "Try all three sides" }).click();
  await page.waitForFunction(() => Math.abs(document.getElementById("try").getBoundingClientRect().top) < 60);
  assert.deepEqual(errors, []);
});
