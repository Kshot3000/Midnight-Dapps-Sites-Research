import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { chromium } from "playwright";
import { preview } from "vite";

let server;
let browser;
let url;
const screenshots = process.env.NIGHTPASS_SCREENSHOTS;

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
const says = (page, text) => page.locator("#night-status").getByText(text).waitFor();
const real = (page) => click(page, "Show your pass at members.example");
const fake = (page) => click(page, "Show your pass at members-login.example");
const count = (page, id) => page.locator(id).textContent();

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
  await page.getByRole("button", { name: "Get a pass", disabled: false }).waitFor();
  return page;
}

test("the real door opens, the copycat gets nothing, and a pass runs out", async (t) => {
  const page = await open();
  t.after(() => page.close());
  assert.equal(await page.getByRole("button", { name: "Show your pass at members.example" }).isDisabled(), true);
  await click(page, "Get a pass");
  await says(page, "It works for two nights.");
  assert.equal(await count(page, "#active"), "1");

  await real(page);
  await says(page, "Open. The door knows a working pass answered");
  assert.match(await page.locator("#door-real").getAttribute("class"), /\bopen\b/);
  assert.equal(await count(page, "#accepted"), "1");
  await screenshot(page, "01-open.png");

  // The copycat passes the real door's question on. Its answer is recorded, and the real door still has none.
  await fake(page);
  await says(page, "Every answer is made for one address.");
  assert.match(await page.locator("#door-real").getAttribute("class"), /\bshut\b/);
  assert.equal(await count(page, "#accepted"), "2");
  assert.equal(await page.locator("#door-real .asks i").innerHTML(), await page.locator("#door-fake .asks i").innerHTML());
  await screenshot(page, "02-copycat.png");

  for (const night of ["1", "2", "3"]) {
    await click(page, "Next night");
    await page.waitForFunction((value) => document.getElementById("epoch").textContent === value, night);
    if (night === "2") { await real(page); await says(page, "Open."); }
  }
  await real(page);
  await says(page, "This pass ran out after night 2.");
  assert.equal(await count(page, "#accepted"), "3");

  await click(page, "Start a new night");
  await says(page, "It works for two nights.");
  assert.equal(await count(page, "#epoch"), "0");
  await click(page, "Cancel the pass");
  await says(page, "Cancelled.");
  assert.equal(await count(page, "#active"), "0");
  await real(page);
  await says(page, "off the list");
  assert.deepEqual(page.errors, []);
  assert.ok(page.asked.every((request) => request.startsWith(url)), "the page made an outside request");
});

test("every way to sneak in is refused by the contract", async (t) => {
  const page = await open();
  t.after(() => page.close());
  const posters = page.locator("[data-sneak]");
  for (const [name, outcome] of [["Print your own", "can add to it"], ["Use an answer twice", "good for one answer"], ["Scratch out the date", "a different pass"], ["Bring a cancelled pass", "means nothing"], ["Come back too late", "keeps count"]]) {
    await click(page, `Try it: ${name}`);
    await posters.filter({ hasText: name }).getByText(outcome).waitFor();
  }
  assert.equal(await page.locator("[data-sneak].refused").count(), await posters.count());
  await screenshot(page, "03-sneak.png");
  assert.deepEqual(page.errors, []);
});

test("a narrow phone fits, the keyboard works and the addresses are exact", async (t) => {
  const page = await open({ viewport: { width: 320, height: 800 }, isMobile: true, hasTouch: true, reducedMotion: "reduce" });
  t.after(() => page.close());
  await page.keyboard.press("Tab");
  assert.equal(await page.locator(":focus").textContent(), "Skip to workspace");
  await page.getByRole("button", { name: "Get a pass" }).focus();
  await page.keyboard.press("Enter");
  await says(page, "It works for two nights.");
  await fake(page);
  await says(page, "Every answer is made for one address.");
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
  page.on("console", (message) => { if (/THREE|not valid/.test(message.text())) errors.push(message.text()); });
  await page.goto(`${url}?world=on`);
  await page.locator("#hero.ready").waitFor();
  assert.equal(await page.getByRole("button", { name: "Play motion" }).isVisible(), true);
  await page.evaluate(() => { const hero = document.getElementById("hero"); scrollTo(0, hero.offsetHeight - innerHeight); });
  await page.locator('#hero[data-part="copycat"]').waitFor();
  await page.evaluate(() => scrollTo(0, 0));
  await page.getByRole("link", { name: "Try both doors" }).click();
  await page.waitForFunction(() => Math.abs(document.getElementById("try").getBoundingClientRect().top) < 60);
  assert.deepEqual(errors, []);
});
