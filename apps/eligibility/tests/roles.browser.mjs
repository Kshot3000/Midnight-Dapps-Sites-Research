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

const text = (page, selector) => page.locator(selector).textContent();

async function screenshot(page, filename) {
  if (screenshots) await page.screenshot({ path: join(screenshots, filename), fullPage: true });
}

/** Sends somebody into the booth and waits until they are out again. */
async function send(page, name) {
  const person = page.getByRole("button", { name: new RegExp(`^${name} \\d\\d$`) });
  await person.click();
  await page.locator(`#step-${name.toLowerCase()}:disabled`).waitFor();
  await page.locator(`#step-${name.toLowerCase()}:enabled`).waitFor();
}

async function open(options = {}) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 }, ...options });
  page.errors = [];
  page.asked = [];
  page.on("pageerror", (error) => page.errors.push(error.message));
  page.on("request", (request) => page.asked.push(request.url()));
  await page.goto(url);
  await page.locator("#step-alice:enabled").waitFor();
  return page;
}

test("Bob is turned down and the question stays open, then Alice gets a yes that names nobody", async (t) => {
  const page = await open();
  t.after(() => page.close());
  assert.equal(await text(page, "#try-word"), "Waiting");
  await send(page, "Bob");
  assert.equal(await text(page, "#try-word"), "No");
  assert.match(await text(page, "#booth-status"), /turned Bob down\. Nothing was recorded/);
  assert.equal(await text(page, "#record"), "Nothing");
  assert.equal(await text(page, "#through"), "0");
  await screenshot(page, "01-turned-down.png");

  await send(page, "Alice");
  assert.equal(await text(page, "#try-word"), "Yes!");
  assert.equal(await text(page, "#seen"), "Somebody is 21 or over");
  const key = await text(page, "#record");
  assert.match(key, /^[0-9a-f]{16}…$/);
  assert.equal(await text(page, "#through"), "1");
  await screenshot(page, "02-yes.png");

  // The next visitor gets a new question, so the record gets a new key.
  await send(page, "Alice");
  assert.equal(await text(page, "#through"), "2");
  assert.notEqual(await text(page, "#record"), key);
  assert.deepEqual(page.errors, []);
  // The part below reads the open contract's public record. The practice booth sends nothing.
  assert.ok(page.asked.every((request) => request.startsWith(url) || request.startsWith("https://indexer.preview.midnight.network/")), "the practice booth made an outside request");
});

test("the sign's limit decides: Bob is old enough for 18", async (t) => {
  const page = await open({ reducedMotion: "reduce" });
  t.after(() => page.close());
  await page.locator("#try-limits").getByRole("radio", { name: "18" }).check();
  await page.waitForFunction(() => document.getElementById("try-limit").textContent === "18+");
  await page.getByRole("button", { name: /^Bob/ }).click();
  await page.getByText("It knows somebody is 18 or over.").waitFor();
  assert.equal(await text(page, "#seen"), "Somebody is 18 or over");
  assert.deepEqual(page.errors, []);
});

test("every cheat runs on the contract and is refused", async (t) => {
  const page = await open();
  t.after(() => page.close());
  const expected = [["Answer an easier question", "stays dark"], ["Use one yes twice", "already has its yes"], ["Pose as Alice", "only on her phone"], ["Use a cancelled card", "can’t answer any more"], ["Use an old card", "this is the fourth"]];
  for (const [name, outcome] of expected) {
    const target = page.locator("[data-cheat]").filter({ has: page.getByRole("heading", { name, exact: true }) });
    await target.getByRole("button", { name: "Try it" }).click();
    await target.locator(".outcome").getByText(outcome).waitFor();
    assert.ok(await target.evaluate((node) => node.classList.contains("hit")), name);
  }
  assert.equal(await page.locator("[data-cheat]").count(), expected.length);
  // The cheats have booths of their own, so the one above is untouched.
  assert.equal(await text(page, "#try-word"), "Waiting");
  await screenshot(page, "03-cheats.png");
  assert.deepEqual(page.errors, []);
});

test("a phone fits, the keyboard works and attribution text is exact", async (t) => {
  const page = await open({ viewport: { width: 360, height: 900 }, isMobile: true, hasTouch: true });
  t.after(() => page.close());
  await page.keyboard.press("Tab");
  assert.equal(await page.locator(":focus").textContent(), "Skip to workspace");
  await page.locator("#step-alice").focus();
  await page.keyboard.press("Enter");
  await page.getByText("The sign says yes.").waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  assert.deepEqual(await page.locator("footer p").allTextContents(), [
    "Cardano (ADA): addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
    "Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
    "@kshot9000 · Independent builder — not affiliated with the Midnight Foundation or IOG.",
  ]);
  await screenshot(page, "04-phone.png");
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
