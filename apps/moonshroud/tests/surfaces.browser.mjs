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

async function openPage(t, url, initScript) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  if (initScript) await page.addInitScript(initScript);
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
  // CLAUDE-SHROUD-51 (GROK-78 F3): the shipped sign-data sample
  // carries no message, so its on-page review must carry the
  // cannot-read warning and list no message as shown.
  await sampleButton(page, "A site asks for a data signature").click();
  await page.locator("#results").waitFor({ state: "visible" });
  assert.match(await page.locator("#warning-list").textContent(), /never sign what you cannot read — reject/);
  assert.ok(!(await page.locator("#share-list").textContent()).includes("the message being signed"),
    "the shipped sign-data sample must not list a message as shown");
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

test("review page: a pasted request is reviewed locally, never mediated, and bad input reviews nothing (CLAUDE-SHROUD-39)", async (t) => {
  const page = await openPage(t, appUrl);
  // CLAUDE-SHROUD-51 (GROK-78 F4): a sample is shown FIRST, so the
  // paste below must clear a live current sample — before, the DOM
  // test pasted with no sample shown and only a string pin guarded
  // the clear.
  await page.getByRole("button", { name: /A workshop site asks to connect/ }).click();
  await page.locator("#results").waitFor({ state: "visible" });
  assert.match(await page.locator("#review-request").textContent(), /connect/);
  // A pasted non-testnet transfer reviews as blocked...
  await page.locator("#custom-request-text").fill(
    JSON.stringify({ method: "makeTransfer", origin: "https://shop.example", network: "mainnet", params: { recipient: "sample-recipient", amount: "10 (sample units)" } }),
  );
  await page.locator("#custom-review-button").click();
  await page.locator("#results").waitFor({ state: "visible" });
  assert.match(await page.locator("#review-request").textContent(), /makeTransfer/);
  assert.equal(await page.locator("#review-risk").textContent(), "blocked");
  assert.match(await page.locator("#decision-note").textContent(), /reviewed only/);
  // ...and neither Approve nor Reject can act on it (the sample
  // shown above was cleared by the paste): the mediation log stays
  // empty after both clicks (CLAUDE-SHROUD-51, GROK-78 F4).
  await page.getByRole("button", { name: "Approve (simulated)" }).click();
  assert.match(await page.locator("#mediation-log").textContent(), /No mediated requests yet/);
  await page.getByRole("button", { name: "Reject (simulated)" }).click();
  assert.match(await page.locator("#mediation-log").textContent(), /No mediated requests yet/);
  // Invalid JSON reviews nothing and says so.
  await page.locator("#custom-request-text").fill("{not json");
  await page.locator("#custom-review-button").click();
  assert.equal(await page.locator("#custom-review-error").isVisible(), true);
  assert.match(await page.locator("#custom-review-error").textContent(), /not valid JSON/);
  // CLAUDE-SHROUD-57 (GROK-81 F1, the D7 half of GROK-78 F1): the
  // reviewed-only note from the good paste above must not stay on
  // screen beside the refusal error.
  assert.equal(await page.locator("#decision-note").isHidden(), true);
  // Valid JSON that is not a request object reviews nothing either.
  await page.locator("#custom-request-text").fill(JSON.stringify({ origin: "https://shop.example" }));
  await page.locator("#custom-review-button").click();
  assert.match(await page.locator("#custom-review-error").textContent(), /not a reviewable request/);
  assert.equal(await page.locator("#decision-note").isHidden(), true);
  // A clean pasted connect on Preview reviews as medium risk:
  // connect carries the core's session-identification warning.
  await page.locator("#custom-request-text").fill(
    JSON.stringify({ method: "connect", origin: "https://workshop.example", network: "preview" }),
  );
  await page.locator("#custom-review-button").click();
  assert.equal(await page.locator("#review-risk").textContent(), "medium");
  assert.equal(await page.locator("#custom-review-error").isVisible(), false);
  // CLAUDE-SHROUD-51 (GROK-78 F1): bad JSON raises the error line,
  // then clicking a sample must hide it — the sample's review must
  // not sit under a stale error.
  await page.locator("#custom-request-text").fill("{not json");
  await page.locator("#custom-review-button").click();
  assert.equal(await page.locator("#custom-review-error").isVisible(), true);
  await sampleButton(page, "A workshop site asks to connect").click();
  await page.locator("#results").waitFor({ state: "visible" });
  assert.match(await page.locator("#review-request").textContent(), /connect/);
  assert.equal(await page.locator("#custom-review-error").isVisible(), false,
    "showing a sample review must hide the stale custom-review error line");
});

