import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { chromium } from "playwright";
import { preview } from "vite";

let server;
let browser;
let url;
const screenshots = process.env.ESCROW_SCREENSHOTS;

before(async () => {
  server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
  const { port } = server.httpServer.address();
  url = `http://127.0.0.1:${port}/`;
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  if (screenshots) await mkdir(screenshots, { recursive: true });
});

after(async () => {
  await browser?.close();
  await server?.close();
});

async function screenshot(page, filename) {
  if (screenshots) await page.screenshot({ path: join(screenshots, filename), fullPage: true });
}

async function practice(t) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
  t.after(() => page.close());
  const errors = [], requests = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => requests.push(request.url()));
  await page.goto(url);
  return {
    page, errors, requests,
    move: (who, what) => page.getByRole("button", { name: `${who} ${what}`, exact: true }).click(),
    title: (text) => page.getByRole("heading", { name: text, exact: true }).waitFor(),
    says: (text) => page.locator("#practice-status", { hasText: text }).waitFor(),
    seen: async (text) => assert.match(await page.locator("#others").textContent(), text),
  };
}

test("a job runs from the money going in to the freelancer being paid", async (t) => {
  const { page, errors, requests, move, title, says, seen } = await practice(t);
  await title("One logo, for 500");
  await move("Client", "Let the money go");
  await title("The money’s in the middle");
  await seen(/money went in/);
  await move("Freelancer", "Hand over the logo");
  await title("The logo’s here");
  await move("Client", "Pay the freelancer");
  await title("The freelancer gets paid");
  await says("It can’t open again.");
  await seen(/Not how much/);
  await screenshot(page, "practice-paid.png");
  await move("Client", "Run another job");
  await move("Client", "Let the money go");
  await move("Freelancer", "Give up the job");
  await title("Back to the client");
  assert.deepEqual(errors, []);
  assert.ok(requests.every((request) => request.startsWith(url) || request.startsWith("data:") || request.startsWith("blob:")), "practice made an external request");
});

test("when nobody moves, the deadline ends the job", async (t) => {
  const { move, says, title } = await practice(t);
  await move("Client", "Let the money go");
  await move("Nobody", "No logo by the deadline");
  await says("The deadline passed with no logo");
  await move("Client", "Run another job");
  await move("Client", "Let the money go");
  await move("Freelancer", "Hand over the logo");
  await move("Nobody", "The client never answers");
  await title("The freelancer gets paid");
  await move("Client", "Run another job");
  await move("Client", "Let the money go");
  await move("Client", "Call the arbiter");
  await move("Nobody", "The arbiter never answers");
  await says("There was no logo, so the money goes home.");
});

test("an argument ends by the arbiter, or by one side giving in", async (t) => {
  const { move, title, says } = await practice(t);
  for (const [who, what, ending, text] of [
    ["Arbiter", "Pay the freelancer", "The freelancer gets paid", "sided with the freelancer"],
    ["Arbiter", "Send it back", "Back to the client", "sided with the client"],
    ["Client", "Give in", "The freelancer gets paid", "The client gave in."],
    ["Freelancer", "Give in", "Back to the client", "The freelancer gave in."],
  ]) {
    await move("Client", "Let the money go");
    await move("Freelancer", "Hand over the logo");
    await move("Client", "Call the arbiter");
    await title("The arbiter steps in");
    await move(who, what);
    await title(ending);
    await says(text);
    await move("Client", "Run another job");
  }
});

test("both sides can agree a split, and strangers never see the numbers", async (t) => {
  const { page, move, title, says, seen } = await practice(t);
  await move("Client", "Let the money go");
  const share = page.getByLabel("Or meet in the middle");
  await share.fill("350");
  await page.getByText("350 for the freelancer, 150 back to the client").waitFor();
  await move("Client", "Offer this split");
  await title("The client offers to share");
  await seen(/Not the numbers/);
  await move("Client", "Take the offer back");
  await title("The money’s in the middle");
  await move("Client", "Offer this split");
  await move("Freelancer", "Shake on it");
  await title("They met in the middle");
  await says("350 for the freelancer, 150 for the client");
  assert.doesNotMatch(await page.locator("#others").textContent(), /\d/);
});

test("every trick is refused by the contract", async (t) => {
  const { page } = await practice(t);
  for (const [name, answer] of [
    ["Take the money back", "only they can hand it back"],
    ["Pay yourself", "Paying out is the client’s move"],
    ["Get it back after paying", "no second gap"],
    ["Hand it in late", "The network’s own clock decides"],
    ["Change the split", "does nothing"],
    ["Be your own judge", "named when the job started"],
  ]) {
    await page.getByRole("button", { name: `Try it: ${name}`, exact: true }).click();
    await page.locator("[data-trick].held", { hasText: answer }).waitFor();
  }
});

test("a narrow viewport keeps the levers keyboard-accessible and attribution text exact", async () => {
  const page = await browser.newPage({ viewport: { width: 360, height: 900 }, isMobile: true, hasTouch: true });
  try {
    await page.goto(url);
    await page.keyboard.press("Tab");
    assert.equal(await page.locator(":focus").textContent(), "Skip to workspace");
    await page.getByRole("button", { name: "Client Let the money go", exact: true }).focus();
    await page.keyboard.press("Enter");
    await page.getByRole("heading", { name: "The money’s in the middle" }).waitFor();
    // The keyboard stays on the levers when they change.
    await page.waitForFunction(() => document.activeElement?.closest("#moves"));
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    const footer = await page.locator("footer p").allTextContents();
    assert.deepEqual(footer, [
      "Cardano (ADA): addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
      "Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
      "@kshot9000 · Independent builder — not affiliated with the Midnight Foundation or IOG.",
    ]);
    await screenshot(page, "practice-mobile.png");
  } finally {
    await page.close();
  }
});

test("the 3D opening draws, and the words stay reachable", async (t) => {
  // Drawn in software here. Visitors without a graphics chip get the plain opening instead.
  const drawn = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  t.after(() => drawn.close());
  const page = await drawn.newPage({ viewport: { width: 900, height: 600 }, reducedMotion: "reduce" });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(url + "?world=on");
  await page.locator("#hero.ready").waitFor();
  assert.equal(await page.getByRole("button", { name: "Play motion" }).isVisible(), true);
  await page.evaluate(() => { const hero = document.getElementById("hero"); scrollTo(0, hero.offsetHeight - innerHeight); });
  await page.locator('#hero[data-part="paid"]').waitFor();
  await page.evaluate(() => scrollTo(0, 0));
  await page.getByRole("link", { name: "Practise first" }).click();
  await page.waitForFunction(() => Math.abs(document.getElementById("try").getBoundingClientRect().top) < 60);
  assert.deepEqual(errors, []);
});
