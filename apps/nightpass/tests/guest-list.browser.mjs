// Real guest lists on the page, against a small network in this process that checks every
// proof. Needs `npm run keys && npm run build`. Set NIGHTPASS_SCREENSHOTS to keep pictures.
import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { chromium } from "playwright";
import { preview } from "vite";
import { doorLink, invitationLink } from "../src/links.mjs";
import { listOn } from "./list-on.mjs";
import { rigged, smallNetwork } from "./small-network.mjs";

const shots = process.env.NIGHTPASS_SCREENSHOTS, INDEXER = "https://indexer.preview.midnight.network/";
const prover = { verifierKey: async (circuit) => new Uint8Array(await readFile(new URL(`../public/keys/${circuit}.verifier`, import.meta.url))) };
const phone = { viewport: { width: 375, height: 800 }, deviceScaleFactor: 2 };
let server, browser, url;

before(async () => {
  server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
  url = `http://127.0.0.1:${server.httpServer.address().port}/`;
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  if (shots) await mkdir(shots, { recursive: true });
});
after(async () => { await browser?.close(); await server?.close(); });

/** One person's browser. wallet: false for somebody who has none. */
async function open(t, network, { link, wallet = true, ...options } = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce", ...options });
  const page = await context.newPage(), errors = [], asked = [], real = page.locator("#real");
  page.setDefaultTimeout(60_000);
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => { if (!/^(data|blob):/.test(request.url()) && !request.url().startsWith(url)) asked.push(request); });
  t.after(async () => { await context.close(); assert.deepEqual(errors, []); });
  await page.clock.install({ time: network.time() });
  await page.route(`${INDEXER}**`, (route) => route.fulfill({ json: network.answer(route.request().postDataJSON().variables.address), headers: { "access-control-allow-origin": "*" } }));
  await page.exposeFunction("submitForTest", (tx) => { network.submit(tx); });
  await page.addInitScript((wallet) => {
    navigator.clipboard.writeText = async (text) => { globalThis.copied = text; };
    if (wallet) globalThis.midnight = { test: { name: "Night Wallet", connect: async () => ({
      getConfiguration: async () => ({ networkId: "preview" }), balanceUnsealedTransaction: async (tx) => ({ tx }), submitTransaction: (tx) => globalThis.submitForTest(tx),
    }) } };
  }, wallet);
  await page.goto(`${url}${link ? new URL(link).hash : ""}`);
  return {
    page, asked, real, sees: (text) => real.getByText(text).first().waitFor(), press: (name) => real.getByRole("button", { name, exact: true }).click(), copied: () => page.evaluate(() => globalThis.copied),
    shoot: async (name) => { if (shots) { await page.waitForTimeout(50); await real.screenshot({ path: join(shots, `${name}.png`) }); } },
    fits: async () => assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0),
  };
}

