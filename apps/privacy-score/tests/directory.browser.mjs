import assert from "node:assert/strict";
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { DIRECTORY } from "../src/directory.mjs";

// Static-file browser check for the directory UI: serves
// apps/privacy-score/ with a plain node http server (the app has no
// build step) and drives the real page in Chromium. The page must make
// no network requests beyond its own static files.

const appDir = fileURLToPath(new URL("../", import.meta.url));
const MIME = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css" };

let server;
let browser;
let url;

before(async () => {
  server = createServer((req, res) => {
    const path = new URL(req.url, "http://127.0.0.1").pathname;
    const file = join(appDir, path === "/" ? "index.html" : path);
    if (!file.startsWith(appDir) || !existsSync(file) || !statSync(file).isFile()) {
      res.writeHead(404).end("not found");
      return;
    }
    res.writeHead(200, { "content-type": MIME[extname(file)] ?? "application/octet-stream" });
    createReadStream(file).pipe(res);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  url = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
});

after(async () => {
  await browser?.close();
  server?.close();
});

async function openDirectory(t) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  const requests = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => requests.push(request.url()));
  await page.goto(url);
  t.after(async () => {
    assert.deepEqual(errors, [], "page must not throw");
    assert.ok(requests.every((r) => r.startsWith(url)), `no request may leave the page origin, saw: ${requests.join(", ")}`);
    await page.close();
  });
  return page;
}

test("the directory renders one card per dataset entry, best score first", async (t) => {
  const page = await openDirectory(t);
  const cards = page.locator(".entry-card");
  await cards.nth(DIRECTORY.length - 1).waitFor({ state: "visible" });
  assert.equal(await cards.count(), DIRECTORY.length);
  const firstGrade = await cards.first().locator(".flat .grade").textContent();
  assert.match(firstGrade, /A · 100/);
  assert.match(await page.locator("#result-count").textContent(), new RegExp(`Showing ${DIRECTORY.length} of ${DIRECTORY.length} entries`));
});

test("every card names its evidence file and its network label", async (t) => {
  const page = await openDirectory(t);
  await page.locator(".entry-card").first().waitFor({ state: "visible" });
  const text = await page.locator("#directory-cards").textContent();
  for (const entry of DIRECTORY) {
    assert.ok(text.includes(entry.name), `missing card for ${entry.id}`);
    assert.ok(text.includes(entry.evidence), `missing evidence path for ${entry.id}`);
    assert.ok(text.includes(entry.network), `missing network label for ${entry.id}`);
  }
  assert.ok(text.includes("Silent Gavel"), "the caveat-scored entry must be present");
  assert.match(text, /the host reads every opened bid/, "Silent Gavel's off-chain caveat must be visible on its card, not hidden");
});

test("the network filter narrows the directory to that network only", async (t) => {
  const page = await openDirectory(t);
  await page.locator(".entry-card").first().waitFor({ state: "visible" });
  const expected = DIRECTORY.filter((entry) => entry.network === "Preview testnet").length;
  assert.ok(expected > 0, "dataset must contain Preview testnet entries for this check");
  await page.selectOption("#network-filter", "Preview testnet");
  assert.equal(await page.locator(".entry-card").count(), expected);
  assert.match(await page.locator("#result-count").textContent(), new RegExp(`Showing ${expected} of ${DIRECTORY.length} entries`));
  await page.selectOption("#network-filter", "all");
  assert.equal(await page.locator(".entry-card").count(), DIRECTORY.length);
});

test("a card links to its app and to the file its rating was read from", async (t) => {
  const page = await openDirectory(t);
  const hrefs = (id) => page.locator(`[data-entry-id="${id}"] .card-links a`).evaluateAll((links) => links.map((a) => a.href));
  const repo = "https://github.com/Kshot3000/Midnight-Dapps-Sites-Research/blob/main/";
  assert.deepEqual(await hrefs("underpaid"), ["https://midnight.kshot.tech/tools/underpaid/", `${repo}apps/underpaid/README.md`]);
  assert.deepEqual(await hrefs("android-prover"), [`${repo}apps/android-prover/README.md`], "no page on the hub, so no link to one");
});

test("a window opens to show where the points went, one window at a time", async (t) => {
  const page = await openDirectory(t);
  const card = page.locator('[data-entry-id="renters-pass"]'), flat = card.locator(".flat");
  const deduction = card.locator(".steps li", { hasText: "−15" }).filter({ hasText: "Hands data off-chain your pay and eviction history" });
  assert.equal(await deduction.isVisible(), false);
  await flat.click();
  await deduction.waitFor({ state: "visible" });
  // The blind ends where the score is, after going up a notch for each cost.
  await card.locator(".big-window .grade", { hasText: "D · 50" }).waitFor();
  const costs = await card.locator(".steps b").allTextContents();
  assert.equal(100 - costs.reduce((sum, cost) => sum + Number(cost.replace("−", "")), 0), 50);

  await page.locator('[data-entry-id="silent-gavel"] .flat').click();
  assert.equal(await card.locator(".inside").isVisible(), false);
  assert.match(await page.locator('[data-entry-id="silent-gavel"] .inside').innerText(), /the host reads every opened bid/, "the caveat is on the card");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Escape");
  assert.equal(await page.locator(".inside:visible").count(), 0);
  assert.equal(await page.evaluate(() => document.activeElement.parentElement.dataset.entryId), "silent-gavel");
});

test("visitors can score an app of their own with the same rubric", async (t) => {
  const page = await openDirectory(t);
  await page.getByRole("button", { name: /^Sends data to a server/ }).click();
  await page.getByRole("button", { name: /^Publishes something personal/ }).click();
  await page.getByRole("button", { name: /^Proves a fact without showing it/ }).click();
  assert.match(await page.locator("#tally").textContent(), /^75 Grade B\./);
  assert.deepEqual(await page.locator("#yours-steps b").allTextContents(), ["−15", "−10", "0"]);
  await page.getByRole("button", { name: "Start again" }).click();
  assert.match(await page.locator("#tally").textContent(), /^100 Grade A\./);
});
