// Run `npm run build` first. Set UPGRADE_CHECK_SCREENSHOTS to keep pictures.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { chromium } from "playwright";
import { preview } from "vite";
import { NEW, OLD, committeeKey, fixtures, keysOf, stateBytes } from "./helpers.mjs";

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

test("saves a contract and says later what changed", async (t) => {
  const page = await open(t);
  const [first, second] = [committeeKey(), committeeKey()];
  let state = await stateBytes({ keys: keysOf(OLD), committee: [first], counter: 1n });
  await page.route("https://indexer.preview.midnight.network/**", (route) => route.fulfill({ headers: { "access-control-allow-origin": "*" }, json: { data: { block: { height: 1 }, contract: { state: Buffer.from(state).toString("hex") } } } }));
  assert.equal(await page.locator("#saved").isHidden(), true);
  await page.getByLabel("Where to read it").selectOption("preview");
  await page.getByLabel("Contract address").fill(`0x${"AB".repeat(32)}`);
  await page.getByRole("button", { name: "Only show who controls it" }).click();
  await page.getByRole("button", { name: "Save to check for changes later" }).click();
  await page.getByText("Contracts you saved").waitFor();

  // It is still there after a reload, and nothing is sent until asked.
  let lookups = 0;
  page.on("request", (request) => { if (request.url().includes("indexer.preview")) lookups += 1; });
  await page.reload();
  const row = page.locator("#saved-list li");
  await row.getByText(/^Saved /).waitFor();
  assert.equal(lookups, 0);
  const check = page.getByRole("button", { name: "Check for changes", exact: true });
  await check.click();
  await row.getByText(/^No change since /).waitFor();

  state = await stateBytes({ keys: { ...keysOf(NEW), reset: null }, committee: [first, second], counter: 4n });
  await check.click();
  await row.getByText(/^Changed since /).waitFor();
  await row.getByRole("button", { name: "Show details" }).click();
  await page.locator("#since").waitFor();
  assert.match(await page.locator("#since-title").textContent(), /^Changed since /);
  assert.deepEqual(await page.locator("#since-list li").allTextContents(), [
    "Rules replaced: increment1, increment2.",
    "People can no longer call this: reset.",
    "Keys in control: 1 added, 0 removed.",
    "Before: One key can change this contract. Now: Any one of several keys can change this contract.",
  ]);
  await shoot(page, "changed-since");
  await page.setViewportSize({ width: 375, height: 812 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await shoot(page, "changed-since-phone");

  await page.getByRole("button", { name: "Save how it is now" }).click();
  await check.click();
  await row.getByText(/^No change since /).waitFor();
  await page.unroute("https://indexer.preview.midnight.network/**");
  await page.route("https://indexer.preview.midnight.network/**", (route) => route.abort());
  await check.click();
  await row.getByText(/^Not checked\. Could not reach/).waitFor();
  await row.getByRole("button", { name: "Forget" }).click();
  assert.equal(await page.locator("#saved").isHidden(), true);
  assert.equal(await page.evaluate(() => localStorage.getItem("upgrade-check.saved")), "[]");
});

test("a link opens straight on who controls a contract", async (t) => {
  const page = await open(t);
  const state = Buffer.from(await stateBytes({ keys: keysOf(OLD), committee: [] })).toString("hex");
  const asked = [];
  await page.route("https://indexer.preview.midnight.network/**", (route) => { asked.push(route.request().postDataJSON().variables.address); return route.fulfill({ headers: { "access-control-allow-origin": "*" }, json: { data: { block: { height: 1 }, contract: { state } } } }); });
  await page.goto("about:blank");
  await page.goto(`${url}#contract=${"ab".repeat(32)}`);
  assert.equal(await verdict(page), "Nobody can change this contract");
  assert.equal(await page.getByRole("link", { name: "Link to this answer" }).getAttribute("href"), `#contract=${"ab".repeat(32)}`);
  await page.waitForFunction(() => document.activeElement.id === "result" && document.getElementById("lock").getBoundingClientRect().top >= 0 && document.getElementById("verdict").getBoundingClientRect().bottom < innerHeight);
  await shoot(page, "from-a-link");
  await page.evaluate(() => { location.hash = "#contract=%3Cb%3E"; });
  await page.getByText("A contract address is 64 hexadecimal characters.").waitFor();
  assert.deepEqual(asked, ["ab".repeat(32)]);
  // The examples are not contracts anyone can link to.
  await page.getByRole("button", { name: "who controls it", exact: true }).click();
  await page.getByText("One key can change this contract").waitFor();
  assert.equal(await page.locator("#answer-link").isHidden(), true);
});

test("survives damaged browser storage", async (t) => {
  const page = await open(t);
  for (const value of ["{", "7", '[null,{"source":"preview","look":{}}]']) {
    await page.evaluate((text) => localStorage.setItem("upgrade-check.saved", text), value);
    await page.reload();
    await page.getByRole("button", { name: "keys changed" }).click();
    assert.equal(await verdict(page), "3 circuits need a new key");
    assert.equal(await page.locator("#saved").isHidden(), true);
  }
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

test("the lock shows one pin for each circuit, and new pins fit only where somebody can change them", async (t) => {
  const page = await browser.newPage();
  t.after(() => page.close());
  await page.goto(url);
  const pins = (state) => page.locator(`#lock .pin.${state}`).count();
  const settled = (state) => page.locator(`#lock[data-state="${state}"]`).waitFor();

  await page.getByRole("button", { name: "nothing to do" }).click();
  await settled("open");
  assert.deepEqual([await pins("fits"), await pins("stuck"), await page.locator("#fit").isVisible()], [4, 0, false]);

  await page.getByRole("button", { name: "contract is locked" }).click();
  await settled("stuck");
  await page.getByRole("button", { name: "Fit the new pins" }).click();
  await page.getByText("They won’t go in.").waitFor();
  assert.deepEqual([await pins("fits"), await pins("stuck")], [0, 3]);

  // Pressed while the key is still sliding in.
  await page.getByRole("button", { name: "keys changed" }).click();
  await page.getByRole("button", { name: "Fit the new pins" }).click();
  await page.getByText("After 6 maintenance transactions like these").waitFor();
  await settled("open");
  assert.deepEqual([await pins("fits"), await pins("stuck")], [3, 0]);
});
