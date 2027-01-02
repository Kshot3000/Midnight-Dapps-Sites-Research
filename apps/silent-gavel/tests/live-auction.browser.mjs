// The part of the page that moves test money, against a small network in this
// process that checks every proof. Needs the full compile, then
// `npm run keys && npm run build`. Set SILENT_GAVEL_SCREENSHOTS to keep pictures.
import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { after, before, test } from "node:test";
import * as ledger9 from "@midnightntwrk/ledger-v9";
import { chromium } from "playwright";
import { preview } from "vite";
import { digestOf, sealed } from "../src/bids.mjs";
import { fromHex, readContract } from "../src/chain.mjs";
import { TEST_DOLLARS, fundedAuction, publicHostKey, reserveCommitment } from "../src/contracts.mjs";
import { NotGenuine, checkAuction } from "../src/genuine.mjs";
import { openProver } from "../src/prover.mjs";
import { LONGEST, timetable } from "../src/rules.mjs";
import { deploy, lockedCoins, prepare } from "../src/send.mjs";
import { contract as older, handoffKey, randomScalar } from "../src/simulator.mjs";
import { newBid, random } from "./auction-on.mjs";
import { nodeWorker } from "./node-worker.mjs";
import { rigged, smallNetwork } from "./small-network.mjs";

const shots = process.env.SILENT_GAVEL_SCREENSHOTS, INDEXER = "https://indexer.preview.midnight.network/";
const keys = new URL("../public/keys/", import.meta.url);
const dollars = await readFile(new URL("test-dollars-on-preview.hex", import.meta.url), "utf8");
const realNow = Date.now.bind(Date), DAY = 24 * 60 * 60_000;
const pack = (_, value) => typeof value === "bigint" ? { int: String(value) } : value instanceof Uint8Array ? { hex: Buffer.from(value).toString("hex") } : value;
const verifierKey = (circuit) => readFile(new URL(`${circuit}.verifier`, keys)).then((bytes) => new Uint8Array(bytes));
let server, browser, url, prover;

before(async () => {
  prover = openProver({ start: nodeWorker, from: keys.href, most: 2 });
  server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
  url = `http://127.0.0.1:${server.httpServer.address().port}/`;
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  if (shots) await mkdir(shots, { recursive: true });
});
after(async () => { prover.close(); await browser?.close(); await server?.close(); });

/** One person: a browser with a wallet. knows: what their browser kept from before. */
async function open(t, network, { hash = "", on = "preview", down = false, knows, ...options } = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce", ...options });
  const page = await context.newPage(), errors = [], asked = [], wallet = network.wallet(prover);
  page.setDefaultTimeout(400_000);
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => { if (!/^(data|blob):/.test(request.url()) && !request.url().startsWith(url)) asked.push(request); });
  t.after(async () => { await context.close(); assert.deepEqual(errors, []); });
  await page.clock.install({ time: network.time() });
  await page.route(`${INDEXER}**`, (route) => down ? route.abort() : route.fulfill({ json: network.answer(route.request().postDataJSON().variables.address), headers: { "access-control-allow-origin": "*" } }));
  await page.exposeFunction("balanceForTest", (tx) => wallet.api.balanceUnsealedTransaction(tx));
  await page.exposeFunction("submitForTest", (tx) => wallet.api.submitTransaction(tx));
  await page.exposeFunction("holdsForTest", () => String(wallet.holds(TEST_DOLLARS.color)));
  await page.addInitScript(({ networkId, keys: { coinPublicKey, encryptionPublicKey }, color, book }) => {
    if (book && !localStorage.length) localStorage.setItem("silent-gavel:book:v2", book);
    navigator.clipboard.writeText = async (text) => { globalThis.copied = text; };
    globalThis.midnight = { test: { name: "Night Wallet", connect: async () => ({
      getConfiguration: async () => ({ networkId }), balanceUnsealedTransaction: globalThis.balanceForTest, submitTransaction: globalThis.submitForTest,
      getShieldedAddresses: async () => ({ shieldedCoinPublicKey: coinPublicKey, shieldedEncryptionPublicKey: encryptionPublicKey }),
      getShieldedBalances: async () => ({ [color]: BigInt(await globalThis.holdsForTest()) }),
    }) } };
  }, { networkId: on, keys: wallet.keys, color: TEST_DOLLARS.color, book: knows && JSON.stringify(knows, pack) });
  await page.goto(`${url}${hash}`);
  const real = page.locator("#real");
  return {
    page, asked, wallet, sees: (text) => real.getByText(text).first().waitFor().catch(async (cause) => { throw new Error(`Looked for “${text}”. The page says: ${await real.locator("#live-status").textContent()}`, { cause }); }), press: (name) => real.getByRole("button", { name, exact: true }).click(),
    holds: () => wallet.holds(TEST_DOLLARS.color), shoot: async (name) => { if (shots) { await page.waitForTimeout(50); await real.screenshot({ path: join(shots, `${name}.png`) }); } },
  };
}

