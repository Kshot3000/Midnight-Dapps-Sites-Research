import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { chromium } from "playwright";
import { preview } from "vite";

let server;
let browser;
let url;
const screenshots = process.env.ROSCA_SCREENSHOTS;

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

function role(page, name) {
  return page.getByRole("button", { name, exact: true }).click();
}

function click(page, name) {
  return page.getByRole("button", { name, exact: true }).click();
}

function message(page, text) {
  return page.getByText(text, { exact: false }).waitFor({ state: "visible" });
}

async function screenshot(page, filename) {
  if (screenshots) await page.screenshot({ path: join(screenshots, filename), fullPage: true });
}

async function joinAll(page) {
  await role(page, "Members");
  for (const name of ["Ada", "Bo", "Cy"]) {
    await click(page, "Join as " + name);
    await message(page, name + " joined the circle");
  }
  assert.equal(await page.locator("#joined").textContent(), "3");
}

async function startCircle(page) {
  await role(page, "Organizer");
  await click(page, "Start circle");
  await message(page, "Circle started. Round 1 is open");
}

// Draw numbers are random, so the receiver is read from the page. It must be
// an unpaid member, and the one with the highest ticket shown.
async function playRound(page, unpaid) {
  await role(page, "Members");
  for (const name of ["Ada", "Bo", "Cy"]) {
    await click(page, "Contribute as " + name);
    await message(page, name + " contributed 10 units");
  }
  assert.equal(await page.locator("#contributions").textContent(), "3");
  await role(page, "Draw & payout");
  for (const name of ["Ada", "Bo", "Cy"]) {
    const commit = page.getByRole("button", { name: "Commit draw as " + name, exact: true });
    assert.equal(await commit.isEnabled(), unpaid.includes(name), name);
  }
  for (const name of unpaid) {
    await click(page, "Commit draw as " + name);
    await message(page, name + " committed a secret number");
  }
  for (const name of unpaid) {
    await click(page, "Reveal draw as " + name);
    await message(page, name + " revealed their number");
  }
  await click(page, "Run draw");
  await message(page, "Draw complete. This round's receiver is ");
  const receiver = await page.locator("#receiver").textContent();
  const lines = await page.locator("#draw-lines li").evaluateAll((items) => items.map((item) => ({
    text: item.textContent,
    ticket: item.querySelector("meter").value,
    won: item.classList.contains("won"),
  })));
  assert.equal(lines.length, unpaid.length);
  const winner = lines.filter((line) => line.won);
  assert.equal(winner.length, 1);
  assert.ok(winner[0].text.startsWith(receiver) && unpaid.includes(receiver));
  assert.equal(winner[0].ticket, Math.max(...lines.map((line) => line.ticket)));
  return receiver;
}

test("a full three-round circle pays each member once and completes", async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  const errors = [];
  const requests = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => requests.push(request.url()));
  try {
    await page.goto(url);
    await joinAll(page);
    await screenshot(page, "01-simulated-members.png");
    await startCircle(page);

    let unpaid = ["Ada", "Bo", "Cy"];
    const first = await playRound(page, unpaid);
    unpaid = unpaid.filter((name) => name !== first);
    await screenshot(page, "02-simulated-draw.png");
    await click(page, "Claim pot");
    await message(page, "Pot claimed by this round's receiver. Round 2 is now open.");
    assert.equal(await page.locator("#paid").textContent(), "1");
    assert.equal(await page.locator("#payments li").count(), 0);
    assert.equal(await page.locator("#" + first.toLowerCase() + "-status").textContent(), "Paid");

    const second = await playRound(page, unpaid);
    unpaid = unpaid.filter((name) => name !== second);
    await click(page, "Claim pot");
    await message(page, "Pot claimed by this round's receiver. Round 3 is now open.");
    assert.equal(await page.locator("#paid").textContent(), "2");

    assert.equal(await playRound(page, unpaid), unpaid[0]);
    await click(page, "Claim pot");
    await message(page, "Final pot claimed. The circle is complete");
    assert.equal(await page.locator("#paid").textContent(), "3");
    assert.equal(await page.locator("#total-paid").textContent(), "90");
    assert.equal(await page.locator("#round").textContent(), "Complete");
    await screenshot(page, "03-simulated-complete.png");

    assert.deepEqual(errors, []);
    assert.ok(requests.every((request) => request.startsWith(url)), "simulator made an external request");
  } finally {
    await page.close();
  }
});

