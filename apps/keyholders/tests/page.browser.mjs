// Run `npm run build` first. Set KEYHOLDERS_SCREENSHOTS to keep pictures.
import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { Transaction } from "@midnightntwrk/ledger-v9";
import { chromium } from "playwright";
import { preview } from "vite";
import { lockKey } from "../src/keys.mjs";
import { NEW, OLD, fixtures, setup } from "./helpers.mjs";

const shots = process.env.KEYHOLDERS_SCREENSHOTS;
const PASSPHRASE = "a long passphrase";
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

async function open(t, options = {}, prepare = async () => {}) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2, reducedMotion: "reduce", ...options });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  t.after(async () => { await page.close(); assert.deepEqual(errors, []); });
  await prepare(page);
  await page.goto(url);
  return page;
}
const shoot = (page, name) => shots && page.screenshot({ path: join(shots, `${name}.png`), fullPage: true });
const press = (page, name) => page.getByRole("button", { name, exact: true }).click();
const file = (name, text) => ({ name, mimeType: "application/json", buffer: Buffer.from(text) });

/** Serves an in-memory contract as the Preview indexer, with a wallet that sends to it. */
const connected = (world) => async (page) => {
  await page.route("https://indexer.preview.midnight.network/**", (route) => route.fulfill({
    headers: { "access-control-allow-origin": "*" },
    json: { data: { block: { height: 1 }, contract: { state: Buffer.from(world.chain.state()).toString("hex") } } },
  }));
  await page.exposeFunction("sendToChain", (hex) => world.chain.apply(Transaction.deserialize("signature", "proof", "pre-binding", new Uint8Array(Buffer.from(hex, "hex")))));
  await page.addInitScript(() => {
    globalThis.midnight = { test: { name: "Test wallet", connect: async (networkId) => ({
      getConfiguration: async () => ({ networkId: globalThis.walletNetwork ?? networkId }),
      balanceUnsealedTransaction: async (tx) => {
        const refusal = globalThis.refusals?.shift();
        if (refusal) throw Object.assign(new Error(refusal), { type: "DAppConnectorAPIError", reason: refusal });
        return { tx };
      },
      submitTransaction: (tx) => globalThis.sendToChain(tx),
    }) } };
  });
};
async function openKey(page, person) {
  await page.getByText("Open my key file").click();
  await page.getByLabel("Key file", { exact: true }).setInputFiles(file("me.json", await lockKey(person, PASSPHRASE)));
  await page.getByLabel("Passphrase", { exact: true }).fill(PASSPHRASE);
  await press(page, "Open");
  await page.locator("#key-open").waitFor();
}

test("the door opens for two keyholders, and every way around that is refused", async (t) => {
  const page = await open(t);
  const said = (text) => page.locator("#door-said", { hasText: text }).waitFor();
  const opened = () => page.locator("#vault.open").count();
  await press(page, "Send the change");
  await said("Nobody has signed it");
  await press(page, "Mina signs");
  await said("One key turns");
  await press(page, "Mina signs");
  await said("It still counts once");
  await press(page, "Send the change");
  await said("Refused by the ledger. It has 1 signature and needs 2.");
  assert.equal(await opened(), 0);
  await press(page, "Ravi signs");
  await said("That is enough");
  await press(page, "Send the change");
  await said("is gone from the contract");
  assert.equal(await opened(), 1);
  assert.equal(await page.locator("#sheet-circuits .gone").textContent(), "reset");
  await press(page, "Shut it again");
  assert.equal(await opened(), 0);
  for (const trick of await page.locator("[data-trick]").all()) {
    await trick.getByRole("button").click();
    await trick.and(page.locator('[data-state="held"]')).waitFor();
  }
  assert.equal(await page.locator("[data-trick]").count(), 6);
});

