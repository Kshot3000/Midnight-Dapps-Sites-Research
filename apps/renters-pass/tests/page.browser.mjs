// Drives the built page in a real browser. Run `npm run build` first. The proof
// test also needs a full compile and `npm run keys` before that build.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { after, before, test } from "node:test";
import { chromium } from "playwright";
import { preview } from "vite";
import { readFile } from "node:fs/promises";
import { householdId } from "../src/contract.mjs";
import { onChain, renter, start } from "./helpers.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const shots = process.env.RENTERSPASS_SCREENSHOTS;
let server, browser, url;

before(async () => {
  if (shots) await mkdir(shots, { recursive: true });
  server = await preview({ root, preview: { host: "127.0.0.1", port: 0 } });
  url = `http://127.0.0.1:${server.httpServer.address().port}/`;
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
});
after(async () => { await browser?.close(); await server?.close(); });

/** chain: what the test network's indexer should answer, or nothing for "offline". */
async function open(t, { chain, hash = "", viewport = { width: 1280, height: 900 }, init } = {}) {
  const context = await browser.newContext({ viewport, reducedMotion: "reduce", deviceScaleFactor: 2 });
  t.after(() => context.close());
  const page = await context.newPage();
  const problems = [];
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("console", (message) => { if (message.type() === "error" && !/ERR_FAILED/.test(message.text())) problems.push(message.text()); });
  await page.route("https://indexer.preview.midnight.network/**", (route) => (chain ? route.fulfill({ json: chain(), headers: { "access-control-allow-origin": "*" } }) : route.abort()));
  if (init) await page.addInitScript(init);
  await page.goto(`${url}${hash}`);
  return { page, problems };
}
const shoot = (page, name) => shots && page.screenshot({ path: `${shots}/${name}.png`, fullPage: true });

test("somebody applies, is invited and introduces themselves", async (t) => {
  const { page, problems } = await open(t);
  await page.waitForSelector("#apply:enabled");
  assert.match(await page.textContent("#rules"), /\$5,550 a month/);
  await page.selectOption("#eviction", "7");
  await page.click("#apply");
  await page.waitForSelector("#step-wait:visible");
  // The landlord's side shows a household and nothing about the person in it.
  const seen = await page.textContent("#building");
  for (const secret of ["Jordan", "5,900", "Harbor", "1991"]) assert.ok(!seen.includes(secret), secret);
  assert.equal(await page.textContent("#my-plate"), await page.textContent(".own .plate"));
  await page.click(".own button");
  await page.waitForSelector("#step-introduce:visible");
  await page.click("#introduce");
  await page.waitForSelector("#step-done:visible");
  assert.match(await page.textContent(".own .met"), /Jordan Ellis 555-0142/);
  assert.match(await page.textContent("#never"), /\$5,900 a month from Harbor Clinic.*eviction filed in \d{4}/s);
  await shoot(page, "desktop");
  await page.click("#restart");
  await page.waitForSelector("#step-apply:visible");
  assert.deepEqual(problems, []);
});

test("the contract refuses low pay and a recent eviction, and nothing is recorded", async (t) => {
  const { page, problems } = await open(t);
  await page.waitForSelector("#apply:enabled");
  const households = await page.locator(".flat:not(.empty)").count();
  await page.fill("#pay", "5549");
  await page.click("#apply");
  await page.waitForSelector("#status.bad:visible");
  assert.match(await page.textContent("#status"), /Your income is below what this home asks for\. Nothing was sent/);
  await page.fill("#pay-two", "1");
  await page.selectOption("#eviction", "1");
  await page.click("#apply");
  await page.waitForFunction(() => /shows an eviction/.test(document.querySelector("#status").textContent));
  assert.equal(await page.locator(".flat:not(.empty)").count(), households);
  await page.selectOption("#eviction", "");
  await page.click("#apply");
  await page.waitForSelector("#step-wait:visible");
  await page.click("#withdraw");
  await page.waitForSelector("#step-apply:visible");
  assert.equal(await page.locator(".flat:not(.empty)").count(), households);
  assert.deepEqual(problems, []);
});

test("three roommates cover the rent together, on a phone", async (t) => {
  const { page, problems } = await open(t, { viewport: { width: 390, height: 844 } });
  await page.waitForSelector("#apply:enabled");
  await page.click("text=Three-bedroom on Mill Lane");
  await page.waitForFunction(() => /\$9,900/.test(document.querySelector("#rules").textContent));
  await page.selectOption("#people", "3");
  await page.fill("#pay", "3300");
  await page.click("#apply");
  await page.waitForSelector("#step-wait:visible");
  assert.match(await page.textContent(".own"), /3 people, covers the rent/);
  await page.click(".own button");
  await page.click("#introduce");
  await page.waitForSelector("#step-done:visible");
  assert.equal(await page.locator(".own .met li").count(), 3);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  await shoot(page, "phone");
  assert.deepEqual(problems, []);
});