test("the draw waits for every member, then goes on without one who stays silent, on a phone", async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  try {
    await page.goto(url);
    await joinAll(page);
    await startCircle(page);
    await role(page, "Members");
    for (const name of ["Ada", "Bo", "Cy"]) {
      await click(page, "Contribute as " + name);
      await message(page, name + " contributed 10 units");
    }
    await role(page, "Draw & payout");
    await page.getByLabel("Let Cy try to rig the draw").check();
    await click(page, "Commit draw as Cy");
    await message(page, "Cy committed a secret number");
    await click(page, "Reveal draw as Cy");
    await message(page, "Other members can still commit");
    for (const name of ["Ada", "Bo"]) {
      await click(page, "Commit draw as " + name);
      await message(page, name + " committed a secret number");
    }
    for (const name of ["Cy", "Bo"]) {
      await click(page, "Reveal draw as " + name);
      await message(page, name + " revealed their number");
    }
    await click(page, "Run draw");
    await message(page, "Other members can still reveal");
    await click(page, "Wait one hour");
    await message(page, "One simulated hour has passed");
    await click(page, "Run draw");
    await message(page, "Draw complete");
    const lines = await page.locator("#draw-lines li").allTextContents();
    assert.match(lines[0], /^AdaNever revealed/);
    assert.match(lines[2], /^Cy.*\(the largest possible\) 18446744073709551615/);
    assert.notEqual(await page.locator("#receiver").textContent(), "Ada");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await screenshot(page, "04-simulated-draw-phone.png");
  } finally {
    await page.close();
  }
});

test("a second contribution in the same round is rejected and the round count does not move", async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  try {
    await page.goto(url);
    await joinAll(page);
    await startCircle(page);
    await role(page, "Members");
    await click(page, "Contribute as Ada");
    await message(page, "not that it was Ada");
    const payments = await page.locator("#payments li").allTextContents();
    assert.equal(payments.length, 1);
    assert.match(payments[0], /^10 unitsfrom one of the 3 members · code [0-9a-f]{8}…$/);
    await click(page, "Contribute as Ada");
    await message(page, "already contributed this round");
    assert.equal(await page.locator("#contributions").textContent(), "1");
  } finally {
    await page.close();
  }
});

test("the circle cannot start before two members join, and contributions wait for the start", async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  try {
    await page.goto(url);
    await role(page, "Organizer");
    await click(page, "Start circle");
    await message(page, "Circle needs at least two members");
    await role(page, "Members");
    await click(page, "Join as Ada");
    await message(page, "Ada joined the circle");
    await click(page, "Contribute as Ada");
    await message(page, "not in a contribution round");
    assert.equal(await page.locator("#contributions").textContent(), "0");
  } finally {
    await page.close();
  }
});

for (const [device, viewport] of [["desktop", { width: 1440, height: 960 }], ["phone", { width: 390, height: 844 }]]) {
  test("a circle stuck on a missed round moves again after a late payment, on a " + device, async () => {
    const page = await browser.newPage({ viewport });
    try {
      await page.goto(url);
      await joinAll(page);
      await startCircle(page);
      await role(page, "Members");
      const late = (name) => page.getByRole("button", { name: "Pay missed round as " + name, exact: true });
      await click(page, "Contribute as Ada");
      await message(page, "Ada contributed 10 units");
      for (const name of ["Ada", "Bo", "Cy"]) assert.equal(await late(name).isEnabled(), false, name);

      // Only Ada paid, so only Ada can be drawn. Bo and Cy now both owe.
      await role(page, "Draw & payout");
      await click(page, "Commit draw as Ada");
      await message(page, "Ada committed a secret number");
      await click(page, "Wait one hour");
      await message(page, "One simulated hour has passed");
      await click(page, "Reveal draw as Ada");
      await message(page, "Ada revealed their number");
      await click(page, "Run draw");
      await message(page, "receiver is Ada");
      await click(page, "Claim pot");
      await message(page, "Round 2 is now open");
      await role(page, "Members");
      for (const name of ["Ada", "Bo", "Cy"]) {
        await click(page, "Contribute as " + name);
        await message(page, name + " contributed 10 units");
      }
      await role(page, "Draw & payout");
      await click(page, "Commit draw as Bo");
      await message(page, "must pay for it before entering the draw");

      await role(page, "Members");
      assert.equal(await late("Ada").isEnabled(), false);
      assert.equal(await late("Cy").isEnabled(), true);
      await late("Bo").click();
      await message(page, "They went to Ada, who received that round.");
      assert.equal(await late("Bo").isEnabled(), false);
      assert.equal(await page.locator("#total-paid").textContent(), "20");
      assert.equal(await page.locator("#contributions").textContent(), "3");
      assert.match(await page.locator("#payments li").last().textContent(), /^10 units, late for round 1 \(to Ada\)/);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      await screenshot(page, "05-simulated-late-payment-" + device + ".png");
      await role(page, "Draw & payout");
      await click(page, "Commit draw as Bo");
      await message(page, "Bo committed a secret number");
    } finally {
      await page.close();
    }
  });
}

