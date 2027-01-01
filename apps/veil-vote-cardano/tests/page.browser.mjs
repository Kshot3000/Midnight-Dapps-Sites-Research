// Run `npm run build` first. Set VEILVOTE_SCREENSHOTS to keep pictures.
import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { chromium } from "playwright";
import { preview } from "vite";
import { MAINNET, TESTNET } from "../src/cardano.mjs";
import { practiceWallet } from "../src/practice.mjs";
import { walletSign } from "./helpers.mjs";

const shots = process.env.VEILVOTE_SCREENSHOTS;
let server, browser, url;
before(async () => {
  server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
  url = `http://127.0.0.1:${server.httpServer.address().port}/`;
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  if (shots) await mkdir(shots, { recursive: true });
});
after(async () => { await browser?.close(); await server?.close(); });

// What Midnight's indexer said about the open vote and its latest block.
const openVote = JSON.parse(await readFile(new URL("../data/standing-vote.json", import.meta.url), "utf8"));
const record = JSON.parse(await readFile(new URL("./standing-state.json", import.meta.url), "utf8"));

// state is the finished count's contract, standing the open vote's. The clock is set while voting is open, or to `now`.
async function open(t, { wallet, midnight, state, standing = record, now = record.read, ...options } = {}) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2, reducedMotion: "reduce", ...options });
  const errors = [], sent = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => { if (!/^(data|blob):/.test(request.url()) && !request.url().startsWith(url)) sent.push(request.url()); });
  t.after(async () => { await page.close(); assert.deepEqual(errors, []); });
  await page.clock.setFixedTime(new Date(now));
  await page.route("https://indexer.preview.midnight.network/**", (route) => {
    const about = route.request().postDataJSON()?.variables.address === openVote.address ? standing : { state };
    return route.fulfill({ json: { data: { block: about?.block, contract: about?.state ? { state: about.state } : null } }, headers: { "access-control-allow-origin": "*" } });
  });
  if (midnight) {
    // A stand-in Midnight wallet. It keeps what it is asked to pay for, and `says` is its answer.
    await page.exposeFunction("payForTest", (tx) => { midnight.asked = tx; return midnight.says ?? { tx }; });
    await page.exposeFunction("sendForTest", (tx) => { midnight.sent = tx; });
    await page.addInitScript((network) => {
      globalThis.midnight = { test: { name: "Night Wallet", connect: async () => ({
        getConfiguration: async () => ({ networkId: network }),
        balanceUnsealedTransaction: async (tx) => { const answer = await globalThis.payForTest(tx); if (answer.error) throw new Error(answer.error); return answer; },
        submitTransaction: (tx) => globalThis.sendForTest(tx),
      }) } };
    }, midnight.network ?? "preview");
  }
  if (wallet) {
    // A stand-in with the standard wallet interface. It signs with Emurgo's library.
    const address = Buffer.from([wallet.tag, ...wallet.hash]);
    await page.exposeFunction("signForTest", (hex) => wallet.refuses ? null : walletSign(wallet.secretKey, address, Buffer.from(hex, "hex").toString()));
    await page.addInitScript((reward) => {
      globalThis.cardano = { test: { name: "Test Wallet", enable: async () => ({
        getRewardAddresses: async () => [reward],
        signData: async (_, payload) => { const answer = await globalThis.signForTest(payload); if (!answer) throw { code: 3, info: "User declined" }; return answer; },
      }) } };
    }, address.toString("hex"));
  }
  await page.goto(url);
  return { page, sent };
}
const press = (page, name) => page.getByRole("button", { name, exact: true }).click();
const shoot = (page, name) => shots && page.screenshot({ path: join(shots, `${name}.png`), fullPage: true });

test("a practice wallet signs in, votes once and sees only totals", async (t) => {
  const { page, sent } = await open(t);
  await press(page, "Use a practice wallet");
  await press(page, "Seal my vote");
  await page.getByText("Mark one box first.").waitFor();
  await page.locator("#try").getByText("Yes", { exact: true }).click();
  await press(page, "Seal my vote");
  await page.getByText("one of those seven ballots is yours").waitFor();
  assert.equal(await page.locator("#try .redacted").count(), 7);
  await shoot(page, "sealed");
  await press(page, "Try to vote twice");
  await page.getByText("This ticket has already voted").waitFor();
  await press(page, "Close voting and count");
  await page.locator("#bars").getByText("94,960 ADA, 42.2%").waitFor();
  await shoot(page, "counted");
  await press(page, "Start over");
  await page.getByText("Nothing yet.").waitFor();
  assert.ok(sent.every((address) => address.startsWith("https://indexer.preview.midnight.network/")), sent.join());
});

for (const tag of [TESTNET, MAINNET]) {
  test(`a Cardano wallet signs in (${tag === MAINNET ? "mainnet" : "testnet"})`, async (t) => {
    const { page } = await open(t, { wallet: practiceWallet(1000n, tag) });
    await press(page, "Use Test Wallet");
    await page.getByText("Your signature is real. The ADA is pretend: 1,000 for practice.").waitFor();
    await page.locator("#try").getByText("No", { exact: true }).click();
    await press(page, "Seal my vote");
    await press(page, "Close voting and count");
    await page.locator("#bars").getByText("55,800 ADA").waitFor();
  });
}

