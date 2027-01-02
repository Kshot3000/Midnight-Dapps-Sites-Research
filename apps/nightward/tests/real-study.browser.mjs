// Real studies on the page, against a small network in this process that checks every
// proof. Needs `npm run keys && npm run build`. Set NIGHTWARD_SCREENSHOTS to keep pictures.
import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { chromium } from "playwright";
import { preview } from "vite";
import { invitationLink, teamLink } from "../src/links.mjs";
import { rigged, smallNetwork } from "./small-network.mjs";
import { studyOn } from "./study-on.mjs";

const shots = process.env.NIGHTWARD_SCREENSHOTS, INDEXER = "https://indexer.preview.midnight.network/";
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
    ticks: (use, on = true) => real.getByLabel(use, { exact: true }).setChecked(on),
    code: async () => { await page.locator("#seat-code", { hasText: /\S{3} \S{3}/ }).waitFor(); return page.locator("#seat-code").textContent(); },
    looksUp: async (code, says) => { await page.getByLabel("look up its code").fill(code); await real.getByRole("button", { name: "Look it up" }).click(); await page.locator("#desk-said", { hasText: says }).waitFor(); return page.locator("#desk-said li").allTextContents(); },
    shoot: async (name) => { if (shots) { await page.waitForTimeout(50); await real.screenshot({ path: join(shots, `${name}.png`) }); } },
    fits: async () => assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0),
  };
}

test("two people answer by code, and one takes it back", { timeout: 300_000 }, async (t) => {
  const AI = "Train an <b>AI</b> on the scans", SHARE = "Share them with other hospitals";
  const network = smallNetwork(), ada = await open(t, network);
  await ada.press("Connect Night Wallet");
  await ada.page.getByLabel("What’s the study called?").fill("Sleep & heart scans");
  await ada.page.getByLabel("What do you want to do with the data?").fill(`${AI}\n\n  ${SHARE} `);
  await ada.page.getByLabel("Who are you asking?").fill("Ben\nCleo\n\n  Dev  ");
  await ada.shoot("20-study-new");
  await ada.press("Ask them");
  await ada.sees("0 of 3 have answered.");
  const invitations = {};
  for (const name of ["Ben", "Cleo", "Dev"]) { await ada.press(`Copy ${name}’s invitation`); invitations[name] = await ada.copied(); }
  await ada.press("Copy the link for your team");
  const lab = await open(t, network, { link: await ada.copied(), wallet: false });
  await lab.sees("0 of 3 have answered.");
  await lab.looksUp("K7F 2QX", "Nobody answered under this code.");

  const ben = await open(t, network, { link: invitations.Ben, ...phone }), cleo = await open(t, network, { link: invitations.Cleo });
  await ben.sees("They want to know");
  await ben.shoot("21-study-invited-phone");
  await ben.press("Connect Night Wallet");
  await ben.press("Get my code");
  await ben.sees("Nobody else has a code yet.");
  await cleo.press("Connect Night Wallet");
  await cleo.press("Get my code");
  await cleo.sees("Your code is ready.");
  const codes = { ben: await ben.code(), cleo: await cleo.code() };
  await ben.sees("Your code is ready.");
  await cleo.shoot("22-study-code");

  // Both answer at the same moment.
  await Promise.all([[ben, [AI, SHARE]], [cleo, [AI]]].map(async ([who, uses]) => { for (const use of uses) await who.ticks(use); await who.press("Save my answer"); await who.sees("Your answer is on the network."); }));
  await ben.shoot("23-study-answered-phone");
  await ben.fits();
  await lab.sees("2 of 3 have answered.");
  assert.deepEqual(await lab.looksUp(codes.ben.toLowerCase(), "You may use it for:"), [AI, SHARE]);
  assert.deepEqual(await lab.looksUp(codes.cleo, "You may use it for:"), [AI]);
  await lab.shoot("24-study-lab");
  await lab.press("Copy the 2 codes that said yes");
  assert.deepEqual((await lab.copied()).split("\n").sort(), [codes.ben, codes.cleo].map((code) => code.replace(" ", "")).sort());
  await ada.sees("2 of 3 have answered.");
  await ada.shoot("25-study-asker");

  // A tick nobody saved stays a tick while the page looks at the network, and changes nothing.
  await cleo.ticks(SHARE);
  await ben.press("Take it all back");
  await ben.sees("Your code says no to everything.");
  await lab.sees("Copy the code that said yes");
  await lab.looksUp(codes.ben, "They said no.");
  await lab.shoot("26-study-taken-back");
  assert.deepEqual(await lab.looksUp(codes.cleo, "You may use it for:"), [AI]);
  await cleo.page.clock.runFor(10_000);
  assert.equal(await cleo.real.getByLabel(SHARE, { exact: true }).isChecked(), true);
  assert.deepEqual(network.refused, []);

  // A used invitation is no good to somebody else.
  const eve = await open(t, network, { link: invitations.Ben });
  await eve.sees("This invitation was used already.");

  // The outside world only hears which study they look at, and the names stay with the asker.
  for (const { page, asked } of [ada, lab, ben, cleo, eve]) for (const request of asked) {
    assert.ok(request.url().startsWith(INDEXER), request.url());
    assert.deepEqual(Object.keys(request.postDataJSON().variables), ["address"]);
  }
  for (const { page } of [lab, ben, cleo, eve]) assert.doesNotMatch(await page.evaluate(() => JSON.stringify(Object.values(localStorage))), /Ben|Cleo|Dev/);

  // Ben comes back later and sees the same code. Ada needs no wallet to look.
  await ben.page.reload();
  await ben.sees("Your code says no to everything.");
  assert.equal(await ben.code(), codes.ben);
  await ada.page.reload();
  await ada.sees("2 of 3 have answered.");
  const small = await open(t, network, { link: lab.page.url(), wallet: false, ...phone });
  await small.sees("2 of 3 have answered.");
  await small.shoot("27-study-lab-phone");
  await small.fits();
});

test("the page says what's wrong with a link, and when a study is over", async (t) => {
  const network = smallNetwork(), study = await studyOn(t, network, prover), [ben, cleo] = study.people, good = invitationLink("http://x/", study.address, study.link, ben.invitation), page = await open(t, network, { link: good.slice(0, -4) });
  await page.sees("This link is damaged.");
  const go = (link) => page.page.evaluate((hash) => { location.hash = hash; }, new URL(link).hash);
  await go(invitationLink("http://x/", "ab".repeat(32), study.link, ben.invitation));
  await page.sees("There is no study at this link");
  await go(teamLink("http://x/", study.address, new Uint8Array(32)));
  await page.sees("This link doesn’t belong to this study.");
  await go(good);
  await page.sees("They want to know");
  await study.join(cleo);
  await study.answer(cleo, [true]);
  network.advance(3_601_000);
  const wary = await open(t, rigged(network), { link: teamLink("http://x/", study.address, study.link) });
  await wary.sees("This isn’t a study from this page");
  const late = await open(t, network, { link: teamLink("http://x/", study.address, study.link), ...phone });
  await late.sees("The study ended on");
  await late.looksUp(await late.page.locator("#desk-board tr + tr th").textContent(), "The study is over.");
  assert.deepEqual(await late.page.locator("#desk-board td").allTextContents(), ["No", "No"]);
  await late.fits();
});
