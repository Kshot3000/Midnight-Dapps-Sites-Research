import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { chromium } from "playwright";
import { preview } from "vite";

let server;
let browser;
let url;
const screenshots = process.env.VEIL_VOTE_SCREENSHOTS;

before(async () => {
  server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
  url = "http://127.0.0.1:" + server.httpServer.address().port + "/";
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  if (screenshots) await mkdir(screenshots, { recursive: true });
});

after(async () => {
  await browser?.close();
  await server?.close();
});

async function screenshot(page, name) {
  if (screenshots) await page.screenshot({ path: join(screenshots, name), fullPage: true });
}

async function agora(t, viewport = { width: 1280, height: 900 }) {
  const page = await browser.newPage({ viewport, reducedMotion: "reduce" });
  t.after(() => page.close());
  const requests = [], errors = [];
  page.on("request", (request) => requests.push(request.url()));
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(url);
  return {
    page, requests, errors,
    click: (name) => page.getByRole("button", { name, exact: true }).click(),
    says: (text) => page.locator("#feedback", { hasText: text }).waitFor(),
    slips: () => page.getByRole("list", { name: "What everyone can see" }).locator("strong").allTextContents(),
  };
}

test("five ballots stay sealed until voting closes, and the count matches the opened ballots", async (t) => {
  const { page, requests, errors, click, says, slips } = await agora(t);
  await page.getByLabel("A yes or no question").fill("Shall we paint the fence?");
  await click("Ask them");
  await page.getByRole("heading", { name: "Shall we paint the fence?" }).waitFor();
  await click("Yes");
  await says("Five pebbles, and they all look the same.");
  assert.deepEqual(await slips(), Array(5).fill("Sealed"));
  await click("Peek inside");
  await says("won’t open a ballot before voting closes");
  assert.deepEqual(await slips(), Array(5).fill("Sealed"));
  await screenshot(page, "sealed-desktop.png");

  await click("Close the vote");
  await page.getByRole("heading", { name: "Dev went home" }).waitFor();
  assert.equal((await slips()).filter((word) => word === "Sealed").length, 1);
  await click("Open it for Dev");
  await says("Anyone can check the count.");
  const words = await slips(), tally = (word) => words.filter((said) => said === word).length;
  assert.equal(words.length, 5);
  assert.ok(tally("Yes") >= 1 && !words.includes("Sealed"));
  await says(`${tally("Yes")} yes, ${tally("No")} no`);
  await page.getByRole("heading", { name: tally("Yes") > tally("No") ? "It’s a yes" : tally("Yes") < tally("No") ? "It’s a no" : "It’s a tie" }).waitFor();
  await screenshot(page, "counted-desktop.png");

  await click("Ask something else");
  await page.getByLabel("A yes or no question").waitFor();
  assert.deepEqual(await slips(), []);
  assert.deepEqual(errors, []);
  assert.ok(requests.every((request) => request.startsWith(url) || request.startsWith("data:")), "the page must stay local");
});

test("a ballot nobody opens stays visible and isn’t counted", async (t) => {
  const { click, says, slips } = await agora(t);
  await click("Ask them");
  await click("No");
  await click("Close the vote");
  await click("Leave it shut");
  await says("One ballot was never opened, so it isn’t counted.");
  assert.equal((await slips()).filter((word) => word === "Sealed").length, 1);
});

test("every trick is refused by the contract", async (t) => {
  const { page, click } = await agora(t);
  for (const [name, answer] of [
    ["Vote twice", "one marker per vote"],
    ["Let a stranger vote", "only fits the secret"],
    ["Count early", "until voting closes"],
    ["Flip a ballot", "only a no fits it"],
    ["Vote late", "once the count can start"],
    ["Bring more friends", "The list froze"],
  ]) {
    await click(`Try it: ${name}`);
    await page.locator("[data-trick].caught", { hasText: answer }).waitFor();
  }
});

test("the vote works on a phone with a keyboard and without sideways scrolling", async (t) => {
  const { page, says } = await agora(t, { width: 360, height: 780 });
  await page.getByLabel("A yes or no question").waitFor();
  await page.getByLabel("A yes or no question").press("Enter");
  // The keyboard stays at the urn when the buttons change.
  await page.waitForFunction(() => document.activeElement?.textContent === "Yes");
  await page.getByRole("button", { name: "Neither", exact: true }).click();
  await says("Five pebbles");
  await page.getByText("Support this project").click();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 360);
  await screenshot(page, "phone.png");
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
  await page.locator('#hero[data-part="count"]').waitFor();
  await page.evaluate(() => scrollTo(0, 0));
  await page.getByRole("link", { name: "Run a small vote" }).click();
  await page.waitForFunction(() => Math.abs(document.getElementById("try").getBoundingClientRect().top) < 60);
  assert.deepEqual(errors, []);
});
