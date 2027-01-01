import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { chromium } from "playwright";
import { preview } from "vite";

let server;
let browser;
let url;
const screenshots = process.env.VEIL_VOTE_SCREENSHOTS;

before(async () => {
  server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
  url = "http://127.0.0.1:" + server.httpServer.address().port + "/";
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  if (screenshots) await mkdir(screenshots, { recursive: true });
});

after(async () => {
  await browser?.close();
  await server?.close();
});

const click = (page, name) => page.getByRole("button", { name, exact: true }).click();
const expectStatus = (page, text) => page.getByRole("status").filter({ hasText: text }).waitFor();
const slips = (page) => page.getByRole("list", { name: "Ballots on the simulated ledger" }).locator("strong").allTextContents();

async function screenshot(page, name) {
  if (screenshots) await page.screenshot({ path: join(screenshots, name), fullPage: true });
}

async function create(page) {
  await page.goto(url);
  await click(page, "Create the vote");
  await expectStatus(page, "Vote created");
  await click(page, "Open voting");
  await expectStatus(page, "Voting is open");
  await click(page, "Voter");
}

async function cast(page, voter, vote) {
  await page.getByLabel("You are", { exact: true }).selectOption({ label: voter });
  await page.getByRole("radio", { name: vote, exact: true }).check();
  await click(page, "Seal and cast my vote");
}

async function open(page, voter) {
  await page.getByLabel("You are", { exact: true }).selectOption({ label: voter });
  await click(page, "Open my ballot");
  await expectStatus(page, "Ballot opened and counted");
}

async function advance(page, name, status) {
  await click(page, "Organizer");
  await click(page, name);
  await expectStatus(page, status);
}

test("a vote runs from setup to result and stays sealed until voters open their ballots", async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const requests = [];
  const errors = [];
  page.on("request", (request) => requests.push(request.url()));
  page.on("pageerror", (error) => errors.push(error.message));
  await create(page);
  for (const [voter, vote] of [["Ada", "Yes"], ["Ben", "No"], ["Cleo", "Yes"]]) {
    await cast(page, voter, vote);
    await expectStatus(page, "Ballot cast");
  }
  assert.deepEqual(await slips(page), ["Sealed", "Sealed", "Sealed"]);
  assert.equal(await page.locator("#yes").textContent(), "0");

  await page.getByRole("radio", { name: "No", exact: true }).check();
  await click(page, "Try to vote again");
  await expectStatus(page, "The contract refused: This voter has already voted.");
  await cast(page, "Someone not on the list", "Yes");
  await expectStatus(page, "The contract refused: Not an enrolled voter.");
  assert.equal((await slips(page)).length, 3);
  await screenshot(page, "veil-vote-voting-desktop.png");

  await advance(page, "Close voting", "Voting is closed");
  await click(page, "Voter");
  await open(page, "Ada");
  await open(page, "Cleo");
  assert.deepEqual((await slips(page)).sort(), ["Sealed", "Yes", "Yes"]);
  await screenshot(page, "veil-vote-counting-desktop.png");
  await advance(page, "End counting", "Counting has ended");
  assert.equal(await page.locator("#result").textContent(), "Passed, 2 yes to 0 no. 1 ballot never opened.");

  await click(page, "Start again");
  await page.getByRole("button", { name: "Create the vote" }).waitFor();
  assert.deepEqual(await slips(page), []);
  assert.deepEqual(errors, []);
  assert.ok(requests.every((request) => request.startsWith(url) || request.startsWith("data:")), "the page must stay local");
  await page.close();
});

test("a helper opens a ballot for a voter who does not come back", async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await create(page);
  await cast(page, "Ada", "No");
  await expectStatus(page, "Ballot cast");
  await page.getByText("Can’t come back to open it?").click();
  const code = await page.getByLabel("Your opening code").inputValue();
  await screenshot(page, "veil-vote-code-desktop.png");

  await click(page, "Helper");
  const open = async (text) => {
    await page.getByLabel("Opening code from a voter").fill(text);
    await click(page, "Open this ballot");
  };
  await open(code);
  await expectStatus(page, "The contract refused: Voting is still open.");
  assert.deepEqual(await slips(page), ["Sealed"]);
  await advance(page, "Close voting", "Voting is closed");
  await click(page, "Helper");
  await open(code.slice(0, 40));
  await expectStatus(page, "not a complete opening code");
  await open(code);
  await expectStatus(page, "Ballot opened and counted for the voter");
  assert.deepEqual(await slips(page), ["No"]);
  assert.equal(await page.getByLabel("Opening code from a voter").inputValue(), "");
  await screenshot(page, "veil-vote-helper-desktop.png");

  await click(page, "Voter");
  await page.getByText("Your ballot is open and counted.").waitFor();
  assert.equal(await page.getByText("Can’t come back to open it?").isVisible(), false);
  await page.close();
});

test("setup rejects unusable voter lists", async () => {
  const page = await browser.newPage();
  await page.goto(url);
  for (const [names, message] of [["Ada", "between 2 and 12"], ["Ada\nAda", "different name"]]) {
    await page.getByLabel("Voters, one per line").fill(names);
    await click(page, "Create the vote");
    await expectStatus(page, message);
  }
  await page.close();
});

test("the vote works on a phone without sideways scrolling", async () => {
  const page = await browser.newPage({ viewport: { width: 360, height: 780 } });
  await create(page);
  await cast(page, "Ada", "Abstain");
  await expectStatus(page, "Ballot cast");
  await page.getByText("Can’t come back to open it?").click();
  await screenshot(page, "veil-vote-voting-phone.png");
  await advance(page, "Close voting", "Voting is closed");
  await click(page, "Voter");
  await open(page, "Ada");
  assert.equal(await page.locator("#abstain").textContent(), "1");
  await page.getByText("Support this project").click();
  await page.getByText("Public voter list").click();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 360);
  await page.close();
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
  await page.locator('#hero[data-part="count"]').waitFor();
  await page.evaluate(() => scrollTo(0, 0));
  await page.getByRole("link", { name: "Run a small vote" }).click();
  await page.waitForFunction(() => Math.abs(document.getElementById("try").getBoundingClientRect().top) < 60);
  assert.deepEqual(errors, []);
});
