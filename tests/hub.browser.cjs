const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { chromium } = require("playwright");

const root = path.resolve(__dirname, "../sites/hub");
const previews = path.resolve(process.argv[2] || "hub-previews");
fs.mkdirSync(previews, { recursive: true });
const prefix = "/Midnight-Dapps-Sites-Research/";
const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".wasm": "application/wasm",
  ".webp": "image/webp",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
};
const server = http.createServer((request, response) => {
  const pathname = new URL(request.url, "http://localhost").pathname;
  if (!pathname.startsWith(prefix)) {
    response.writeHead(404).end();
    return;
  }
  const relative = pathname.slice(prefix.length);
  const filename = path.resolve(root, relative + (pathname.endsWith("/") ? "index.html" : ""));
  if (!filename.startsWith(root + path.sep) || !fs.existsSync(filename)) {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, { "Content-Type": types[path.extname(filename)] });
  fs.createReadStream(filename).pipe(response);
});

async function verifyDonationCopy(page, feedbackId) {
  for (const network of ["cardano", "midnight", "bitcoin", "usdc"]) {
    const id = network + "-address";
    const address = await page.locator("#" + id).innerText();
    await page.locator('[data-copy="' + id + '"]').click();
    await page.waitForFunction((id) => document.getElementById(id).textContent.endsWith("address copied."), feedbackId);
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), address);
  }
}

// Three insiders, one box: it refuses to open early, and every cheat is turned away.
async function playBlackBox(page) {
  const said = page.locator("#stage-said"), open = page.locator("#stage-open"), photos = page.locator("#stage-photos img");
  const press = async (who) => page.getByRole("button", { name: who }).click();
  await page.locator("#stage-open:enabled").waitFor();
  await press("Ben");
  await said.filter({ hasText: "One report." }).waitFor();
  await press("Ben");
  await said.filter({ hasText: "Ben has reported this already. The count stays at 1." }).waitFor();
  await press("Ana");
  await said.filter({ hasText: "Two people" }).waitFor();
  await open.click();
  await said.filter({ hasText: "does nothing at 2 of 3" }).waitFor();
  assert.equal(await photos.count(), 0);
  await press("Cal");
  await said.filter({ hasText: "Three of three" }).waitFor();
  await open.click();
  await said.filter({ hasText: "Open." }).waitFor();
  assert.equal(await photos.count(), 3);
  await page.locator("#stage-again").click();
  await said.filter({ hasText: "Nobody has reported anything" }).waitFor();
  assert.equal(await photos.count(), 0);
  for (const trick of await page.locator("[data-trick]").all()) {
    await trick.getByRole("button").click();
    await trick.and(page.locator('[data-state="held"]')).waitFor();
  }
  assert.equal(await page.locator("[data-trick]").count(), 6);
}

