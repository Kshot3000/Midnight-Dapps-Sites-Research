// Run `npm run build` first. Set UNDERPAID_SCREENSHOTS to keep pictures.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { chromium } from "playwright";
import { preview } from "vite";
import { newSeat, randomBytes, readGroup } from "../src/contract.mjs";
import { toHex } from "../src/hex.mjs";
import { pack } from "../src/keep.mjs";
import { seatName } from "../src/names.mjs";
import { inviteHash } from "../src/room.mjs";
import { openSimulator } from "../src/simulator.mjs";
import run from "../live/last-run-preview.json" with { type: "json" };
import { start } from "./helpers.mjs";

const shots = process.env.UNDERPAID_SCREENSHOTS;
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

/** The indexer is played by a contract in memory, or is down when there is none. */
async function open(t, { contract, hash = "", storage = {}, ...options } = {}) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2, reducedMotion: "reduce", ...options });
  const errors = [], sent = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => { if (message.type() === "error" && /Content Security Policy/.test(message.text())) errors.push(message.text()); });
  page.on("request", (request) => { if (!request.url().startsWith(url) && !request.url().startsWith("data:")) sent.push(`${request.url()} ${request.postData() ?? ""}`); });
  t.after(async () => { await page.close(); assert.deepEqual(errors, []); });
  await page.route("https://indexer.preview.midnight.network/**", (route) => route.fulfill({
    json: { data: { contract: contract ? { state: toHex(contract.serialize()) } : null } }, headers: { "access-control-allow-origin": "*" },
  }));
  await page.addInitScript((items) => { for (const [key, value] of Object.entries(items)) localStorage.setItem(key, value); }, storage);
  await page.clock.install();
  await page.goto(url + hash);
  return { page, sent };
}
const shoot = (page, name) => shots && page.screenshot({ path: join(shots, `${name}.png`), fullPage: true });
const press = (page, name) => page.getByRole("button", { name, exact: true }).click();
const seal = async (page, pay) => { await page.getByLabel("Your pay in USD").fill(pay); await press(page, "Seal my pay"); };

test("practice: seal, add, see the average, speak up", async (t) => {
  const { page, sent } = await open(t);
  await seal(page, "58,000");
  await page.getByRole("heading", { name: "Say your envelope’s name" }).waitFor();
  await shoot(page, "sealed");
  await press(page, "Everyone’s here, add my pay");
  await page.getByRole("heading", { name: "You’re paid 13% less than average" }).waitFor();
  assert.equal(await page.locator("#bars").innerText().then((text) => text.replace(/\s+/g, " ")), "You $58,000 Average $66,692");
  assert.equal(await page.locator(".stamp").count(), 6);
  await press(page, "Add mine without my name: at least 10% under the average");
  await page.getByText("Counted. Nobody can tell it was you.").waitFor();
  assert.ok(await page.getByText("You’re one of them").isVisible());
  assert.match(await page.locator("#claims").innerText(), /2\s+of 6 have proven they’re paid at least 10% under/);
  // Nothing the page sends holds the pay.
  assert.ok(sent.every((text) => text.startsWith("https://indexer.preview.midnight.network/") && !/58,?000/.test(text)));
  await shoot(page, "answer");
  await press(page, "Start the practice again");
  await page.getByLabel("Your pay in USD").waitFor();
  assert.ok(await page.locator("#answer").isHidden());
});

test("someone paid above the average is told so and has nothing to claim", async (t) => {
  const { page } = await open(t);
  await page.getByLabel("Your pay in USD").fill("60");
  await page.getByLabel("Paid by").selectOption("hour");
  await press(page, "Seal my pay");
  await press(page, "Everyone’s here, add my pay");
  await page.getByRole("heading", { name: "You’re paid 60% more than average" }).waitFor();
  assert.equal(await page.locator("#claims button").count(), 0);
});

test("pay that makes no sense is caught before anything is sealed", async (t) => {
  const { page } = await open(t);
  for (const [typed, reply] of [["", "Type your pay as a number"], ["lots", "Type your pay as a number"], ["12", "Yearly pay has to be between"]]) {
    await seal(page, typed);
    await page.locator("#outcome", { hasText: reply }).waitFor();
  }
  assert.equal(await page.locator(".envelope.you").count(), 1); // Only the one in the picture at the top.
});

