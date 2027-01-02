// The part of the page that moves test money, against a small network in this
// process. Needs `npm run keys && npm run build`. Set ESCROW_SCREENSHOTS to keep pictures.
import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { chromium } from "playwright";
import { preview } from "vite";
import { readContract } from "../src/chain.mjs";
import { PHASE, TEST_DOLLARS, amountCommitment, arbiterKey, clientKey, escrow, freelancerKey, inviteKey } from "../src/contracts.mjs";
import { lockedCoin, sealNote } from "../src/job.mjs";
import { arbiterCode, invitation } from "../src/links.mjs";
import { openProver } from "../src/prover.mjs";
import { timetable } from "../src/rules.mjs";
import { deploy, prepare } from "../src/send.mjs";
import { nodeWorker } from "./node-worker.mjs";
import { rigged, smallNetwork } from "./small-network.mjs";

const shots = process.env.ESCROW_SCREENSHOTS, INDEXER = "https://indexer.preview.midnight.network/";
const keys = new URL("../public/keys/", import.meta.url).href;
const opened = await readFile(new URL("test-dollars-on-preview.hex", import.meta.url), "utf8");
const random = () => crypto.getRandomValues(new Uint8Array(32)), realNow = Date.now.bind(Date);
const pack = (_, value) => typeof value === "bigint" ? { int: String(value) } : value instanceof Uint8Array ? { hex: Buffer.from(value).toString("hex") } : value;
let server, browser, url, prover;

before(async () => {
  prover = openProver({ start: nodeWorker, from: keys, most: 2 });
  server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
  url = `http://127.0.0.1:${server.httpServer.address().port}/`;
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  if (shots) await mkdir(shots, { recursive: true });
});
after(async () => { prover.close(); await browser?.close(); await server?.close(); });

/** One person: a browser with a wallet. knows: what their browser kept from before. */
async function open(t, network, { hash = "", knows, ...options } = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce", ...options });
  const page = await context.newPage(), errors = [], asked = [], wallet = network.wallet(prover);
  page.setDefaultTimeout(Number(process.env.WAIT ?? 200_000));
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => { if (!/^(data|blob):/.test(request.url()) && !request.url().startsWith(url)) asked.push(request); });
  t.after(async () => { await context.close(); assert.deepEqual(errors, []); });
  await page.clock.install({ time: network.time() });
  await page.route(`${INDEXER}**`, (route) => route.fulfill({ json: network.answer(route.request().postDataJSON().variables.address), headers: { "access-control-allow-origin": "*" } }));
  await page.exposeFunction("balanceForTest", (tx) => wallet.api.balanceUnsealedTransaction(tx));
  await page.exposeFunction("submitForTest", (tx) => wallet.api.submitTransaction(tx));
  await page.exposeFunction("holdsForTest", () => String(wallet.holds(TEST_DOLLARS.color)));
  await page.addInitScript(({ keys: { coinPublicKey, encryptionPublicKey }, color, book }) => {
    if (book && !localStorage.length) localStorage.setItem("escrow:book:v1", book);
    navigator.clipboard.writeText = async (text) => { globalThis.copied = text; };
    globalThis.midnight = { test: { name: "Night Wallet", connect: async () => ({
      getConfiguration: async () => ({ networkId: "preview" }), balanceUnsealedTransaction: globalThis.balanceForTest, submitTransaction: globalThis.submitForTest,
      getShieldedAddresses: async () => ({ shieldedCoinPublicKey: coinPublicKey, shieldedEncryptionPublicKey: encryptionPublicKey }),
      getShieldedBalances: async () => ({ [color]: BigInt(await globalThis.holdsForTest()) }),
    }) } };
  }, { keys: wallet.keys, color: TEST_DOLLARS.color, book: knows && JSON.stringify(knows, pack) });
  await page.goto(`${url}${hash}`);
  const real = page.locator("#real");
  return {
    page, asked, wallet, real, sees: (text) => real.getByText(text).first().waitFor(), press: (name) => real.getByRole("button", { name, exact: true }).click(),
    shoot: async (name) => { if (shots) { await page.waitForTimeout(50); await real.screenshot({ path: join(shots, `${name}.png`) }); } }, copied: () => page.evaluate(() => globalThis.copied),
  };
}

