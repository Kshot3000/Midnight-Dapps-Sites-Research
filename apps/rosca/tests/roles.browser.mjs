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

const next = async (page, name) => {
  await page.getByRole("button", { name, exact: true }).click();
  await page.locator("#next:enabled").waitFor();
};
const status = (page) => page.locator("#status").innerText();
const purses = (page) => page.locator(".tag text").allTextContents().then((all) => all.map(Number).sort());
const person = (page, name) => page.locator(`[data-person="${name}"]`);
const winner = async (page) => /^Give (\w+) the pot$/.exec(await page.locator("#next").innerText())[1];

async function screenshot(page, filename) {
  if (screenshots) await page.screenshot({ path: join(screenshots, filename), fullPage: true });
}

async function open(options) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 }, reducedMotion: "reduce", ...options });
  page.errors = [];
  page.asked = [];
  page.on("pageerror", (error) => page.errors.push(error.message));
  page.on("request", (request) => page.asked.push(request.url()));
  await page.goto(url);
  await page.locator("#next:enabled").waitFor();
  return page;
}

test("three full rounds give everyone the pot once and leave everyone with what they had", async (t) => {
  const page = await open();
  t.after(() => page.close());
  const had = [];
  for (let round = 1; round <= 3; round++) {
    assert.equal(await page.locator('#rounds [aria-current="step"]').innerText(), String(round));
    await next(page, "Everyone pays 10");
    await next(page, "Draw whose turn it is");
    const name = await winner(page);
    assert.equal(await page.locator("#ticket-list li").count(), 4 - round);
    assert.ok((await page.locator("#ticket-list li.won").innerText()).startsWith(name));
    await screenshot(page, `0${round}-drawn.png`);
    await next(page, `Give ${name} the pot`);
    had.push(name);
  }
  assert.deepEqual(had.sort(), ["Ada", "Bo", "Cy"]);
  assert.equal(await status(page), "Everyone had the pot once, and everyone has 30 again.");
  assert.deepEqual(await purses(page), [30, 30, 30]);
  await next(page, "Play again");
  assert.equal(await page.locator("#rounds .done").count(), 0);
  assert.deepEqual(page.errors, []);
  assert.ok(page.asked.every((request) => request.startsWith(url)), "the page made an outside request");
});

test("someone who skips a round can't be drawn until they pay, and the money goes where it was missing", async (t) => {
  const page = await open();
  t.after(() => page.close());
  await person(page, "bo").getByRole("button", { name: "Don’t pay" }).click();
  await next(page, "Ada and Cy pay 10");
  assert.match(await status(page), /^There’s 20 in the pot\. Bo can’t be drawn/);
  await next(page, "Draw whose turn it is");
  const first = await winner(page);
  assert.notEqual(first, "Bo");
  await next(page, `Give ${first} the pot`);
  assert.deepEqual(await purses(page), [20, 30, 40]);
  assert.equal(await person(page, "bo").locator("span").innerText(), "Owes for round 1");

  await person(page, "bo").getByRole("button", { name: "Pay what’s owed" }).click();
  await page.getByText(`Bo pays for round 1. It goes to ${first}, whose pot was short.`).waitFor();
  assert.deepEqual(await purses(page), [20, 20, 50]);
  await person(page, "bo").getByRole("button", { name: "Don’t pay" }).click();
  await next(page, "Everyone pays 10");
  assert.match(await status(page), /^There’s 30 in the pot\. Nobody can see whose 10 is whose/);
  assert.deepEqual(page.errors, []);
});

test("a circle nobody can enter closes, and gives back only this round, on a phone", async (t) => {
  const page = await open({ viewport: { width: 320, height: 800 }, isMobile: true, hasTouch: true });
  t.after(() => page.close());
  // One member gets the first pot. The two still waiting then stop paying.
  await next(page, "Everyone pays 10");
  await next(page, "Draw whose turn it is");
  const first = await winner(page);
  await next(page, `Give ${first} the pot`);
  for (const name of ["ada", "bo", "cy"].filter((each) => each !== first.toLowerCase())) await person(page, name).getByRole("button", { name: "Don’t pay" }).click();
  await next(page, `${first} pays 10`);
  assert.match(await status(page), /nobody can be drawn/);
  await next(page, "Close the circle");
  assert.match(await status(page), new RegExp(`^Closed\\. ${first} got this round’s 10 back\\. What went into earlier pots stays`));
  assert.deepEqual(await purses(page), [20, 20, 50]);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
  await screenshot(page, "04-closed-phone.png");
  assert.deepEqual(page.errors, []);
});

test("every way to spoil the circle fails on the contract", async (t) => {
  const page = await open();
  t.after(() => page.close());
  const tiles = page.locator("[data-trick]");
  for (const [name, outcome] of [["Pay twice", "One payment each"], ["Pick the biggest number", "Luck alone gives about 4"], ["Change your number", "was locked in"], ["Take someone’s pot", "can lift it"], ["Skip a payment", "has to pay first"], ["Never pick it up", "stays theirs to collect"]]) {
    await page.getByRole("button", { name: `Try it: ${name}` }).click();
    await tiles.filter({ hasText: name }).getByText(outcome).waitFor();
  }
  assert.equal(await page.locator("[data-trick].caught").count(), await tiles.count());
  await screenshot(page, "05-spoil.png");
  assert.deepEqual(page.errors, []);
});

test("the keyboard works and the addresses are exact", async (t) => {
  const page = await open();
  t.after(() => page.close());
  await page.keyboard.press("Tab");
  assert.match(await page.locator(":focus").textContent(), /^Skip/);
  await page.locator("#next").focus();
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Draw whose turn it is" }).waitFor();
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
  await page.locator('#hero[data-part="even"]').waitFor();
  await page.evaluate(() => scrollTo(0, 0));
  await page.getByRole("link", { name: "Run a circle of three" }).click();
  await page.waitForFunction(() => Math.abs(document.getElementById("try").getBoundingClientRect().top) < 60);
  assert.deepEqual(errors, []);
});