test("page vault: create, add, metadata-only list, reveal on click, lock clears the secret and hides the panel", async (t) => {
  const page = await openPage(t, appUrl);
  await page.locator("#vault-passphrase").fill("invented-passphrase-23");
  await page.locator("#vault-passphrase-confirm").fill("invented-passphrase-23");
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

  // CLAUDE-SHROUD-48 (GROK-74 F3): while unlocked with nothing
  // revealed, the Hide button is not visible — it is reachable
  // only while a secret is showing.
  assert.equal(await page.locator("#vault-revealed-hide").isVisible(), false,
    "the Hide button must not be visible while nothing is revealed");
  // CLAUDE-SHROUD-48 (GROK-74 F2): half-type into the add-entry
  // label, the filter and the new-passphrase field BEFORE Reveal;
  // Hide must leave every one of them — and the status, the entry
  // list and the Lock button — exactly as it found them.
  await page.locator("#vault-entry-label").fill("Half-typed next label");
  await page.locator("#vault-entry-filter").fill("Invented");
  await page.locator("#vault-new-passphrase").fill("half-typed-new-pass-48");

  await page.getByRole("button", { name: "Reveal secret (simulated)" }).click();
  await page.waitForFunction(
    () => document.querySelector("#vault-revealed-text")?.textContent === "invented-secret-23",
    undefined,
    { timeout: 20000 },
  );
  const statusBeforeHide = await page.locator("#vault-status").textContent();
  const entriesBeforeHide = await page.locator("#vault-entries").innerHTML();
  const lockBeforeHide = await page.locator("#vault-lock").textContent();

  // Slice 34: Hide takes the secret back off the screen without
  // locking — the panel and entry list stay, the box hides, and a
  // fresh Reveal shows the secret again.
  await page.locator("#vault-revealed-hide").click();
  assert.equal(await page.locator("#vault-entries").innerHTML(), entriesBeforeHide,
    "Hide must not change the entry list HTML (GROK-74 F2)");
  assert.equal(await page.locator("#vault-revealed-text").textContent(), "");
  assert.equal(await page.locator("#vault-revealed").isHidden(), true);
  assert.equal(await page.locator("#vault-status").textContent(), statusBeforeHide,
    "Hide must not change the status text (GROK-74 F2)");
  assert.equal(await page.locator("#vault-entry-label").inputValue(), "Half-typed next label",
    "Hide must not wipe the half-typed add-entry label (GROK-74 F2)");
  assert.equal(await page.locator("#vault-entry-filter").inputValue(), "Invented",
    "Hide must not wipe the half-typed filter (GROK-74 F2)");
  assert.equal(await page.locator("#vault-new-passphrase").inputValue(), "half-typed-new-pass-48",
    "Hide must not wipe the half-typed new passphrase (GROK-74 F2)");
  assert.equal(await page.locator("#vault-lock").textContent(), lockBeforeHide,
    "Hide must not change the Lock button (GROK-74 F2)");
  assert.equal(await page.locator("#vault-lock").isVisible(), true,
    "the vault stays unlocked across Hide — the Lock button stays visible");
  await page.locator("#vault-entry-panel").waitFor({ state: "visible" });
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

test("page vault: change passphrase re-seals — the old passphrase fails, the new one opens, entries survive (CLAUDE-SHROUD-29)", async (t) => {
  const page = await openPage(t, appUrl);
  // The change row and button are hidden until a vault is unlocked.
  assert.equal(await page.locator("#vault-change-row").isHidden(), true);
  assert.equal(await page.locator("#vault-change-passphrase").isHidden(), true);
  await page.locator("#vault-passphrase").fill("invented-passphrase-29");
  await page.locator("#vault-passphrase-confirm").fill("invented-passphrase-29");
  await page.locator("#vault-create").click();
  await statusIs(page, "#vault-status", "Vault created and unlocked");
  await page.locator("#vault-entry-label").fill("Invented change entry");
  await page.locator("#vault-entry-secret").fill("invented-change-secret-29");
  await page.locator("#vault-add").click();
  await statusIs(page, "#vault-status", "Entry sealed into the vault");
  assert.equal(await page.locator("#vault-change-row").isVisible(), true);

  // An empty new passphrase is refused and the vault stays unlocked.
  await page.locator("#vault-change-passphrase").click();
  await statusIs(page, "#vault-status", "Could not change the passphrase");
  assert.equal(await page.locator("#vault-entry-panel").isVisible(), true);

  await page.locator("#vault-new-passphrase").fill("invented-new-passphrase-29");
  await page.locator("#vault-new-passphrase-confirm").fill("invented-new-passphrase-29");
  await page.locator("#vault-change-passphrase").click();
  await statusIs(page, "#vault-status", "Passphrase changed");
  assert.equal(await page.locator("#vault-new-passphrase").inputValue(), "",
    "the new-passphrase field must be cleared after a change attempt");

  await page.locator("#vault-lock").click();
  await page.locator("#vault-entry-panel").waitFor({ state: "hidden" });
  assert.equal(await page.locator("#vault-change-row").isHidden(), true);
  await page.locator("#vault-passphrase").fill("invented-passphrase-29");
  await page.locator("#vault-open").click();
  await statusIs(page, "#vault-status", "Could not open the vault");
  await page.locator("#vault-passphrase").fill("invented-new-passphrase-29");
  await page.locator("#vault-open").click();
  await statusIs(page, "#vault-status", "Vault unlocked");
  assert.match(await page.locator("#vault-entries").textContent(), /Invented change entry/);
});

test("page vault: a failed open clears the passphrase field (GROK-60 F2, at DOM level)", async (t) => {
  const page = await openPage(t, appUrl);
  await page.locator("#vault-passphrase").fill("invented-passphrase-23");
  await page.locator("#vault-passphrase-confirm").fill("invented-passphrase-23");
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
  await page.locator("#pv-passphrase-confirm").fill("invented-passphrase-23");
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

  // GROK-67 F3 (CLAUDE-SHROUD-28): re-fill the passphrase field
  // before Export — create cleared it, so the "passphrase is never
  // in a backup" assertions below could not fail while it sat empty.
  await page.locator("#pv-passphrase").fill("invented-passphrase-23");
  await page.locator("#pv-backup-export").click();
  await statusIs(page, "#pv-status", "Sealed backup shown in the backup box");
  const backup = await page.locator("#pv-backup-text").inputValue();
  const blob = JSON.parse(backup);
  assert.equal(blob.version, 2);
  assert.ok(!backup.includes("invented-passphrase-23"), "the passphrase is never in a backup");
  assert.ok(!backup.includes("invented-popup-secret-23"), "no plaintext secret in a backup");

  // CLAUDE-SHROUD-48 (GROK-74 F3): while unlocked with nothing
  // revealed, the popup's Hide button is not visible either.
  assert.equal(await page.locator("#pv-revealed-hide").isVisible(), false,
    "the Hide button must not be visible while nothing is revealed");
  // CLAUDE-SHROUD-48 (GROK-74 F2): half-type into the popup's
  // add-entry label, filter and new-passphrase fields BEFORE
  // Reveal; Hide must leave all of them untouched.
  await page.locator("#pv-entry-label").fill("Half-typed popup label");
  await page.locator("#pv-entry-filter").fill("Invented");
  await page.locator("#pv-new-passphrase").fill("half-typed-popup-pass-48");

  await page.getByRole("button", { name: "Reveal secret (simulated)" }).click();
  await page.waitForFunction(
    () => document.querySelector("#pv-revealed-text")?.textContent === "invented-popup-secret-23",
    undefined,
    { timeout: 20000 },
  );
  const pvStatusBeforeHide = await page.locator("#pv-status").textContent();
  const pvEntriesBeforeHide = await page.locator("#pv-entries").innerHTML();
  const pvLockBeforeHide = await page.locator("#pv-lock").textContent();

  // Slice 34: same Hide contract in the popup.
  await page.locator("#pv-revealed-hide").click();
  assert.equal(await page.locator("#pv-entries").innerHTML(), pvEntriesBeforeHide,
    "Hide must not change the entry list HTML (GROK-74 F2)");
  assert.equal(await page.locator("#pv-revealed-text").textContent(), "");
  assert.equal(await page.locator("#pv-revealed").isHidden(), true);
  assert.equal(await page.locator("#pv-status").textContent(), pvStatusBeforeHide,
    "Hide must not change the status text (GROK-74 F2)");
  assert.equal(await page.locator("#pv-entry-label").inputValue(), "Half-typed popup label",
    "Hide must not wipe the half-typed add-entry label (GROK-74 F2)");
  assert.equal(await page.locator("#pv-entry-filter").inputValue(), "Invented",
    "Hide must not wipe the half-typed filter (GROK-74 F2)");
  assert.equal(await page.locator("#pv-new-passphrase").inputValue(), "half-typed-popup-pass-48",
    "Hide must not wipe the half-typed new passphrase (GROK-74 F2)");
  assert.equal(await page.locator("#pv-lock").textContent(), pvLockBeforeHide,
    "Hide must not change the Lock button (GROK-74 F2)");
  assert.equal(await page.locator("#pv-lock").isVisible(), true,
    "the vault stays unlocked across Hide — the Lock button stays visible");
  await page.locator("#pv-panel").waitFor({ state: "visible" });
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

test("popup: a pasted request is reviewed locally, never mediated, and bad input reviews nothing (CLAUDE-SHROUD-41)", async (t) => {
  const page = await openPage(t, popupUrl);
  // CLAUDE-SHROUD-54 (GROK-79 F2): show a sample and Approve it
  // FIRST, so the paste below must clear live approve / reject
  // buttons and a later decision re-renders the mediation log —
  // before, the test pasted with no buttons on screen and read a
  // log nothing had re-rendered, so a forwarded paste or a
  // surviving button passed it.
  await sampleButton(page, "A workshop site asks to connect").click();
  await page.getByRole("button", { name: "Approve (simulated)" }).click();
  await statusIs(page, "#decision", "forwarded to the simulated wallet stub");
  assert.equal((await page.locator("#log li").allTextContents()).length, 1);
  // A pasted non-testnet transfer reviews as blocked...
  await page.locator("#custom-request-text").fill(
    JSON.stringify({ method: "makeTransfer", origin: "https://shop.example", network: "mainnet", params: { recipient: "sample-recipient", amount: "10 (sample units)" } }),
  );
  await page.locator("#custom-review-button").click();
  assert.match(await page.locator("#review").textContent(), /Risk: blocked/);
  assert.match(await page.locator("#decision").textContent(), /reviewed only/);
  // ...and no approve / reject buttons remain to act on it.
  assert.equal(await page.getByRole("button", { name: "Approve (simulated)" }).count(), 0);
  assert.equal(await page.getByRole("button", { name: "Reject (simulated)" }).count(), 0);
  // Show a sample and decide once more so renderLog() runs: the
  // log must hold only the two sample entries — the paste was
  // never mediated (CLAUDE-SHROUD-54, GROK-79 F2).
  await sampleButton(page, "A workshop site asks to connect").click();
  await page.getByRole("button", { name: "Approve (simulated)" }).click();
  await statusIs(page, "#decision", "forwarded to the simulated wallet stub");
  const logItems = await page.locator("#log li").allTextContents();
  assert.equal(logItems.length, 2, "the log holds only the two sample entries");
  assert.ok(logItems.every((item) => item.includes("connect")), logItems.join(" | "));
  // Invalid JSON reviews nothing and says so.
  await page.locator("#custom-request-text").fill("{not json");
  await page.locator("#custom-review-button").click();
  assert.equal(await page.locator("#custom-review-error").isVisible(), true);
  assert.match(await page.locator("#custom-review-error").textContent(), /not valid JSON/);
  // CLAUDE-SHROUD-54 (GROK-79 F1): bad JSON raises the error line,
  // then clicking a sample must hide it — the sample's review must
  // not sit under a stale error.
  await sampleButton(page, "A workshop site asks to connect").click();
  assert.match(await page.locator("#review").textContent(), /Risk: medium/);
  assert.equal(await page.locator("#custom-review-error").isVisible(), false,
    "showing a sample review must hide the stale custom-review error line");
  // CLAUDE-SHROUD-54 (GROK-79 F1): a good paste shows the
  // reviewed-only note; a later refused paste must clear it, so it
  // does not sit beside the new error line.
  await page.locator("#custom-request-text").fill(
    JSON.stringify({ method: "connect", origin: "https://workshop.example", network: "preview" }),
  );
  await page.locator("#custom-review-button").click();
  assert.match(await page.locator("#decision").textContent(), /reviewed only/);
  await page.locator("#custom-request-text").fill("{not json");
  await page.locator("#custom-review-button").click();
  assert.equal(await page.locator("#custom-review-error").isVisible(), true);
  assert.ok(!(await page.locator("#decision").textContent()).includes("reviewed only"),
    "a refused paste must clear the earlier reviewed-only note");
  // Valid JSON that is not a request object reviews nothing either.
  await page.locator("#custom-request-text").fill(JSON.stringify({ origin: "https://shop.example" }));
  await page.locator("#custom-review-button").click();
  assert.match(await page.locator("#custom-review-error").textContent(), /not a reviewable request/);
  // A clean pasted connect on Preview (testnet) reviews as medium.
  await page.locator("#custom-request-text").fill(
    JSON.stringify({ method: "connect", origin: "https://workshop.example", network: "preview" }),
  );
  await page.locator("#custom-review-button").click();
  assert.match(await page.locator("#review").textContent(), /Risk: medium/);
  assert.equal(await page.locator("#custom-review-error").isVisible(), false);
});

test("popup: change passphrase re-seals — the old passphrase fails, the new one opens, entries survive (CLAUDE-SHROUD-29)", async (t) => {
  const page = await openPage(t, popupUrl);
  // The change controls live inside the panel, hidden until unlocked.
  assert.equal(await page.locator("#pv-change-passphrase").isHidden(), true);
  await page.locator("#pv-passphrase").fill("invented-passphrase-29");
  await page.locator("#pv-passphrase-confirm").fill("invented-passphrase-29");
  await page.locator("#pv-create").click();
  await statusIs(page, "#pv-status", "Vault created and unlocked");
  await page.locator("#pv-entry-label").fill("Invented popup change entry");
  await page.locator("#pv-entry-secret").fill("invented-popup-change-secret-29");
  await page.locator("#pv-add").click();
  await statusIs(page, "#pv-status", "Entry sealed into the vault");
  assert.equal(await page.locator("#pv-change-passphrase").isVisible(), true);

  await page.locator("#pv-new-passphrase").fill("invented-new-passphrase-29");
  await page.locator("#pv-new-passphrase-confirm").fill("invented-new-passphrase-29");
  await page.locator("#pv-change-passphrase").click();
  await statusIs(page, "#pv-status", "Passphrase changed");
  assert.equal(await page.locator("#pv-new-passphrase").inputValue(), "",
    "the new-passphrase field must be cleared after a change attempt");

  await page.locator("#pv-lock").click();
  await page.locator("#pv-panel").waitFor({ state: "hidden" });
  await page.locator("#pv-passphrase").fill("invented-passphrase-29");
  await page.locator("#pv-open").click();
  await statusIs(page, "#pv-status", "Could not open the vault");
  await page.locator("#pv-passphrase").fill("invented-new-passphrase-29");
  await page.locator("#pv-open").click();
  await statusIs(page, "#pv-status", "Vault unlocked");
  assert.match(await page.locator("#pv-entries").textContent(), /Invented popup change entry/);
});

// GROK-67 F5 (CLAUDE-SHROUD-28): no test drove the popup's
// restore-failure branch — deleting restoreBackup's whole flush /
// rollback block passed both suites (GROK-67 M1). This test injects
// a fake chrome.storage.local whose set() rejects (a simulated
// quota error) before the popup loads, so the surface runs on the
// real chrome-storage adapter, and drives restoreBackup itself:
// the failed restore must say it did not land, leave the area
// empty, Open must find no vault, and a retry must land and open.
test("popup: a restore whose storage write fails says it did not land, keeps nothing, and a retry lands (CLAUDE-SHROUD-28)", async (t) => {
  const page = await openPage(t, popupUrl, () => {
    const map = new Map();
    // CLAUDE-SHROUD-35 (GROK-70 F6): a working onChanged fan-out,
    // not a no-op — listeners are kept and set/remove fire them,
    // so the adapter's cross-instance follower really runs here.
    const listeners = [];
    const fire = (key) => {
      const change = { [key]: { newValue: map.has(key) ? map.get(key) : undefined } };
      for (const fn of listeners) fn(change, "local");
    };
    window.__vaultArea = map;
    window.__failSet = false;
    globalThis.chrome = {
      storage: {
        local: {
          get: async (k) => (map.has(k) ? { [k]: map.get(k) } : {}),
          set: async (obj) => {
            if (window.__failSet) throw new Error("QUOTA_BYTES quota exceeded (simulated)");
            for (const [k, v] of Object.entries(obj)) { map.set(k, v); fire(k); }
          },
          remove: async (k) => { map.delete(k); fire(k); },
        },
        onChanged: { addListener: (fn) => listeners.push(fn) },
      },
    };
  });
  await page.locator("#pv-passphrase").fill("invented-passphrase-23");
  await page.locator("#pv-passphrase-confirm").fill("invented-passphrase-23");
  await page.locator("#pv-create").click();
  await statusIs(page, "#pv-status", "Vault created and unlocked");
  await page.locator("#pv-entry-label").fill("Invented restore-failure entry");
  await page.locator("#pv-entry-secret").fill("invented-restore-secret-28");
  await page.locator("#pv-add").click();
  await statusIs(page, "#pv-status", "Entry sealed into the vault");
  await page.locator("#pv-backup-export").click();
  await statusIs(page, "#pv-status", "Sealed backup shown in the backup box");
  const backup = await page.locator("#pv-backup-text").inputValue();
  await page.locator("#pv-forget").click();
  await statusIs(page, "#pv-status", "Forgotten");
  assert.equal(await page.evaluate(() => window.__vaultArea.size), 0, "Forget empties the injected area");

  await page.evaluate(() => { window.__failSet = true; });
  await page.locator("#pv-backup-text").fill(backup);
  await page.locator("#pv-backup-restore").click();
  await statusIs(page, "#pv-status", "The restore did not land");
  assert.equal(await page.evaluate(() => window.__vaultArea.size), 0,
    "a restore whose write fails must leave the storage area empty (GROK-67 F1/F5)");
  await page.locator("#pv-passphrase").fill("invented-passphrase-23");
  await page.locator("#pv-open").click();
  await statusIs(page, "#pv-status", "no vault");

  await page.evaluate(() => { window.__failSet = false; });
  await page.locator("#pv-backup-text").fill(backup);
  await page.locator("#pv-backup-restore").click();
  await statusIs(page, "#pv-status", "Backup restored");
  await page.locator("#pv-passphrase").fill("invented-passphrase-23");
  await page.locator("#pv-open").click();
  await statusIs(page, "#pv-status", "Vault unlocked");
  assert.match(await page.locator("#pv-entries").textContent(), /Invented restore-failure entry/);
});

// GROK-68 F1 (CLAUDE-SHROUD-30): no test drove the popup's
// lock-on-external-change — gutting the callback while keeping its
// status passed every suite (GROK-68 X1). This test injects a fake
// chrome.storage whose onChanged keeps a REAL listener list and
// exposes window.__fireChange, so the slice-24 follower runs end to
// end: an external change locks and drops the open vault, and a
// removal afterwards leaves Open with no vault.
test("popup: a change fired from another window locks and drops the open vault (CLAUDE-SHROUD-30)", async (t) => {
  const page = await openPage(t, popupUrl, () => {
    const map = new Map();
    const listeners = [];
    window.__fireChange = (newValue) => {
      if (newValue === undefined) map.delete("moonshroud.vault.v1");
      else map.set("moonshroud.vault.v1", newValue);
      const change = { "moonshroud.vault.v1": { newValue } };
      for (const fn of listeners) fn(change, "local");
    };
    globalThis.chrome = {
      storage: {
        local: {
          get: async (k) => (map.has(k) ? { [k]: map.get(k) } : {}),
          set: async (obj) => { for (const [k, v] of Object.entries(obj)) map.set(k, v); },
          remove: async (k) => map.delete(k),
        },
        onChanged: { addListener: (fn) => listeners.push(fn) },
      },
    };
  });
  await page.locator("#pv-passphrase").fill("invented-passphrase-30");
  await page.locator("#pv-passphrase-confirm").fill("invented-passphrase-30");
  await page.locator("#pv-create").click();
  await statusIs(page, "#pv-status", "Vault created and unlocked");
  await page.locator("#pv-panel").waitFor({ state: "visible" });
  await page.locator("#pv-passphrase").fill("leftover-passphrase-30");

  await page.evaluate(() => window.__fireChange("sealed-by-another-window"));
  await statusIs(page, "#pv-status", "locked and dropped");
  await page.locator("#pv-panel").waitFor({ state: "hidden" });
  assert.equal(await page.locator("#pv-passphrase").inputValue(), "",
    "an external change must clear the passphrase field as it locks");

  await page.evaluate(() => window.__fireChange(undefined));
  await statusIs(page, "#pv-status", "removed in another Moonshroud window");
  assert.match(await page.locator("#pv-status").textContent(), /nothing was locked/,
    "with no vault open, the status must not claim a lock (GROK-68 F4)");
  await page.locator("#pv-passphrase").fill("invented-passphrase-30");
  await page.locator("#pv-open").click();
  await statusIs(page, "#pv-status", "no vault");
});

// GROK-68 F6 (CLAUDE-SHROUD-30): the popup's failed-open passphrase
// clear was asserted only by text pins — removing it passed the
// browser suite 8/8 (GROK-68 D2). Drive a failed open in the popup
// itself and read the field.
test("popup: a failed open clears the passphrase field (CLAUDE-SHROUD-30)", async (t) => {
  const page = await openPage(t, popupUrl);
  await page.locator("#pv-passphrase").fill("invented-passphrase-30");
  await page.locator("#pv-passphrase-confirm").fill("invented-passphrase-30");
  await page.locator("#pv-create").click();
  await statusIs(page, "#pv-status", "Vault created and unlocked");
  await page.locator("#pv-lock").click();
  await page.locator("#pv-panel").waitFor({ state: "hidden" });
  await page.locator("#pv-passphrase").fill("wrong-passphrase-30");
  await page.locator("#pv-open").click();
  await statusIs(page, "#pv-status", "Could not open the vault");
  assert.equal(await page.locator("#pv-passphrase").inputValue(), "",
    "the popup passphrase field must be cleared after a failed open");
});

test("page vault: edit label and secret, lock, reopen — the edited values are what is stored (CLAUDE-SHROUD-31)", async (t) => {
  const page = await openPage(t, appUrl);
  await page.locator("#vault-passphrase").fill("invented-passphrase-31");
  await page.locator("#vault-passphrase-confirm").fill("invented-passphrase-31");
  await page.locator("#vault-create").click();
  await statusIs(page, "#vault-status", "Vault created and unlocked");
  await page.locator("#vault-entry-label").fill("Invented edit entry");
  await page.locator("#vault-entry-secret").fill("invented-secret-before-31");
  await page.locator("#vault-add").click();
  await statusIs(page, "#vault-status", "Entry sealed into the vault");

  await page.getByRole("button", { name: "Edit (simulated)" }).click();
  await page.locator("#vault-entry-edit-panel").waitFor({ state: "visible" });
  assert.equal(await page.locator("#vault-entry-edit-label").inputValue(), "Invented edit entry");
  assert.equal(await page.locator("#vault-entry-edit-secret").inputValue(), "invented-secret-before-31");
  await page.locator("#vault-entry-edit-label").fill("Invented edited entry");
  await page.locator("#vault-entry-edit-secret").fill("invented-secret-after-31");
  await page.locator("#vault-entry-edit-save").click();
  await statusIs(page, "#vault-status", "Entry updated");
  assert.equal(await page.locator("#vault-entry-edit-secret").inputValue(), "",
    "the edit secret field must be cleared after a save");
  await page.locator("#vault-entry-edit-panel").waitFor({ state: "hidden" });
  assert.match(await page.locator("#vault-entries").textContent(), /Invented edited entry/);

  await page.locator("#vault-lock").click();
  await page.locator("#vault-entry-panel").waitFor({ state: "hidden" });
  await page.locator("#vault-passphrase").fill("invented-passphrase-31");
  await page.locator("#vault-open").click();
  await statusIs(page, "#vault-status", "Vault unlocked");
  assert.match(await page.locator("#vault-entries").textContent(), /Invented edited entry/);
  await page.getByRole("button", { name: "Reveal secret (simulated)" }).click();
  await page.waitForFunction(
    () => document.querySelector("#vault-revealed-text")?.textContent === "invented-secret-after-31",
    undefined,
    { timeout: 20000 },
  );
});

test("page vault: remove takes two steps, lock, reopen — the entry is gone (CLAUDE-SHROUD-31)", async (t) => {
  const page = await openPage(t, appUrl);
  await page.locator("#vault-passphrase").fill("invented-passphrase-31");
  await page.locator("#vault-passphrase-confirm").fill("invented-passphrase-31");
  await page.locator("#vault-create").click();
  await statusIs(page, "#vault-status", "Vault created and unlocked");
  await page.locator("#vault-entry-label").fill("Invented remove entry");
  await page.locator("#vault-entry-secret").fill("invented-remove-secret-31");
  await page.locator("#vault-add").click();
  await statusIs(page, "#vault-status", "Entry sealed into the vault");

  // One click must not remove: Remove only arms the confirm step,
  // and Cancel disarms it with the entry still listed.
  await page.getByRole("button", { name: "Remove (simulated)" }).click();
  await page.getByRole("button", { name: "Confirm remove (simulated)" }).waitFor({ state: "visible" });
  assert.match(await page.locator("#vault-entries").textContent(), /Invented remove entry/);
  await page.getByRole("button", { name: "Cancel remove (simulated)" }).click();
  assert.match(await page.locator("#vault-entries").textContent(), /Invented remove entry/);

  await page.getByRole("button", { name: "Remove (simulated)" }).click();
  await page.getByRole("button", { name: "Confirm remove (simulated)" }).click();
  await statusIs(page, "#vault-status", "Entry removed");
  assert.ok(!(await page.locator("#vault-entries").textContent()).includes("Invented remove entry"));

  await page.locator("#vault-lock").click();
  await page.locator("#vault-entry-panel").waitFor({ state: "hidden" });
  await page.locator("#vault-passphrase").fill("invented-passphrase-31");
  await page.locator("#vault-open").click();
  await statusIs(page, "#vault-status", "Vault unlocked");
  assert.ok(!(await page.locator("#vault-entries").textContent()).includes("Invented remove entry"),
    "the removed entry must stay gone after a lock and reopen");
});

test("popup: edit label and secret, lock, reopen — the edited values are what is stored (CLAUDE-SHROUD-31)", async (t) => {
  const page = await openPage(t, popupUrl);
  await page.locator("#pv-passphrase").fill("invented-passphrase-31");
  await page.locator("#pv-passphrase-confirm").fill("invented-passphrase-31");
  await page.locator("#pv-create").click();
  await statusIs(page, "#pv-status", "Vault created and unlocked");
  await page.locator("#pv-entry-label").fill("Invented popup edit entry");
  await page.locator("#pv-entry-secret").fill("invented-popup-secret-before-31");
  await page.locator("#pv-add").click();
  await statusIs(page, "#pv-status", "Entry sealed into the vault");

  await page.getByRole("button", { name: "Edit (simulated)" }).click();
  await page.locator("#pv-entry-edit-panel").waitFor({ state: "visible" });
  assert.equal(await page.locator("#pv-entry-edit-secret").inputValue(), "invented-popup-secret-before-31");
  await page.locator("#pv-entry-edit-label").fill("Invented popup edited entry");
  await page.locator("#pv-entry-edit-secret").fill("invented-popup-secret-after-31");
  await page.locator("#pv-entry-edit-save").click();
  await statusIs(page, "#pv-status", "Entry updated");
  assert.equal(await page.locator("#pv-entry-edit-secret").inputValue(), "",
    "the edit secret field must be cleared after a save");

  await page.locator("#pv-lock").click();
  await page.locator("#pv-panel").waitFor({ state: "hidden" });
  await page.locator("#pv-passphrase").fill("invented-passphrase-31");
  await page.locator("#pv-open").click();
  await statusIs(page, "#pv-status", "Vault unlocked");
  assert.match(await page.locator("#pv-entries").textContent(), /Invented popup edited entry/);
  await page.getByRole("button", { name: "Reveal secret (simulated)" }).click();
  await page.waitForFunction(
    () => document.querySelector("#pv-revealed-text")?.textContent === "invented-popup-secret-after-31",
    undefined,
    { timeout: 20000 },
  );
});

test("popup: remove takes two steps, lock, reopen — the entry is gone (CLAUDE-SHROUD-31)", async (t) => {
  const page = await openPage(t, popupUrl);
  await page.locator("#pv-passphrase").fill("invented-passphrase-31");
  await page.locator("#pv-passphrase-confirm").fill("invented-passphrase-31");
  await page.locator("#pv-create").click();
  await statusIs(page, "#pv-status", "Vault created and unlocked");
  await page.locator("#pv-entry-label").fill("Invented popup remove entry");
  await page.locator("#pv-entry-secret").fill("invented-popup-remove-secret-31");
  await page.locator("#pv-add").click();
  await statusIs(page, "#pv-status", "Entry sealed into the vault");

  await page.getByRole("button", { name: "Remove (simulated)" }).click();
  await page.getByRole("button", { name: "Confirm remove (simulated)" }).waitFor({ state: "visible" });
  assert.match(await page.locator("#pv-entries").textContent(), /Invented popup remove entry/,
    "one click on Remove must not remove the entry");
  await page.getByRole("button", { name: "Confirm remove (simulated)" }).click();
  await statusIs(page, "#pv-status", "Entry removed");
  assert.ok(!(await page.locator("#pv-entries").textContent()).includes("Invented popup remove entry"));

  await page.locator("#pv-lock").click();
  await page.locator("#pv-panel").waitFor({ state: "hidden" });
  await page.locator("#pv-passphrase").fill("invented-passphrase-31");
  await page.locator("#pv-open").click();
  await statusIs(page, "#pv-status", "Vault unlocked");
  assert.ok(!(await page.locator("#pv-entries").textContent()).includes("Invented popup remove entry"),
    "the removed entry must stay gone after a lock and reopen");
});

// Slice 31, mirroring slice 29's failed-flush change-passphrase
// rule: an edit or remove whose storage write fails did not land —
// the popup locks, and the stored vault still holds the entry
// exactly as it was before the change.
test("popup: a failed-flush edit and a failed-flush remove lock the vault and the stored entry is unchanged (CLAUDE-SHROUD-31)", async (t) => {
  const page = await openPage(t, popupUrl, () => {
    const map = new Map();
    window.__failSet = false;
    globalThis.chrome = {
      storage: {
        local: {
          get: async (k) => (map.has(k) ? { [k]: map.get(k) } : {}),
          set: async (obj) => {
            if (window.__failSet) throw new Error("QUOTA_BYTES quota exceeded (simulated)");
            for (const [k, v] of Object.entries(obj)) map.set(k, v);
          },
          remove: async (k) => map.delete(k),
        },
        onChanged: { addListener: () => {} },
      },
    };
  });
  await page.locator("#pv-passphrase").fill("invented-passphrase-31");
  await page.locator("#pv-passphrase-confirm").fill("invented-passphrase-31");
  await page.locator("#pv-create").click();
  await statusIs(page, "#pv-status", "Vault created and unlocked");
  await page.locator("#pv-entry-label").fill("Invented flush entry");
  await page.locator("#pv-entry-secret").fill("invented-flush-secret-31");
  await page.locator("#pv-add").click();
  await statusIs(page, "#pv-status", "Entry sealed into the vault");

  await page.evaluate(() => { window.__failSet = true; });
  await page.getByRole("button", { name: "Edit (simulated)" }).click();
  await page.locator("#pv-entry-edit-label").fill("Invented unlanded edit");
  await page.locator("#pv-entry-edit-save").click();
  await statusIs(page, "#pv-status", "stored vault is unchanged");
  await page.locator("#pv-panel").waitFor({ state: "hidden" });
  await page.evaluate(() => { window.__failSet = false; });
  await page.locator("#pv-passphrase").fill("invented-passphrase-31");
  await page.locator("#pv-open").click();
  await statusIs(page, "#pv-status", "Vault unlocked");
  const afterEdit = await page.locator("#pv-entries").textContent();
  assert.match(afterEdit, /Invented flush entry/);
  assert.ok(!afterEdit.includes("Invented unlanded edit"),
    "the edit whose flush failed must not be in the stored vault");

  await page.evaluate(() => { window.__failSet = true; });
  await page.getByRole("button", { name: "Remove (simulated)" }).click();
  await page.getByRole("button", { name: "Confirm remove (simulated)" }).click();
  await statusIs(page, "#pv-status", "stored vault is unchanged");
  await page.locator("#pv-panel").waitFor({ state: "hidden" });
  await page.evaluate(() => { window.__failSet = false; });
  await page.locator("#pv-passphrase").fill("invented-passphrase-31");
  await page.locator("#pv-open").click();
  await statusIs(page, "#pv-status", "Vault unlocked");
  assert.match(await page.locator("#pv-entries").textContent(), /Invented flush entry/,
    "the removal whose flush failed must not land — the stored vault still holds the entry");
});

// GROK-68 F2, DOM half (CLAUDE-SHROUD-30): an Add whose storage
// write fails must lock the vault, and the unsaved entry must not
// reappear after a reopen — the S4 path the wiring guard protects,
// now driven in the DOM as well.
test("popup: an add whose storage write fails locks the vault and the entry never lands (CLAUDE-SHROUD-30)", async (t) => {
  const page = await openPage(t, popupUrl, () => {
    const map = new Map();
    window.__failSet = false;
    globalThis.chrome = {
      storage: {
        local: {
          get: async (k) => (map.has(k) ? { [k]: map.get(k) } : {}),
          set: async (obj) => {
            if (window.__failSet) throw new Error("QUOTA_BYTES quota exceeded (simulated)");
            for (const [k, v] of Object.entries(obj)) map.set(k, v);
          },
          remove: async (k) => map.delete(k),
        },
        onChanged: { addListener: () => {} },
      },
    };
  });
  await page.locator("#pv-passphrase").fill("invented-passphrase-30");
  await page.locator("#pv-passphrase-confirm").fill("invented-passphrase-30");
  await page.locator("#pv-create").click();
  await statusIs(page, "#pv-status", "Vault created and unlocked");
  await page.evaluate(() => { window.__failSet = true; });
  await page.locator("#pv-entry-label").fill("Invented unsaved entry");
  await page.locator("#pv-entry-secret").fill("invented-unsaved-secret-30");
  await page.locator("#pv-add").click();
  await statusIs(page, "#pv-status", "did not land");
  await page.locator("#pv-panel").waitFor({ state: "hidden" });
  await page.evaluate(() => { window.__failSet = false; });
  await page.locator("#pv-passphrase").fill("invented-passphrase-30");
  await page.locator("#pv-open").click();
  await statusIs(page, "#pv-status", "Vault unlocked");
  assert.ok(!(await page.locator("#pv-entries").textContent()).includes("Invented unsaved entry"),
    "the entry whose write failed must not persist into the stored vault");
});

test("page vault: the filter narrows by label, kind and origin, never matches a secret, and lock clears it (CLAUDE-SHROUD-32)", async (t) => {
  const page = await openPage(t, appUrl);
  await page.locator("#vault-passphrase").fill("invented-passphrase-32");
  await page.locator("#vault-passphrase-confirm").fill("invented-passphrase-32");
  await page.locator("#vault-create").click();
  await statusIs(page, "#vault-status", "Vault created and unlocked");
  const add = async (label, kind, origin, secret) => {
    await page.locator("#vault-entry-label").fill(label);
    await page.locator("#vault-entry-kind").selectOption(kind);
    await page.locator("#vault-entry-origin").fill(origin);
    await page.locator("#vault-entry-secret").fill(secret);
    await page.locator("#vault-add").click();
    await statusIs(page, "#vault-status", "Entry sealed into the vault");
  };
  await add("Alpha mail", "sign-in", "mail.example.test", "alpha-secret-32");
  await add("Beta notes", "note", "", "beta-secret-32");
  await add("Gamma mail backup", "credential-ref", "mail.example.test", "gamma-secret-32");
  assert.equal(await page.locator("#vault-entries li").count(), 3);

  // Label match (case-insensitive): only the two mail entries show.
  await page.locator("#vault-entry-filter").fill("MAIL");
  assert.equal(await page.locator("#vault-entries li").count(), 2);
  assert.match(await page.locator("#vault-filter-count").textContent(), /Showing 2 of 3 entries/);
  // Kind match.
  await page.locator("#vault-entry-filter").fill("note");
  assert.equal(await page.locator("#vault-entries li").count(), 1);
  assert.match(await page.locator("#vault-entries").textContent(), /Beta notes/);
  // A secret is never a filter match: filtering by a stored secret
  // shows the no-match row, because the filter sees metadata only.
  await page.locator("#vault-entry-filter").fill("alpha-secret-32");
  assert.match(await page.locator("#vault-entries").textContent(), /No entries match your filter/);
  // Clearing the filter restores every row and hides the count.
  await page.locator("#vault-entry-filter").fill("");
  assert.equal(await page.locator("#vault-entries li").count(), 3);
  await page.locator("#vault-filter-count").waitFor({ state: "hidden" });
  // Lock clears the filter: set one, lock, reopen — all rows show.
  await page.locator("#vault-entry-filter").fill("note");
  assert.equal(await page.locator("#vault-entries li").count(), 1);
  await page.locator("#vault-lock").click();
  await page.locator("#vault-entry-panel").waitFor({ state: "hidden" });
  await page.locator("#vault-passphrase").fill("invented-passphrase-32");
  await page.locator("#vault-open").click();
  await statusIs(page, "#vault-status", "Vault unlocked");
  assert.equal(await page.locator("#vault-entry-filter").inputValue(), "");
  assert.equal(await page.locator("#vault-entries li").count(), 3,
    "filtering is view-only: every entry is still in the vault after a lock and reopen");
});

test("popup: the filter narrows by metadata only and lock clears it (CLAUDE-SHROUD-32)", async (t) => {
  const page = await openPage(t, popupUrl);
  await page.locator("#pv-passphrase").fill("invented-passphrase-32");
  await page.locator("#pv-passphrase-confirm").fill("invented-passphrase-32");
  await page.locator("#pv-create").click();
  await statusIs(page, "#pv-status", "Vault created and unlocked");
  const add = async (label, kind, origin, secret) => {
    await page.locator("#pv-entry-label").fill(label);
    await page.locator("#pv-entry-kind").selectOption(kind);
    await page.locator("#pv-entry-origin").fill(origin);
    await page.locator("#pv-entry-secret").fill(secret);
    await page.locator("#pv-add").click();
    await statusIs(page, "#pv-status", "Entry sealed into the vault");
  };
  await add("Alpha mail", "sign-in", "mail.example.test", "alpha-secret-32");
  await add("Beta notes", "note", "", "beta-secret-32");
  assert.equal(await page.locator("#pv-entries li").count(), 2);
  await page.locator("#pv-entry-filter").fill("mail.example");
  assert.equal(await page.locator("#pv-entries li").count(), 1);
  assert.match(await page.locator("#pv-filter-count").textContent(), /Showing 1 of 2 entries/);
  await page.locator("#pv-entry-filter").fill("beta-secret-32");
  assert.match(await page.locator("#pv-entries").textContent(), /No entries match your filter/);
  await page.locator("#pv-lock").click();
  await page.locator("#pv-panel").waitFor({ state: "hidden" });
  await page.locator("#pv-passphrase").fill("invented-passphrase-32");
  await page.locator("#pv-open").click();
  await statusIs(page, "#pv-status", "Vault unlocked");
  assert.equal(await page.locator("#pv-entry-filter").inputValue(), "");
  assert.equal(await page.locator("#pv-entries li").count(), 2);
});

test("page vault: a mismatched confirmation creates nothing and changes nothing (CLAUDE-SHROUD-33)", async (t) => {
  const page = await openPage(t, appUrl);
  // Create with a mismatched confirmation: refused before the core
  // runs — no vault exists afterwards, and both fields are cleared.
  await page.locator("#vault-passphrase").fill("invented-passphrase-33");
  await page.locator("#vault-passphrase-confirm").fill("invented-passphrase-33-TYPO");
  await page.locator("#vault-create").click();
  await statusIs(page, "#vault-status", "do not match, so nothing was created");
  assert.equal(await page.locator("#vault-entry-panel").isHidden(), true);
  assert.equal(await page.locator("#vault-passphrase").inputValue(), "");
  assert.equal(await page.locator("#vault-passphrase-confirm").inputValue(), "");
  // Nothing was sealed: opening with the intended passphrase fails.
  await page.locator("#vault-passphrase").fill("invented-passphrase-33");
  await page.locator("#vault-open").click();
  await statusIs(page, "#vault-status", "Could not open the vault");
  // A matching pair creates the vault.
  await page.locator("#vault-passphrase").fill("invented-passphrase-33");
  await page.locator("#vault-passphrase-confirm").fill("invented-passphrase-33");
  await page.locator("#vault-create").click();
  await statusIs(page, "#vault-status", "Vault created and unlocked");
  assert.equal(await page.locator("#vault-passphrase-confirm").inputValue(), "");
  // Change with a mismatched confirmation: refused, nothing changes.
  await page.locator("#vault-new-passphrase").fill("invented-new-passphrase-33");
  await page.locator("#vault-new-passphrase-confirm").fill("invented-new-passphrase-33-TYPO");
  await page.locator("#vault-change-passphrase").click();
  await statusIs(page, "#vault-status", "do not match, so nothing was changed");
  assert.equal(await page.locator("#vault-entry-panel").isVisible(), true);
  assert.equal(await page.locator("#vault-new-passphrase").inputValue(), "");
  assert.equal(await page.locator("#vault-new-passphrase-confirm").inputValue(), "");
  // The current passphrase still opens the vault after a lock.
  await page.locator("#vault-lock").click();
  await page.locator("#vault-entry-panel").waitFor({ state: "hidden" });
  await page.locator("#vault-passphrase").fill("invented-passphrase-33");
  await page.locator("#vault-open").click();
  await statusIs(page, "#vault-status", "Vault unlocked");
});

test("popup: a mismatched confirmation creates nothing and changes nothing (CLAUDE-SHROUD-33)", async (t) => {
  const page = await openPage(t, popupUrl);
  await page.locator("#pv-passphrase").fill("invented-passphrase-33");
  await page.locator("#pv-passphrase-confirm").fill("invented-passphrase-33-TYPO");
  await page.locator("#pv-create").click();
  await statusIs(page, "#pv-status", "do not match, so nothing was created");
  assert.equal(await page.locator("#pv-panel").isHidden(), true);
  assert.equal(await page.locator("#pv-passphrase").inputValue(), "");
  assert.equal(await page.locator("#pv-passphrase-confirm").inputValue(), "");
  await page.locator("#pv-passphrase").fill("invented-passphrase-33");
  await page.locator("#pv-open").click();
  await statusIs(page, "#pv-status", "Could not open the vault");
  await page.locator("#pv-passphrase").fill("invented-passphrase-33");
  await page.locator("#pv-passphrase-confirm").fill("invented-passphrase-33");
  await page.locator("#pv-create").click();
  await statusIs(page, "#pv-status", "Vault created and unlocked");
  await page.locator("#pv-new-passphrase").fill("invented-new-passphrase-33");
  await page.locator("#pv-new-passphrase-confirm").fill("invented-new-passphrase-33-TYPO");
  await page.locator("#pv-change-passphrase").click();
  await statusIs(page, "#pv-status", "do not match, so nothing was changed");
  assert.equal(await page.locator("#pv-panel").isVisible(), true);
  assert.equal(await page.locator("#pv-new-passphrase-confirm").inputValue(), "");
  await page.locator("#pv-lock").click();
  await page.locator("#pv-panel").waitFor({ state: "hidden" });
  await page.locator("#pv-passphrase").fill("invented-passphrase-33");
  await page.locator("#pv-open").click();
  await statusIs(page, "#pv-status", "Vault unlocked");
});

// GROK-71 F4 (CLAUDE-SHROUD-35): the popup's change-flush failure
// branch was guarded by text only — dropping its lock or its whole
// flush passed every suite. Drive a failed change in the DOM: a
// rejecting chrome.storage.local.set (simulated quota error)
// around the change must hide the panel (locked), the status must
// name the old passphrase, the attempted passphrase must be
// refused, and the previous one must open with the entries.
test("popup: a change whose storage write fails locks the vault and the old passphrase still opens it (CLAUDE-SHROUD-35, GROK-71 F4)", async (t) => {
  const page = await openPage(t, popupUrl, () => {
    const map = new Map();
    window.__failSet = false;
    globalThis.chrome = {
      storage: {
        local: {
          get: async (k) => (map.has(k) ? { [k]: map.get(k) } : {}),
          set: async (obj) => {
            if (window.__failSet) throw new Error("QUOTA_BYTES quota exceeded (simulated)");
            for (const [k, v] of Object.entries(obj)) map.set(k, v);
          },
          remove: async (k) => map.delete(k),
        },
        onChanged: { addListener: () => {} },
      },
    };
  });
  await page.locator("#pv-passphrase").fill("invented-passphrase-35");
  await page.locator("#pv-passphrase-confirm").fill("invented-passphrase-35");
  await page.locator("#pv-create").click();
  await statusIs(page, "#pv-status", "Vault created and unlocked");
  await page.locator("#pv-entry-label").fill("Invented failed-change entry");
  await page.locator("#pv-entry-secret").fill("invented-failed-change-secret-35");
  await page.locator("#pv-add").click();
  await statusIs(page, "#pv-status", "Entry sealed into the vault");

  await page.evaluate(() => { window.__failSet = true; });
  await page.locator("#pv-new-passphrase").fill("invented-attempted-passphrase-35");
  await page.locator("#pv-new-passphrase-confirm").fill("invented-attempted-passphrase-35");
  await page.locator("#pv-change-passphrase").click();
  await statusIs(page, "#pv-status", "the stored vault still opens with the old passphrase");
  await page.locator("#pv-panel").waitFor({ state: "hidden" });

  await page.evaluate(() => { window.__failSet = false; });
  await page.locator("#pv-passphrase").fill("invented-attempted-passphrase-35");
  await page.locator("#pv-open").click();
  await statusIs(page, "#pv-status", "Could not open the vault");
  await page.locator("#pv-passphrase").fill("invented-passphrase-35");
  await page.locator("#pv-open").click();
  await statusIs(page, "#pv-status", "Vault unlocked");
  assert.match(await page.locator("#pv-entries").textContent(), /Invented failed-change entry/);
});

test("page vault: a revealed secret auto-hides after 30 seconds, vault stays unlocked (CLAUDE-SHROUD-36)", async (t) => {
  const page = await openPage(t, appUrl);
  await page.locator("#vault-passphrase").fill("invented-passphrase-36");
  await page.locator("#vault-passphrase-confirm").fill("invented-passphrase-36");
  await page.locator("#vault-create").click();
  await statusIs(page, "#vault-status", "Vault created and unlocked");
  await page.locator("#vault-entry-label").fill("Invented autohide entry");
  await page.locator("#vault-entry-secret").fill("invented-secret-36");
  await page.locator("#vault-add").click();
  await statusIs(page, "#vault-status", "Entry sealed into the vault");
  await page.getByRole("button", { name: "Reveal secret (simulated)" }).click();
  await page.waitForFunction(
    () => document.querySelector("#vault-revealed-text")?.textContent === "invented-secret-36",
    undefined,
    { timeout: 20000 },
  );
  // No further click: the slice-36 timer must clear the box on its
  // own after 30 seconds, without locking the vault.
  await page.waitForFunction(
    () => document.querySelector("#vault-revealed-text")?.textContent === "",
    undefined,
    { timeout: 45000 },
  );
  assert.equal(await page.locator("#vault-revealed").isHidden(), true);
  await page.locator("#vault-entry-panel").waitFor({ state: "visible" });
});

test("popup vault: a revealed secret auto-hides after 30 seconds, vault stays unlocked (CLAUDE-SHROUD-36)", async (t) => {
  const page = await openPage(t, popupUrl);
  await page.locator("#pv-passphrase").fill("invented-passphrase-36");
  await page.locator("#pv-passphrase-confirm").fill("invented-passphrase-36");
  await page.locator("#pv-create").click();
  await statusIs(page, "#pv-status", "Vault created and unlocked");
  await page.locator("#pv-entry-label").fill("Invented popup autohide entry");
  await page.locator("#pv-entry-secret").fill("invented-popup-secret-36");
  await page.locator("#pv-add").click();
  await statusIs(page, "#pv-status", "Entry sealed into the vault");
  await page.getByRole("button", { name: "Reveal secret (simulated)" }).click();
  await page.waitForFunction(
    () => document.querySelector("#pv-revealed-text")?.textContent === "invented-popup-secret-36",
    undefined,
    { timeout: 20000 },
  );
  await page.waitForFunction(
    () => document.querySelector("#pv-revealed-text")?.textContent === "",
    undefined,
    { timeout: 45000 },
  );
  assert.equal(await page.locator("#pv-revealed").isHidden(), true);
  await page.locator("#pv-panel").waitFor({ state: "visible" });
});

test("page vault: an unlocked vault auto-locks after 1 idle minute, and activity restarts the minute (CLAUDE-SHROUD-37)", async (t) => {
  const page = await openPage(t, appUrl);
  await page.locator("#vault-passphrase").fill("invented-passphrase-37");
  await page.locator("#vault-passphrase-confirm").fill("invented-passphrase-37");
  await page.locator("#vault-create").click();
  await statusIs(page, "#vault-status", "Vault created and unlocked");
  await page.locator("#vault-entry-label").fill("Invented idle-lock entry");
  await page.locator("#vault-entry-secret").fill("invented-secret-37");
  await page.locator("#vault-add").click();
  await statusIs(page, "#vault-status", "Entry sealed into the vault");
  // 40 idle seconds: not yet locked (the minute is 60).
  await page.waitForTimeout(40000);
  await page.locator("#vault-entry-panel").waitFor({ state: "visible" });
  // Activity (a click on the filter field) restarts the minute.
  await page.locator("#vault-entry-filter").click();
  await page.waitForTimeout(40000);
  await page.locator("#vault-entry-panel").waitFor({ state: "visible" });
  // Now a full idle minute elapses since the click: the vault
  // must lock itself and say so.
  await page.waitForFunction(
    () => document.querySelector("#vault-status")?.textContent.includes("auto-locked after 1 minute"),
    undefined,
    { timeout: 45000 },
  );
  assert.equal(await page.locator("#vault-entry-panel").isHidden(), true);
});

test("page vault: Open (not just Create) arms the idle auto-lock (CLAUDE-SHROUD-51, GROK-76 F2)", async (t) => {
  const page = await openPage(t, appUrl);
  await page.locator("#vault-passphrase").fill("invented-passphrase-51");
  await page.locator("#vault-passphrase-confirm").fill("invented-passphrase-51");
  await page.locator("#vault-create").click();
  await statusIs(page, "#vault-status", "Vault created and unlocked");
  // Lock by hand (which disarms the timer), then Open again: the
  // Open path itself must re-arm the idle timer, with no further
  // activity on the surface.
  await page.locator("#vault-lock").click();
  await page.locator("#vault-entry-panel").waitFor({ state: "hidden" });
  await page.locator("#vault-passphrase").fill("invented-passphrase-51");
  await page.locator("#vault-open").click();
  await statusIs(page, "#vault-status", "Vault unlocked");
  await page.locator("#vault-entry-panel").waitFor({ state: "visible" });
  await page.waitForFunction(
    () => document.querySelector("#vault-status")?.textContent.includes("auto-locked after 1 minute"),
    undefined,
    { timeout: 80000 },
  );
  assert.equal(await page.locator("#vault-entry-panel").isHidden(), true);
});

test("page vault: Create alone (no add, no click) arms the idle auto-lock (CLAUDE-SHROUD-57, GROK-81 F2)", async (t) => {
  const page = await openPage(t, appUrl);
  await page.locator("#vault-passphrase").fill("invented-passphrase-57");
  await page.locator("#vault-passphrase-confirm").fill("invented-passphrase-57");
  await page.locator("#vault-create").click();
  await statusIs(page, "#vault-status", "Vault created and unlocked");
  // No further activity at all: Create's own arming must lock the
  // vault after the idle minute — until this step only a source
  // pin held Create's arming on this surface (GROK-81 F2).
  await page.waitForFunction(
    () => document.querySelector("#vault-status")?.textContent.includes("auto-locked after 1 minute"),
    undefined,
    { timeout: 80000 },
  );
  assert.equal(await page.locator("#vault-entry-panel").isHidden(), true);
});

test("popup vault: Create alone (no add, no click) arms the idle auto-lock (CLAUDE-SHROUD-57, GROK-81 F2)", async (t) => {
  const page = await openPage(t, popupUrl);
  await page.locator("#pv-passphrase").fill("invented-passphrase-57");
  await page.locator("#pv-passphrase-confirm").fill("invented-passphrase-57");
  await page.locator("#pv-create").click();
  await statusIs(page, "#pv-status", "Vault created and unlocked");
  // No further activity at all: Create's own arming must lock the
  // vault after the idle minute (GROK-81 F2 — source pin only
  // before this step).
  await page.waitForFunction(
    () => document.querySelector("#pv-status")?.textContent.includes("auto-locked after 1 minute"),
    undefined,
    { timeout: 80000 },
  );
  assert.equal(await page.locator("#pv-panel").isHidden(), true);
});

test("popup vault: Open (not just Create) arms the idle auto-lock (CLAUDE-SHROUD-57, GROK-81 F2)", async (t) => {
  const page = await openPage(t, popupUrl);
  await page.locator("#pv-passphrase").fill("invented-passphrase-57o");
  await page.locator("#pv-passphrase-confirm").fill("invented-passphrase-57o");
  await page.locator("#pv-create").click();
  await statusIs(page, "#pv-status", "Vault created and unlocked");
  // The popup twin of the page's CLAUDE-SHROUD-51 step: Lock by
  // hand (which disarms the timer), then Open again — the Open
  // path itself must re-arm the idle timer, with no further
  // activity on the surface.
  await page.locator("#pv-lock").click();
  await page.locator("#pv-panel").waitFor({ state: "hidden" });
  await page.locator("#pv-passphrase").fill("invented-passphrase-57o");
  await page.locator("#pv-open").click();
  await statusIs(page, "#pv-status", "Vault unlocked");
  await page.locator("#pv-panel").waitFor({ state: "visible" });
  await page.waitForFunction(
    () => document.querySelector("#pv-status")?.textContent.includes("auto-locked after 1 minute"),
    undefined,
    { timeout: 80000 },
  );
  assert.equal(await page.locator("#pv-panel").isHidden(), true);
});

test("popup vault: an unlocked vault auto-locks after 1 idle minute (CLAUDE-SHROUD-37)", async (t) => {
  const page = await openPage(t, popupUrl);
  await page.locator("#pv-passphrase").fill("invented-passphrase-37");
  await page.locator("#pv-passphrase-confirm").fill("invented-passphrase-37");
  await page.locator("#pv-create").click();
  await statusIs(page, "#pv-status", "Vault created and unlocked");
  await page.locator("#pv-entry-label").fill("Invented popup idle-lock entry");
  await page.locator("#pv-entry-secret").fill("invented-popup-secret-37");
  await page.locator("#pv-add").click();
  await statusIs(page, "#pv-status", "Entry sealed into the vault");
  // No further activity: the slice-37 timer must lock the vault
  // on its own after 60 seconds and say so in the status.
  await page.waitForFunction(
    () => document.querySelector("#pv-status")?.textContent.includes("auto-locked after 1 minute"),
    undefined,
    { timeout: 80000 },
  );
  assert.equal(await page.locator("#pv-panel").isHidden(), true);
});

test("page vault: a storage write that throws during edit and remove leaves the entries unchanged (CLAUDE-SHROUD-38, GROK-72 F1)", async (t) => {
  const page = await openPage(t, appUrl, () => {
    window.__failSetItem = false;
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (window.__failSetItem) throw new Error("QuotaExceededError (simulated)");
      return original.call(this, key, value);
    };
  });
  await page.locator("#vault-persist").check();
  await page.locator("#vault-passphrase").fill("invented-passphrase-38");
  await page.locator("#vault-passphrase-confirm").fill("invented-passphrase-38");
  await page.locator("#vault-create").click();
  await statusIs(page, "#vault-status", "Vault created and unlocked");
  const add = async (label, secret) => {
    await page.locator("#vault-entry-label").fill(label);
    await page.locator("#vault-entry-secret").fill(secret);
    await page.locator("#vault-add").click();
    await statusIs(page, "#vault-status", "Entry sealed into the vault");
  };
  await add("Invented A entry", "invented-a-secret-38");
  await add("Invented B entry", "invented-b-secret-38");

  // Edit with the write throwing: failure is reported, and the
  // in-memory list still shows the entry exactly as it was.
  await page.evaluate(() => { window.__failSetItem = true; });
  await page.getByRole("button", { name: "Edit (simulated)" }).nth(0).click();
  await page.locator("#vault-entry-edit-label").fill("Invented A edited-while-failing");
  await page.locator("#vault-entry-edit-save").click();
  await statusIs(page, "#vault-status", "Could not update the entry");
  await page.locator("#vault-entry-panel").waitFor({ state: "visible" });
  let listText = await page.locator("#vault-entries").textContent();
  assert.match(listText, /Invented A entry/);
  assert.ok(!listText.includes("Invented A edited-while-failing"),
    "a failed edit must not change the in-memory entry list");

  // Remove with the write throwing: the entry stays listed.
  await page.getByRole("button", { name: "Remove (simulated)" }).nth(1).click();
  await page.getByRole("button", { name: "Confirm remove (simulated)" }).click();
  await statusIs(page, "#vault-status", "Could not remove the entry");
  listText = await page.locator("#vault-entries").textContent();
  assert.match(listText, /Invented B entry/, "a failed remove must leave the entry in the list");

  // With storage restored, an ordinary Add seals only what
  // succeeded: after a reload the failed edit and the failed
  // removal have NOT landed in the stored vault.
  await page.evaluate(() => { window.__failSetItem = false; });
  await add("Invented C entry", "invented-c-secret-38");
  await page.locator("#vault-lock").click();
  await page.locator("#vault-entry-panel").waitFor({ state: "hidden" });
  await page.reload();
  await page.locator("#vault-persist").check();
  await page.locator("#vault-passphrase").fill("invented-passphrase-38");
  await page.locator("#vault-open").click();
  await statusIs(page, "#vault-status", "Vault unlocked");
  listText = await page.locator("#vault-entries").textContent();
  assert.match(listText, /Invented A entry/);
  assert.match(listText, /Invented B entry/);
  assert.match(listText, /Invented C entry/);
  assert.ok(!listText.includes("edited-while-failing"),
    "the failed edit must never reach the stored vault");
});

test("page vault: arming Remove on one entry and pressing Edit on another leaves no Confirm button (CLAUDE-SHROUD-38, GROK-72 F2)", async (t) => {
  const page = await openPage(t, appUrl);
  await page.locator("#vault-passphrase").fill("invented-passphrase-38");
  await page.locator("#vault-passphrase-confirm").fill("invented-passphrase-38");
  await page.locator("#vault-create").click();
  await statusIs(page, "#vault-status", "Vault created and unlocked");
  const add = async (label, secret) => {
    await page.locator("#vault-entry-label").fill(label);
    await page.locator("#vault-entry-secret").fill(secret);
    await page.locator("#vault-add").click();
    await statusIs(page, "#vault-status", "Entry sealed into the vault");
  };
  await add("Invented arm A", "invented-arm-a-secret-38");
  await add("Invented arm B", "invented-arm-b-secret-38");
  await page.getByRole("button", { name: "Remove (simulated)" }).nth(0).click();
  await page.getByRole("button", { name: "Confirm remove (simulated)" }).waitFor({ state: "visible" });
  await page.getByRole("button", { name: "Edit (simulated)" }).nth(1).click();
  await page.locator("#vault-entry-edit-panel").waitFor({ state: "visible" });
  assert.equal(await page.getByRole("button", { name: "Confirm remove (simulated)" }).count(), 0,
    "no stale Confirm remove may remain after Edit is pressed on another row");
  assert.match(await page.locator("#vault-entries").textContent(), /Invented arm A/);
});

test("popup: arming Remove on one entry and pressing Edit on another leaves no Confirm button (CLAUDE-SHROUD-38, GROK-72 F2)", async (t) => {
  const page = await openPage(t, popupUrl);
  await page.locator("#pv-passphrase").fill("invented-passphrase-38");
  await page.locator("#pv-passphrase-confirm").fill("invented-passphrase-38");
  await page.locator("#pv-create").click();
  await statusIs(page, "#pv-status", "Vault created and unlocked");
  const add = async (label, secret) => {
    await page.locator("#pv-entry-label").fill(label);
    await page.locator("#pv-entry-secret").fill(secret);
    await page.locator("#pv-add").click();
    await statusIs(page, "#pv-status", "Entry sealed into the vault");
  };
  await add("Invented arm A", "invented-arm-a-secret-38");
  await add("Invented arm B", "invented-arm-b-secret-38");
  await page.getByRole("button", { name: "Remove (simulated)" }).nth(0).click();
  await page.getByRole("button", { name: "Confirm remove (simulated)" }).waitFor({ state: "visible" });
  await page.getByRole("button", { name: "Edit (simulated)" }).nth(1).click();
  await page.locator("#pv-entry-edit-panel").waitFor({ state: "visible" });
  assert.equal(await page.getByRole("button", { name: "Confirm remove (simulated)" }).count(), 0,
    "no stale Confirm remove may remain after Edit is pressed on another row");
  assert.match(await page.locator("#pv-entries").textContent(), /Invented arm A/);
});

test("page vault: Cancel edit and an empty-label save both clear the edit secret field (CLAUDE-SHROUD-38, GROK-72 F3)", async (t) => {
  const page = await openPage(t, appUrl);
  await page.locator("#vault-passphrase").fill("invented-passphrase-38");
  await page.locator("#vault-passphrase-confirm").fill("invented-passphrase-38");
  await page.locator("#vault-create").click();
  await statusIs(page, "#vault-status", "Vault created and unlocked");
  await page.locator("#vault-entry-label").fill("Invented cancel entry");
  await page.locator("#vault-entry-secret").fill("invented-cancel-secret-38");
  await page.locator("#vault-add").click();
  await statusIs(page, "#vault-status", "Entry sealed into the vault");

  await page.getByRole("button", { name: "Edit (simulated)" }).click();
  await page.locator("#vault-entry-edit-panel").waitFor({ state: "visible" });
  assert.equal(await page.locator("#vault-entry-edit-secret").inputValue(), "invented-cancel-secret-38");
  await page.locator("#vault-entry-edit-cancel").click();
  await page.locator("#vault-entry-edit-panel").waitFor({ state: "hidden" });
  assert.equal(await page.locator("#vault-entry-edit-secret").inputValue(), "",
    "Cancel edit must clear the edit secret field");

  await page.getByRole("button", { name: "Edit (simulated)" }).click();
  await page.locator("#vault-entry-edit-panel").waitFor({ state: "visible" });
  await page.locator("#vault-entry-edit-label").fill("");
  await page.locator("#vault-entry-edit-save").click();
  await statusIs(page, "#vault-status", "Could not update the entry");
  assert.equal(await page.locator("#vault-entry-edit-secret").inputValue(), "",
    "a failed (empty-label) save must clear the edit secret field");
  await page.locator("#vault-entry-panel").waitFor({ state: "visible" });
});

test("popup: Cancel edit clears the edit secret, and an empty-label save clears it without locking (CLAUDE-SHROUD-38, GROK-72 F3/F5)", async (t) => {
  const page = await openPage(t, popupUrl);
  await page.locator("#pv-passphrase").fill("invented-passphrase-38");
  await page.locator("#pv-passphrase-confirm").fill("invented-passphrase-38");
  await page.locator("#pv-create").click();
  await statusIs(page, "#pv-status", "Vault created and unlocked");
  await page.locator("#pv-entry-label").fill("Invented popup cancel entry");
  await page.locator("#pv-entry-secret").fill("invented-popup-cancel-secret-38");
  await page.locator("#pv-add").click();
  await statusIs(page, "#pv-status", "Entry sealed into the vault");

  await page.getByRole("button", { name: "Edit (simulated)" }).click();
  await page.locator("#pv-entry-edit-panel").waitFor({ state: "visible" });
  assert.equal(await page.locator("#pv-entry-edit-secret").inputValue(), "invented-popup-cancel-secret-38");
  await page.locator("#pv-entry-edit-cancel").click();
  await page.locator("#pv-entry-edit-panel").waitFor({ state: "hidden" });
  assert.equal(await page.locator("#pv-entry-edit-secret").inputValue(), "",
    "Cancel edit must clear the edit secret field");

  await page.getByRole("button", { name: "Edit (simulated)" }).click();
  await page.locator("#pv-entry-edit-panel").waitFor({ state: "visible" });
  await page.locator("#pv-entry-edit-label").fill("");
  await page.locator("#pv-entry-edit-save").click();
  await statusIs(page, "#pv-status", "Could not update the entry");
  assert.equal(await page.locator("#pv-entry-edit-secret").inputValue(), "",
    "a failed (empty-label) save must clear the edit secret field");
  // F5: a validation error is not a flush failure — the panel
  // stays visible and the vault stays unlocked.
  await page.locator("#pv-entry-edit-panel").waitFor({ state: "visible" });
  await page.locator("#pv-panel").waitFor({ state: "visible" });
  assert.match(await page.locator("#pv-entries").textContent(), /Invented popup cancel entry/);
});

// GROK-74 F6 (CLAUDE-SHROUD-48): the popup Forget's "nothing was
// stored" wording was pinned by text order only — no DOM test
// pressed Forget on an empty area (GROK-74's A5 mutation forced
// the removal wording and passed every suite). Drive the shipped
// popup against a fake chrome.storage.local that starts EMPTY
// and read the status the user would see.
test("popup: Forget on an empty storage area says nothing was stored, so nothing was removed (CLAUDE-SHROUD-48, GROK-74 F6)", async (t) => {
  const page = await openPage(t, popupUrl, () => {
    const map = new Map();
    const listeners = [];
    const fire = (key) => {
      const change = { [key]: { newValue: map.has(key) ? map.get(key) : undefined } };
      for (const fn of listeners) fn(change, "local");
    };
    window.__vaultArea = map;
    globalThis.chrome = {
      storage: {
        local: {
          get: async (k) => (map.has(k) ? { [k]: map.get(k) } : {}),
          set: async (obj) => { for (const [k, v] of Object.entries(obj)) { map.set(k, v); fire(k); } },
          remove: async (k) => { map.delete(k); fire(k); },
        },
        onChanged: { addListener: (fn) => listeners.push(fn) },
      },
    };
  });
  await page.locator("#pv-forget").click();
  await statusIs(page, "#pv-status", "nothing was stored, so nothing was removed");
  assert.equal(await page.evaluate(() => window.__vaultArea.size), 0,
    "Forget on an empty area leaves the area empty");
});

// GROK-74 F4 (CLAUDE-SHROUD-48): the R1 two-window behaviour test
// in vault-popup.test.mjs models the popup restore catch instead
// of running it. This test drives the SHIPPED popup restore: a
// backup restore whose set() rejects (simulated quota), while a
// pre-loaded second vault arrives through the injected onChanged
// fan-out DURING that failing write (the fake area persists the
// second vault and fires the change, then throws — another window
// landing its vault inside this window's storage round-trip).
// The shipped catch must leave the second vault in the area, and
// it must still open with its own passphrase.
test("popup: a shipped restore whose write fails leaves a second vault that arrived mid-write intact in the area (CLAUDE-SHROUD-48, GROK-74 F4)", async (t) => {
  const page = await openPage(t, popupUrl, () => {
    const map = new Map();
    const listeners = [];
    const fire = (key) => {
      const change = { [key]: { newValue: map.has(key) ? map.get(key) : undefined } };
      for (const fn of listeners) fn(change, "local");
    };
    window.__vaultArea = map;
    window.__failSet = false;
    window.__arrivingVault = null;
    globalThis.chrome = {
      storage: {
        local: {
          get: async (k) => (map.has(k) ? { [k]: map.get(k) } : {}),
          set: async (obj) => {
            if (window.__failSet) {
              // Another window's vault lands first, through the
              // real fan-out, then this write rejects (simulated).
              if (window.__arrivingVault !== null) {
                const blob = window.__arrivingVault;
                window.__arrivingVault = null;
                map.set("moonshroud.vault.v1", blob);
                fire("moonshroud.vault.v1");
              }
              throw new Error("QUOTA_BYTES quota exceeded (simulated)");
            }
            for (const [k, v] of Object.entries(obj)) { map.set(k, v); fire(k); }
          },
          remove: async (k) => { map.delete(k); fire(k); },
        },
        onChanged: { addListener: (fn) => listeners.push(fn) },
      },
    };
  });
  // Vault A: the one whose backup will fail to restore.
  await page.locator("#pv-passphrase").fill("invented-passphrase-a-48");
  await page.locator("#pv-passphrase-confirm").fill("invented-passphrase-a-48");
  await page.locator("#pv-create").click();
  await statusIs(page, "#pv-status", "Vault created and unlocked");
  await page.locator("#pv-entry-label").fill("Invented vault-a entry");
  await page.locator("#pv-entry-secret").fill("invented-a-secret-48");
  await page.locator("#pv-add").click();
  await statusIs(page, "#pv-status", "Entry sealed into the vault");
  await page.locator("#pv-backup-export").click();
  await statusIs(page, "#pv-status", "Sealed backup shown in the backup box");
  const backupA = await page.locator("#pv-backup-text").inputValue();
  await page.locator("#pv-forget").click();
  await statusIs(page, "#pv-status", "Forgotten");
  assert.equal(await page.evaluate(() => window.__vaultArea.size), 0);
  // Vault B: the second window's vault — capture its sealed blob
  // straight from the area, then Forget it away again.
  await page.locator("#pv-passphrase").fill("invented-passphrase-b-48");
  await page.locator("#pv-passphrase-confirm").fill("invented-passphrase-b-48");
  await page.locator("#pv-create").click();
  await statusIs(page, "#pv-status", "Vault created and unlocked");
  await page.locator("#pv-entry-label").fill("Invented vault-b entry");
  await page.locator("#pv-entry-secret").fill("invented-b-secret-48");
  await page.locator("#pv-add").click();
  await statusIs(page, "#pv-status", "Entry sealed into the vault");
  const blobB = await page.evaluate(() => window.__vaultArea.get("moonshroud.vault.v1"));
  assert.equal(typeof blobB, "string");
  await page.locator("#pv-forget").click();
  await statusIs(page, "#pv-status", "Forgotten");
  assert.equal(await page.evaluate(() => window.__vaultArea.size), 0);
  // Restore A with set() rejecting while B's vault arrives
  // through the fan-out inside the failing write.
  await page.evaluate((blob) => { window.__failSet = true; window.__arrivingVault = blob; }, blobB);
  await page.locator("#pv-backup-text").fill(backupA);
  await page.locator("#pv-backup-restore").click();
  await statusIs(page, "#pv-status", "The restore did not land");
  assert.equal(await page.evaluate(() => window.__vaultArea.get("moonshroud.vault.v1")), blobB,
    "the second vault that arrived mid-write must survive the shipped restore catch in the area (GROK-74 F4)");
  // And it still opens with its own passphrase.
  await page.evaluate(() => { window.__failSet = false; });
  await page.locator("#pv-passphrase").fill("invented-passphrase-b-48");
  await page.locator("#pv-open").click();
  await statusIs(page, "#pv-status", "Vault unlocked");
  assert.match(await page.locator("#pv-entries").textContent(), /Invented vault-b entry/);
});