test("a link opens its home, and a changed advert is refused", async (t) => {
  const home = await start({ now: Math.floor(Date.now() / 1000) });
  const chain = () => onChain(home.chain);
  const hash = (advert) => `#${new URLSearchParams({ home: home.id.toString(16), advert })}`;
  const { page, problems } = await open(t, { chain, hash: hash("2B Alder Street") });
  await page.waitForSelector("#picked:visible");
  await page.waitForFunction(() => /2B Alder Street, \$1,850/.test(document.querySelector("#picked").textContent));
  assert.match(await page.textContent("#net-status"), /1 practice homes? posted|Reading/);
  await page.click("#apply");
  await page.waitForSelector("#status.bad:visible");
  assert.match(await page.textContent("#status"), /Connect your wallet first/);
  assert.deepEqual(problems, []);
  const changed = await open(t, { chain, hash: hash("A palace") });
  await changed.page.waitForSelector("#status.bad:visible");
  assert.match(await changed.page.textContent("#status"), /doesn’t match the home/);
  assert.ok(await changed.page.isDisabled("#apply"));
});

const hex = (bytes) => Buffer.from(bytes).toString("hex");

test("your homes are listed, and a locked copy opens on another device", async (t) => {
  const home = await start({ now: Math.floor(Date.now() / 1000) });
  const soon = new Date().toISOString().slice(0, 10), chain = () => onChain(home.chain), key = home.id.toString(16);
  const jordan = renter("Jordan Ellis", { signedOn: soon }), stranger = renter("Ana Ruiz", { signedOn: soon });
  await home.apply(jordan);
  await home.apply(stranger);
  const entry = (who) => ({ name: who.person.name, share: 1850, pass: hex(who.pass), household: hex(who.household), jobs: [{ employer: "Harbor Clinic", monthly: 5700 }] });
  const store = { [key]: { advert: "2B Alder Street", at: Date.now(), landlord: String(home.landlord), renter: entry(jordan) },
    abc: { advert: "Never sent", at: 1, landlord: "5" }, abd: { advert: "Just sent", at: Date.now(), landlord: "6" } };
  const first = await open(t, { chain, init: `localStorage.getItem("renters-pass:v1") ?? localStorage.setItem("renters-pass:v1", ${JSON.stringify(JSON.stringify(store))})` });
  await first.page.waitForSelector("#apply:enabled");
  assert.ok(await first.page.isHidden("#mine"));
  await first.page.click("text=Midnight test network");
  await first.page.waitForFunction(() => /2 households cover the rent/.test(document.querySelector("#mine-list").textContent));
  const list = await first.page.textContent("#mine-list");
  assert.match(list, /You applied\. No invitation yet/);
  assert.match(list, /Just sent.*Not on the network yet/s);
  assert.doesNotMatch(list, /Never sent/);

  // The copy is saved with nothing readable in it.
  await first.page.click("#mine summary");
  await first.page.fill("#save-password", "correct horse battery");
  const [download] = await Promise.all([first.page.waitForEvent("download"), first.page.click("#save-copy button")]);
  const file = await download.path(), raw = await readFile(file, "utf8");
  for (const secret of ["Alder", "Jordan", String(home.landlord), hex(jordan.pass), key]) assert.ok(!raw.includes(secret), secret);

  const other = await open(t, { chain, viewport: { width: 390, height: 844 } });
  await other.page.waitForSelector("#apply:enabled");
  await other.page.click("text=Midnight test network");
  await other.page.waitForSelector("#mine-none:visible");
  await other.page.click("#mine summary");
  await other.page.setInputFiles("#copy-file", file);
  await other.page.fill("#open-password", "wrong horse battery");
  await other.page.click("#open-copy button");
  await other.page.waitForSelector("#copy-status.bad");
  assert.match(await other.page.textContent("#copy-status"), /doesn’t open this copy/);
  await other.page.fill("#open-password", "correct horse battery");
  await other.page.click("#open-copy button");
  await other.page.waitForSelector("#mine-list a");
  // Opening it gives back both sides: the landlord's Invite button and the renter's own application.
  await other.page.click("#mine-list a");
  await other.page.waitForSelector("#step-wait:visible");
  assert.equal(await other.page.locator("#windows button").count(), 2);
  assert.equal(await other.page.evaluate(() => document.documentElement.scrollWidth), 390);
  await shoot(other.page, "homes-phone");

  // The landlord hears about an introduction from the list.
  await home.invite(householdId(stranger.household, home.id));
  await home.introduce(stranger);
  await other.page.reload();
  await other.page.waitForFunction(() => /1 person has introduced themselves/.test(document.querySelector("#mine-list").textContent));
  assert.match(await other.page.textContent(".met"), /Ana Ruiz 555-0142/);
  await first.page.click("#mine-list a");
  await first.page.waitForSelector(".met");
  await shoot(first.page, "homes-desktop");
  assert.deepEqual([...first.problems, ...other.problems], []);
});

