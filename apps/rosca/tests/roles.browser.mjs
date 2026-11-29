import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { chromium } from "playwright";
import { preview } from "vite";

let server;
let browser;
let url;
const screenshots = process.env.ROSCA_SCREENSHOTS;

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

async function joinAll(page) {
  await role(page, "Members");
  for (const name of ["Ada", "Bo", "Cy"]) {
    await click(page, "Join as " + name);
    await message(page, name + " joined the circle");
  }
  assert.equal(await page.locator("#joined").textContent(), "3");
}

async function startCircle(page) {
  await role(page, "Organizer");
  await click(page, "Start circle");
  await message(page, "Circle started. Round 1 is open");
}

async function playRound(page, receiver) {
  await role(page, "Members");
  for (const name of ["Ada", "Bo", "Cy"]) {
    await click(page, "Contribute as " + name);
    await message(page, name + " contributed 10 units");
  }
  assert.equal(await page.locator("#contributions").textContent(), "3");
  await role(page, "Draw & payout");
  for (const name of ["Ada", "Bo", "Cy"]) {
    await click(page, "Commit draw as " + name);
    await message(page, name + " committed a draw seed");
  }
  for (const name of ["Ada", "Bo", "Cy"]) {
    await click(page, "Reveal draw as " + name);
    await message(page, name + " revealed their draw seed");
  }
  await click(page, "Run draw");
  await message(page, "Draw complete. This round's receiver is " + receiver);
  assert.equal(await page.locator("#receiver").textContent(), receiver);
  await click(page, "Claim pot");
}

test("a full three-round circle pays each member once and completes", async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  const errors = [];
  const requests = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => requests.push(request.url()));
  try {
    await page.goto(url);
    await joinAll(page);
    await screenshot(page, "01-simulated-members.png");
    await startCircle(page);

    // Fixed demo seeds (Ada 30, Bo 20, Cy 10): Ada wins round 1, then
    // already-paid members are skipped, so Bo wins round 2 and Cy round 3.
    await playRound(page, "Ada");
    await message(page, "Pot claimed by this round's receiver. Round 2 is now open.");
    assert.equal(await page.locator("#paid").textContent(), "1");
    assert.equal(await page.locator("#ada-status").textContent(), "Paid");
    await screenshot(page, "02-simulated-round-1.png");

    await playRound(page, "Bo");
    await message(page, "Pot claimed by this round's receiver. Round 3 is now open.");
    assert.equal(await page.locator("#paid").textContent(), "2");

    await playRound(page, "Cy");
    await message(page, "Final pot claimed. The circle is complete");
    assert.equal(await page.locator("#paid").textContent(), "3");
    assert.equal(await page.locator("#total-paid").textContent(), "90");
    assert.equal(await page.locator("#round").textContent(), "Complete");
    await screenshot(page, "03-simulated-complete.png");

    assert.deepEqual(errors, []);
    assert.ok(requests.every((request) => request.startsWith(url)), "simulator made an external request");
  } finally {
    await page.close();
  }
});

test("a second contribution in the same round is rejected and the round count does not move", async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  try {
    await page.goto(url);
    await joinAll(page);
    await startCircle(page);
    await role(page, "Members");
    await click(page, "Contribute as Ada");
    await message(page, "Ada contributed 10 units");
    await click(page, "Contribute as Ada");
    await message(page, "already contributed this round");
    assert.equal(await page.locator("#contributions").textContent(), "1");
  } finally {
    await page.close();
  }
});

test("the circle cannot start before two members join, and contributions wait for the start", async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  try {
    await page.goto(url);
    await role(page, "Organizer");
    await click(page, "Start circle");
    await message(page, "Circle needs at least two members");
    await role(page, "Members");
    await click(page, "Join as Ada");
    await message(page, "Ada joined the circle");
    await click(page, "Contribute as Ada");
    await message(page, "not in a contribution round");
    assert.equal(await page.locator("#contributions").textContent(), "0");
  } finally {
    await page.close();
  }
});
