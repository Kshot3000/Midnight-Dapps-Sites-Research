// Real boxes on the page, against a small network in this process that checks every proof.
// Needs `npm run keys && npm run build`. Set BLACKBOX_SCREENSHOTS to keep pictures.
import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { preview } from "vite";
import { boxLink, invitationLink } from "../real/src/links.mjs";
import { boxOn } from "./box-on.mjs";
import { rigged, smallNetwork } from "./small-network.mjs";

const shots = process.env.BLACKBOX_SCREENSHOTS, INDEXER = "https://indexer.preview.midnight.network/";
const prover = { verifierKey: async (circuit) => new Uint8Array(await readFile(new URL(`../real/public/keys/${circuit}.verifier`, import.meta.url))) };
const phone = { viewport: { width: 375, height: 800 }, deviceScaleFactor: 2 };
let server, browser, url;

before(async () => {
  server = await preview({ root: fileURLToPath(new URL("../real", import.meta.url)), preview: { host: "127.0.0.1", port: 0 } });
  url = `http://127.0.0.1:${server.httpServer.address().port}/`;
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  if (shots) await mkdir(shots, { recursive: true });
});
after(async () => { await browser?.close(); await server?.close(); });

/** One person's browser. */
async function open(t, network, { link, ...options } = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce", ...options });
  const page = await context.newPage(), errors = [], asked = [];
  page.setDefaultTimeout(60_000);
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => { if (!/^(data|blob):/.test(request.url()) && !request.url().startsWith(url)) asked.push(request); });
  t.after(async () => { await context.close(); assert.deepEqual(errors, []); });
  await page.clock.install({ time: network.time() });
  await page.route(`${INDEXER}**`, (route) => route.fulfill({ json: network.answer(route.request().postDataJSON().variables.address), headers: { "access-control-allow-origin": "*" } }));
  await page.exposeFunction("submitForTest", (tx) => { network.submit(tx); });
  await page.addInitScript(() => {
    navigator.clipboard.writeText = async (text) => { globalThis.copied = text; };
    globalThis.midnight = { test: { name: "Night Wallet", connect: async () => ({
      getConfiguration: async () => ({ networkId: "preview" }), balanceUnsealedTransaction: async (tx) => ({ tx }), submitTransaction: (tx) => globalThis.submitForTest(tx),
    }) } };
  });
  await page.goto(`${url}${link ? new URL(link).hash : ""}`);
  return {
    page, asked, sees: (text) => page.locator("main").getByText(text).first().waitFor(), press: (name) => page.getByRole("button", { name, exact: true }).click(), copied: () => page.evaluate(() => globalThis.copied),
    go: (to) => page.evaluate((hash) => { location.hash = hash; }, new URL(to).hash),
    shoot: async (name) => { if (shots) { await page.waitForTimeout(50); await page.screenshot({ path: join(shots, `${name}.png`), fullPage: true }); } },
    fits: async () => assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0),
  };
}

