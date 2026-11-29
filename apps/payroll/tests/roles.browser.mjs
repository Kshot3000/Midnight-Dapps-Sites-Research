import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { chromium } from "playwright";
import { preview } from "vite";

let server;
let browser;
let url;
const screenshots = process.env.PAYROLL_SCREENSHOTS;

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

async function newChallenge(page) {
  await role(page, "Verifier");
  await click(page, "New challenge");
  await message(page, "Fresh challenge issued.");
}

test("a holder who meets the salary threshold proves it once, and the accepted challenge cannot be replayed", async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  const errors = [];
  const requests = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => requests.push(request.url()));
  try {
    await page.goto(url);
    await issueAlice(page);
    await screenshot(page, "01-simulated-issuer.png");
    await newChallenge(page);

    await role(page, "Holder");
    await click(page, "Present Alice's salary proof");
    await message(page, "Salary threshold proven for this challenge.");
    assert.equal(await page.locator("#accepted").textContent(), "1");
    await screenshot(page, "02-simulated-holder.png");

    await click(page, "Present Alice's salary proof");
    await message(page, "already been used");
    assert.equal(await page.locator("#accepted").textContent(), "1");
    assert.deepEqual(errors, []);
    assert.ok(requests.every((request) => request.startsWith(url)), "simulator made an external request");
  } finally {
    await page.close();
  }
});

test("a holder below both thresholds is rejected and the challenge stays unconsumed; tenure proves separately", async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  try {
    await page.goto(url);
    await role(page, "Issuer");
    await click(page, "Issue Bob's credential");
    await message(page, "Bob's credential issued in the simulated ledger.");
    await issueAlice(page);
    await newChallenge(page);

    await role(page, "Holder");
    await click(page, "Present Bob's salary proof");
    await message(page, "Salary does not meet the threshold");
    assert.equal(await page.locator("#accepted").textContent(), "0");
    await click(page, "Present Bob's tenure proof");
    await message(page, "Tenure does not meet the threshold");
    assert.equal(await page.locator("#accepted").textContent(), "0");

    await click(page, "Present Alice's tenure proof");
    await message(page, "Tenure threshold proven for this challenge.");
    assert.equal(await page.locator("#accepted").textContent(), "1");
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
    await newChallenge(page);
    await role(page, "Holder");
    await click(page, "Present Alice's salary proof");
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
    await newChallenge(page);
    await role(page, "Holder");
    await click(page, "Present Alice's salary proof");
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
  } finally {
    await page.close();
  }
});
