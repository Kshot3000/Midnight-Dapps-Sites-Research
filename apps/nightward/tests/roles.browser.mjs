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

async function newRequest(page, { kind = "criteria", scope = "1" } = {}) {
  await role(page, "Buyer–Auditor");
  await page.getByLabel("Ask for", { exact: true }).selectOption(kind);
  await page.getByLabel("Scope", { exact: true }).selectOption(scope);
  await click(page, "New request");
  await message(page, "New request made for");
}

test("Alice answers in scope once, and the answer cannot be replayed", async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  const errors = [];
  const requests = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => requests.push(request.url()));
  try {
    await page.goto(url);
    await grantAlice(page);
    await screenshot(page, "01-simulated-issuer.png");
    await newRequest(page);

    await role(page, "Donor");
    await message(page, "https://research.example asks for a yes or no: does consent cover AI training with cohort A?");
    await click(page, "Answer as Alice");
    await message(page, "Accepted in the simulated ledger.");
    assert.equal(await page.locator("#presentations").textContent(), "1");
    assert.equal(await page.locator("#answer").textContent(), "Yes, consent covers it");
    await screenshot(page, "02-simulated-donor.png");

    await click(page, "Answer as Alice");
    await message(page, "already been answered");
    assert.equal(await page.locator("#presentations").textContent(), "1");
    assert.deepEqual(errors, []);
    assert.ok(requests.every((request) => request.startsWith(url)), "simulator made an external request");
  } finally {
    await page.close();
  }
});

test("an out-of-scope answer is rejected, and answering another question does not satisfy the asker", async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  try {
    await page.goto(url);
    await grantAlice(page);
    await grantBob(page);
    for (const [scope, wrong, right] of [["2", "Alice", "Bob"], ["1", "Bob", "Alice"]]) {
      await newRequest(page, { scope });
      await role(page, "Donor");
      const accepted = Number(await page.locator("#presentations").textContent());
      await click(page, "Answer as " + wrong);
      await message(page, "does not cover the asked purpose");
      assert.equal(await page.locator("#presentations").textContent(), String(accepted));

      await click(page, "Answer a different question");
      await message(page, wrong + " answered about");
      await message(page, "is still not answered.");
      assert.equal(await page.locator("#presentations").textContent(), String(accepted + 1));
      assert.equal(await page.locator("#answer").textContent(), "Not answered");
      if (scope === "2") await screenshot(page, "05-simulated-different-question.png");

      await click(page, "Answer as " + right);
      await message(page, "Accepted in the simulated ledger.");
      assert.equal(await page.locator("#answer").textContent(), "Yes, consent covers it");
    }
  } finally {
    await page.close();
  }
});

test("a licence is recorded for Alice and an audit answer is recorded for Bob", async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  try {
    await page.goto(url);
    await grantAlice(page);
    await grantBob(page);
    assert.equal(await page.locator("#granted").textContent(), "2");
    await newRequest(page, { kind: "licence" });
    await role(page, "Donor");
    await message(page, "asks for a licence for AI training with cohort A, payment 250");
    await click(page, "Answer as Alice");
    await message(page, "Licence recorded in the simulated ledger");
    assert.equal(await page.locator("#licences").textContent(), "1");

    await newRequest(page, { kind: "audit", scope: "2" });
    await screenshot(page, "03-simulated-buyer-auditor.png");
    await role(page, "Donor");
    await click(page, "Answer as Bob");
    await message(page, "Accepted in the simulated ledger.");
    assert.equal(await page.locator("#audits").textContent(), "1");
  } finally {
    await page.close();
  }
});

test("Alice takes back her own consent and can no longer answer, while Bob still can", async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  try {
    await page.goto(url);
    await role(page, "Donor");
    await click(page, "Withdraw Alice's consent");
    await message(page, "No consent was granted for this donor and scope");
    await grantAlice(page);
    await grantBob(page);
    await newRequest(page);
    await role(page, "Donor");
    await click(page, "Withdraw Alice's consent");
    await message(page, "Alice took back their consent without the issuer.");
    assert.equal(await page.locator("#alice-status").textContent(), "Ended");
    assert.equal(await page.locator("#bob-status").textContent(), "Active");
    await screenshot(page, "06-simulated-withdrawal.png");
    await click(page, "Answer as Alice");
    await message(page, "This donor has no active consent.");
    assert.equal(await page.locator("#answer").textContent(), "Not answered");
    await newRequest(page, { scope: "2" });
    await role(page, "Donor");
    await click(page, "Answer as Bob");
    await message(page, "Accepted in the simulated ledger.");
  } finally {
    await page.close();
  }
});

test("the issuer cannot answer as Alice with what it holds, but Alice can", async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  try {
    await page.goto(url);
    await click(page, "Try to answer as Alice");
    await message(page, "Nobody has asked yet.");
    assert.match(await page.locator("#alice-key").textContent(), /^[0-9a-f]{16}…$/);
    await newRequest(page);
    await role(page, "Issuer");
    await click(page, "Try to answer as Alice");
    await message(page, "Alice has no active consent to misuse.");
    await grantAlice(page);
    await click(page, "Try to answer as Alice");
    await message(page, "Refused by the contract.");
    assert.equal(await page.locator("#presentations").textContent(), "0");
    assert.equal(await page.locator("#answer").textContent(), "Not answered");
    await screenshot(page, "07-simulated-issuer-refused.png");
    await role(page, "Donor");
    await click(page, "Answer as Alice");
    await message(page, "Accepted in the simulated ledger.");
    assert.equal(await page.locator("#answer").textContent(), "Yes, consent covers it");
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
    for (const name of ["Issuer", "Buyer–Auditor", "Donor"]) {
      await role(page, name);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), name + " fits a phone");
    }
    const footer = await page.locator("footer p").allTextContents();
    assert.deepEqual(footer, [
      "Cardano (ADA): addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
      "Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
      "@kshot9000 · Independent builder — not affiliated with the Midnight Foundation or IOG.",
    ]);
    assert.deepEqual(errors, []);
    assert.ok(requests.every((request) => request.startsWith(url)), "simulator made an external request");
    await role(page, "Issuer");
    await screenshot(page, "08-simulated-issuer-mobile.png");
    await role(page, "Donor");
    await screenshot(page, "04-simulated-donor-mobile.png");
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
  await page.locator('#hero[data-part="back"]').waitFor();
  await page.evaluate(() => scrollTo(0, 0));
  await page.getByRole("link", { name: "Try it from all three sides" }).click();
  await page.waitForFunction(() => Math.abs(document.getElementById("try").getBoundingClientRect().top) < 60);
  assert.deepEqual(errors, []);
});
