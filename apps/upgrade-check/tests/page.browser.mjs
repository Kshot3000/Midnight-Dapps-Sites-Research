// Run `npm run build` first. Set UPGRADE_CHECK_SCREENSHOTS to keep pictures.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { chromium } from "playwright";
import { preview } from "vite";
import { NEW, OLD, fixtures, keysOf, stateBytes } from "./helpers.mjs";

const shots = process.env.UPGRADE_CHECK_SCREENSHOTS;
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
  page.on("pageerror", (error) => errors.push(error.message));
  t.after(async () => { await page.close(); assert.deepEqual(errors, []); });
  await page.goto(url);
  return page;
}
const shoot = (page, name) => shots && page.screenshot({ path: join(shots, `${name}.png`), fullPage: true });
const choose = (page, which, name) => page.locator(`[data-build="${which}"] input`).setInputFiles(join(fixtures, name));
const verdict = async (page) => { await page.locator("#result").waitFor(); return page.locator("#verdict").textContent(); };

test("examples show the three outcomes without leaving the page's own server", async (t) => {
  const page = await open(t);
  const outside = [];
  page.on("request", (request) => { if (!request.url().startsWith(url) && !request.url().startsWith("data:")) outside.push(request.url()); });
  await shoot(page, "start");
  for (const [name, title] of [["keys changed", "3 circuits need a new key"], ["contract is locked", "This contract cannot be upgraded"], ["nothing to do", "No key changes needed"]]) {
    await page.getByRole("button", { name, exact: true }).click();
    assert.equal(await verdict(page), title);
    await shoot(page, name.replaceAll(" ", "-"));
  }
  assert.deepEqual(outside, []);
});

test("checks chosen folders against a pasted contract state", async (t) => {
  const page = await open(t);
  await choose(page, "next", NEW);
  await page.getByText("Toolchain 0.38.0-rc.1, 3 circuits").waitFor();
  await choose(page, "previous", OLD);
  await page.getByText("Toolchain 0.31.1, 3 circuits").waitFor();
  await page.getByLabel("Where to read it").selectOption("paste");
  await page.getByLabel("Contract state in hexadecimal").fill(Buffer.from(await stateBytes({ keys: { ...keysOf(NEW), reset: null }, counter: 5n })).toString("hex"));
  await page.getByRole("button", { name: "Check the upgrade" }).click();
  assert.equal(await verdict(page), "1 circuit needs a new key");
  assert.match(await page.locator("#counter").textContent(), /changed 5 times/);
  assert.match(await page.locator("#code-text").textContent(), /\["reset"\]/);
});

test("looks up a Preview contract by address", async (t) => {
  const page = await open(t);
  const state = Buffer.from(await stateBytes({ keys: keysOf(NEW) })).toString("hex");
  await page.route("https://indexer.preview.midnight.network/**", (route) => route.fulfill({ headers: { "access-control-allow-origin": "*" }, json: { data: { block: { height: 1 }, contract: { state } } } }));
  await choose(page, "next", NEW);
  await page.getByLabel("Where to read it").selectOption("preview");
  await page.getByLabel("Contract address").fill("ab".repeat(32));
  await page.getByRole("button", { name: "Check the upgrade" }).click();
  assert.equal(await verdict(page), "No key changes needed");
});

test("shows who controls a contract without any build", async (t) => {
  const page = await open(t);
  const only = page.getByRole("button", { name: "Only show who controls it" });
  await only.click();
  await page.getByText("Pick where to read the contract on chain first.").waitFor();
  const state = Buffer.from(await stateBytes({ keys: keysOf(OLD), committee: [] })).toString("hex");
  await page.route("https://indexer.preview.midnight.network/**", (route) => route.fulfill({ headers: { "access-control-allow-origin": "*" }, json: { data: { block: { height: 1 }, contract: { state } } } }));
  await page.getByLabel("Where to read it").selectOption("preview");
  await page.getByLabel("Contract address").fill("ab".repeat(32));
  await only.click();
  assert.equal(await verdict(page), "Nobody can change this contract");
  assert.equal(await page.locator("#compared").isHidden(), true);

  await page.getByRole("button", { name: "who controls it", exact: true }).click();
  await page.getByText("One key can change this contract").waitFor();
  assert.equal(await page.locator("#callable-text").textContent(), "advanceEpoch, issue, present, revoke");
  await shoot(page, "who-controls-it");
  await page.setViewportSize({ width: 375, height: 812 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await shoot(page, "who-controls-it-phone");

  // An upgrade check afterwards brings its own sections back.
  await page.getByRole("button", { name: "keys changed" }).click();
  await page.getByText("3 circuits need a new key").waitFor();
  assert.deepEqual([await page.locator("#compared").isHidden(), await page.locator("#callable").isHidden()], [false, true]);
});

test("without the deployed build, asks for it instead of giving code", async (t) => {
  const page = await open(t);
  await choose(page, "next", NEW);
  await page.getByText("Toolchain 0.38.0-rc.1, 3 circuits").waitFor();
  await page.getByLabel("Where to read it").selectOption("paste");
  await page.getByLabel("Contract state in hexadecimal").fill(Buffer.from(await stateBytes({ keys: keysOf(OLD) })).toString("hex"));
  await page.getByRole("button", { name: "Check the upgrade" }).click();
  assert.equal(await verdict(page), "Check the stored data first");
  assert.equal(await page.locator("#code").isHidden(), true);
  await shoot(page, "stored-data-unchecked");
  await page.setViewportSize({ width: 375, height: 812 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await shoot(page, "stored-data-unchecked-phone");
});

test("explains missing and wrong input", async (t) => {
  const page = await open(t);
  const check = page.getByRole("button", { name: "Check the upgrade" });
  await check.click();
  await page.getByText("Choose the new build first.").waitFor();
  await choose(page, "next", NEW);
  await page.getByText("Toolchain 0.38.0-rc.1").waitFor();
  await check.click();
  await page.getByText("Add the deployed build, or pick").waitFor();
  await choose(page, "previous", "../src");
  await page.getByText("No compiled contract found.").waitFor();
});

test("fits a phone without sideways scrolling", async (t) => {
  const page = await open(t, { viewport: { width: 375, height: 812 } });
  await page.getByRole("button", { name: "keys changed" }).click();
  await verdict(page);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await shoot(page, "phone");
});