test("a host invites three people, and the door learns no names", { timeout: 300_000 }, async (t) => {
  const network = smallNetwork(), ada = await open(t, network);
  await ada.press("Connect Night Wallet");
  await ada.page.getByLabel("What’s it for?").fill("Ada’s <b>birthday</b>");
  await ada.page.getByLabel("Who’s invited?").fill("Ben\nCleo\n\n  Dev  ");
  await ada.shoot("20-list-new");
  await ada.press("Make the list");
  await ada.sees("0 of 3 have their pass");
  const invitations = {};
  for (const name of ["Ben", "Cleo", "Dev"]) { await ada.press(`Copy ${name}’s invitation`); invitations[name] = await ada.copied(); }
  await ada.press("Copy the door’s link");
  const gate = await open(t, network, { link: await ada.copied(), wallet: false });
  await gate.sees("0 of 3 are in");
  assert.equal(await gate.page.locator(".sign").last().textContent(), "Ada’s <b>birthday</b>");

  const ben = await open(t, network, { link: invitations.Ben, ...phone }), cleo = await open(t, network, { link: invitations.Cleo });
  await ben.sees("You’re invited.");
  await ben.shoot("21-list-invited-phone");
  // Both take their pass at the same moment, so one page has to make its proof again.
  await Promise.all([ben, cleo].map(async (who) => { await who.press("Connect Night Wallet"); await who.press("Take my pass"); await who.sees("Your pass is ready."); }));
  await cleo.sees("2 of 3 guests have theirs");
  await cleo.shoot("22-list-pass");
  await ben.shoot("23-list-pass-phone");
  await ben.fits();
  await ada.sees("2 of 3 have their pass and 0 came in.");
  await ada.shoot("24-list-host");

  const code = async () => (await gate.page.locator("#gate-code").textContent()).trim(), first = await code();
  assert.match(first, /^[A-Z2-9]{3} [A-Z2-9]{3}$/);
  await gate.shoot("25-list-door");
  await cleo.page.getByLabel("What does the door’s screen say?").fill(first.toLowerCase());
  await cleo.press("Get in");
  await Promise.all([cleo.sees("You’re in."), gate.sees("Come in!")]);
  await gate.shoot("26-list-door-open");
  await cleo.shoot("27-list-inside");
  await gate.press("Next guest");
  assert.notEqual(await code(), first);
  await gate.sees("1 of 3 are in");

  // Ben is the only one left with a pass, and the page says what that means.
  await ben.sees("the host can tell it’s you");
  await ben.page.getByLabel("What does the door’s screen say?").fill(first);
  await ben.press("Get in");
  await ben.sees("Somebody came in on this code already.");
  await ben.page.getByLabel("What does the door’s screen say?").fill(await code());
  await ben.press("Get in");
  await ben.sees("You’re in.");
  await ada.sees("2 came in.");
  assert.deepEqual(network.refused, []);

  // A used invitation is no good to somebody else.
  const eve = await open(t, network, { link: invitations.Ben });
  await eve.sees("This invitation was used already.");

  // The outside world only hears which list they look at, and the names stay with the host.
  for (const { page, asked } of [ada, gate, ben, cleo, eve]) for (const request of asked) {
    assert.ok(request.url().startsWith(INDEXER), request.url());
    assert.deepEqual(Object.keys(request.postDataJSON().variables), ["address"]);
  }
  for (const { page } of [gate, ben, cleo, eve]) assert.doesNotMatch(await page.evaluate(() => JSON.stringify(Object.values(localStorage))), /Ben|Cleo|Dev/);

  // The host comes back to the list later, without a wallet.
  await ada.page.reload();
  await ada.sees("2 of 3 have their pass and 2 came in.");
  await ada.press("Open the door");
  await ada.sees("2 of 3 are in");
});

test("the page says what's wrong with a link, and when a list is closed", async (t) => {
  const network = smallNetwork(), list = await listOn(t, network, prover), [ben] = list.guests, good = invitationLink("http://x/", list.address, list.link, ben.invitation), page = await open(t, network, { link: good.slice(0, -4) });
  await page.sees("This link is damaged.");
  const go = (link) => page.page.evaluate((hash) => { location.hash = hash; }, new URL(link).hash);
  await go(invitationLink("http://x/", "ab".repeat(32), list.link, ben.invitation));
  await page.sees("There is no list at this link");
  await go(doorLink("http://x/", list.address, new Uint8Array(32)));
  await page.sees("This link doesn’t belong to this list.");
  await go(good);
  await page.sees("You’re invited.");
  await page.press("Connect Night Wallet");
  await page.press("Take my pass");
  await page.sees("Your pass is ready.");
  await page.page.getByLabel("What does the door’s screen say?").fill("O0O0");
  await page.press("Get in");
  await page.sees("Type the six letters and numbers");
  network.advance(3_601_000);
  const wary = await open(t, rigged(network), { link: doorLink("http://x/", list.address, list.link) });
  await wary.sees("This isn’t a guest list from this page");
  const late = await open(t, network, { link: doorLink("http://x/", list.address, list.link), ...phone });
  await late.sees("The list is closed.");
  await late.shoot("28-list-closed-phone");
  await late.fits();
});
