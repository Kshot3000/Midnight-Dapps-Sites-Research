import assert from "node:assert/strict";
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { TWO_FILE_SAMPLE } from "../src/samples.mjs";

// Static-file browser check for the auditor UI: serves apps/dapp-auditor/
// with a plain node http server (the app has no build step) and drives
// the real page in Chromium. The page must make no network requests
// beyond its own static files — pasted source never leaves the browser.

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

async function openAuditor(t) {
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

test("the credential sample audits clean: secrets stay private, no warnings", async (t) => {
  const page = await openAuditor(t);
  await page.getByRole("button", { name: "A membership card Keeps its secret to itself" }).click();
  await page.getByRole("button", { name: "Audit this contract" }).click();
  await page.getByText("Witness: holderSecret()").waitFor({ state: "visible" });
  await page.getByText("Witness: issuerSecret()").waitFor({ state: "visible" });
  assert.equal(await page.locator("#verdict").textContent(), "No witness leak found. 2 circuit inputs become public. Check that none of them is a secret. This is not a security proof.");
  const warnings = await page.locator("#warning-list").textContent();
  assert.match(warnings, /None of the checked leak shapes/);
  assert.match(warnings, /not a security proof/);
});

test("the leaky sample surfaces all three warning shapes", async (t) => {
  const page = await openAuditor(t);
  await page.getByRole("button", { name: "A leaky draft Gives secrets away, on purpose" }).click(); // a sample goes straight onto the belt
  await page.getByText("[witness-disclosed]").waitFor({ state: "visible" });
  await page.getByText("[possible-raw-witness-to-ledger]").waitFor({ state: "visible" });
  await page.getByText("[guessable-hash]").waitFor({ state: "visible" });
  await page.getByText("[published-salt]").waitFor({ state: "visible" });
  assert.match(await page.locator("#verdict").textContent(), /^2 places where a private value can become public.*2 private values can be guessed from a public hash.*2 circuit inputs become public/);
  assert.match(await page.locator("#share-list").textContent(), /Input password of circuit unlock: all or part of it becomes public/);
  // One parcel for each line lands in its bin.
  await page.waitForFunction(() => [...document.querySelectorAll("#bins b")].map((b) => b.textContent).join() === "4,12,0,0");
  const privates = await page.locator("#private-list").textContent();
  assert.match(privates, /No witness stays fully private/);
});

test("the fake-owner sample says anyone can pass the owner check", async (t) => {
  const page = await openAuditor(t);
  await page.getByRole("button", { name: "An owner anyone can play Its door check stops nobody" }).click();
  await page.getByRole("button", { name: "Audit this contract" }).click();
  await page.getByText("[caller-can-be-faked]").waitFor({ state: "visible" });
  assert.match(await page.locator("#verdict").textContent(), /^1 circuit checks who is calling in a way anyone can fake\./);
});

test("an empty paste is an inline error, not a crash", async (t) => {
  const page = await openAuditor(t);
  await page.getByRole("button", { name: "Audit this contract" }).click();
  await page.getByText(/Nothing to audit yet/).waitFor({ state: "visible" });
});

test("the two-file sample names the leak in the imported file, and the missing file once it is removed", async (t) => {
  const page = await openAuditor(t);
  await page.getByRole("button", { name: "A club in two files The leak is in the second one" }).click();
  await page.getByRole("button", { name: "Audit this contract" }).click();
  await page.getByText("Imported files read too: SampleRoster.compact").waitFor({ state: "visible" });
  assert.match(await page.locator("#warning-list").textContent(), /memberCode\(\) reaches disclose\(code\) in circuit SampleRoster\.leave/);
  assert.match(await page.locator("#share-list").textContent(), /Same code every time: circuits join and leave make public a hash of witness memberCode\(\)/);
  assert.match(await page.locator("#verdict").textContent(), /Calls from the same person may be connected/);
  await page.getByRole("button", { name: "Remove all" }).click();
  await page.getByRole("button", { name: "Audit this contract" }).click();
  await page.getByText(/imports \.\/SampleRoster, which you have not added/).waitFor({ state: "visible" });
  assert.equal(await page.locator("#files-read").isVisible(), false);
  assert.doesNotMatch(await page.locator("#private-list").textContent(), /memberCode/);
});

test("chosen files open the contract among them, and pasted text is never replaced", async (t) => {
  const page = await openAuditor(t);
  const upload = (name, source) => ({ name, mimeType: "text/plain", buffer: Buffer.from(source) });
  const { source, files } = TWO_FILE_SAMPLE;
  const chosen = [upload("club.compact", source), upload("SampleRoster.compact", files[0].source), upload("notes.txt", "x")];
  await page.locator("#file-input").setInputFiles(chosen);
  await page.getByText("2 files added.").waitFor({ state: "visible" });
  assert.equal(await page.getByLabel("Compact contract source").inputValue(), source);
  assert.equal(await page.getByLabel("File to audit").inputValue(), "club.compact");
  await page.getByRole("button", { name: "Audit this contract" }).click();
  await page.getByText("Imported files read too: SampleRoster.compact").waitFor({ state: "visible" });

  await page.getByRole("button", { name: "Remove all" }).click();
  await page.getByLabel("Compact contract source").fill("export ledger mine: Field;");
  await page.locator("#file-input").setInputFiles(chosen);
  await page.getByText("2 files added.").waitFor({ state: "visible" });
  assert.equal(await page.getByLabel("Compact contract source").inputValue(), "export ledger mine: Field;");
  assert.equal(await page.getByLabel("File to audit").inputValue(), "");
  await page.getByLabel("File to audit").selectOption("club.compact");
  assert.equal(await page.getByLabel("Compact contract source").inputValue(), source);
  await page.locator("#file-input").setInputFiles([upload("notes.txt", "x")]);
  await page.getByText("No .compact files found there.").waitFor({ state: "visible" });
});

test("a library file chosen on its own is opened and its public inputs are named", async (t) => {
  const page = await openAuditor(t);
  const { source, files } = TWO_FILE_SAMPLE;
  const upload = (name, text) => page.locator("#file-input").setInputFiles([{ name, mimeType: "text/plain", buffer: Buffer.from(text) }]);

  // Added after its contract, it does not take the contract's place.
  await upload("club.compact", source);
  await page.getByText("1 file added.").waitFor({ state: "visible" });
  await upload("SampleRoster.compact", files[0].source);
  await page.getByText("2 files added.").waitFor({ state: "visible" });
  assert.equal(await page.getByLabel("File to audit").inputValue(), "club.compact");

  await page.getByRole("button", { name: "Remove all" }).click();
  await page.getByLabel("Compact contract source").fill("");
  await upload("SampleRoster.compact", files[0].source);
  await page.getByText("1 file added.").waitFor({ state: "visible" });
  assert.equal(await page.getByLabel("File to audit").inputValue(), "SampleRoster.compact");
  await page.getByRole("button", { name: "Audit this contract" }).click();
  await page.getByText(/This file is made to be imported/).waitFor({ state: "visible" });
  await page.getByRole("button", { name: "A membership card Keeps its secret to itself" }).click();
  await page.getByRole("button", { name: "Audit this contract" }).click();
  assert.equal(await page.locator("#library-note").isVisible(), false);
});
