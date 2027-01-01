// The part of the page that works for real. Run `npm run keys && npm run build`
// first. Set ELIGIBILITY_SCREENSHOTS to keep pictures.
import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { chromium } from "playwright";
import { preview } from "vite";

const shots = process.env.ELIGIBILITY_SCREENSHOTS;
// What Midnight's indexer said about the open contract, and a question it had an answer to by then.
const record = JSON.parse(await readFile(new URL("./open-state.json", import.meta.url), "utf8"));
const INDEXER = "https://indexer.preview.midnight.network/";
let server, browser, url;

before(async () => {
  server = await preview({ preview: { host: "127.0.0.1", port: record.port } });
  url = `http://127.0.0.1:${server.httpServer.address().port}/`;
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  if (shots) await mkdir(shots, { recursive: true });
});
after(async () => { await browser?.close(); await server?.close(); });

async function open(t, { wallet, hash = "", down = false, ...options } = {}) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce", ...options });
  const errors = [], sent = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => { if (!request.url().startsWith(url) && !request.url().startsWith("data:")) sent.push(request); });
  t.after(async () => { await page.close(); assert.deepEqual(errors, []); });
  await page.route(`${INDEXER}**`, (route) => down ? route.abort() : route.fulfill({
    json: { data: { block: record.block, contract: { state: record.state } } }, headers: { "access-control-allow-origin": "*" },
  }));
  if (wallet) {
    // A stand-in Midnight wallet. It keeps what it is asked to pay for.
    await page.clock.setFixedTime(new Date(record.read));
    await page.exposeFunction("payForTest", (tx) => { wallet.asked = tx; return { tx }; });
    await page.exposeFunction("sendForTest", (tx) => { wallet.sent = tx; });
    await page.addInitScript((network) => {
      globalThis.midnight = { test: { name: "Night Wallet", connect: async () => ({
        getConfiguration: async () => ({ networkId: network }),
        balanceUnsealedTransaction: (tx) => globalThis.payForTest(tx),
        submitTransaction: (tx) => globalThis.sendForTest(tx),
      }) } };
    }, wallet.network ?? "preview");
  }
  await page.goto(`${url}${hash}`);
  return { page, sent };
}
const press = (page, name) => page.getByRole("button", { name, exact: true }).click();
const card = (page, name) => page.getByRole("radio", { name: new RegExp(name) }).check({ force: true });
const shoot = (page, name) => shots && page.locator("#real").screenshot({ path: join(shots, `${name}.png`) });

test("the browser proves the card is old enough, and the wallet never gets the card", { timeout: 300_000 }, async (t) => {
  const wallet = {}, { page, sent } = await open(t, { wallet });
  page.setDefaultTimeout(200_000);
  await press(page, "Connect Night Wallet");
  await card(page, "Bob");
  await press(page, "Answer with Bob’s card");
  await page.getByText("Bob’s card says 19, so the contract turned it down. Nothing was sent").waitFor();
  assert.equal(wallet.asked, undefined);
  await card(page, "Walt");
  await press(page, "Answer with Walt’s card");
  await page.getByText("Making the proof in your browser.").waitFor();
  await page.getByText("Sent. Waiting for the network to confirm it.").waitFor();
  assert.equal(wallet.sent, wallet.asked);
  // A finished transaction, not one that still needs a proof from the wallet.
  const head = Buffer.from(wallet.asked.slice(0, 160), "hex").toString("latin1");
  assert.match(head, /^midnight:transaction/);
  assert.doesNotMatch(head, /proof-preimage/);
  for (const request of sent) {
    assert.ok(request.url().startsWith(INDEXER), request.url());
    assert.deepEqual(Object.keys(request.postDataJSON().variables), ["address"]);
  }
  await shoot(page, "10-real-sent");
});

test("a question from a friend shows its limit, and the sign lights up once it is answered", async (t) => {
  const { page } = await open(t, { hash: `#ask=${record.question}`, viewport: { width: 375, height: 800 } });
  const limit = record.question.split(".")[0];
  await page.getByText(`A friend asks: are you ${limit} or over?`).waitFor();
  assert.ok(await page.locator("#real-limits").isHidden());
  assert.equal(await page.locator("#real-sign").innerText().then((text) => text.replace(/\s+/g, " ")), `${limit}+ Yes!`);
  assert.equal(await page.locator("#real-seen").textContent(), `Yes, ${limit} or over`);
  assert.match(await page.locator("#real-key").textContent(), /^[0-9a-f]{64}$/);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 375);
  await shoot(page, "11-real-answered-phone");
  await press(page, "Ask your own question");
  await page.getByText("Now do it on Midnight").waitFor();
  assert.equal(await page.locator("#real-seen").textContent(), "No answer yet");
});

test("asking for another limit makes a new question, and a reload keeps it", async (t) => {
  const { page } = await open(t);
  await page.evaluate(() => { navigator.clipboard.writeText = async (text) => { globalThis.copied = text; }; });
  const link = async () => { await press(page, "Send the question to a friend"); await page.getByText("Link copied.").waitFor(); return page.evaluate(() => globalThis.copied); };
  const first = await link();
  assert.match(first, /#ask=21\.[0-9a-f]{64}$/);
  await page.getByRole("radio", { name: "65" }).check({ force: true });
  await page.getByText("65+", { exact: true }).waitFor();
  const second = await link();
  assert.match(second, /#ask=65\.[0-9a-f]{64}$/);
  assert.notEqual(second.slice(-64), first.slice(-64));
  await page.reload();
  await page.getByText("65+", { exact: true }).waitFor();
  await page.getByText("You need a Midnight wallet in this browser.").waitFor();
});

test("a broken link, a wrong network and no connection are explained", async (t) => {
  const { page: broken } = await open(t, { hash: "#ask=nonsense" });
  await broken.getByText("Now do it on Midnight").waitFor();
  await broken.locator("#real-live").waitFor();
  const { page: wrong } = await open(t, { wallet: { network: "mainnet" } });
  await press(wrong, "Connect Night Wallet");
  await wrong.locator('#real-status[data-tone="error"]').getByText("Switch it to Preview").waitFor();
  const { page: down } = await open(t, { down: true });
  await down.getByText("The test network can’t be reached right now. Try again later.").waitFor();
});