for (const [device, viewport] of [["desktop", { width: 1440, height: 960 }], ["phone", { width: 390, height: 844 }]]) {
  test("a stuck circle can be closed and its payments returned, on a " + device, async () => {
    const page = await browser.newPage({ viewport });
    try {
      await page.goto(url);
      await joinAll(page);
      await startCircle(page);
      const button = (name) => page.getByRole("button", { name, exact: true });
      await role(page, "Members");
      for (const name of ["Ada", "Bo"]) {
        await click(page, "Contribute as " + name);
        await message(page, name + " contributed 10 units");
      }
      await role(page, "Close early");
      assert.equal(await button("Close circle").isEnabled(), false);
      assert.equal(await button("Take refund as Ada").isEnabled(), false);
      await click(page, "Give notice as Bo");
      await message(page, "that a member gave it, but not that it was Bo");
      assert.equal(await page.locator("#notice").textContent(), "60 minutes left");
      await click(page, "Close circle");
      await message(page, "Members still have time to continue the circle");
      await click(page, "Let one hour pass");
      await message(page, "One simulated hour has passed");
      await click(page, "Close circle");
      await message(page, "Circle closed. Everyone who paid");
      assert.equal(await page.locator("#round").textContent(), "1 (closed early)");
      // Cy never paid this round, so there is nothing to give back.
      assert.equal(await button("Take refund as Cy").isEnabled(), false);
      await click(page, "Take refund as Ada");
      await message(page, "Ada took back 10 units");
      assert.equal(await button("Take refund as Ada").isEnabled(), false);
      assert.equal(await page.locator("#total-refunded").textContent(), "10");
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      await screenshot(page, "06-simulated-close-" + device + ".png");
    } finally {
      await page.close();
    }
  });
}

for (const [device, viewport] of [["desktop", { width: 1440, height: 960 }], ["phone", { width: 390, height: 844 }]]) {
  test("an unclaimed pot is set aside so the circle moves on, on a " + device, async () => {
    const page = await browser.newPage({ viewport });
    try {
      await page.goto(url);
      await joinAll(page);
      await startCircle(page);
      const button = (name) => page.getByRole("button", { name, exact: true });
      await role(page, "Members");
      for (const name of ["Ada", "Bo", "Cy"]) {
        await click(page, "Contribute as " + name);
        await message(page, name + " contributed 10 units");
      }
      await role(page, "Draw & payout");
      assert.equal(await button("Set pot aside").isEnabled(), false);
      await click(page, "Commit draw as Ada");
      await message(page, "Ada committed a secret number");
      await click(page, "Wait one hour");
      await message(page, "One simulated hour has passed");
      await click(page, "Reveal draw as Ada");
      await message(page, "Ada revealed their number");
      await click(page, "Run draw");
      await message(page, "receiver is Ada");
      await message(page, "Ada has 60 minutes left to claim");
      await click(page, "Set pot aside");
      await message(page, "The receiver still has time to claim");
      await click(page, "Wait one hour");
      await message(page, "hour is over");
      await click(page, "Set pot aside");
      await message(page, "30 units are set aside for Ada, who can collect them at any time. Round 2 is now open.");
      assert.equal(await page.locator("#round").textContent(), "2");
      assert.equal(await page.locator("#set-aside-pots").textContent(), "Ada, 30 units");
      assert.equal(await page.locator("#ada-status").textContent(), "Pot set aside");
      assert.equal(await page.locator("#paid").textContent(), "0");
      assert.equal(await page.locator("#total-paid").textContent(), "0");
      assert.equal(await button("Commit draw as Ada").isEnabled(), false);
      assert.equal(await button("Commit draw as Bo").isEnabled(), true);
      assert.equal(await button("Collect saved pot as Bo").isEnabled(), false);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      await screenshot(page, "07-simulated-set-aside-" + device + ".png");
      await click(page, "Collect saved pot as Ada");
      await message(page, "Ada collected the 30 units set aside from round 1.");
      assert.equal(await page.locator("#set-aside-pots").textContent(), "None");
      assert.equal(await page.locator("#paid").textContent(), "1");
      assert.equal(await page.locator("#total-paid").textContent(), "30");
    } finally {
      await page.close();
    }
  });
}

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
  await page.locator('#hero[data-part="even"]').waitFor();
  await page.evaluate(() => scrollTo(0, 0));
  await page.getByRole("link", { name: "Run a circle of three" }).click();
  await page.waitForFunction(() => Math.abs(document.getElementById("try").getBoundingClientRect().top) < 60);
  assert.deepEqual(errors, []);
});