/** A job on the network, moved along without proofs, which other tests check. */
async function jobOn(t, network, { arbiter, seconds = 86_400, times = (usual) => usual } = {}) {
  t.mock.method(globalThis, "fetch", async (_, { body }) => Response.json(network.answer(JSON.parse(body).variables.address)));
  const id = random(), color = Buffer.from(TEST_DOLLARS.color, "hex"), job = { title: "A logo for my bakery", amount: 750n, nonce: random(), invite: random() };
  const [client, freelancer, judge] = [random(), random(), random()];
  let address;
  await deploy({
    api: { balanceUnsealedTransaction: async (tx) => ({ tx }), submitTransaction: async (tx) => network.submit(tx) }, network: "preview", contract: escrow, prover, onAddress: (made) => { address = made; },
    args: [id, color, clientKey(client), inviteKey(job.invite), arbiter ? arbiterKey(judge) : 0n, amountCommitment(id, job.amount, job.nonce), ...times(timetable(seconds, Math.floor(network.time() / 1000)))],
  });
  const verifier = { lookupKey: async (circuit) => ({ verifierKey: await prover.verifierKey(circuit) }) };
  return {
    address, job, hash: `#job=${address}`, link: new URL(invitation("http://x/", address, job)).hash,
    async step(circuit, args = [], more = {}, coins = {}) {
      const time = network.time() - realNow();
      t.mock.method(Date, "now", () => realNow() + time);
      const privateState = { clientSecret: client, freelancerSecret: freelancer, arbiterSecret: judge, inviteSecret: job.invite, amountOpening: job, ...more };
      network.submitUnproven((await prepare(await readContract("preview", address), { network: "preview", contract: escrow, address, circuit, privateState, args, prover: verifier, ...coins })).unproven);
      Date.now.mock?.restore();
    },
    knows: { client: { jobs: { [address]: { ...job, client } } }, freelancer: { jobs: { [address]: { ...job, freelancer } } }, arbiter: { jobs: {}, arbiter: judge } },
  };
}

test("each side sees what it can do at every point, and outsiders see no amount", { timeout: 120_000 }, async (t) => {
  const network = smallNetwork(), { address, job, hash, link, step, knows } = await jobOn(t, network, { arbiter: true });
  assert.equal((await readContract("preview", address)).ledger.phase, PHASE.OPEN);
  const client = await open(t, network, { hash, knows: knows.client }), outsider = await open(t, network, { hash });
  const invited = await open(t, network, { hash: link, viewport: { width: 375, height: 800 }, deviceScaleFactor: 2 });
  await invited.sees("Don’t start yet. The client hasn’t locked the money.");
  assert.equal(await invited.page.evaluate(() => location.hash), hash, "the secrets stay out of the address bar");
  await client.press("Connect Night Wallet");
  await client.sees("Lock 750 test dollars");

  await step("fund");
  await invited.press("Connect Night Wallet");
  await client.press("Copy the freelancer’s link");
  assert.equal(new URL(await client.copied()).hash, link);
  await invited.sees("750 test dollars are waiting for you in this contract.");
  await invited.sees("Take the job");
  await invited.sees("the client has 1 day to look at it. If they say nothing, you get paid.");
  // The same job from a contract that said "locked" before anybody locked anything.
  const wary = await open(t, rigged(network), { hash: link });
  await wary.press("Connect Night Wallet");
  await wary.press("Take the job");
  await wary.sees("This isn’t an untouched escrow from this page.");
  await outsider.sees("You’re looking in from outside.");
  assert.doesNotMatch(await outsider.real.innerText(), /750/);
  await Promise.all([client.shoot("20-real-locked"), invited.shoot("21-real-invited-phone"), outsider.shoot("22-real-outsider")]);
  assert.equal(await invited.page.evaluate(() => document.documentElement.scrollWidth), 375);

  await step("join");
  const freelancer = await open(t, network, { hash, knows: knows.freelancer, viewport: { width: 375, height: 800 }, deviceScaleFactor: 2 });
  await freelancer.press("Connect Night Wallet");
  await freelancer.sees("Say it’s done");
  // The invitation is used up, and its holder is now only looking on.
  await invited.sees("The money is locked. Work has started");
  await step("offerSplit", [false], { splitShare: 500n });
  await freelancer.sees("The client offers to split it: 500 to the freelancer, 250 back to the client.");
  await freelancer.shoot("23-real-offer-phone");
  assert.doesNotMatch(await outsider.real.innerText(), /500|250/);
  await step("claimDelivery", [await sealNote(job, "https://example.com/logo.zip")]);
  await client.real.getByRole("link", { name: "https://example.com/logo.zip" }).waitFor();
  // The offer was made before the work was in, so it's gone.
  assert.deepEqual(await client.page.locator("#job-steps button").allTextContents(), ["Pay the freelancer"]);
  await client.shoot("24-real-delivered");
  await step("openDispute", [false]);

  const arbiter = await open(t, network, { hash, knows: knows.arbiter });
  await arbiter.press("Connect Night Wallet");
  await arbiter.sees("You can’t see the amount.");
  await Promise.all(["Pay the freelancer", "Give it back to the client"].map((name) => arbiter.real.getByRole("button", { name }).waitFor()));
  await arbiter.shoot("25-real-arbiter");
  await step("resolveDispute", [true]);
  await freelancer.sees("Collect 750 test dollars");
  await freelancer.shoot("26-real-won-phone");
  await client.sees("What was paid stays between the two sides.");

  const color = Buffer.from(TEST_DOLLARS.color, "hex");
  await step("collect", [true], {}, { coin: lockedCoin(job, color), payee: freelancer.wallet.keys });
  await freelancer.page.locator("#job-phase", { hasText: /^Paid$/ }).waitFor();
  assert.equal(freelancer.wallet.holds(TEST_DOLLARS.color), 750n);
});

