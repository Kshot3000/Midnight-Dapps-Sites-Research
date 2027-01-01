// Run `npm run build` first. Set SAMEPRICE_SCREENSHOTS to keep pictures.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { chromium } from "playwright";
import { preview } from "vite";
import { readContract } from "../src/chain.mjs";
import { demo } from "./helpers.mjs";

const shots = process.env.SAMEPRICE_SCREENSHOTS;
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
  page.on("request", (request) => { if (!request.url().startsWith(url) && !request.url().startsWith("data:")) sent.push(request.url()); });
  t.after(async () => { await page.close(); assert.deepEqual(errors, []); });
  // The page's own checks must not depend on the test network being up.
  await page.route("https://indexer.preview.midnight.network/**", (route) => route.fulfill({ json: { data: { contract: null } }, headers: { "access-control-allow-origin": "*" } }));
  await page.goto(url);
  await page.getByText("Others are proving").waitFor();
  return { page, sent };
}
const shoot = (page, name) => shots && page.screenshot({ path: join(shots, `${name}.png`), fullPage: true });
const press = (page, name) => page.getByRole("button", { name, exact: true }).click();
const eml = (text) => ({ name: "receipt.eml", mimeType: "message/rfc822", buffer: Buffer.from(text) });

test("prove, compare and join a claim", async (t) => {
  const { page, sent } = await open(t);
  assert.ok(await page.getByRole("button", { name: "Compare my price" }).isDisabled());
  await press(page, "Prove my receipt");
  await page.getByText("The signature is real.").waitFor();
  await press(page, "Compare my price");
  await page.getByRole("heading", { name: "You paid more than 88% of people" }).waitFor();
  await page.getByText("9 of 10 people have proven").waitFor();
  await press(page, "Join without my name");
  await page.getByText("Proven: 10 people paid over $4.39. Nobody knows who.").waitFor();
  assert.ok(await page.getByText("Someone paid $4.92 to $4.99").isVisible());
  assert.ok(sent.every((address) => address.startsWith("https://indexer.preview.midnight.network/")));
  await shoot(page, "finished");
});

test("a price the shop did not sign is refused, and the real one still works", async (t) => {
  const { page } = await open(t);
  await page.getByLabel("Price on the receipt, in dollars").fill("1.99");
  await page.getByText("The shop’s signature doesn’t match this price").waitFor();
  await press(page, "Prove my receipt");
  await page.getByText("Refused. The shop never signed that price.").waitFor();
  await shoot(page, "edited-price");
  await press(page, "Put the real price back");
  await press(page, "Prove my receipt");
  await page.getByText("The signature is real.").waitFor();
});

test("each receipt keeps its own progress, and a fair price can't join the claim", async (t) => {
  const { page } = await open(t);
  await press(page, "Prove my receipt");
  await page.getByText("The signature is real.").waitFor();
  await page.getByText("Insurance", { exact: true }).click();
  await page.getByText("so this claim isn’t yours to join").waitFor();
  await press(page, "Prove my receipt");
  await page.getByText("The signature is real.").waitFor();
  await press(page, "Compare my price");
  await page.getByRole("heading", { name: "56% of people paid more than you" }).waitFor();
  assert.ok(await page.getByRole("button", { name: "Join without my name" }).isDisabled());
  await page.getByText("Groceries", { exact: true }).click();
  await page.getByRole("heading", { name: "Lantern Market" }).waitFor();
  assert.ok(await page.getByRole("button", { name: "Compare my price" }).isEnabled());
});

test("someone's own email is read here and gets an honest answer", async (t) => {
  const { page, sent } = await open(t);
  const before = sent.length;
  const input = page.getByLabel("Check a receipt email");
  await input.setInputFiles(eml("Subject: hi\r\n\r\nhello"));
  await page.getByText("This email has no signature from its sender").waitFor();
  await input.setInputFiles(eml(demo.shops[0].you.replace("Subject: Receipt", "Subject: Your order")));
  await page.getByText("SamePrice can’t prove it yet").waitFor();
  await input.setInputFiles(eml(demo.shops[0].you.replace("$4.99", "$1.99")));
  await page.getByText("isn’t exactly what lantern-market.example signed").waitFor();
  await input.setInputFiles(eml(demo.shops[1].you.replace(/receipts@st-elm-hospital/, "receipts@somewhere-else")));
  await page.getByText("but it was signed by st-elm-hospital.example").waitFor();
  await input.setInputFiles(eml(demo.shops[1].you));
  await page.getByText("in a layout SamePrice can prove").waitFor();
  assert.equal(sent.length, before);
});

test("it fits a phone, also with large steps finished", async (t) => {
  const { page } = await open(t, { viewport: { width: 360, height: 800 } });
  await press(page, "Prove my receipt");
  await page.getByText("The signature is real.").waitFor();
  await press(page, "Compare my price");
  await page.locator("#answer").waitFor();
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
  await page.locator('#hero[data-part="sorted"]').waitFor();
  await page.getByText("Nobody can see who paid them.").waitFor();
  await page.evaluate(() => scrollTo(0, 0));
  await page.getByRole("link", { name: "Try it with a sample receipt" }).click();
  await page.waitForFunction(() => Math.abs(document.getElementById("try").getBoundingClientRect().top) < 60);
  assert.deepEqual(errors, []);
});