async function verifyBlackBox(desktop, phone, origin) {
  const appUrl = new URL("blackbox/", origin).href;
  async function role(page, name) {
    const link = page.getByRole("link", { name, exact: true });
    await link.click();
    await link.and(page.locator('[aria-current="page"]')).waitFor();
  }
  const click = (page, name) => page.getByRole("button", { name, exact: true }).click();

  await desktop.goto(origin);
  await desktop.getByRole("link", { name: "Open the BlackBox simulator" }).click();
  await desktop.waitForURL(appUrl);
  await playBlackBox(desktop);
  await desktop.locator("#bench > summary").click();
  await desktop.getByLabel("Sample credential").waitFor();
  await desktop.screenshot({ path: path.join(previews, "blackbox-reporter-desktop.png"), fullPage: true });

  await phone.setViewportSize({ width: 320, height: 850 });
  await phone.goto(new URL("ideas/", origin).href);
  const directoryDemo = phone.getByRole("region", { name: "BlackBox", exact: true });
  assert.match(await directoryDemo.innerText(), /Simulated demo · Real boxes on Preview testnet/i);
  await directoryDemo.getByRole("link", { name: "Open BlackBox simulator" }).tap();
  await phone.waitForURL(appUrl);
  const credential = phone.getByLabel("Sample credential");
  await phone.locator("#bench > summary").tap();
  await credential.waitFor();
  const png = Buffer.from(await phone.evaluate(async () => {
    const { sampleImage } = await import("./evidence.mjs");
    return Array.from(new Uint8Array(await (await sampleImage()).arrayBuffer()));
  }));
  // The opening's own pictures load with the page. After that, the demo must not ask the network for anything.
  await phone.waitForLoadState("load");
  const network = [];
  const errors = [];
  const collect = (request) => network.push(request.url());
  const collectError = (error) => errors.push(error.message);
  phone.on("request", collect);
  phone.on("pageerror", collectError);
  // A full-page screenshot resizes the window for a moment, so the browser may fetch the opening's wide pictures. That isn't the demo.
  const shoot = async (name) => {
    phone.off("request", collect);
    await phone.screenshot({ path: path.join(previews, name), fullPage: true });
    phone.on("request", collect);
  };
  assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth), 320);
  await credential.selectOption("non-member");
  await click(phone, "Verify sample credential");
  assert.match(await phone.locator("#credential-result").innerText(), /Non-member rejected/);
  assert.equal(await phone.getByRole("button", { name: "Continue to incident" }).isVisible(), false);

  async function submitAs(profile, upload = false) {
    await credential.selectOption(profile);
    await click(phone, "Verify sample credential");
    assert.match(await phone.locator("#credential-result").innerText(), /Verified on your device — zero personal data leaves this browser/);
    await click(phone, "Continue to incident");
    await click(phone, "Continue to evidence");
    if (upload) {
      await phone.getByLabel("Choose a fictional image").setInputFiles({ name: "fictional.png", mimeType: "image/png", buffer: png });
      await click(phone, "Scrub and encrypt image");
      await phone.getByText("Re-encoded as PNG", { exact: true }).waitFor();
    } else {
      await click(phone, "Use sample image");
    }
    await phone.getByText("Encrypted on this device", { exact: true }).waitFor();
    await click(phone, "Continue to submission");
    await click(phone, "Simulate proof and submit");
  }

  await submitAs("insider-a", true);
  assert.equal(await phone.locator("#receipt-progress").innerText(), "2 of 3 — still sealed");
  assert.match(await phone.getByLabel("Receipt reference").inputValue(), /^BB-[A-F0-9]{16}$/);
  await shoot("blackbox-sealed-receipt-mobile.png");

  await role(phone, "Investigator Portal");
  await click(phone, "Connect demo key");
  assert.equal(await phone.locator("#case-title").innerText(), "Locked below threshold");
  assert.equal(await phone.getByRole("button", { name: "Decrypt sample evidence locally" }).isVisible(), false);

  await role(phone, "Reporter");
  await click(phone, "Start another simulated report");
  await submitAs("insider-a");
  assert.match(await phone.locator("#submit-result").innerText(), /Duplicate report rejected/);
  await click(phone, "Restart report");
  await submitAs("insider-b");
  assert.equal(await phone.locator("#receipt-progress").innerText(), "3 of 3 — threshold reached");

  await role(phone, "Transparency Monitor");
  assert.equal(await phone.locator("#monitor-thresholds").innerText(), "1");
  assert.equal(await phone.locator("#monitor img, #monitor input, #monitor select").count(), 0);
  await shoot("blackbox-monitor-mobile.png");

  await role(phone, "Investigator Portal");
  assert.match(await phone.locator(".policy").innerText(), /policy-enforced/);
  await click(phone, "Decrypt sample evidence locally");
  const images = phone.locator("#decrypted-images img");
  await images.first().waitFor();
  assert.equal(await images.count(), 3);
  await images.first().evaluate((image) => image.decode());
  await shoot("blackbox-investigator-mobile.png");
  await click(phone, "Disconnect key");
  assert.equal(await images.count(), 0);
  assert.deepEqual(errors, []);
  assert.deepEqual(network.filter((url) => !url.startsWith("blob:")), []);
  phone.off("request", collect);
  phone.off("pageerror", collectError);
  console.log("BlackBox Pages: homepage and ideas directory launches, 320px reporter flow, both rejections, and local investigator decryption verified.");
}

