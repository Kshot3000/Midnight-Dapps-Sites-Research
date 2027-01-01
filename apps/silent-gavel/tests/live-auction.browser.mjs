// The part of the page that works for real, against a small network in this
// process that checks every proof. Needs the full compile, then
// `npm run keys && npm run build`. Set SILENT_GAVEL_SCREENSHOTS to keep pictures.
import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { chromium } from "playwright";
import { preview } from "vite";
import { LIMIT, timetable } from "../src/rules.mjs";
import * as ledger9 from "@midnightntwrk/ledger-v9";
import { fromHex, readContract } from "../src/chain.mjs";
import { NotGenuine, checkAuction } from "../src/genuine.mjs";
import { deploy, prepare } from "../src/send.mjs";
import { handoffKey, randomScalar, reserveCommitment } from "../src/simulator.mjs";
import { smallNetwork } from "./small-network.mjs";

const shots = process.env.SILENT_GAVEL_SCREENSHOTS;
const INDEXER = "https://indexer.preview.midnight.network/";
const realNow = Date.now.bind(Date);
let server, browser, url;

before(async () => {
  server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
  url = `http://127.0.0.1:${server.httpServer.address().port}/`;
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  if (shots) await mkdir(shots, { recursive: true });
});
after(async () => { await browser?.close(); await server?.close(); });

async function open(t, network, { hash = "", on = "preview", down = false, ...options } = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce", ...options });
  const page = await context.newPage(), errors = [], asked = [];
  page.setDefaultTimeout(200_000);
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => { if (!/^(data|blob):/.test(request.url()) && !request.url().startsWith(url)) asked.push(request); });
  t.after(async () => { await context.close(); assert.deepEqual(errors, []); });
  await page.clock.install({ time: network.time() });
  await page.route(`${INDEXER}**`, (route) => down ? route.abort() : route.fulfill({ json: network.answer(route.request().postDataJSON().variables.address), headers: { "access-control-allow-origin": "*" } }));
  await page.exposeFunction("submitForTest", (tx) => { network.submit(tx); });
  await page.addInitScript((networkId) => {
    navigator.clipboard.writeText = async (text) => { globalThis.copied = text; };
    globalThis.midnight = { test: { name: "Night Wallet", connect: async () => ({
      getConfiguration: async () => ({ networkId }), balanceUnsealedTransaction: async (tx) => ({ tx }), submitTransaction: (tx) => globalThis.submitForTest(tx),
    }) } };
  }, on);
  await page.goto(`${url}${hash}`);
  const sees = (text) => page.locator("#real").getByText(text).first().waitFor();
  return { page, asked, sees, press: (name) => page.getByRole("button", { name, exact: true }).click(), shoot: (name) => shots && page.locator("#real").screenshot({ path: join(shots, `${name}.png`) }) };
}