test("saying no in the wallet changes nothing", async (t) => {
  const { page } = await open(t, { wallet: { ...practiceWallet(1000n), refuses: true } });
  await press(page, "Use Test Wallet");
  await page.getByText("You said no in the wallet, so nothing happened.").waitFor();
  assert.ok(await page.getByRole("button", { name: "Use a practice wallet" }).isEnabled());
});

for (const [name, size] of Object.entries({ desktop: {}, phone: { viewport: { width: 360, height: 780 } } })) {
  test(`anyone can check the test network count (${name})`, { timeout: 240_000 }, async (t) => {
    const { state } = JSON.parse(await readFile(new URL("./preview-state.json", import.meta.url), "utf8"));
    const { page } = await open(t, { state, ...size });
    await press(page, "Check this count yourself");
    await page.getByText("and none was opened").waitFor();
    await page.getByText("gives exactly that sum").waitFor();
    await page.getByText("All three checks passed.").waitFor({ timeout: 200_000 });
    assert.equal(await page.locator("#check-steps .good").count(), 3);
    await press(page, "Add 1 ADA to No and check again");
    await page.getByText("Refused. 48,001 ADA for No").waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), size.viewport?.width ?? 1280);
    await shoot(page, `checked-${name}`);
  });
}

test("a real ballot is proved here, and the wallet gets it without the choice", { timeout: 300_000 }, async (t) => {
  const midnight = {};
  const { page, sent } = await open(t, { midnight });
  page.setDefaultTimeout(200_000);
  await page.getByText(`from ${record.signedIn} tickets`).waitFor();
  await press(page, "Connect Night Wallet");
  await press(page, "Seal it and send it");
  await page.getByText("Mark one box first.").waitFor();
  await page.locator("#real-booth").getByText("No", { exact: true }).click();
  await press(page, "Seal it and send it");
  await page.getByText("Making the proof in your browser.").waitFor();
  await page.getByText("Sent. Waiting for the network to confirm it.").waitFor();
  assert.equal(midnight.sent, midnight.asked);
  // A finished transaction, not one that still needs a proof from the wallet.
  assert.match(Buffer.from(midnight.asked.slice(0, 160), "hex").toString("latin1"), /^midnight:transaction/);
  assert.doesNotMatch(Buffer.from(midnight.asked.slice(0, 160), "hex").toString("latin1"), /proof-preimage/);
  const kept = await page.evaluate(() => JSON.stringify(localStorage));
  assert.match(kept, /veilvote:/);
  assert.doesNotMatch(kept, /"no"|choice/i);
  assert.ok(sent.every((address) => address.startsWith("https://indexer.preview.midnight.network/")), sent.join());
  await shoot(page, "real-sent");
});

test("a wallet on another network is turned away", async (t) => {
  const { page } = await open(t, { midnight: { network: "mainnet" } });
  await press(page, "Connect Night Wallet");
  await page.locator("#real-status.bad").getByText("Preview").waitFor();
  assert.ok(await page.locator("#real-booth").isHidden());
});

test("the open vote explains itself without a wallet, when it has closed and when the network is down", async (t) => {
  const { page } = await open(t, { viewport: { width: 360, height: 780 } });
  await page.getByText("You need a Midnight wallet in this browser.").waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 360);
  const { page: late } = await open(t, { now: new Date(Date.parse(openVote.ends) + 60_000).toISOString() });
  await late.getByText("Voting has closed. The count is next").waitFor();
  await late.getByText("This ballot was open on Midnight’s Preview test network").waitFor();
  const { page: down } = await open(t, { standing: null });
  await down.locator("#real-status.bad").getByText("The test network can’t be reached right now. Try again later.").waitFor();
});

test("there is nothing to check while the test network can't be reached", async (t) => {
  const { page } = await open(t);
  await page.getByText("can’t be reached right now").waitFor();
  assert.ok(await page.locator("#check").isHidden());
});

test("fits a phone", async (t) => {
  const { page } = await open(t, { viewport: { width: 360, height: 780 } });
  await press(page, "Use a practice wallet");
  await page.locator("#try").getByText("Abstain", { exact: true }).click();
  await press(page, "Seal my vote");
  await page.getByText("one of those seven ballots is yours").waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 360);
  await shoot(page, "phone");
});

test("the 3D opening draws, and the words stay reachable", async (t) => {
  // Drawn in software here. Visitors without a graphics chip get the plain opening instead.
  const drawn = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  t.after(() => drawn.close());
  const page = await drawn.newPage({ viewport: { width: 900, height: 600 }, reducedMotion: "reduce" });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => { if (/THREE|not valid/.test(message.text())) errors.push(message.text()); });
  await page.goto(`${url}?world=on`);
  await page.locator("#hero.ready").waitFor();
  assert.equal(await page.getByRole("button", { name: "Play motion" }).isVisible(), true);
  await page.evaluate(() => { const hero = document.getElementById("hero"); scrollTo(0, hero.offsetHeight - innerHeight); });
  await page.locator('#hero[data-part="totals"]').waitFor();
  await page.evaluate(() => scrollTo(0, 0));
  await page.getByRole("link", { name: "Cast a practice vote" }).click();
  await page.waitForFunction(() => Math.abs(document.getElementById("try").getBoundingClientRect().top) < 60);
  assert.deepEqual(errors, []);
});