test("a job nobody delivers, a broken link and an arbiter’s code", { timeout: 120_000 }, async (t) => {
  const network = smallNetwork(), { link, hash, step, knows } = await jobOn(t, network, { seconds: 1800 });
  await step("fund");
  network.advance(36.5 * 60_000);
  const anyone = await open(t, network, { hash });
  await anyone.press("Connect Night Wallet");
  await anyone.press("Settle it now");
  await anyone.sees("Settled.");
  const client = await open(t, network, { hash, knows: knows.client });
  await client.press("Connect Night Wallet");
  await client.sees("Collect 750 test dollars");

  const broken = await open(t, network, { hash: link.slice(0, -9) });
  await broken.sees("This link is damaged.");
  await broken.page.goto(`${url}#real`);
  await broken.page.getByText("Asked to be an arbiter?").click();
  await broken.press("Copy my arbiter’s code");
  const code = await broken.copied();
  assert.match(code, /^arbiter-[0-9a-f]{64}$/);
  await broken.press("Copy my arbiter’s code");
  assert.equal(await broken.copied(), code);
  assert.notEqual(code, arbiterCode(1n));
  // Somebody changed the amount in the link.
  const later = smallNetwork(), { address, job } = await jobOn(t, later);
  const cheat = await open(t, later, { hash: new URL(invitation("http://x/", address, { ...job, amount: 9_000n })).hash });
  await cheat.sees("The amount in this link isn’t the one in the contract.");
  // A client who never has to answer: silence would pay in a hundred years.
  const slow = smallNetwork(), hopeless = await jobOn(t, slow, { times: ([deliver, review, resolve]) => [deliver, review + 3_153_600_000n, resolve + 3_153_600_000n] });
  await hopeless.step("fund");
  const careful = await open(t, slow, { hash: hopeless.link, viewport: { width: 375, height: 800 }, deviceScaleFactor: 2 });
  await careful.sees("The deadlines or the offer in this job weren’t made by this page");
  assert.equal(await careful.real.getByRole("button", { name: "Take the job" }).count(), 0);
  await careful.shoot("29-real-rigged-phone");
});

test("a client and a freelancer do a whole job, and the test dollars change wallets", { timeout: 600_000 }, async (t) => {
  const network = smallNetwork();
  assert.equal(network.adopt(opened), TEST_DOLLARS.address);
  const client = await open(t, network);
  await client.press("Connect Night Wallet");
  await client.sees("You have 0 test dollars.");
  await client.press("Get 10,000 test dollars");
  await client.sees("You have 10,000 test dollars.");
  await client.page.getByLabel("What’s the work?").fill("A logo <b>for</b> my bakery");
  await client.page.getByLabel("Pay, in test dollars").fill("10000");
  assert.equal(await client.page.locator("#job-amount").textContent(), "10,000", "the coin shows what is typed");
  await client.shoot("27-real-form");
  await client.press("Lock the money");
  await client.sees("The money is locked. Copy the link");
  assert.equal(client.wallet.holds(TEST_DOLLARS.color), 0n);
  await client.press("Copy the freelancer’s link");

  const freelancer = await open(t, network, { hash: new URL(await client.copied()).hash });
  await freelancer.press("Connect Night Wallet");
  await freelancer.press("Take the job");
  await freelancer.sees("The job is yours.");
  await freelancer.page.getByLabel("Where’s the work?").fill("https://example.com/logo.zip");
  await freelancer.press("Say it’s done");
  await client.real.getByRole("link", { name: "https://example.com/logo.zip" }).waitFor();
  await client.press("Pay the freelancer");
  await client.sees("Paid. The freelancer can collect the money now.");
  await freelancer.press("Collect 10,000 test dollars");
  await freelancer.sees("10,000 test dollars are yours.");
  assert.equal(freelancer.wallet.holds(TEST_DOLLARS.color), 10_000n);
  await freelancer.shoot("28-real-collected");

  assert.deepEqual(network.refused, []);
  // Everything the two pages told the outside world: which contracts they look at.
  for (const { asked } of [client, freelancer]) for (const request of asked) {
    assert.ok(request.url().startsWith(INDEXER), request.url());
    assert.deepEqual(Object.keys(request.postDataJSON().variables), ["address"]);
  }
});
