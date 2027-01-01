// Run `npm run build` first. Set SIGNEDNOBODY_SCREENSHOTS to keep pictures.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { chromium } from "playwright";
import { preview } from "vite";
import { readContract } from "../src/chain.mjs";
import { company, home, me } from "./helpers.mjs";

const shots = process.env.SIGNEDNOBODY_SCREENSHOTS;
let server;
let browser;
let url;

before(async () => {
  server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
  url = `http://127.0.0.1:${server.httpServer.address().port}/`;
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  if (shots) await mkdir(shots, { recursive: true });
});
after(async () => { await browser?.close(); await server?.close(); });

async function open(t, options = {}) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2, reducedMotion: "reduce", ...options });
  const errors = [];
  const sent = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => { if (!request.url().startsWith(url) && !request.url().startsWith("data:")) sent.push(request); });
  t.after(async () => { await page.close(); assert.deepEqual(errors, []); });
  // The page's own checks must not depend on the test network being up.
  await page.route("https://indexer.preview.midnight.network/**", (route) => route.fulfill({ json: { data: { contract: null } }, headers: { "access-control-allow-origin": "*" } }));
  await page.goto(url);
  await page.locator("#send:enabled").waitFor();
  return { page, sent };
}
const shoot = (page, name) => shots && page.screenshot({ path: join(shots, `${name}.png`), fullPage: true });
const press = (page, name) => page.getByRole("button", { name, exact: true }).click();
const eml = (text) => ({ name: "mail.eml", mimeType: "message/rfc822", buffer: Buffer.from(text) });

test("report, answer, add and publish", async (t) => {
  const { page, sent } = await open(t);
  await page.getByLabel("Your report", { exact: true }).fill("The scales are off.");
  await press(page, "Send, signed by nobody");
  await page.getByText("The contract knows it comes from somebody at harborfoods.example").waitFor();
  const record = page.locator("#public-record");
  assert.ok(!/Dana|mail\.example|scales/.test(await record.innerText()));
  await press(page, "Answer");
  await page.getByText("Only the person who wrote the report can open it.").waitFor();
  await page.getByLabel("Add something").fill("By 40 grams.");
  await page.locator("#add-form button").click();
  await page.getByText("Only you could do that").waitFor();
  assert.equal(await page.locator("#reader-letters article").count(), 3);
  await press(page, "Publish the first letter");
  await page.getByText("Anyone can check that these are the words that were sent.").waitFor();
  assert.match(await record.innerText(), /The scales are off\./);
  assert.ok(!/40 grams|Dana/.test(await record.innerText()));
  // Only the public contract is asked for, and nothing typed here leaves the page.
  assert.ok(sent.every((request) => request.url().startsWith("https://indexer.preview.midnight.network/") && !request.postData().includes("scales")));
  await shoot(page, "published");
});

test("a report the writer keeps private can't be published", async (t) => {
  const { page } = await open(t);
  await page.getByLabel("The Evening Ledger may publish this").uncheck();
  await press(page, "Send, signed by nobody");
  await page.locator("#reader-open").waitFor();
  assert.ok(await page.getByRole("button", { name: "Publish the first letter" }).isHidden());
});

test("everybody who doesn't work there is refused, for the right reason", async (t) => {
  const { page } = await open(t);
  for (const [kind, text] of [["customer", "the number in it isn’t theirs"], ["answered", "The subject starts with “Re:”"], ["edited", "never signed that subject"], ["rival", "isn’t from Harbor Foods"]]) {
    await page.locator(`[data-cheat=${kind}]`).click();
    await page.getByText(text).waitFor();
  }
});

test("someone's own email is read here and gets an honest answer", async (t) => {
  const { page, sent } = await open(t);
  const before = sent.length;
  const input = page.getByLabel("Check an email");
  await input.setInputFiles(eml("Subject: hi\r\n\r\nhello"));
  await page.getByText("This email has no company signature").waitFor();
  await input.setInputFiles(eml(await company.send({ from: me, to: home, subject: "Lunch?" })));
  await page.getByText("Yes, it could. harborfoods.example signs its email").waitFor();
  assert.equal(sent.length, before);
});

test("it fits a phone", async (t) => {
  const { page } = await open(t, { viewport: { width: 360, height: 800 } });
  await press(page, "Send, signed by nobody");
  await page.locator("#reader-open").waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 360);
  await shoot(page, "phone");
});

test("shared links get a picture", async (t) => {
  const { page } = await open(t);
  const address = await page.locator('meta[property="og:image"]').getAttribute("content");
  const size = await page.evaluate(async (name) => {
    const image = await createImageBitmap(await (await fetch(name)).blob());
    return [image.width, image.height];
  }, address.split("/").at(-1));
  assert.deepEqual(size, [1200, 630]);
});

test("a contract that isn't there is reported", async () => {
  await assert.rejects(readContract("00".repeat(32), async () => Response.json({ data: { contract: null } })), /no contract/);
});

test("the 3D opening draws, and the words stay reachable", async (t) => {
  // Drawn in software here. Visitors without a graphics chip get the plain opening instead.
  const drawn = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  t.after(() => drawn.close());
  const page = await drawn.newPage({ viewport: { width: 900, height: 600 }, reducedMotion: "reduce" });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${url}?world=on`);
  await page.locator("#hero.ready").waitFor();
  assert.equal(await page.getByRole("button", { name: "Play motion" }).isVisible(), true);
  await page.evaluate(() => { const hero = document.getElementById("hero"); scrollTo(0, hero.offsetHeight - innerHeight); });
  await page.getByText("The crowd is the only name you get.").waitFor();
  await page.locator('#hero[data-part="bar"]').waitFor();
  await page.evaluate(() => scrollTo(0, 0));
  await page.getByRole("link", { name: "Send a practice report" }).click();
  assert.equal(new URL(page.url()).hash, "#try");
  assert.deepEqual(errors, []);
});
