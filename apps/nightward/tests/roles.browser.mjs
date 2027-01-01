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

async function screenshot(page, filename) {
  if (screenshots) await page.screenshot({ path: join(screenshots, filename), fullPage: true });
}

async function ward(t) {
  const page = await browser.newPage({ reducedMotion: "reduce" });
  t.after(() => page.close());
  await page.goto(url);
  return {
    page,
    click: (name) => page.getByRole("button", { name, exact: true }).click(),
    title: (text) => page.getByRole("heading", { name: text, exact: true }).waitFor(),
    says: (text) => page.locator("#ward-status", { hasText: text }).waitFor(),
    sign: async (state) => assert.equal(await page.locator("#ward").getAttribute("data-sign"), state),
  };
}

test("a yes to one thing answers two visitors, refuses two, and runs out on the fifth night", async (t) => {
  const { page, click, title, says, sign } = await ward(t);
  await click("Yes to training an AI");
  await title("Yes to training an AI");
  await click("See who’s at the door");

  await title("A software lab knocks");
  await sign("ask");
  await click("Answer");
  await title("The sign says yes");
  await sign("yes");
  await click("Next night");

  await title("A university knocks");
  await click("Answer");
  await says("You said yes to training an AI, and to nothing else.");
  await sign("no");
  await click("Next night");

  await title("A company knocks");
  await click("Answer");
  await says("They have a licence, and the deal is public");
  await click("Next night");

  await title("An inspector knocks");
  await click("Answer");
  await title("The sign says no");
  // One signed yes, one answered question, one licence. Refusals leave nothing behind.
  assert.deepEqual(await page.locator("#record strong").allTextContents(), ["A licence was given", "A question got a yes", "A yes was signed"]);
  await screenshot(page, "ward.png");

  await click("Next night");
  await says("Your yes ran out after night 4.");
  await click("Yes to a medical study");
  await says("good until night 8");
});

test("the patient can stay silent, take a yes back without the hospital, and sign a new one", async (t) => {
  const { page, click, title, says, sign } = await ward(t);
  await click("Yes to a medical study");
  await click("See who’s at the door");
  await click("Say nothing");
  await title("They got no yes");
  await sign("no");
  await click("Take my yes back");
  await title("You took it back");
  await sign("no");
  assert.equal(await page.locator("#ward").evaluate((node) => node.classList.contains("tagged")), false);
  await click("Sign a new yes");
  await click("Yes to a medical study");
  await click("See who’s at the door");
  await click("Say nothing");
  await click("Next night");
  await title("A university knocks");
  await click("Answer");
  await says("They know a live yes covers this.");
});

test("every trick is refused by the contract", async (t) => {
  const { page, click } = await ward(t);
  for (const [name, answer] of [
    ["Say yes for the patient", "never left the patient’s phone"],
    ["Use one yes twice", "One question, one answer."],
    ["Answer something else", "still has no yes"],
    ["Use an old copy", "no longer fits the list"],
    ["Come back too late", "this is the fifth"],
    ["Undo the patient’s no", "nobody can switch it back on"],
  ]) {
    await click(`Try it: ${name}`);
    const tile = page.locator("[data-trick]", { has: page.getByRole("heading", { name, exact: true }) });
    await tile.locator(".outcome", { hasText: answer }).waitFor();
    assert.equal(await tile.locator(".lamp-box").textContent(), "NO", name);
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
    await page.getByRole("button", { name: "Yes to training an AI", exact: true }).focus();
    await page.keyboard.press("Enter");
    await page.getByRole("button", { name: "See who’s at the door", exact: true }).waitFor();
    // The keyboard stays at the desk when the buttons change.
    await page.waitForFunction(() => document.activeElement?.closest("#choices"));
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "fits a phone");
    const footer = await page.locator("footer p").allTextContents();
    assert.deepEqual(footer, [
      "Cardano (ADA): addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
      "Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
      "@kshot9000 · Independent builder — not affiliated with the Midnight Foundation or IOG.",
    ]);
    assert.deepEqual(errors, []);
    assert.ok(requests.every((request) => request.startsWith(url)), "simulator made an external request");
    await screenshot(page, "ward-mobile.png");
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
  await page.getByRole("link", { name: "Try it as the patient" }).click();
  await page.waitForFunction(() => Math.abs(document.getElementById("try").getBoundingClientRect().top) < 60);
  assert.deepEqual(errors, []);
});
