import assert from "node:assert/strict";
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

// DOM-driving browser tests for the Moonshroud surfaces
// (CLAUDE-SHROUD-23) — the open half of GROK-60 F6: until this file,
// the surface tests exercised the cores in Node and grep'd the surface
// source, so DOM behaviour (passphrase clearing on failure, revealed
// secrets clearing on lock, the mediation log as rendered) was
// untested. These tests serve the real pages with a plain node http
// server (the app has no build step) and drive them in Chromium:
// the review page (review + mediation + page vault) and the extension
// popup page (review + mediation + popup vault + sealed backup).
// Everything is simulated, as the pages state: no request may leave
// the page origin, and no page may throw.

const appDir = fileURLToPath(new URL("../", import.meta.url));
const extDir = join(appDir, "extension");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css" };

function serve(dir) {
  return createServer((req, res) => {
    const path = new URL(req.url, "http://127.0.0.1").pathname;
    const file = join(dir, path === "/" ? "index.html" : path);
    if (!file.startsWith(dir) || !existsSync(file) || !statSync(file).isFile()) {
      res.writeHead(404).end("not found");
      return;
    }
    res.writeHead(200, { "content-type": MIME[extname(file)] ?? "application/octet-stream" });
    createReadStream(file).pipe(res);
  });
}

let appServer;
let extServer;
let browser;
let appUrl;
let popupUrl;

before(async () => {
  appServer = serve(appDir);
  await new Promise((resolve) => appServer.listen(0, "127.0.0.1", resolve));
  appUrl = `http://127.0.0.1:${appServer.address().port}/`;
  extServer = serve(extDir);
  await new Promise((resolve) => extServer.listen(0, "127.0.0.1", resolve));
  popupUrl = `http://127.0.0.1:${extServer.address().port}/popup.html`;
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
});

after(async () => {
  await browser?.close();
  appServer?.close();
  extServer?.close();
});

async function openPage(t, url) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  const requests = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => requests.push(request.url()));
  await page.goto(url);
  const origin = new URL(url).origin;
  t.after(async () => {
    assert.deepEqual(errors, [], "page must not throw");
    assert.ok(
      requests.every((r) => r.startsWith(origin)),
      `no request may leave the page origin, saw: ${requests.join(", ")}`,
    );
    await page.close();
  });
  return page;
}

function sampleButton(page, label) {
  return page.getByRole("button", { name: label, exact: false });
}

async function statusIs(page, selector, text) {
  await page.waitForFunction(
    ([sel, expected]) => document.querySelector(sel)?.textContent.includes(expected),
    [selector, text],
    { timeout: 20000 },
  );
}

test("review page: every sample renders, and the clean presentation review marks its invented surface", async (t) => {
  const page = await openPage(t, appUrl);
  assert.equal(await page.locator("#sample-list button").count(), 7);
  await sampleButton(page, "over-21 NightPass presentation").click();
  await page.locator("#results").waitFor({ state: "visible" });
  assert.match(await page.locator("#review-request").textContent(), /presentCredential/);
  assert.equal(await page.locator("#invented-block").isVisible(), true);
  assert.ok((await page.locator("#prove-list li").count()) >= 1);
  assert.ok((await page.locator("#private-list li").count()) >= 1);
});

test("review page: an approval is forwarded through the mediator and logged; a blocked request is never forwarded, even on approve", async (t) => {
  const page = await openPage(t, appUrl);
  await sampleButton(page, "over-21 NightPass presentation").click();
  await page.locator("#results").waitFor({ state: "visible" });
  await page.getByRole("button", { name: "Approve (simulated)" }).click();
  await statusIs(page, "#decision-note", "forwarded to the simulated wallet stub");
  const logAfterApprove = await page.locator("#mediation-log").textContent();
  assert.match(logAfterApprove, /presentCredential/);
  assert.match(logAfterApprove, /forwarded to the simulated wallet stub/);

  await sampleButton(page, "non-testnet network").click();
  await page.getByRole("button", { name: "Approve (simulated)" }).click();
  await statusIs(page, "#decision-note", "never forwarded");
  const logItems = await page.locator("#mediation-log li").allTextContents();
  assert.match(logItems.at(-1), /submitTransaction/);
  assert.match(logItems.at(-1), /not forwarded/);
});