test("practice runs a whole change without leaving the page's own server", async (t) => {
  const page = await open(t);
  const outside = [];
  page.on("request", (request) => { if (!/^(data|blob):/.test(request.url()) && !request.url().startsWith(url)) outside.push(request.url()); });
  await shoot(page, "start");
  await press(page, "Practice with a sample contract");
  await page.getByText("Changes need 2 of 3 keyholders").first().waitFor();
  await press(page, "Use the sample’s new version");
  await page.getByText("Toolchain 0.38.0-rc.1, 3 circuits").waitFor();
  await shoot(page, "propose");
  await press(page, "Make the proposal");
  await page.getByText("Replace the code behind reset").waitFor();
  await page.getByText("You cannot tell from a key").waitFor();

  await press(page, "Sign as keyholder 1");
  await page.getByText("Read the change, then tick the box").waitFor();
  await page.locator("#sample-own").click();
  await page.getByText("Matches your own build").first().waitFor();
  assert.equal(await page.locator("#warnings").isHidden(), true);
  assert.equal(await page.locator("#send").isDisabled(), true);
  await page.getByLabel("I have read this change").check();
  await press(page, "Sign as keyholder 1");
  await page.getByText("1 of 2 signatures").waitFor();
  assert.equal(await page.locator("#send").textContent(), "1 more signature needed");
  await shoot(page, "one-signed");
  await page.getByLabel("I have read this change").check();
  await press(page, "Sign as keyholder 3");
  await page.getByText("2 of 2 signatures").waitFor();
  await shoot(page, "ready");
  await press(page, "Make the change");
  await page.getByText("Changed 1 time since it was deployed. Your change is in.").waitFor();
  await page.getByText("The contract has changed").waitFor();
  await shoot(page, "done");
  assert.deepEqual(outside, []);
});

test("two holders on two computers change a contract through a wallet", async (t) => {
  const world = await setup({ network: "preview" });
  const [ana, ben] = await Promise.all([open(t, {}, connected(world)), open(t, {}, connected(world))]);
  await ana.getByLabel("Contract address").fill(world.chain.address);
  await press(ana, "Look up");
  await ana.getByText("Changes need 2 of 3 keyholders").first().waitFor();
  await openKey(ana, world.people[0]);
  await ana.getByRole("checkbox", { name: "reset" }).check();
  await press(ana, "Make the proposal");
  await ana.getByText("Nobody will be able to call reset").waitFor();
  await ana.getByLabel("I have read this change").check();
  await press(ana, "Sign with my key");
  await ana.getByText("1 of 2 signatures").waitFor();
  const [saved] = await Promise.all([ana.waitForEvent("download"), press(ana, "Save the proposal file")]);
  const text = await readFile(await saved.path(), "utf8");

  await ben.getByLabel("Open a proposal").setInputFiles(file("proposal.json", text));
  await ben.getByText("Switch off reset").waitFor();
  assert.equal(await ben.locator("#code").textContent(), await ana.locator("#code").textContent());
  await openKey(ben, world.people[1]);
  await ben.getByLabel("I have read this change").check();
  await press(ben, "Sign with my key");
  await ben.getByText("2 of 2 signatures").waitFor();
  await ben.evaluate(() => { globalThis.walletNetwork = "mainnet"; });
  await press(ben, "Send with my wallet");
  await ben.getByText("Your wallet is on mainnet").waitFor();
  assert.match(await ben.locator("#send-note").textContent(), /^Any wallet can send it/);
  // 1AM turns a transaction down while its last one settles. The page waits a minute and asks again.
  await ben.evaluate(() => { delete globalThis.walletNetwork; globalThis.refusals = ["User rejected the request", "A transaction is already pending. Wait for it to confirm or expire before requesting another."]; });
  await press(ben, "Send with my wallet");
  await ben.getByText("Your wallet did not go ahead: User rejected").waitFor();
  await ben.clock.install();
  await press(ben, "Send with my wallet");
  await ben.getByText("Asking again in a minute").waitFor();
  await ben.clock.runFor(61_000);
  await ben.getByText("Your change is in.").waitFor();
  await ben.getByText("2 circuits.").waitFor();

  // Ana's open copy is now out of date, and a fresh look says so.
  await press(ana, "Leave this contract");
  await ana.getByLabel("Open a proposal").setInputFiles(file("proposal.json", text));
  await ana.getByText("its signatures no longer count").waitFor();
  assert.equal(await ana.locator("#send").textContent(), "Cannot be sent");
});

