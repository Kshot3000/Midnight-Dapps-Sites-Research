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
  for (const network of ["cardano", "bitcoin", "usdc"]) {
    const id = network + "-address";
    const address = await page.locator("#" + id).innerText();
    await page.locator('[data-copy="' + id + '"]').click();
    await page.waitForFunction((id) => document.getElementById(id).textContent.endsWith("address copied."), feedbackId);
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), address);
  }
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
  assert.equal(await desktop.getByRole("link", { name: "Explore BlackBox", exact: true }).getAttribute("href"), "./blackbox/");
  const feature = desktop.getByRole("region", { name: "BlackBox", exact: true });
  assert.match(await feature.innerText(), /Simulated demo · Preview testnet design/i);
  await feature.locator("img").evaluate((image) => image.decode());
  await feature.screenshot({ path: path.join(previews, "blackbox-hub-feature.png") });
  await feature.getByRole("link", { name: "Open BlackBox simulator" }).click();
  await desktop.waitForURL(appUrl);
  await desktop.getByLabel("Sample credential").waitFor();
  await desktop.screenshot({ path: path.join(previews, "blackbox-reporter-desktop.png"), fullPage: true });

  await phone.setViewportSize({ width: 320, height: 850 });
  await phone.goto(new URL("ideas/", origin).href);
  const directoryDemo = phone.getByRole("region", { name: "BlackBox", exact: true });
  assert.match(await directoryDemo.innerText(), /Simulated demo · Preview testnet design/i);
  await directoryDemo.getByRole("link", { name: "Open BlackBox simulator" }).tap();
  await phone.waitForURL(appUrl);
  const credential = phone.getByLabel("Sample credential");
  await credential.waitFor();
  const png = Buffer.from(await phone.evaluate(async () => {
    const { sampleImage } = await import("./evidence.mjs");
    return Array.from(new Uint8Array(await (await sampleImage()).arrayBuffer()));
  }));
  const network = [];
  const errors = [];
  const collect = (request) => network.push(request.url());
  const collectError = (error) => errors.push(error.message);
  phone.on("request", collect);
  phone.on("pageerror", collectError);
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
  await phone.screenshot({ path: path.join(previews, "blackbox-sealed-receipt-mobile.png"), fullPage: true });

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
  await phone.screenshot({ path: path.join(previews, "blackbox-monitor-mobile.png"), fullPage: true });

  await role(phone, "Investigator Portal");
  assert.match(await phone.locator(".policy").innerText(), /policy-enforced/);
  await click(phone, "Decrypt sample evidence locally");
  const images = phone.locator("#decrypted-images img");
  await images.first().waitFor();
  assert.equal(await images.count(), 3);
  await images.first().evaluate((image) => image.decode());
  await phone.screenshot({ path: path.join(previews, "blackbox-investigator-mobile.png"), fullPage: true });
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

    assert.equal(await cards.count(), 11);
    assert.equal(await page.locator("#result-count").innerText(), "Showing 11 of 11 projects");
    await page.screenshot({ path: path.join(previews, "sol-1-desktop.png") });
    await page.keyboard.press("Tab");
    assert.equal(await page.evaluate(() => document.activeElement.className), "skip-link");
    await page.keyboard.press("Enter");
    assert.equal(await page.evaluate(() => document.activeElement.id), "main");

    await page.getByRole("link", { name: "Get the Android app" }).click();
    assert.equal(await page.evaluate(() => location.hash), "#android-prover");
    const android = page.getByRole("region", { name: "Midnight Prover for Android" });
    const launch = android.getByRole("link", { name: "Explore Midnight Prover" });
    assert.equal(await launch.getAttribute("href"), "./android-prover/");
    assert.equal(await launch.getAttribute("aria-describedby"), "android-install-note");
    await android.getByText("Mainnet release in verification.", { exact: false }).waitFor();
    await android.locator("img").evaluate((image) => image.decode());
    await android.screenshot({ path: path.join(previews, "android-prover-desktop.png") });
    const launchPage = await context.newPage();
    await launchPage.emulateMedia({ reducedMotion: "reduce" });
    await launchPage.goto(new URL(await launch.getAttribute("href"), origin).href);
    assert.equal(await launchPage.getByRole("heading", { name: "Midnight Prover", exact: true }).count(), 1);
    await launchPage.locator(".hero-art img").evaluate((image) => image.decode());
    await launchPage.locator(".chip img").evaluate((image) => image.decode());
    await launchPage.getByRole("link", { name: "Mainnet release in verification" }).click();
    assert.equal(new URL(launchPage.url()).hash, "#release");
    assert.equal(await launchPage.locator('a[href$=".apk"]').count(), 0);
    await launchPage.locator(".captures img").evaluateAll((images) => Promise.all(images.map((image) => image.decode())));
    await launchPage.getByRole("button", { name: "Lattice", exact: true }).click();
    assert.equal(await launchPage.locator("#field-equation").innerText(), "m(2, 0) + n(1, 1)");
    const backdrop = launchPage.locator("#floating-curves");
    const stillFrame = await backdrop.evaluate((canvas) => canvas.toDataURL());
    await launchPage.getByRole("button", { name: "Play motion" }).click();
    await launchPage.waitForFunction((previous) => document.getElementById("floating-curves").toDataURL() !== previous, stillFrame);
    assert.equal(await launchPage.locator(".signal-in").evaluate((signal) => getComputedStyle(signal).animationName), "signal-in");
    await launchPage.getByRole("button", { name: "Pause motion" }).click();
    assert.equal(await launchPage.locator(".signal-in").evaluate((signal) => getComputedStyle(signal).animationName), "none");
    await launchPage.getByRole("button", { name: "Elliptic curve", exact: true }).click();
    assert.equal(await launchPage.locator("#field-equation").innerText(), "y² = x³ − x + 1");
    await launchPage.screenshot({ path: path.join(previews, "midnight-prover-launch-desktop.png"), fullPage: true });
    await verifyDonationCopy(launchPage, "copy-status");
    await launchPage.close();
    console.log("Android Prover: hero navigation, launch page link, release status and emulator screenshot verified.");

    await page.getByRole("link", { name: "Explore Proof Station" }).click();
    assert.equal(await page.evaluate(() => location.hash), "#proof-station");
    const cpu = page.getByRole("button", { name: "CPU", exact: true });
    const cuda = page.getByRole("button", { name: "NVIDIA CUDA", exact: true });
    assert.equal(await cpu.getAttribute("aria-pressed"), "true");
    assert.equal(await page.locator("#proof-preview-cpu").isVisible(), true);
    assert.equal(await page.locator("#proof-preview-cuda").isVisible(), false);
    await cuda.focus();
    await page.keyboard.press("Space");
    assert.equal(await cuda.getAttribute("aria-pressed"), "true");
    assert.equal(await cpu.getAttribute("aria-pressed"), "false");
    assert.equal(await page.locator("#proof-preview-cpu").isVisible(), false);
    assert.equal(await page.locator("#proof-preview-cuda").isVisible(), true);
    await page.waitForFunction(() => document.querySelector("#proof-preview-cuda img").naturalWidth === 1028);
    await page.screenshot({ path: path.join(previews, "proof-station-cuda.png") });
    await cpu.click();
    assert.equal(await cpu.getAttribute("aria-pressed"), "true");
    await page.waitForFunction(() => document.querySelector("#proof-preview-cpu img").naturalWidth === 1028);
    assert.equal(await page.locator("#proof-preview-cuda").isVisible(), false);
    await page.screenshot({ path: path.join(previews, "proof-station-cpu.png") });
    console.log("Proof Station: hero link, CPU and CUDA screenshots, and keyboard switching verified.");

    const auction = page.locator('[data-project="sealed-bid-auction"]');
    assert.equal(await auction.locator(".primitives").isVisible(), false);
    await auction.locator("summary").click();
    assert.equal(await auction.locator(".primitives").isVisible(), true);
    await auction.locator("summary").click();
    assert.equal(await auction.locator(".primitives").isVisible(), false);

    await page.getByRole("button", { name: "Credentials", exact: true }).click();
    assert.equal(await cards.count(), 3);
    assert.equal(await page.getByRole("button", { name: "Credentials", exact: true }).getAttribute("aria-pressed"), "true");
    const statusFilter = page.getByRole("combobox", { name: "Project status" });
    await statusFilter.selectOption("spec");
    assert.equal(await cards.count(), 1);
    assert.equal(await cards.first().getAttribute("data-project"), "nightattest");
    await page.getByRole("searchbox").fill("sEaLeD");
    assert.equal(await cards.count(), 0);
    assert.equal(await page.locator("#empty-state").isVisible(), true);
    await page.getByRole("button", { name: "Clear filters" }).click();
    assert.equal(await cards.count(), 11);
    assert.equal(await page.evaluate(() => document.activeElement.id), "project-search");
    await page.getByRole("searchbox").fill("sealed-bid");
    assert.equal(await cards.count(), 1);
    assert.equal(await cards.first().getAttribute("data-project"), "sealed-bid-auction");
    await page.getByRole("searchbox").fill("");
    await statusFilter.selectOption("local-tool");
    assert.equal(await cards.count(), 1);
    assert.equal(await cards.first().getAttribute("data-project"), "dust-planner-pro");
    assert.equal(await cards.first().getByRole("link", { name: "Run locally" }).isVisible(), true);
    await statusFilter.selectOption("all");
    assert.equal(await cards.count(), 11);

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
    assert.deepEqual(errors, []);
    console.log("Desktop: 11 cards, keyboard skip link, combined filters, Local tool status, footer credits, and all tip addresses verified.");

    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const expectedImage = width <= 704 ? "eclipse-mobile.webp" : "eclipse.webp";
      await page.waitForFunction((asset) => {
        const image = document.querySelector(".hero-art img");
        return image.complete && image.naturalWidth > 0 && image.currentSrc.endsWith("/" + asset);
      }, expectedImage);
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
    assert.ok((await phone.locator(".hero-art img").evaluate((img) => img.currentSrc)).endsWith("eclipse-mobile.webp"));
    await phone.screenshot({ path: path.join(previews, "sol-1-mobile.png") });
    await phone.getByRole("link", { name: "Get the Android app" }).tap();
    assert.equal(await phone.evaluate(() => location.hash), "#android-prover");
    const phoneAndroid = phone.getByRole("region", { name: "Midnight Prover for Android" });
    await phoneAndroid.locator("img").evaluate((image) => image.decode());
    await phoneAndroid.screenshot({ path: path.join(previews, "android-prover-mobile.png") });
    await phoneAndroid.getByRole("link", { name: "Explore Midnight Prover" }).tap();
    await phone.getByRole("link", { name: "View setup" }).tap();
    assert.equal(new URL(phone.url()).hash, "#setup");
    assert.equal(await phone.locator("#endpoint").innerText(), "http://127.0.0.1:6300");
    assert.ok(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await phone.screenshot({ path: path.join(previews, "midnight-prover-launch-mobile.png"), fullPage: true });
    await phone.goto(origin);
    await phone.getByRole("link", { name: "Explore the catalogue" }).tap();
    assert.equal(await phone.evaluate(() => location.hash), "#catalogue");
    await phone.getByRole("button", { name: "Tools", exact: true }).tap();
    assert.equal(await phone.locator("[data-project]:visible").count(), 5);
    await phone.getByRole("link", { name: "Explore Proof Station", exact: true }).tap();
    assert.equal(await phone.evaluate(() => location.hash), "#proof-station");
    const phoneCuda = phone.getByRole("button", { name: "NVIDIA CUDA", exact: true });
    await phoneCuda.tap();
    assert.equal(await phoneCuda.getAttribute("aria-pressed"), "true");
    await phone.waitForFunction(() => document.querySelector("#proof-preview-cuda img").naturalWidth === 1028);
    await phone.screenshot({ path: path.join(previews, "proof-station-mobile.png") });
    console.log("Mobile: hero image, navigation, touch filtering, and CUDA preview verified.");

    await page.getByRole("link", { name: "All ideas", exact: true }).click();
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
      await page.getByRole("button", { name: "Create auction" }).click();
      await page.getByRole("status").filter({ hasText: "Auction created" }).waitFor();
      await page.getByRole("button", { name: "Bidder", exact: true }).click();
      await page.getByLabel("Bid in demo credits").fill("92");
      await page.getByRole("button", { name: "Commit demo bid" }).click();
      await page.getByRole("status").filter({ hasText: "Bid commitment recorded" }).waitFor();
      assert.equal(await page.locator("#count").innerText(), "1 / 8");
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
      await page.getByRole("button", { name: "Holder", exact: true }).click();
      await page.getByRole("button", { name: "Create simulated passport" }).click();
      const commitment = await page.getByLabel("Commitment to share with issuer").inputValue();
      assert.match(commitment, /^[0-9a-f]{64}$/);
      await page.getByRole("button", { name: "Issuer", exact: true }).click();
      await page.getByRole("button", { name: "Use holder commitment" }).click();
      await page.getByLabel("Expires at epoch").fill("2");
      await page.getByRole("button", { name: "Register commitment" }).click();
      await page.getByRole("status").filter({ hasText: "Commitment registered" }).waitFor();
      assert.equal(await page.locator("#active").innerText(), "1");
      await page.screenshot({ path: path.join(previews, "nightpass-hosted-simulator.png"), fullPage: true });
      console.log("NightPass Pages: compiled runtime registered an expiring credential under the project subpath.");
    }
    console.log("Ideas Pages: all " + projects.length + " routes, synthetic exercises, DUST Planner and the Silent Gavel desktop/mobile flow verified.");

    await page.goto(origin);
    await page.getByRole("link", { name: "Explore NightSage", exact: true }).click();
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
    await fallback.getByRole("button", { name: "Copy address for the USDC donation" }).click();
    assert.equal(await fallback.evaluate(() => window.getSelection().toString()), await fallback.locator("#usdc-address").innerText());
    assert.match(await fallback.locator("#copy-feedback").innerText(), /address selected/);

    const staticContext = await browser.newContext({ javaScriptEnabled: false });
    const staticPage = await staticContext.newPage();
    await staticPage.goto(origin);
    assert.equal(await staticPage.locator("[data-project]:visible").count(), 11);
    assert.equal(await staticPage.locator(".wallet code:visible").count(), 3);
    assert.equal(await staticPage.locator("#catalogue-filters").isVisible(), false);
    assert.equal(await staticPage.locator("#proof-preview-cpu").isVisible(), true);
    assert.equal(await staticPage.locator("#proof-modes").isVisible(), false);
    assert.equal(await staticPage.getByRole("link", { name: "Download Windows x64 ZIP" }).isVisible(), true);
    await staticPage.getByRole("link", { name: "Explore Midnight Prover" }).click();
    assert.equal(await staticPage.getByRole("link", { name: "Mainnet release in verification" }).isVisible(), true);
    await staticPage.locator(".chip img").evaluate((image) => image.decode());
    assert.equal(await staticPage.locator(".address code:visible").count(), 3);
    console.log("Fallbacks: blocked clipboard selects the complete address. The catalogue, addresses, and CPU preview render without JavaScript.");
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
