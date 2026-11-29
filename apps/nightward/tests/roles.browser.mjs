import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { chromium } from "playwright";
import { preview } from "vite";

let server;
let browser;
let url;
const screenshots = process.env.NIGHTWARD_SCREENSHOTS;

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

async function grantAlice(page) {
  await role(page, "Issuer");
  await click(page, "Grant Alice's consent");
  await message(page, "Alice's consent granted in the simulated ledger.");
  assert.equal(await page.locator("#alice-status").textContent(), "Active");
}

async function grantBob(page) {
  await role(page, "Issuer");
  await click(page, "Grant Bob's consent");
  await message(page, "Bob's consent granted in the simulated ledger.");
  assert.equal(await page.locator("#bob-status").textContent(), "Active");
}

async function newChallenge(page) {
  await role(page, "Buyer–Auditor");
  await click(page, "New challenge");
  await message(page, "Fresh challenge issued.");
}

test("Alice presents in scope once, and replay of the same challenge is rejected", async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  const errors = [];
  const requests = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => requests.push(request.url()));
  try {
    await page.goto(url);
    await grantAlice(page);
    await screenshot(page, "01-simulated-issuer.png");
    await newChallenge(page);

    await role(page, "Donor");
    await click(page, "Present as Alice");
    await message(page, "Consent proven for this challenge.");
    assert.equal(await page.locator("#presentations").textContent(), "1");
    await screenshot(page, "02-simulated-donor.png");

    await click(page, "Present as Alice");
    await message(page, "already been used");
    assert.equal(await page.locator("#presentations").textContent(), "1");
    assert.deepEqual(errors, []);
    assert.ok(requests.every((request) => request.startsWith(url)), "simulator made an external request");
  } finally {
    await page.close();
  }
});

test("an out-of-scope present is rejected and the same challenge stays answerable in scope", async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  try {
    await page.goto(url);
    await grantAlice(page);
    await newChallenge(page);

    await role(page, "Donor");
    await click(page, "Present as Alice — out of scope");
    await message(page, "does not cover the asked purpose");
    assert.equal(await page.locator("#presentations").textContent(), "0");

    await click(page, "Present as Alice");
    await message(page, "Consent proven for this challenge.");
    assert.equal(await page.locator("#presentations").textContent(), "1");
  } finally {
    await page.close();
  }
});

test("a licence is recorded for Alice and an audit presentation is recorded for Bob", async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  try {
    await page.goto(url);
    await grantAlice(page);
    await grantBob(page);
    assert.equal(await page.locator("#granted").textContent(), "2");
    await newChallenge(page);

    await click(page, "Record licence as Alice");
    await message(page, "Licence recorded for Alice in the simulated ledger");
    assert.equal(await page.locator("#licences").textContent(), "1");

    await newChallenge(page);
    await click(page, "Audit presentation as Bob");
    await message(page, "Audit presentation proven for this challenge.");
    assert.equal(await page.locator("#audits").textContent(), "1");
    await screenshot(page, "03-simulated-buyer-auditor.png");
  } finally {
    await page.close();
  }
});

test("no requests leave the page origin and there are no page errors", async () => {
  const page = await browser.newPage({ viewport: { width: 360, height: 900 }, isMobile: true, hasTouch: true });
  const errors = [];
  const requests = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => requests.push(request.url()));
  try {
    await page.goto(url);
    await page.keyboard.press("Tab");
    assert.equal(await page.locator(":focus").textContent(), "Skip to workspace");
    await page.getByRole("button", { name: "Donor", exact: true }).focus();
    await page.keyboard.press("Enter");
    assert.equal(await page.getByRole("button", { name: "Donor", exact: true }).getAttribute("aria-pressed"), "true");
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    const footer = await page.locator("footer p").allTextContents();
    assert.deepEqual(footer, [
      "Cardano (ADA): addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
      "Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
      "@kshot9000 · Independent builder — not affiliated with the Midnight Foundation or IOG.",
    ]);
    assert.deepEqual(errors, []);
    assert.ok(requests.every((request) => request.startsWith(url)), "simulator made an external request");
    await screenshot(page, "04-simulated-donor-mobile.png");
  } finally {
    await page.close();
  }
});
