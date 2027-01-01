import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { chromium } from "playwright";
import { preview } from "vite";

let server;
let browser;
let url;
const screenshots = process.env.ELIGIBILITY_SCREENSHOTS;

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

async function issueAlice(page) {
  await role(page, "Issuer");
  await click(page, "Issue Alice's credential");
  await message(page, "Alice's credential issued in the simulated ledger.");
  assert.equal(await page.locator("#alice-status").textContent(), "Active");
}

async function newRequest(page) {
  await role(page, "Relying site");
  await click(page, "New request");
  await message(page, "New request made for 21 or higher.");
}

test("a holder who meets the threshold proves it once, and the accepted request cannot be answered again", async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  const errors = [];
  const requests = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => requests.push(request.url()));
  try {
    await page.goto(url);
    await issueAlice(page);
    await screenshot(page, "01-simulated-issuer.png");
    await newRequest(page);

    await role(page, "Holder");
    await click(page, "Present as Alice");
    await message(page, "Accepted in the simulated ledger.");
    assert.equal(await page.locator("#accepted").textContent(), "1");
    await screenshot(page, "02-simulated-holder.png");

    await click(page, "Present as Alice");
    await message(page, "already been answered");
    assert.equal(await page.locator("#accepted").textContent(), "1");
    assert.deepEqual(errors, []);
    // The part below the simulator reads the open contract's public record.
    assert.ok(requests.every((request) => request.startsWith(url) || request.startsWith("https://indexer.preview.midnight.network/")), "simulator made an external request");
  } finally {
    await page.close();
  }
});

test("a holder below the threshold is rejected and the request stays open for a holder who meets it", async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  try {
    await page.goto(url);
    await role(page, "Issuer");
    await click(page, "Issue Bob's credential");
    await message(page, "Bob's credential issued in the simulated ledger.");
    await issueAlice(page);
    await newRequest(page);

    await role(page, "Holder");
    await click(page, "Present as Bob");
    await message(page, "does not meet the threshold");
    assert.equal(await page.locator("#accepted").textContent(), "0");

    await click(page, "Present as Alice");
    await message(page, "Accepted in the simulated ledger.");
    assert.equal(await page.locator("#accepted").textContent(), "1");
  } finally {
    await page.close();
  }
});

test("a holder who lowers the minimum does not satisfy the site", async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  const seen = () => page.locator("#answer").textContent();
  try {
    await page.goto(url);
    await issueAlice(page);
    await click(page, "Issue Bob's credential");
    await message(page, "Bob's credential issued in the simulated ledger.");
    await newRequest(page);
    await role(page, "Holder");
    assert.equal(await page.locator("#asked").textContent(), "https://shop.example asks for 21 or higher");
    await click(page, "Bob lowers the minimum to 10");
    await message(page, "still not answered");
    assert.equal(await page.locator("#accepted").textContent(), "1");
    assert.equal(await seen(), "Not answered");
    await screenshot(page, "05-simulated-lowered-minimum.png");
    await click(page, "Present as Alice");
    await message(page, "Accepted in the simulated ledger.");
    assert.equal(await seen(), "Yes, minimum met");

    // The site sets the minimum: Bob does meet 18.
    await role(page, "Relying site");
    await page.getByLabel("Minimum attribute").selectOption("18");
    await click(page, "New request");
    await message(page, "New request made for 18 or higher.");
    assert.equal(await seen(), "Not answered");
    await role(page, "Holder");
    await click(page, "Present as Bob");
    await message(page, "Accepted in the simulated ledger.");
    assert.equal(await seen(), "Yes, minimum met");
  } finally {
    await page.close();
  }
});

test("the issuer cannot answer as Alice with what it holds, but Alice can", async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  try {
    await page.goto(url);
    await click(page, "Try to answer as Alice");
    await message(page, "The relying site has not made a request yet.");
    assert.match(await page.locator("#alice-key").textContent(), /^[0-9a-f]{16}…$/);
    await newRequest(page);
    await role(page, "Issuer");
    await click(page, "Try to answer as Alice");
    await message(page, "Alice has no active credential to misuse.");
    await issueAlice(page);
    await click(page, "Try to answer as Alice");
    await message(page, "Refused by the contract.");
    assert.equal(await page.locator("#accepted").textContent(), "0");
    assert.equal(await page.locator("#answer").textContent(), "Not answered");
    await screenshot(page, "06-simulated-issuer-refused.png");
    await role(page, "Holder");
    await click(page, "Present as Alice");
    await message(page, "Accepted in the simulated ledger.");
    assert.equal(await page.locator("#answer").textContent(), "Yes, minimum met");
  } finally {
    await page.close();
  }
});

test("revocation and expiry both end presentations", async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  try {
    await page.goto(url);
    await issueAlice(page);
    await click(page, "Revoke Alice's credential");
    await message(page, "Alice's credential revoked in the simulated ledger.");
    assert.equal(await page.locator("#alice-status").textContent(), "Revoked");
    await newRequest(page);
    await role(page, "Holder");
    await click(page, "Present as Alice");
    // Revocation removed Alice's leaf from the active tree, so no active
    // path exists for her credential and the presentation cannot be built.
    await message(page, "No active credential path available");
    assert.equal(await page.locator("#accepted").textContent(), "0");

    await page.reload();
    await page.getByRole("button", { name: "Issue Alice's credential" }).waitFor();
    await issueAlice(page);
    for (let i = 0; i < 4; i += 1) {
      await click(page, "Advance epoch");
      await message(page, "Epoch advanced.");
    }
    assert.equal(await page.locator("#epoch").textContent(), "4");
    await newRequest(page);
    await role(page, "Holder");
    await click(page, "Present as Alice");
    await message(page, "Credential has expired");
    assert.equal(await page.locator("#accepted").textContent(), "0");
    await screenshot(page, "03-simulated-expiry.png");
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
    await page.getByRole("button", { name: "Holder", exact: true }).focus();
    await page.keyboard.press("Enter");
    assert.equal(await page.getByRole("button", { name: "Holder", exact: true }).getAttribute("aria-pressed"), "true");
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    const footer = await page.locator("footer p").allTextContents();
    assert.deepEqual(footer, [
      "Cardano (ADA): addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
      "Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
      "@kshot9000 · Independent builder — not affiliated with the Midnight Foundation or IOG.",
    ]);
    await screenshot(page, "04-simulated-holder-mobile.png");
    await role(page, "Issuer");
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    await screenshot(page, "07-simulated-issuer-mobile.png");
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
  await page.locator('#hero[data-part="yes"]').waitFor();
  await page.evaluate(() => scrollTo(0, 0));
  await page.getByRole("link", { name: "Try the booth" }).click();
  await page.waitForFunction(() => Math.abs(document.getElementById("try").getBoundingClientRect().top) < 60);
  assert.deepEqual(errors, []);
});