/** An auction on the network, moved along without proofs, which other tests check. change: what a cheating host does to it first. */
async function auctionOn(network, { minutes = 5, times = (usual) => usual, color = TEST_DOLLARS.color, change = () => {}, contract = fundedAuction, args, keyOf = verifierKey } = {}) {
  const auctionId = random(), secret = randomScalar(), reserve = { amount: 100n, seal: randomScalar() };
  let address;
  await deploy({
    network: "preview", contract, prover: { verifierKey: keyOf }, onAddress() {},
    args: args ?? ["A lamp", auctionId, fromHex(color), ...times(timetable(minutes, Math.floor(network.time() / 1000))), publicHostKey(secret), reserveCommitment(auctionId, reserve)],
    api: { balanceUnsealedTransaction: async (tx) => ({ tx }), async submitTransaction(tx) {
      const sent = ledger9.Transaction.deserialize("signature", "proof", "pre-binding", fromHex(tx)).intents.values().next().value.actions[0].initialState;
      change(sent);
      const made = new ledger9.ContractDeploy(sent);
      address = made.address;
      network.submitUnproven(ledger9.Transaction.fromPartsRandomized("preview", undefined, undefined, ledger9.Intent.new(new Date(network.time() + 600_000)).addDeploy(made)));
    } },
  });
  const read = () => readContract("preview", address, async () => Response.json(network.answer(address)));
  const step = async (circuit, privateState, ...args) => (await prepare(await read(), { network: "preview", contract: fundedAuction, address, circuit, privateState, args, prover: { lookupKey: async (name) => ({ verifierKey: await verifierKey(name) }) } })).unproven;
  return { address, auctionId, secret, reserve, read, step, place: async (bid) => network.submitUnproven(await step("placeBid", { theBid: sealed(bid) })) };
}