test("hands one person's contract to a team", async (t) => {
  const world = await setup({ holders: 1, threshold: 1, network: "preview" });
  const team = await setup();
  const page = await open(t, {}, connected(world));
  await page.getByText("Bring in a Midnight.js key").click();
  await page.getByLabel("Signing key").fill(world.people[0].secret.value);
  await page.getByLabel("Passphrase", { exact: true }).fill(PASSPHRASE);
  await page.getByLabel("Passphrase again").fill(PASSPHRASE);
  const [saved] = await Promise.all([page.waitForEvent("download"), press(page, "Save it locked")]);
  assert.equal((await readFile(await saved.path(), "utf8")).includes(world.people[0].secret.value), false);
  await page.getByLabel("Contract address").fill(world.chain.address);
  await press(page, "Look up");
  await page.getByText("One key controls this contract").waitFor();
  for (const [index, { publicKey }] of team.people.entries()) {
    await page.getByLabel("Public key to add").fill(publicKey.value);
    await press(page, "Add");
    await page.getByText(`of ${index + 2}`, { exact: true }).waitFor();
  }
  await page.locator("#committee button").first().click();
  await page.getByText("of 3", { exact: true }).waitFor();
  await page.getByLabel("Signatures needed").fill("2");
  await press(page, "Make the proposal");
  await page.getByText("This removes your own key.").waitFor();
  await shoot(page, "hand-over");
  await page.getByLabel("I have read this change").check();
  await press(page, "Sign with my key");
  await press(page, "Send with my wallet");
  await page.getByText("Changes need 2 of 3 keyholders").first().waitFor();
});

test("compares new code with the holder's own folder and explains bad input", async (t) => {
  const world = await setup({ network: "preview" });
  const page = await open(t, {}, connected(world));
  await page.getByLabel("Open a proposal").setInputFiles(file("x.json", "{}"));
  await page.getByText("not a Keyholders proposal file").waitFor();
  await page.getByLabel("Contract address").fill("12");
  await press(page, "Look up");
  await page.getByText("A contract address is 64 hexadecimal characters.").waitFor();
  await page.getByLabel("Contract address").fill(world.chain.address);
  await press(page, "Look up");
  await page.locator("#new-build input").setInputFiles(join(fixtures, NEW));
  await page.getByText("Toolchain 0.38.0-rc.1").waitFor();
  await press(page, "Make the proposal");
  await page.locator("#own-build input").setInputFiles(join(fixtures, OLD));
  await page.getByText("3 new keys do not match your own build").waitFor();
  await shoot(page, "mismatch");
});

test("fits a phone without sideways scrolling", async (t) => {
  const page = await open(t, { viewport: { width: 375, height: 812 } });
  await shoot(page, "phone-start");
  await press(page, "Practice with a sample contract");
  await page.getByText("Changes need 2 of 3 keyholders").first().waitFor();
  const moon = await page.locator("#contract-moon").boundingBox();
  const title = await page.locator("#control").boundingBox();
  assert.ok(moon.y + moon.height <= title.y, "the moon sits above the title, not under it");
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  assert.equal(await fits(), true);
  await press(page, "Use the sample’s new version");
  await page.getByText("Toolchain 0.38.0-rc.1").waitFor();
  await press(page, "Make the proposal");
  await page.getByText("Replace the code behind reset").waitFor();
  assert.equal(await fits(), true);
  await shoot(page, "phone");
});