test("a real group needs a wallet, and says so", async (t) => {
  const { page } = await open(t);
  await press(page, "Start the group");
  await page.getByText("No Midnight wallet found in this browser.").waitFor();
  await page.getByLabel("Highest yearly pay to accept").fill("10");
  await press(page, "Start the group");
  await page.getByText("The highest pay has to be above the lowest").waitFor();
});

// Reading a released wallet's address failed without this. The stand-in wallet
// of live/page.mjs doesn't show it, because its addresses come ready to use.
test("the wallet code brings the Buffer that browsers lack", async (t) => {
  const { page } = await open(t);
  assert.equal(await page.evaluate(() => typeof globalThis.Buffer), "undefined");
  await page.evaluate(() => {
    const api = { getConfiguration: async () => ({ networkId: "preview" }), getShieldedAddresses: async () => { throw new Error("stop here"); } };
    globalThis.midnight = { test: { name: "Test wallet", apiVersion: "4.1.0", connect: async () => api } };
  });
  await press(page, "Start the group");
  await page.waitForFunction(() => typeof globalThis.Buffer === "function");
});

test("the page serves everything it needs to make each proof", { skip: !existsSync(new URL("../dist/zk/keys/", import.meta.url)) && "needs the full compile" }, async (t) => {
  const { page } = await open(t);
  const wanted = [...Object.keys(run.circuits).flatMap((circuit) => [`keys/${circuit}.prover`, `keys/${circuit}.verifier`, `zkir/${circuit}.bzkir`]), "params/params-9", "params/params-10", "params/params-11"];
  const sizes = await page.evaluate((names) => Promise.all(names.map(async (name) => { const reply = await fetch(`./zk/${name}`); return /html/.test(reply.headers.get("content-type")) ? 0 : (await reply.arrayBuffer()).byteLength; })), wanted);
  assert.deepEqual(wanted.filter((_, index) => sizes[index] < 500), []);
});

test("an invite link opens the group with the same names everyone else sees", async (t) => {
  const world = await start([58_000, 71_500, 64_000, 90_000], { close: false });
  const mine = { ...world.people[1].seat };
  const kept = JSON.stringify({ invite: toHex(world.invite), currency: "EUR", seat: { secret: toHex(mine.secret), scalar: String(mine.scalar), pay: String(mine.pay) } });
  const options = { contract: world.contract, hash: inviteHash({ ...world, currency: "EUR" }) };

  const guest = await open(t, options);
  await guest.page.getByLabel("Your pay in EUR").waitFor();
  assert.ok(await guest.page.locator("#hero").isHidden());
  assert.ok(await guest.page.getByText("from €20,000 to €500,000").isVisible());
  assert.ok(guest.sent.every((text) => !text.includes(toHex(world.invite))));

  const { page } = await open(t, { ...options, storage: { [`underpaid:${toHex(world.id)}`]: kept } });
  await page.getByRole("heading", { name: "Invite the others" }).waitFor();
  const names = world.group().seats.map(({ sealedPay }) => seatName(sealedPay));
  assert.deepEqual(await page.locator("#envelopes .name").allInnerTexts().then((all) => all.map((text) => text.replace(/\s+/g, " "))), names);
  assert.ok((await page.getByLabel("Invite link").inputValue()).endsWith(options.hash));

  // The others go on, and this page notices by itself.
  const later = (which) => which.clock.fastForward(10_000);
  await world.contract.call("closeSeats", { opener: world.opener }, world.id);
  await later(page);
  await page.getByRole("heading", { name: "Say your envelope’s name" }).waitFor();
  for (const i of [0, 1, 2]) await world.contract.call("addPay", world.people[i], world.id, BigInt(i));
  await later(page);
  await page.getByText(`Still to add their pay: ${names[3]}.`).waitFor();
  await world.contract.call("addPay", world.people[3], world.id, 3n);
  await later(page);
  await page.getByRole("heading", { name: "You’re paid 1% more than average" }).waitFor();
  await page.getByRole("link", { name: "See where you stand" }).click();
  assert.ok(page.url().endsWith(options.hash), "the invite stays in the address");
  await later(guest.page);
  await guest.page.getByRole("heading", { name: "This group is closed" }).waitFor();
});