async function verify() {
  const { projects } = await import("../apps/idea-lab/projects.mjs");
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = "http://127.0.0.1:" + server.address().port + prefix;
  const browser = await chromium.launch();

  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1050 } });
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("response", (response) => {
      if (response.url().startsWith(origin) && !response.ok()) errors.push(response.url() + " " + response.status());
    });
    await page.goto(origin, { waitUntil: "networkidle" });
    const cards = page.locator("[data-project]:visible");

    assert.equal(await cards.count(), 27);
    assert.equal(await page.locator("#result-count").innerText(), "Showing 27 of 27");
    await page.screenshot({ path: path.join(previews, "hub-desktop.png") });
    await page.keyboard.press("Tab");
    assert.equal(await page.evaluate(() => document.activeElement.className), "skip-link");
    await page.keyboard.press("Enter");
    assert.equal(await page.evaluate(() => document.activeElement.id), "main");

    const viewer = page.locator("#viewer-body");
    const showValues = page.getByRole("button", { name: "Show the private values" });
    assert.equal(await viewer.getByText("76", { exact: true }).count(), 0);
    await showValues.click();
    assert.equal(await viewer.getByText("76", { exact: true }).isVisible(), true);
    await page.getByRole("button", { name: "Escrow", exact: true }).click();
    assert.equal(await showValues.getAttribute("aria-pressed"), "false");
    assert.equal(await viewer.getByText("500", { exact: true }).count(), 0);
    assert.equal(await page.locator("#example-auction").isVisible(), false);
    await showValues.focus();
    await page.keyboard.press("Space");
    assert.equal(await viewer.getByText("500", { exact: true }).isVisible(), true);
    console.log("Example viewer: private values stay hidden until asked for and hide again on switching.");

    await page.getByRole("link", { name: "Get the Android prover" }).click();
    assert.equal(await page.evaluate(() => location.hash), "#android-prover");
    const android = page.getByRole("article", { name: "Midnight Prover for Android" });
    const launch = android.getByRole("link", { name: "Explore Midnight Prover" });
    assert.equal(await launch.getAttribute("href"), "./android-prover/");
    await android.getByText("Mainnet live on Android.", { exact: false }).waitFor();
    await android.locator("img").evaluate((image) => image.decode());
    await android.screenshot({ path: path.join(previews, "android-prover-desktop.png") });
    const launchPage = await context.newPage();
    await launchPage.emulateMedia({ reducedMotion: "reduce" });
    await launchPage.goto(new URL(await launch.getAttribute("href"), origin).href);
    assert.equal(await launchPage.getByRole("heading", { level: 1, name: "Your phone can prove it" }).count(), 1);
    await launchPage.getByRole("link", { name: "See the mainnet proof" }).click();
    assert.equal(new URL(launchPage.url()).hash, "#release");
    await launchPage.getByRole("heading", { name: "Mainnet live on Android" }).waitFor();
    assert.equal(await launchPage.locator('a[href$=".apk"]').count(), 0);
    await launchPage.locator(".screens").scrollIntoViewIfNeeded();
    await launchPage.locator("main img:visible").evaluateAll((images) => Promise.all(images.map((image) => image.decode())));
    await launchPage.screenshot({ path: path.join(previews, "midnight-prover-launch-desktop.png"), fullPage: true });
    await verifyDonationCopy(launchPage, "copy-status");
    await launchPage.close();
    console.log("Android Prover: hero navigation, launch page link, release status and emulator screenshot verified.");

    const search = page.getByRole("searchbox");
    const filter = (name) => page.getByRole("button", { name, exact: true });
    await filter("Ideas").click();
    assert.equal(await cards.count(), 2);
    assert.equal(await filter("Ideas").getAttribute("aria-pressed"), "true");
    assert.equal(await page.getByRole("heading", { name: "Tools", exact: true }).isVisible(), false);
    await filter("Ran on testnet").click();
    assert.equal(await cards.count(), 17);
    await search.fill("aUcTiOn");
    assert.equal(await cards.count(), 1);
    assert.equal(await cards.first().getAttribute("data-project"), "silent-gavel");
    await search.fill("nothing matches this");
    assert.equal(await cards.count(), 0);
    await page.getByRole("button", { name: "Show everything" }).click();
    assert.equal(await cards.count(), 27);
    assert.equal(await page.evaluate(() => document.activeElement.id), "project-search");

    const footer = page.locator("footer");
    for (const [handle, url] of [
      ["@MidnightNtwrk", "https://x.com/MidnightNtwrk"],
      ["@IOHK_Charles", "https://x.com/IOHK_Charles"],
      ["@midnightntwrk", "https://github.com/midnightntwrk"],
      ["@CharlesHoskinson", "https://github.com/CharlesHoskinson"],
    ]) {
      const credit = footer.getByRole("link", { name: handle, exact: true });
      assert.equal(await credit.isVisible(), true);
      assert.equal(await credit.getAttribute("href"), url);
    }
    await footer.screenshot({ path: path.join(previews, "hub-credits.png") });
    await verifyDonationCopy(page, "copy-feedback");
    for (const summary of await page.locator(".wallet summary").all()) {
      await summary.click();
    }
    await page.locator(".wallet details img").evaluateAll((images) => Promise.all(images.map((image) => image.decode())));
    assert.deepEqual(errors, []);
    console.log("Desktop: 27 entries, keyboard skip link, combined filters, footer credits, and all tip addresses verified.");

    const apps = await context.newPage();
    apps.on("pageerror", (error) => errors.push(error.message));
    const links = await page.locator(".app-links .button").evaluateAll((nodes) =>
      nodes.map((node) => node.href).filter((href) => href.startsWith(location.origin)));
    assert.equal(links.length, 22);
    for (const link of links) {
      const response = await apps.goto(link);
      assert.equal(response.status(), 200, link);
      assert.equal(await apps.getByRole("heading", { level: 1 }).count(), 1, link);
      const missing = await apps.getByRole("heading", { name: /^This preview has no / }).count();
      if (process.env.HUB_EXPECT_COMPILED_SIMULATORS) assert.equal(missing, 0, link);
    }
    await apps.close();
    assert.deepEqual(errors, []);
    console.log("Every app and tool on the hub opens.");

    // The 3D scene needs a graphics chip, so this browser is told to draw it in software.
    const drawn = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
    try {
      const night = await drawn.newPage({ viewport: { width: 960, height: 600 }, reducedMotion: "reduce" });
      night.on("pageerror", (error) => errors.push(error.message));
      await night.goto(origin + "?world=on");
      await night.locator(".world-ready").waitFor({ timeout: 60000 });
      assert.equal(await night.locator(".walk .app").count(), await night.locator(".rail a").count());
      await night.locator("#silent-gavel").scrollIntoViewIfNeeded();
      await night.waitForTimeout(1500);
      await night.screenshot({ path: path.join(previews, "hub-scene.png") });
      await night.getByRole("button", { name: "See them all at once" }).click();
      assert.equal(await night.locator(".walk").count(), 0);
      assert.equal(await night.getByRole("button", { name: "Play motion" }).isVisible(), true);
      await night.goto(origin + "android-prover/?world=on");
      await night.locator("#hero.ready").waitFor();
      await night.evaluate(() => scrollTo({ top: document.querySelector("#hero").offsetHeight - innerHeight, behavior: "instant" }));
      await night.locator('#hero[data-part="proof"]').waitFor();
      await night.screenshot({ path: path.join(previews, "android-prover-3d.png") });
      assert.deepEqual(errors, []);
    } finally {
      await drawn.close();
    }
    console.log("3D: one stop for each app, the list view swaps in, the prover's phone ends on its proof, and no errors.");

    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const extents = await page.evaluate(() => ({
        inner: window.innerWidth,
        page: document.documentElement.scrollWidth,
        wallet: [...document.querySelectorAll(".wallet code")].map((node) => node.scrollWidth <= node.clientWidth),
      }));
      assert.equal(extents.page, extents.inner, "No horizontal overflow at " + width);
      assert.ok(extents.wallet.every(Boolean), "Wallet addresses must fit at " + width);
    }
    console.log("Layout: 320, 390, 768, 1024, and 1440px without horizontal overflow or truncated addresses.");

    const mobile = await browser.newContext({
      viewport: { width: 390, height: 970 },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 1,
      reducedMotion: "reduce",
    });
    const phone = await mobile.newPage();
    await phone.goto(origin, { waitUntil: "networkidle" });
    await phone.screenshot({ path: path.join(previews, "hub-mobile.png") });
    await phone.getByRole("link", { name: "Get the Android prover" }).tap();
    assert.equal(await phone.evaluate(() => location.hash), "#android-prover");
    const phoneAndroid = phone.getByRole("article", { name: "Midnight Prover for Android" });
    await phoneAndroid.locator("img").evaluate((image) => image.decode());
    await phoneAndroid.screenshot({ path: path.join(previews, "android-prover-mobile.png") });
    await phoneAndroid.getByRole("link", { name: "Explore Midnight Prover" }).tap();
    await phone.getByRole("link", { name: "Set it up" }).tap();
    assert.equal(new URL(phone.url()).hash, "#setup");
    assert.equal(await phone.locator("#endpoint").innerText(), "http://127.0.0.1:6300");
    assert.ok(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await phone.screenshot({ path: path.join(previews, "midnight-prover-launch-mobile.png"), fullPage: true });
    await phone.goto(origin);
    await phone.getByRole("link", { name: "Browse the apps" }).tap();
    assert.equal(await phone.evaluate(() => location.hash), "#catalogue");
    await phone.getByRole("button", { name: "Try in browser", exact: true }).tap();
    assert.equal(await phone.locator("[data-project]:visible").count(), 24);
    console.log("Mobile: navigation and touch filtering verified.");

    await page.getByRole("link", { name: "ideas directory", exact: true }).click();
    const directory = new URL("ideas/", origin).href;
    assert.equal(page.url(), directory);
    const routes = await page.locator(".idea-card").evaluateAll((links) => links.map((link) => link.href));
    assert.equal(new Set(routes).size, projects.length);
    await page.screenshot({ path: path.join(previews, "midnight-ideas-desktop.png"), fullPage: true });
    await phone.setViewportSize({ width: 320, height: 850 });
    await phone.goto(directory);
    await phone.screenshot({ path: path.join(previews, "midnight-ideas-mobile.png"), fullPage: true });
    for (const route of routes) {
      const response = await page.goto(route);
      assert.equal(response.status(), 200, route);
      assert.equal(await page.getByRole("heading", { level: 1 }).count(), 1, route);
      const run = page.getByRole("button", { name: "Run scenario" });
      if (await run.count()) {
        await run.click();
        assert.ok((await page.locator("#outcome").innerText()).length > 0, route);
      } else {
        assert.equal(await page.getByRole("heading", { name: "What you can try today" }).isVisible(), true, route);
      }
      await phone.goto(route);
      assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth), 320, route);
    }
    await page.goto(directory + "dust-planner/");
    await page.getByRole("link", { name: "Open DUST Planner" }).click();
    assert.equal(page.url(), directory + "dust-planner/planner/");
    assert.equal(await page.locator("#planner").isVisible(), true);

    const auctionPage = directory + "silent-gavel/";
    await page.goto(auctionPage);
    await page.locator(".lot img").evaluate((image) => image.decode());
    await page.screenshot({ path: path.join(previews, "silent-gavel-desktop.png"), fullPage: true });
    const amount = page.getByLabel("Your bid");
    await amount.fill("99");
    await page.getByRole("button", { name: "Review bid" }).click();
    await page.getByRole("button", { name: "Edit bid" }).click();
    await amount.fill("100");
    await page.getByRole("button", { name: "Review bid" }).click();
    assert.match(await page.locator("#bid-review").innerText(), /100 demo credits/);
    await page.getByRole("button", { name: "Confirm demo bid" }).click();
    assert.equal(await page.locator("#bid-count").innerText(), "3");
    await page.getByRole("button", { name: "Close demo auction" }).click();
    assert.equal(await page.locator("#auction-outcome").innerText(), "Winning bid reference: SG-03.");
    await page.getByRole("button", { name: "Reset demo" }).click();
    assert.equal(await page.locator("#bid-count").innerText(), "2");
    assert.equal(await page.locator("#auction-outcome").innerText(), "");

    await phone.goto(auctionPage);
    await phone.locator(".lot img").evaluate((image) => image.decode());
    assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth), 320);
    await phone.screenshot({ path: path.join(previews, "silent-gavel-mobile.png"), fullPage: true });
    await page.getByRole("link", { name: "Run the compiled simulator locally" }).waitFor();
    const openSimulator = page.getByRole("link", { name: "Open compiled simulator" });
    if (process.env.HUB_EXPECT_COMPILED_SIMULATORS || await openSimulator.count()) {
      await openSimulator.click();
      await page.waitForURL(auctionPage + "simulator/");
      await page.getByRole("button", { name: "Seal my bid", disabled: false }).waitFor();
      await page.getByLabel("Your bid, in demo credits").fill("92");
      await page.getByRole("button", { name: "Seal my bid" }).click();
      await page.getByText("Your 92 is sealed.").waitFor();
      assert.equal(await page.locator("#paddles li").count(), 5);
      await page.screenshot({ path: path.join(previews, "silent-gavel-hosted-simulator.png"), fullPage: true });
      console.log("Silent Gavel Pages: compiled runtime loaded and committed a bid under the project subpath.");
    }
    const passportPage = directory + "nightpass/";
    await page.goto(passportPage);
    await page.getByRole("link", { name: "NightAttest testnet evidence" }).waitFor();
    const openPassport = page.getByRole("link", { name: "Open compiled simulator" });
    if (process.env.HUB_EXPECT_COMPILED_SIMULATORS || await openPassport.count()) {
      await openPassport.click();
      await page.waitForURL(passportPage + "simulator/");
      await page.getByRole("button", { name: "Get a pass", disabled: false }).click();
      await page.getByRole("status").filter({ hasText: "It works for two nights" }).waitFor();
      assert.equal(await page.locator("#active").innerText(), "1");
      await page.screenshot({ path: path.join(previews, "nightpass-hosted-simulator.png"), fullPage: true });
      console.log("NightPass Pages: compiled runtime registered an expiring credential under the project subpath.");
    }
    console.log("Ideas Pages: all " + projects.length + " routes, synthetic exercises, DUST Planner and the Silent Gavel desktop/mobile flow verified.");

    await page.goto(origin);
    await page.getByRole("link", { name: "Open NightSage", exact: true }).click();
    await page.getByRole("link", { name: "Try the session demo" }).click();
    await page.getByRole("button", { name: "Use sample NightPass" }).waitFor();
    const sessionRequests = [];
    const trackSession = (request) => sessionRequests.push(request.url());
    page.on("request", trackSession);
    await page.getByRole("button", { name: "Use sample NightPass" }).click();
    await page.getByRole("button", { name: "Simulate access and pass" }).click();
    await page.getByLabel("Proposed privacy mode").selectOption("Sealed");
    await page.getByRole("button", { name: "Start simulated chat" }).click();
    const sample = "This sample prompt is excluded from the receipt";
    await page.getByLabel("Sample prompt", { exact: true }).fill(sample);
    await page.getByRole("button", { name: "Send demo prompt" }).click();
    assert.ok((await page.getByRole("log").innerText()).includes(sample));
    await page.getByRole("button", { name: "End session" }).click();
    assert.equal(await page.locator("#messages").textContent(), "");
    const saved = page.waitForEvent("download");
    await page.getByRole("button", { name: "Save example receipt" }).click();
    const receipt = JSON.parse(fs.readFileSync(await (await saved).path(), "utf8"));
    assert.equal(receipt.kind, "nightsage-local-example");
    assert.equal(receipt.terms.mode, "Sealed");
    assert.equal(receipt.digest, createHash("sha256").update(JSON.stringify(receipt.terms)).digest("hex"));
    assert.equal(JSON.stringify(receipt).includes(sample), false);
    assert.deepEqual(sessionRequests, []);
    page.off("request", trackSession);
    await page.screenshot({ path: path.join(previews, "nightsage-receipt.png"), fullPage: true });
    console.log("NightSage Pages: transcript clearing, local receipt integrity and no network calls during the demo verified.");

    await verifyBlackBox(page, phone, origin);

    const rejected = await browser.newContext();
    await rejected.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText: () => Promise.reject(new DOMException("Clipboard denied", "NotAllowedError")) },
      });
    });
    const fallback = await rejected.newPage();
    await fallback.goto(origin);
    await fallback.getByRole("button", { name: "Copy address for the USDC tip" }).click();
    assert.equal(await fallback.evaluate(() => window.getSelection().toString()), await fallback.locator("#usdc-address").innerText());
    assert.match(await fallback.locator("#copy-feedback").innerText(), /address selected/);

    const staticContext = await browser.newContext({ javaScriptEnabled: false });
    const staticPage = await staticContext.newPage();
    await staticPage.goto(origin);
    assert.equal(await staticPage.locator("[data-project]:visible").count(), 27);
    assert.equal(await staticPage.locator(".wallet code:visible").count(), 4);
    assert.equal(await staticPage.locator("#catalogue-filters").isVisible(), false);
    assert.equal(await staticPage.locator("#viewer-tabs").isVisible(), false);
    assert.equal(await staticPage.getByRole("link", { name: "Download for Windows" }).isVisible(), true);
    await staticPage.getByRole("link", { name: "Explore Midnight Prover" }).click();
    assert.equal(await staticPage.getByRole("heading", { name: "Mainnet live on Android" }).isVisible(), true);
    await staticPage.locator(".still").evaluate((image) => image.decode());
    assert.equal(await staticPage.locator(".address code:visible").count(), 4);
    console.log("Fallbacks: blocked clipboard selects the complete address. The catalogue and addresses render without JavaScript.");
  } finally {
    await browser.close();
    server.close();
  }
}

verify().catch((error) => {
  console.error(error);
  server.close();
  process.exitCode = 1;
});