test("a host and two bidders hold an auction, and only the winning price comes out", { timeout: 600_000 }, async (t) => {
  const network = smallNetwork(), host = await open(t, network);
  await host.press("Connect Night Wallet");
  await host.page.getByLabel("What’s for sale?").fill("A watch <b>1968</b>");
  await host.page.getByLabel("Your lowest price, kept secret").fill("250");
  await host.press("Open the auction");
  await host.sees("Your auction is open.");
  assert.equal(await host.page.locator("#live-lot").textContent(), "A watch <b>1968</b>");
  await host.press("Copy the link for bidders");
  const hash = new URL(await host.page.evaluate(() => globalThis.copied)).hash;
  assert.match(hash, /^#auction=[0-9a-f]{64}$/);

  const ann = await open(t, network, { hash, viewport: { width: 375, height: 800 } }), ben = await open(t, network, { hash });
  const bid = async ({ page, press }, amount) => { await page.getByLabel("Your bid, sealed before it leaves this page").fill(String(amount)); await press("Send sealed bid"); };
  await Promise.all([ann, ben].map(({ press }) => press("Connect Night Wallet")));
  // Both bids are made from the same state, so the network can only take one of them.
  await Promise.all([bid(ann, 431), bid(ben, 867)]);
  // The page of whoever came second makes a new proof by itself.
  await Promise.all([ann, ben].map(({ sees }) => sees("Your bid is in and sealed.")));
  await host.page.locator('#live-seats [data-state="sealed"]').nth(1).waitFor();
  assert.doesNotMatch(await host.page.locator("#live-seats").textContent(), /431|867/);
  await Promise.all([host.shoot("20-live-bidding"), ann.shoot("21-live-bidding-phone")]);
  assert.equal(await ann.page.evaluate(() => document.documentElement.scrollWidth), 375);

  const skip = async (minutes) => { network.advance(minutes * 60_000); await Promise.all([host, ann, ben].map(({ page }) => page.clock.fastForward(minutes * 60_000))); };
  await skip(6);
  await Promise.all([ann, ben].map(({ sees }) => sees("Opening the bids")));
  // A reload finds the bid again. Ben, who bid more, never opens his.
  await ann.page.reload();
  await ann.press("Connect Night Wallet");
  await ann.press("Open my bid");
  await ann.sees("Your bid is open. Only the host can read its amount.");
  await host.sees("Opened, 431");
  assert.doesNotMatch(await ben.page.locator("#live-seats").textContent(), /431/);
  await skip(7);
  await host.press("Bring down the gavel");
  await ben.sees("Sold for 431");
  await host.sees("The gavel is down.");
  await ben.page.locator('#live-seats [data-state="lost"][data-mine]').waitFor();
  await ann.page.locator('#live-seats [data-state="won"][data-mine]').waitFor();
  await Promise.all([host.shoot("22-live-sold"), ann.shoot("23-live-sold-phone")]);

  assert.equal(network.landed.length, 5);
  for (const { asked } of [host, ann, ben]) for (const request of asked) {
    assert.ok(request.url().startsWith(INDEXER), request.url());
    assert.deepEqual(Object.keys(request.postDataJSON().variables), ["address"]);
  }
  await host.page.getByRole("link", { name: "Hold your own" }).click();
  await host.page.locator("#live-list").getByText("you’re the host").waitFor();
});

// On Preview, two wallets once opened their bids in the same second and the network dropped one.
test("eight bidders who open their bids in the same second all get through", async (t) => {
  const network = smallNetwork(), random = () => crypto.getRandomValues(new Uint8Array(32)), auctionId = random();
  t.mock.method(globalThis, "fetch", async (_, { body }) => Response.json(network.answer(JSON.parse(body).variables.address)));
  const verifierKey = (circuit) => readFile(new URL(`../public/keys/${circuit}.verifier`, import.meta.url));
  const prover = { verifierKey, lookupKey: async (circuit) => ({ verifierKey: await verifierKey(circuit) }) };
  let address;
  await deploy({
    api: { balanceUnsealedTransaction: async (tx) => ({ tx }), submitTransaction: async (tx) => network.submit(tx) }, network: "preview", prover, onAddress: (made) => { address = made; },
    args: ["A lamp", auctionId, ...timetable(5, Math.floor(network.time() / 1000)), handoffKey(randomScalar()), BigInt(LIMIT), reserveCommitment(auctionId, 10n, random())],
  });
  const step = async (circuit, privateState, ...args) => (await prepare(await readContract("preview", address), { network: "preview", address, circuit, privateState, args, prover })).unproven;
  const bids = Array.from({ length: 8 }, (_, slot) => ({ amount: BigInt(100 + slot), nonce: random() }));
  for (const bid of bids) network.submitUnproven(await step("commitBid", { bid }));
  network.advance(6.5 * 60_000);
  t.mock.method(Date, "now", () => realNow() + 6.5 * 60_000);
  const opened = await Promise.all(bids.map((bid, slot) => step("revealBid", { bid, scalar: randomScalar() }, BigInt(slot))));
  for (const transaction of opened) network.submitUnproven(transaction);
  assert.deepEqual([network.landed.length, network.refused], [17, []]);
});

// A host can deploy any contract and send its link. Each of these would let them decide who wins.
test("a look-alike auction is refused before anyone can bid", async (t) => {
  const network = smallNetwork(), random = () => crypto.getRandomValues(new Uint8Array(32)), auctionId = random();
  const verifierKey = (circuit) => readFile(new URL(`../public/keys/${circuit}.verifier`, import.meta.url));
  const hosted = async (change = () => {}) => {
    let address;
    await deploy({
      network: "preview", prover: { verifierKey }, onAddress: (made) => { address = made; },
      args: ["A lamp", auctionId, ...timetable(5), handoffKey(randomScalar()), BigInt(LIMIT), reserveCommitment(auctionId, 10n, random())],
      api: { balanceUnsealedTransaction: async (tx) => ({ tx }), async submitTransaction(tx) {
        const sent = ledger9.Transaction.deserialize("signature", "proof", "pre-binding", fromHex(tx)).intents.values().next().value.actions[0].initialState;
        change(sent);
        const made = new ledger9.ContractDeploy(sent);
        address = made.address;
        network.submitUnproven(ledger9.Transaction.fromPartsRandomized("preview", undefined, undefined, ledger9.Intent.new(new Date(Date.now() + 600_000)).addDeploy(made)));
      } },
    });
    return address;
  };
  const check = async (address, more = {}) => {
    const found = await readContract("preview", address, async () => Response.json(network.answer(address)));
    await checkAuction({ ...found, ledger: { ...record(found.ledger), ...more } }, verifierKey);
  };
  const record = ({ bidCount, bids, opened, forfeited, handoffs, depositUnits, commitDeadline, revealDeadline }) => ({ bidCount, bids, opened, forfeited, handoffs, depositUnits, commitDeadline, revealDeadline });
  const held = (committee, threshold) => (state) => { state.maintenanceAuthority = new ledger9.ContractMaintenanceAuthority(committee, threshold, 0n); };
  const swapped = (state) => {
    const other = new ledger9.ContractOperation();
    other.verifierKey = state.operation("cancelUnfinalized").verifierKey;
    state.setOperation("finalize", other);
  };

  const real = await hosted(), open0 = Object.assign([0n], { member: () => true });
  await check(real);
  const keyholder = await hosted(held([ledger9.signatureVerifyingKey(ledger9.sampleSigningKey())], 1));
  // Nobody holds a key here, but no signature is asked for either, so anyone could change the rules.
  const unguarded = await hosted(held([], 0)), other = await hosted(swapped);
  for (const address of [keyholder, unguarded, other]) await assert.rejects(check(address), NotGenuine);
  await assert.rejects(check(real, { opened: open0 }), NotGenuine);
  await assert.rejects(check(real, { depositUnits: 5n }), NotGenuine);
  const { ledger } = await readContract("preview", real, async () => Response.json(network.answer(real)));
  await assert.rejects(check(real, { revealDeadline: ledger.commitDeadline + 30n }), NotGenuine);

  const fine = await open(t, network, { hash: `#auction=${real}` });
  await fine.sees("nobody can change them");
  assert.equal(await fine.page.getByRole("link", { name: "Check it yourself" }).getAttribute("href"), `https://midnight.kshot.tech/tools/upgrade-check/#contract=${real}`);
  await fine.shoot("24-live-checked");
  for (const address of [unguarded, other]) {
    const fake = await open(t, network, { hash: `#auction=${address}`, viewport: { width: 375, height: 800 } });
    await fake.sees("Don’t bid here.");
    assert.deepEqual(await Promise.all(["#live-auction", "#live-host", "#live-connect"].map((id) => fake.page.locator(id).isVisible())), [false, false, false]);
    if (address === other) await fake.shoot("25-live-look-alike-phone");
  }
});

test("anyone can end an auction its host left", { timeout: 300_000 }, async (t) => {
  const network = smallNetwork(), { page, press, sees } = await open(t, network);
  await press("Connect Night Wallet");
  await page.getByLabel("What’s for sale?").fill("A lamp");
  await press("Open the auction");
  await sees("Your auction is open.");
  const { hash } = new URL(page.url());
  network.advance(3 * 24 * 60 * 60_000);
  const other = await open(t, network, { hash });
  await other.sees("The host never closed this auction.");
  await other.press("Connect Night Wallet");
  await other.press("End it without a winner");
  await other.sees("Ended, no winner");
});

test("a wrong link, a wrong network and no connection are explained", async (t) => {
  const network = smallNetwork();
  await (await open(t, network, { hash: `#auction=${"0".repeat(64)}` })).sees("There is no auction at this link on the test network.");
  const wrong = await open(t, network, { on: "mainnet" });
  await wrong.press("Connect Night Wallet");
  await wrong.sees("Switch it to Preview");
  await (await open(t, network, { down: true, hash: `#auction=${"0".repeat(64)}` })).sees("This auction can’t be read right now.");
});
