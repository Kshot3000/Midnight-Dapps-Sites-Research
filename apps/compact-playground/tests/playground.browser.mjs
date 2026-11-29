import assert from "node:assert/strict";
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { BROWSER_DATA } from "../src/browser-data.mjs";

// Static-file browser check for the playground UI: serves
// apps/compact-playground/ with a plain node http server (the app has no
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

async function openPlayground(t) {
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

test("the library lists every catalogue entry and shows the first snippet", async (t) => {
  const page = await openPlayground(t);
  assert.equal(await page.locator(".snippet-item").count(), BROWSER_DATA.entries.length);
  const first = BROWSER_DATA.entries[0];
  assert.match(await page.locator("#detail-title").textContent(), new RegExp(first.id));
  assert.equal(await page.locator("#detail-source").textContent(), first.source);
});

test("search narrows the list and picking an entry swaps the source", async (t) => {
  const page = await openPlayground(t);
  await page.fill("#snippet-search", "merkle");
  const items = page.locator(".snippet-item");
  assert.ok((await items.count()) >= 1);
  assert.ok((await items.count()) < BROWSER_DATA.entries.length);
  await items.first().click();
  assert.ok((await page.locator("#detail-source").textContent()).length > 0);
});

test("a reference-only entry shows the prose-only note and no source", async (t) => {
  const page = await openPlayground(t);
  await page.locator('.snippet-item[data-entry-id="D4"]').click();
  assert.match(await page.locator("#detail-note").textContent(), /Reference-only card/);
  assert.equal(await page.locator("#detail-source").textContent(), "");
});