test("a host sells to the best of two bidders, and every test dollar ends up where it belongs", { timeout: 1_500_000 }, async (t) => {
  const network = smallNetwork();
  assert.equal(network.adopt(dollars), TEST_DOLLARS.address);
  const host = await open(t, network);
  await host.press("Connect Night Wallet");
  await host.page.getByLabel("What’s for sale?").fill("A watch <b>1968</b>");
  await host.page.getByLabel("Your lowest price, kept secret").fill("250");
  await host.page.getByLabel("1 hour").check();
  await host.press("Open the auction");
  await host.sees("Your auction is open.");
  assert.equal(await host.page.locator("#live-lot").textContent(), "A watch <b>1968</b>");
  await host.press("Copy the link for bidders");
  const hash = new URL(await host.page.evaluate(() => globalThis.copied)).hash;
  assert.match(hash, /^#auction=[0-9a-f]{64}$/);

  const ann = await open(t, network, { hash, viewport: { width: 375, height: 800 } }), ben = await open(t, network, { hash });
  const bid = async ({ page, press }, amount) => { await page.getByLabel("Your bid in test dollars").fill(String(amount)); await press("Lock in my bid"); };
  await Promise.all([ann, ben].map(({ press }) => press("Connect Night Wallet")));
  await bid(ann, 431);
  await ann.sees("You have 0 test dollars, and a bid locks its full amount.");
  await ann.shoot("20-live-no-money-phone");
  await Promise.all([ann, ben].map(async ({ press, sees }) => { await press("Get 10,000 test dollars"); await sees("10,000 test dollars are in your wallet."); }));
  // Both bids are made from the same state, so the network can only take one of them.
  await Promise.all([bid(ann, 431), bid(ben, 867)]);
  // The page of whoever came second makes new proofs by itself.
  await Promise.all([ann.sees("with 431 test dollars locked behind it"), ben.sees("with 867 test dollars locked behind it")]);
  assert.deepEqual([ann, ben].map((each) => each.holds()), [9_569n, 9_133n]);
  await host.page.locator('#live-seats [data-state="sealed"]').nth(1).waitFor();
  assert.doesNotMatch(await host.page.locator("#live-seats").textContent(), /431|867/);
  await Promise.all([host.shoot("21-live-bidding"), ann.shoot("22-live-bidding-phone")]);
  assert.equal(await ann.page.evaluate(() => document.documentElement.scrollWidth), 375);

  const skip = async (minutes) => { network.advance(minutes * 60_000); await Promise.all([host, ann, ben].map(({ page }) => page.clock.fastForward(minutes * 60_000))); };
  await skip(61);
  await Promise.all([ann, ben].map(({ sees }) => sees("Opening the bids")));
  // A reload finds the bid again. Ben, who bid more, never opens his.
  await ann.page.reload();
  await ann.press("Connect Night Wallet");
  await ann.press("Open my bid");
  await ann.sees("Your bid is open. Only the host can read its amount.");
  await host.sees("Opened, 431");
  assert.doesNotMatch(await ben.page.locator("#live-seats").textContent(), /431/);
  await skip(62);
  await host.press("Bring down the gavel");
  await ben.sees("Sold for 431");
  await host.sees("The gavel is down.");
  await ben.page.locator('#live-seats [data-state="lost"][data-mine]').waitFor();
  await ann.page.locator('#live-seats [data-state="won"][data-mine]').waitFor();
  assert.equal(await ann.page.locator("#live-collect").isVisible(), false);
  await Promise.all([host.shoot("23-live-sold"), ben.shoot("24-live-take-back")]);

  await Promise.all([(async () => { await host.press("Collect 431 test dollars"); await host.sees("431 test dollars are yours."); })(), (async () => { await ben.press("Take back 867 test dollars"); await ben.sees("867 test dollars are yours again."); })()]);
  assert.deepEqual([host, ann, ben].map((each) => each.holds()), [431n, 9_569n, 10_000n]);
  await ann.sees("Paid to the host, 431");
  await ann.sees("The host has the money");
  assert.doesNotMatch(await ann.page.locator("#live-seats").textContent(), /867/);
  await ann.shoot("25-live-paid-phone");

  // Nothing leaves these browsers but questions about a public contract.
  for (const { asked } of [host, ann, ben]) for (const request of asked) {
    assert.ok(request.url().startsWith(INDEXER), request.url());
    assert.deepEqual(Object.keys(request.postDataJSON().variables), ["address"]);
  }
  await host.page.getByRole("link", { name: "Hold your own" }).click();
  await host.page.locator("#live-list").getByText("you’re the host").waitFor();
});

// On Preview, two wallets once opened their bids in the same second and the network dropped one.
test("eight bidders who open their bids in the same second all get through", async (t) => {
  const network = smallNetwork(), auction = await auctionOn(network), bids = Array.from({ length: 8 }, (_, slot) => newBid(BigInt(100 + slot)));
  for (const bid of bids) await auction.place(bid);
  network.advance(6.5 * 60_000);
  t.mock.method(Date, "now", () => realNow() + 6.5 * 60_000);
  const opened = await Promise.all(bids.map((bid, slot) => auction.step("openBid", { theBid: sealed(bid), handoffScalar: bid.scalar }, BigInt(slot))));
  for (const transaction of opened) network.submitUnproven(transaction);
  assert.deepEqual([network.landed.length, network.refused], [17, []]);
});

// With one coin behind two bids, a bidder could win with the first and take the coin back with the second.
test("the same coin can't stand behind two bids", async () => {
  const network = smallNetwork(), auction = await auctionOn(network), bid = newBid(500n);
  await auction.place(bid);
  await assert.rejects(auction.place(bid), /turned it down/);
  assert.match(network.refused[0], /faerie-gold/);
  await auction.place(newBid(500n));
  assert.equal((await auction.read()).ledger.bidCount, 2n);
});

// A host can deploy any contract and send its link. Each of these would let them keep money or decide who wins.
test("a look-alike auction is refused before anyone can bid", async (t) => {
  const network = smallNetwork();
  const check = async ({ address, read }, more = {}) => {
    const found = await read(), { lot, token, commitDeadline, revealDeadline, finalizeDeadline, bidCount, bids, handoffs, outcome, collected } = found.ledger;
    await checkAuction({ ...found, ledger: { lot, token, commitDeadline, revealDeadline, finalizeDeadline, bidCount, bids, handoffs, outcome, collected, ...more } }, { verifierKey, coins: lockedCoins(found.block, address), now: network.time() / 1000 });
  };
  const held = (committee, threshold) => ({ change: (state) => { state.maintenanceAuthority = new ledger9.ContractMaintenanceAuthority(committee, threshold, 0n); } });
  const swapped = { change: (state) => {
    const other = new ledger9.ContractOperation();
    other.verifierKey = state.operation("abandon").verifierKey;
    state.setOperation("close", other);
  } };

  const real = await auctionOn(network);
  await check(real);
  await real.place(newBid(300n));
  await check(real);
  const keyholder = await auctionOn(network, held([ledger9.signatureVerifyingKey(ledger9.sampleSigningKey())], 1));
  // Nobody holds a key here, but no signature is asked for either, so anyone could change the rules.
  const unguarded = await auctionOn(network, held([], 0)), other = await auctionOn(network, swapped);
  // Money could be stuck for years, or there could be too little time to open a bid.
  const forever = await auctionOn(network, { times: ([bids, opens]) => [bids, opens, opens + BigInt(LONGEST[2]) + 1n] }), slow = await auctionOn(network, { minutes: 3 * 24 * 60 });
  const rushed = await auctionOn(network, { times: ([bids, , closes]) => [bids, bids + 30n, closes] }), foreign = await auctionOn(network, { color: "11".repeat(32) });
  for (const each of [keyholder, unguarded, other, forever, slow, rushed, foreign]) await assert.rejects(check(each), NotGenuine);
  // Two bids on the record and one coin: somebody wrote a bid in that nobody paid for.
  const { bids } = (await real.read()).ledger, two = { size: () => 2n, member: () => true, [Symbol.iterator]: () => [...bids, [1n, 5n]][Symbol.iterator]() }, zero = { size: () => 1n, [Symbol.iterator]: () => [0n][Symbol.iterator]() };
  await assert.rejects(check(real, { bidCount: 2n, bids: two }), NotGenuine);
  await assert.rejects(check(real, { collected: zero }), NotGenuine);
  await assert.rejects(check(real, { handoffs: [[4n, {}]] }), NotGenuine);

  const fine = await open(t, network, { hash: `#auction=${real.address}` });
  await fine.sees("there’s money behind every bid");
  assert.equal(await fine.page.getByRole("link", { name: "Check it yourself" }).getAttribute("href"), `https://midnight.kshot.tech/tools/upgrade-check/#contract=${real.address}`);
  await fine.shoot("26-live-checked");
  for (const { address } of [forever, other]) {
    const fake = await open(t, network, { hash: `#auction=${address}`, viewport: { width: 375, height: 800 } });
    await fake.sees("Don’t bid here.");
    assert.deepEqual(await Promise.all(["#live-auction", "#live-host", "#live-connect"].map((id) => fake.page.locator(id).isVisible())), [false, false, false]);
    if (address === other.address) await fake.shoot("27-live-look-alike-phone");
  }
  // An auction that started with a bid in it, which nobody had to follow the rules for.
  const rig = await open(t, rigged(network), { hash: `#auction=${real.address}` });
  await rig.sees("Don’t bid here.");
});

test("when the host never closes the auction, anyone can end it and bidders get their money back", { timeout: 600_000 }, async (t) => {
  const network = smallNetwork(), auction = await auctionOn(network), bid = newBid(500n);
  await auction.place(bid);
  network.advance(3 * DAY);
  const ann = await open(t, network, { hash: `#auction=${auction.address}`, knows: { [auction.address]: { lot: "A lamp", bids: [bid] } } });
  await ann.sees("The host never closed this auction.");
  await ann.press("Connect Night Wallet");
  await ann.press("End it without a winner");
  await ann.sees("Ended, no winner");
  await ann.press("Take back 500 test dollars");
  await ann.sees("500 test dollars are yours again.");
  assert.deepEqual([ann.holds(), (await auction.read()).ledger.bids.lookup(0n)], [500n, digestOf(auction.auctionId, bid)]);
});

test("a wrong link, an older auction, a wrong network and no connection are explained", async (t) => {
  const network = smallNetwork();
  await (await open(t, network, { hash: `#auction=${"0".repeat(64)}` })).sees("There is no auction at this link on the test network.");
  const before = await auctionOn(network, { contract: older, args: ["A lamp", random(), ...timetable(5), handoffKey(randomScalar()), 1_000_000n, random()], keyOf: () => verifierKey("abandon") });
  await (await open(t, network, { hash: `#auction=${before.address}` })).sees("from before bids were real money");
  const wrong = await open(t, network, { on: "mainnet" });
  await wrong.press("Connect Night Wallet");
  await wrong.sees("Switch it to Preview");
  await (await open(t, network, { down: true, hash: `#auction=${"0".repeat(64)}` })).sees("This auction can’t be read right now.");
});