test("an application that never reached the wallet leaves nothing behind", async (t) => {
  const home = await start({ now: Math.floor(Date.now() / 1000) });
  const { page } = await open(t, { chain: () => onChain(home.chain), hash: `#${new URLSearchParams({ home: home.id.toString(16), advert: "2B Alder Street" })}` });
  await page.waitForSelector("#picked:visible");
  await page.waitForSelector("#apply:enabled");
  await page.click("#apply");
  await page.waitForSelector("#status.bad:visible");
  assert.match(await page.textContent("#status"), /Connect your wallet first/);
  assert.equal(await page.evaluate(() => localStorage.getItem("renters-pass:v1") ?? "{}"), "{}");
  assert.ok(await page.isVisible("#mine-none"));
});

test("a wallet gets a finished transaction, proved in the page", { skip: !existsSync(`${root}dist/keys/list.prover`) && "needs the proving keys" }, async (t) => {
  const home = await start({ now: Math.floor(Date.now() / 1000) });
  const { page, problems } = await open(t, {
    chain: () => onChain(home.chain),
    init: () => {
      const later = window.setTimeout.bind(window);
      window.setTimeout = (work, time, ...rest) => later(work, time === 60_000 ? 1000 : time, ...rest); // Don't sit out the page's wait for a busy wallet.
      window.sent = [];
      window.midnight = { test: { name: "test wallet", connect: async () => ({
        getConfiguration: async () => ({ networkId: "preview" }),
        balanceUnsealedTransaction: async (tx) => {
          // 1AM does this while its last transaction is still settling. The page has to ask again.
          if (!window.refused) { window.refused = true; throw new Error("A transaction is already pending. Wait for it to confirm or expire before requesting another."); }
          window.sent.push(tx);
          return { tx };
        },
        submitTransaction: async () => { throw Object.assign(new Error("Port closed"), { code: "Disconnected" }); },
      }) } };
    },
  });
  await page.waitForSelector("#apply:enabled");
  await page.click("text=Midnight test network");
  await page.click("text=Connect Test wallet");
  await page.waitForSelector("#post:enabled");
  // The proving files don't arrive at first. The next try has to work without a reload.
  await page.route("**/keys/list.prover", (route) => route.abort());
  await page.click("#post");
  await page.waitForFunction(() => /could not be loaded, so nothing was sent/.test(document.querySelector("#post-status").textContent));
  await page.unroute("**/keys/list.prover");
  await page.click("#post");
  await page.waitForFunction(() => /still finishing your last transaction/.test(document.querySelector("#post-status").textContent), undefined, { timeout: 120_000 });
  await page.waitForSelector("#post-status.bad:visible", { timeout: 120_000 });
  assert.match(await page.textContent("#post-status"), /disconnected while it was sending this\. If it went through, it shows here/);
  await shoot(page, "wallet-gone");
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  await shoot(page, "wallet-gone-phone");
  // The page lets go of the dead wallet and offers to connect again.
  await page.waitForSelector("text=Connect Test wallet");
  assert.ok(await page.isDisabled("#post"));
  await page.click("text=Connect Test wallet");
  await page.waitForSelector("#post:enabled");
  // It was handed to the network, so the landlord's key must survive a reload.
  await page.waitForFunction(() => /One-bedroom on Quay Road.*Not on the network yet/s.test(document.querySelector("#mine-list").textContent));
  assert.ok(Object.values(await page.evaluate(() => JSON.parse(localStorage.getItem("renters-pass:v1"))))[0].landlord);
  const [tx] = await page.evaluate(() => window.sent);
  assert.ok(tx.length > 5000 && Buffer.from(tx, "hex").includes("midnight:transaction"));
  assert.deepEqual(problems, []);
});

test("the 3D opening draws, and a link to a home skips it", async (t) => {
  // Drawn in software here. Visitors without a graphics chip get the plain opening instead.
  const drawn = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  t.after(() => drawn.close());
  const page = await drawn.newPage({ viewport: { width: 900, height: 600 }, reducedMotion: "reduce" });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${url}?world=on`);
  await page.waitForSelector("#hero.ready");
  assert.ok(await page.getByRole("button", { name: "Play motion" }).isVisible());
  await page.evaluate(() => { const hero = document.getElementById("hero"); scrollTo({ top: hero.offsetHeight - innerHeight, behavior: "instant" }); });
  await page.waitForSelector('#hero[data-part="open"]');
  await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  await page.click("text=Try it with a made-up renter");
  await page.waitForFunction(() => Math.abs(document.getElementById("try").getBoundingClientRect().top) < 60);
  await page.goto("about:blank");
  await page.goto(`${url}?world=on#home=nothing`);
  await page.waitForFunction(() => !document.documentElement.classList.contains("has-3d"));
  assert.deepEqual(errors, []);
});