test("four people fill envelopes, and the reader opens the reports of two", { timeout: 300_000 }, async (t) => {
  const network = smallNetwork(), mia = await open(t, network);
  await mia.shoot("10-home");
  await mia.press("Start a box");
  await mia.press("Copy a link to ask somebody");
  await mia.go(await mia.copied());
  await mia.sees("You read the reports");
  await mia.page.getByLabel("Your name, as the group knows you").fill("Mia <i>Stone</i>");
  await mia.press("Make my key");
  await mia.sees("Send your link");
  const code = (await mia.page.locator("#my-code").textContent()).trim();
  assert.match(code, /^[A-Z2-9]{5} [A-Z2-9]{5}$/);
  await mia.press("Copy my reader link");
  await mia.shoot("11-reader-key");

  const ana = await open(t, network, { link: await mia.copied() });
  await ana.sees(`It has to be ${code}.`);
  await ana.press("Connect Night Wallet");
  await ana.page.getByLabel("What’s it about?").fill("The Friday <b>night</b> shift");
  await ana.page.getByRole("radio", { name: "2", exact: true }).check();
  await ana.page.getByLabel("Who’s in the group?").fill("Ana\nBen\n\nCal\n Dia ");
  await ana.shoot("12-start");
  await ana.press("Start the box");
  await ana.sees("Your box is on the network.");
  const links = {};
  for (const name of ["Ana", "Ben", "Cal", "Dia"]) { await ana.press(`Copy ${name}’s invitation`); links[name] = await ana.copied(); }
  await ana.press("Copy the link for Mia <i>Stone</i>");
  const shared = await ana.copied();
  await ana.shoot("13-invite");

  const ben = await open(t, network, { link: links.Ben, ...phone }), cal = await open(t, network, { link: links.Cal }), dia = await open(t, network, { link: links.Dia });
  await ben.sees("You have a place in this group");
  await ben.sees(`It has to be ${code}.`);
  await ben.shoot("14-invited-phone");
  // Three people take their seat at the same moment, so two pages have to make their proof again.
  await Promise.all([ben, cal, dia].map(async (who) => { await who.press("Connect Night Wallet"); await who.press("Take my seat"); await who.sees("Fill your envelope"); }));
  await ana.sees("Has a seat");
  // Ana is in the group too, in the same browser she started the box in.
  await ana.go(links.Ana);
  await ana.press("Take my seat");
  await ana.sees("Fill your envelope");
  // Her browser has nobody's part of the key any more, except her own.
  const kept = await ana.page.evaluate(() => JSON.parse(localStorage.getItem("blackbox:boxes:v1")));
  assert.deepEqual(Object.values(kept)[0].people.map((one) => Object.keys(one).sort().join()), Array(4).fill("code,name"));

  const reads = await open(t, network, { link: shared });
  await reads.sees("This link shows how the box is doing.");
  await mia.go(shared);
  await mia.sees("You hold the reader’s key");

  await ben.page.getByLabel("What happened?").fill("They chain the fire door at night.\nI have photos. – Ben");
  await ben.shoot("15-write-phone");
  await ben.press("Seal my report");
  await ben.sees("Your envelope is in");
  await ben.shoot("16-in-phone");
  await ben.fits();
  await cal.press("Nothing to report, send an empty one");
  await cal.sees("Your envelope is in");
  await mia.sees("2 of 4 envelopes are in.");
  await mia.press("Try to open it");
  await mia.sees("It stays shut");
  await mia.shoot("17-shut");
  await Promise.all([dia.press("Nothing to report, send an empty one"), (async () => { await ana.page.getByLabel("What happened?").fill("The fire exit was chained on the 12th and the 19th. <script>alert(1)</script>"); await ana.press("Seal my report"); })()]);
  await Promise.all([dia.sees("Your envelope is in"), ana.sees("Your envelope is in")]);
  await mia.sees("4 of 4 envelopes are in.");
  await mia.press("Try to open it");
  await mia.page.getByRole("heading", { name: "2 people reported", exact: true }).waitFor();
  assert.deepEqual((await mia.page.locator("#reports li").allTextContents()).sort(), ["The fire exit was chained on the 12th and the 19th. <script>alert(1)</script>", "They chain the fire door at night.\nI have photos. – Ben"]);
  await mia.shoot("18-open");
  assert.deepEqual(network.refused, []);

  // The writers' browsers have forgotten what would show which envelope was theirs.
  for (const { page } of [ana, ben, cal, dia]) {
    const box = Object.values(await page.evaluate(() => JSON.parse(localStorage.getItem("blackbox:boxes:v1"))))[0];
    assert.deepEqual([box.done, box.secret, box.part], [true, undefined, undefined]);
  }
  await ana.press("Everybody’s invitations");
  await ana.sees("Invite the group");
  // The outside world only hears which box they look at.
  for (const { asked } of [ana, ben, cal, dia, mia, reads]) for (const request of asked) {
    assert.ok(request.url().startsWith(INDEXER), request.url());
    assert.deepEqual(Object.keys(request.postDataJSON().variables), ["address"]);
  }
  await ben.page.reload();
  await ben.press("The Friday <b>night</b> shift");
  await ben.sees("Your envelope is in");
});

test("the page says what's wrong with a link, and when a box is closed", async (t) => {
  const network = smallNetwork(), box = await boxOn(t, network, prover), [ana, ben] = box.people, good = invitationLink("http://x/", box.address, box.link, ana.invitation, ana.part), page = await open(t, network, { link: good.slice(0, -4) });
  await page.sees("This link is damaged.");
  await page.go(invitationLink("http://x/", "ab".repeat(32), box.link, ana.invitation, ana.part));
  await page.sees("There is no box at this link");
  await page.go(boxLink("http://x/", box.address, new Uint8Array(32)));
  await page.sees("This link doesn’t belong to this box.");
  await box.join(ben);
  await page.go(invitationLink("http://x/", box.address, box.link, ben.invitation, ben.part));
  await page.sees("This invitation was used already");
  await page.go(good);
  await page.press("Connect Night Wallet");
  await page.press("Take my seat");
  await page.sees("Only 2 of 5 people have a seat.");
  await page.press("Seal my report");
  await page.sees("Write something first");
  await page.page.getByLabel("What happened?").fill("é".repeat(272));
  await page.sees("That’s 2 too many.");
  network.advance(3_601_000);
  const wary = await open(t, rigged(network), { link: boxLink("http://x/", box.address, box.link) });
  await wary.sees("This isn’t a box from this page");
  const late = await open(t, network, { link: boxLink("http://x/", box.address, box.link), ...phone });
  await late.sees("The box is closed");
  await late.fits();
});
