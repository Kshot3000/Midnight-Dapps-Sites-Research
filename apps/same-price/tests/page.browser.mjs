// Run `npm run build` first. Set SAMEPRICE_SCREENSHOTS to keep pictures.
import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { chromium } from "playwright";
import { preview } from "vite";
import { currentRound, practiceReceipts, whatIsLeft } from "../src/borrow.mjs";
import { readContract } from "../src/chain.mjs";
import { demo } from "./helpers.mjs";

const shots = process.env.SAMEPRICE_SCREENSHOTS;
// What Midnight's indexer said about the open comparison and its latest block.
const openComparison = JSON.parse(await readFile(new URL("../data/open-comparison.json", import.meta.url), "utf8"));
const record = JSON.parse(await readFile(new URL("./open-state.json", import.meta.url), "utf8"));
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

async function open(t, { midnight, standing = record, ...options } = {}) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2, reducedMotion: "reduce", ...options });
  const errors = [];
  const sent = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => { if (!request.url().startsWith(url) && !request.url().startsWith("data:")) sent.push(request.url()); });
  t.after(async () => { await page.close(); assert.deepEqual(errors, []); });
  // The page's own checks must not depend on the test network being up.
  await page.route("https://indexer.preview.midnight.network/**", (route) => {
    const about = route.request().postDataJSON()?.variables.address === openComparison.address ? standing : null;
    return route.fulfill({ json: { data: { block: about?.block, contract: about ? { state: about.state } : null } }, headers: { "access-control-allow-origin": "*" } });
  });
  if (midnight) {
    // A stand-in Midnight wallet. It keeps what it is asked to pay for.
    await page.clock.setFixedTime(new Date(record.read));
    await page.exposeFunction("payForTest", (tx) => { midnight.asked = tx; return { tx }; });
    await page.exposeFunction("sendForTest", (tx) => { midnight.sent = tx; });
    await page.addInitScript((network) => {
      globalThis.midnight = { test: { name: "Night Wallet", connect: async () => ({
        getConfiguration: async () => ({ networkId: network }),
        balanceUnsealedTransaction: (tx) => globalThis.payForTest(tx),
        submitTransaction: (tx) => globalThis.sendForTest(tx),
      }) } };
    }, midnight.network ?? "preview");
  }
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
  const asked = [];
  page.on("request", (request) => request.postData() && asked.push(JSON.parse(request.postData()).variables));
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
  // The page may look at the public contracts meanwhile. Nothing else leaves it.
  assert.ok(sent.every((address) => address.startsWith("https://indexer.preview.midnight.network/")), sent.join());
  for (const { address, ...rest } of asked) { assert.match(address, /^[0-9a-f]{64}$/); assert.deepEqual(rest, {}); }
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

test("a borrowed receipt is proved here, and the wallet never gets its price", { timeout: 300_000 }, async (t) => {
  const midnight = {};
  const { page, sent } = await open(t, { midnight });
  page.setDefaultTimeout(200_000);
  await page.getByText("compared a standard blood test here").waitFor();
  const first = await page.locator("#real-number").textContent();
  await press(page, "Take a different receipt");
  assert.notEqual(await page.locator("#real-number").textContent(), first);
  await press(page, "Connect Night Wallet");
  await press(page, "Compare this price");
  await page.getByText("Making the proof in your browser.").waitFor();
  await page.getByText("Sent. Waiting for the network to confirm it.").waitFor();
  assert.equal(midnight.sent, midnight.asked);
  // A finished transaction, not one that still needs a proof from the wallet.
  assert.match(Buffer.from(midnight.asked.slice(0, 160), "hex").toString("latin1"), /^midnight:transaction/);
  assert.doesNotMatch(Buffer.from(midnight.asked.slice(0, 160), "hex").toString("latin1"), /proof-preimage/);
  assert.ok(sent.every((address) => address.startsWith("https://indexer.preview.midnight.network/")), sent.join());
  await shoot(page, "real-sent");
});

test("a second borrowed receipt stays when the page looks at the network again", async (t) => {
  const { ledger } = await readContract("preview", openComparison.address, async () => ({ json: async () => ({ data: { block: record.block, contract: { state: record.state } } }) }));
  const round = currentRound(openComparison, demo), receipts = await practiceReceipts(openComparison, demo);
  const answered = receipts.find((receipt) => whatIsLeft(receipt, round, ledger).counted);
  const { page } = await open(t, { midnight: {} });
  await page.evaluate(([name, index]) => localStorage.setItem(name, index), [`sameprice:${openComparison.address}:${openComparison.rounds.length}`, String(answered.index)]);
  await page.reload();
  await page.getByText(`Receipt ${answered.receipt.number}`, { exact: true }).waitFor();
  await page.locator("#real-answer").waitFor();
  await press(page, "Connect Night Wallet");
  await press(page, "Borrow another receipt");
  const second = await page.locator("#real-number").textContent();
  await press(page, "Compare this price");
  await page.getByText("Loading the proving files").or(page.getByText("Making the proof in your browser.")).or(page.locator("#real-status.bad")).waitFor();
  assert.equal(await page.locator("#real-status.bad").count(), 0);
  assert.equal(await page.locator("#real-number").textContent(), second);
});

test("a wallet on another network is turned away", async (t) => {
  const { page } = await open(t, { midnight: { network: "mainnet" } });
  await press(page, "Connect Night Wallet");
  await page.locator("#real-status.bad").getByText("Preview").waitFor();
  assert.ok(await page.locator("#real-count").isHidden());
});

test("the open comparison explains itself without a wallet and when the network is down", async (t) => {
  const { page } = await open(t, { viewport: { width: 360, height: 800 } });
  await page.getByText("You need a Midnight wallet in this browser.").waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 360);
  await page.locator("#real").screenshot(shots ? { path: join(shots, "real-phone.png") } : {});
  const { page: down } = await open(t, { standing: null });
  await down.locator("#real-status.bad").getByText("The test network can’t be reached right now. Try again later.").waitFor();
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
  await assert.rejects(readContract("preview", "00".repeat(32), async () => Response.json({ data: { contract: null } })), /no contract/);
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