test("page vault: create, add, metadata-only list, reveal on click, lock clears the secret and hides the panel", async (t) => {
  const page = await openPage(t, appUrl);
  await page.locator("#vault-passphrase").fill("invented-passphrase-23");
  await page.locator("#vault-create").click();
  await statusIs(page, "#vault-status", "Vault created and unlocked");
  assert.equal(await page.locator("#vault-passphrase").inputValue(), "");
  await page.locator("#vault-entry-panel").waitFor({ state: "visible" });

  await page.locator("#vault-entry-label").fill("Invented workshop sign-in");
  await page.locator("#vault-entry-secret").fill("invented-secret-23");
  await page.locator("#vault-add").click();
  await statusIs(page, "#vault-status", "Entry sealed into the vault");
  const listText = await page.locator("#vault-entries").textContent();
  assert.match(listText, /Invented workshop sign-in/);
  assert.ok(!(await page.locator("body").textContent()).includes("invented-secret-23"),
    "the secret must not render anywhere before Reveal");

  await page.getByRole("button", { name: "Reveal secret (simulated)" }).click();
  await page.waitForFunction(
    () => document.querySelector("#vault-revealed-text")?.textContent === "invented-secret-23",
    undefined,
    { timeout: 20000 },
  );

  await page.locator("#vault-lock").click();
  await page.locator("#vault-entry-panel").waitFor({ state: "hidden" });
  assert.equal(await page.locator("#vault-revealed-text").textContent(), "");
});

test("page vault: a failed open clears the passphrase field (GROK-60 F2, at DOM level)", async (t) => {
  const page = await openPage(t, appUrl);
  await page.locator("#vault-passphrase").fill("invented-passphrase-23");
  await page.locator("#vault-create").click();
  await statusIs(page, "#vault-status", "Vault created and unlocked");
  await page.locator("#vault-lock").click();
  await page.locator("#vault-entry-panel").waitFor({ state: "hidden" });

  await page.locator("#vault-passphrase").fill("wrong-passphrase-23");
  await page.locator("#vault-open").click();
  await statusIs(page, "#vault-status", "Could not open the vault");
  assert.equal(await page.locator("#vault-passphrase").inputValue(), "",
    "the passphrase field must be cleared after a failed open");
});

test("popup: samples mediate, the vault seals and reveals, and the exported backup is ciphertext only", async (t) => {
  const page = await openPage(t, popupUrl);
  // CLAUDE-SHROUD-24 (GROK-65 F4): the in-memory fallback is named
  // in the load-time status, before any action is taken.
  assert.match(await page.locator("#pv-status").textContent(), /Extension storage is unavailable here/,
    "the load-time status must name the unavailable extension storage");
  assert.equal(await page.locator("#samples button").count(), 7);
  await sampleButton(page, "A workshop site asks to connect").click();
  await page.getByRole("button", { name: "Approve (simulated)" }).click();
  await statusIs(page, "#decision", "forwarded to the simulated wallet stub");

  await page.locator("#pv-passphrase").fill("invented-passphrase-23");
  await page.locator("#pv-create").click();
  await statusIs(page, "#pv-status", "Vault created and unlocked");
  assert.match(await page.locator("#pv-status").textContent(), /memory only/,
    "served as a plain page, extension storage is unavailable and the fallback must be stated");
  await page.locator("#pv-panel").waitFor({ state: "visible" });

  await page.locator("#pv-entry-label").fill("Invented popup entry");
  await page.locator("#pv-entry-secret").fill("invented-popup-secret-23");
  await page.locator("#pv-add").click();
  await statusIs(page, "#pv-status", "Entry sealed into the vault");
  assert.ok(!(await page.locator("body").textContent()).includes("invented-popup-secret-23"),
    "the secret must not render anywhere before Reveal");

  await page.locator("#pv-backup-export").click();
  await statusIs(page, "#pv-status", "Sealed backup shown in the backup box");
  const backup = await page.locator("#pv-backup-text").inputValue();
  const blob = JSON.parse(backup);
  assert.equal(blob.version, 2);
  assert.ok(!backup.includes("invented-passphrase-23"), "the passphrase is never in a backup");
  assert.ok(!backup.includes("invented-popup-secret-23"), "no plaintext secret in a backup");

  await page.getByRole("button", { name: "Reveal secret (simulated)" }).click();
  await page.waitForFunction(
    () => document.querySelector("#pv-revealed-text")?.textContent === "invented-popup-secret-23",
    undefined,
    { timeout: 20000 },
  );
  await page.locator("#pv-lock").click();
  await page.locator("#pv-panel").waitFor({ state: "hidden" });
  assert.equal(await page.locator("#pv-revealed-text").textContent(), "");
});
