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

const click = (page, name) => page.getByRole("button", { name, exact: true }).click();
const says = (page, text) => page.locator("#status").getByText(text).waitFor();
const guess = (page) => page.locator("#guess").innerText();
const shape = (page) => page.locator("#envelope").getAttribute("class");

async function screenshot(page, filename) {
  if (screenshots) await page.screenshot({ path: join(screenshots, filename), fullPage: true });
}

async function open(options) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 }, ...options });
  page.errors = [];
  page.asked = [];
  page.on("pageerror", (error) => page.errors.push(error.message));
  page.on("request", (request) => page.asked.push(request.url()));
  await page.goto(url);
  await page.locator("#letter:enabled").waitFor();
  return page;
}

test("the landlord gets a yes for what you meet, nothing for what you don't, and the page shows what they can work out", async (t) => {
  const page = await open();
  t.after(() => page.close());
  await page.getByLabel("Yearly pay").fill("72000");
  await page.getByLabel("Time in the job").fill("14");
  assert.equal(await guess(page), "Nothing yet.");
  await click(page, "Send the answer");
  await says(page, "Sent. The landlord sees one word");
  assert.match(await shape(page), /\byes\b.*\bsent\b/);
  assert.equal(await guess(page), "You earn 50,000 or more.");
  await screenshot(page, "01-yes.png");

  await page.getByLabel("Do you earn at least").fill("80000");
  await click(page, "Send the answer");
  await says(page, "nothing was sent");
  assert.match(await shape(page), /\bno\b/);
  assert.doesNotMatch(await shape(page), /\bsent\b/);
  assert.equal(await guess(page), "You earn 50,000 or more, and probably less than 80,000.");
  await screenshot(page, "02-no.png");

  // Time in the job is its own question, and the pay answers say nothing about it.
  await page.getByText("Your time there").click();
  assert.equal(await guess(page), "Nothing yet.");
  await click(page, "Send the answer");
  await says(page, "nothing was sent");
  await page.getByLabel("Have you been there at least").fill("14");
  await click(page, "Send the answer");
  await says(page, "Sent. The landlord sees one word");
  assert.equal(await guess(page), "You have been there 14 months or more, and probably less than 24 months.");

  // A different payslip is a different person to the contract, so the guesses start again.
  await page.getByLabel("Yearly pay").fill("30000");
  assert.equal(await guess(page), "Nothing yet.");
  assert.deepEqual(page.errors, []);
  assert.ok(page.asked.every((request) => request.startsWith(url)), "the page made an outside request");
});

test("every way to fool the landlord fails on the contract", async (t) => {
  const page = await open();
  t.after(() => page.close());
  const cards = page.locator("[data-cheat]");
  for (const [name, outcome, stamp] of [["Give yourself a raise", "a different payslip", "Return to sender"], ["Answer an easier question", "still open", "Wrong question"], ["Let the boss answer", "own device", "Return to sender"],
    ["Use an old payslip", "off the list", "Return to sender"], ["Send it twice", "Each question takes", "Return to sender"], ["Wait too long", "out of date", "Return to sender"]]) {
    await click(page, `Try it: ${name}`);
    const card = cards.filter({ hasText: name });
    await card.getByText(outcome).waitFor();
    assert.equal(await card.locator(".returned").innerText(), stamp);
  }
  assert.equal(await page.locator("[data-cheat].came-back").count(), await cards.count());
  await screenshot(page, "03-fool.png");
  assert.deepEqual(page.errors, []);
});

test("a narrow phone fits, the keyboard works and the addresses are exact", async (t) => {
  const page = await open({ viewport: { width: 320, height: 800 }, isMobile: true, hasTouch: true, reducedMotion: "reduce" });
  t.after(() => page.close());
  await page.keyboard.press("Tab");
  assert.match(await page.locator(":focus").textContent(), /^Skip/);
  await page.getByRole("button", { name: "Send the answer" }).focus();
  await page.keyboard.press("Enter");
  await says(page, "Sent. The landlord sees one word");
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
  await screenshot(page, "04-phone.png");
  assert.deepEqual(await page.locator("footer p").allTextContents(), [
    "Cardano (ADA): addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
    "Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
    "@kshot9000 · Independent builder — not affiliated with the Midnight Foundation or IOG.",
  ]);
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
  await page.locator('#hero[data-part="window"]').waitFor();
  await page.evaluate(() => scrollTo(0, 0));
  await page.getByRole("link", { name: "Write your own payslip" }).click();
  await page.waitForFunction(() => Math.abs(document.getElementById("try").getBoundingClientRect().top) < 60);
  assert.deepEqual(errors, []);
});