test("your groups are listed, and a locked copy brings them back on another device", async (t) => {
  const world = await start([58_000, 71_500, 64_000, 90_000]);
  const hash = inviteHash({ ...world, currency: "USD" });
  const kept = pack({ ...world, currency: "USD", seat: world.people[1].seat, at: Date.UTC(2026, 11, 30, 18) });
  const lost = pack({ invite: randomBytes(), opener: randomBytes(), currency: "USD" });
  const first = await open(t, { contract: world.contract, storage: { [`underpaid:${toHex(world.id)}`]: JSON.stringify(kept), [`underpaid:${toHex(randomBytes())}`]: JSON.stringify(lost), "underpaid:broken": "{" } });
  const name = seatName(world.group().seats[1].sealedPay);
  const list = first.page.locator("#mine-list li");
  await list.first().waitFor();
  assert.equal(await list.count(), 1, "a group that never reached the network is not listed");
  assert.match(await list.innerText(), new RegExp(`You’re ${name}[\\s\\S]*Dec 30, 2026, \\$20,000 to \\$500,000[\\s\\S]*Waiting for you to add your pay`));
  await shoot(first.page, "your-groups");
  await first.page.getByLabel("Choose a password").fill("correct horse battery");
  const [download] = await Promise.all([first.page.waitForEvent("download"), press(first.page, "Save a copy")]);
  const copy = await download.path();
  await first.page.getByText("Saved to your downloads.").waitFor();
  assert.ok(!(await readFile(copy, "utf8")).includes(kept.seat.secret));

  // Another device: the link alone is not enough, and the copy is.
  const { page } = await open(t, { contract: world.contract, hash, viewport: { width: 390, height: 844 } });
  await page.getByRole("heading", { name: "This group is closed" }).waitFor();
  assert.ok(await page.getByRole("button", { name: "Save a copy" }).isHidden());
  const bring = async (password) => { await page.getByLabel("The file you saved").setInputFiles(copy); await page.getByLabel("Its password").fill(password); await press(page, "Open the copy"); };
  await bring("correct horse batterx");
  await page.getByText("That password doesn’t open this copy.").waitFor();
  await bring("correct horse battery");
  await page.getByText("Your groups are back.").waitFor();
  await page.getByText(`Yours is ${name}.`).waitFor();
  assert.ok(await page.getByText("Open above").isVisible());
  await shoot(page, "your-groups-phone");

  // And from the front page, the list leads back into the group.
  await first.page.getByRole("link", { name: `Open the group: You’re ${name}` }).click();
  await first.page.getByText(`Yours is ${name}.`).waitFor();
  assert.ok(first.page.url().endsWith(hash));
  assert.ok([...first.sent, ...await open(t).then(({ sent }) => sent)].every((text) => !text.includes(kept.seat.secret) && !text.includes(kept.invite)));
});

test("a link to a group that is not there says so", async (t) => {
  const { page } = await open(t, { contract: await openSimulator(), hash: inviteHash({ id: randomBytes(), invite: randomBytes(), currency: "USD" }) });
  await page.getByText("This group can’t be read right now.").waitFor();
  assert.ok(await page.locator("#desk").isHidden());
});

test("the live section shows what the test network holds", async (t) => {
  const contract = await openSimulator();
  const world = await start([58_000, 71_500, 64_000], { contract });
  assert.ok(readGroup(contract.ledger(), world.id));
  const { page } = await open(t, { contract });
  // Another group's state is not mistaken for the recorded one.
  await page.getByText("The test network can’t be reached right now.").waitFor();
  assert.ok(await page.getByText(run.address).isVisible());
  assert.ok(newSeat(1).secret.length === randomBytes().length);
});

test("nothing is cut off on a small phone or a wide screen", async (t) => {
  for (const viewport of [{ width: 320, height: 700 }, { width: 390, height: 844 }, { width: 1904, height: 1000 }]) {
    const { page } = await open(t, { viewport });
    await seal(page, "58000");
    await press(page, "Everyone’s here, add my pay");
    await page.locator("#answer").waitFor();
    const spill = await page.evaluate(() => [...document.querySelectorAll("main *, footer *")].filter((node) => !node.closest(".pile, details") && node.getBoundingClientRect().right > innerWidth + 1).map((node) => node.className || node.tagName));
    assert.deepEqual(spill, [], `${viewport.width}`);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await shoot(page, `width-${viewport.width}`);
  }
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
  await page.locator('#hero[data-part="average"]').waitFor();
  await page.getByText("One number comes out.").waitFor();
  await page.evaluate(() => scrollTo(0, 0));
  await page.getByRole("link", { name: "Try it with made-up coworkers" }).click();
  await page.waitForFunction(() => Math.abs(document.getElementById("room").getBoundingClientRect().top) < 60);
  assert.deepEqual(errors, []);
});
