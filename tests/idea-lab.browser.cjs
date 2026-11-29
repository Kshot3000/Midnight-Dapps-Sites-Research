const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { chromium } = require("playwright");

const root = path.resolve(__dirname, "..");
const preview = path.resolve(process.argv[2] || "idea-lab-previews");
const labPath = "/apps/idea-lab/";
const files = new Map([
  [labPath, "apps/idea-lab/index.html"],
  [labPath + "lab.css", "apps/idea-lab/lab.css"],
  [labPath + "lab.mjs", "apps/idea-lab/lab.mjs"],
  [labPath + "projects.mjs", "apps/idea-lab/projects.mjs"],
]);
const mime = { ".html": "text/html", ".css": "text/css", ".mjs": "text/javascript" };
const server = http.createServer((request, response) => {
  const target = files.get(new URL(request.url, "http://localhost").pathname);
  if (!target) {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, { "Content-Type": mime[path.extname(target)] + "; charset=utf-8" });
  fs.createReadStream(path.join(root, target)).pipe(response);
});

async function verify() {
  const { projects } = await import("../apps/idea-lab/projects.mjs");
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const home = "http://127.0.0.1:" + server.address().port + labPath;
  const browser = await chromium.launch();
  try {
    fs.mkdirSync(preview, { recursive: true });
    const desktop = await browser.newPage({ viewport: { width: 1440, height: 1050 } });
    await desktop.goto(home);
    const sidebar = desktop.getByRole("navigation", { name: "Projects" });
    await sidebar.getByRole("link", { name: "Silent Gavel" }).waitFor();
    assert.equal(await sidebar.getByRole("link").count(), projects.length);
    await desktop.getByRole("link", { name: "Run the compiled simulator locally" }).waitFor();
    const run = desktop.getByRole("button", { name: "Run scenario" });
    const result = desktop.getByRole("status");
    await run.click();
    assert.match(await result.innerText(), /Scenario passed.*Winning bid reference: SG-02/s);
    await desktop.getByLabel("Scenario").selectOption({ label: "Bidding is still open" });
    assert.equal(await result.innerText(), "");
    await run.focus();
    await desktop.keyboard.press("Enter");
    assert.match(await result.innerText(), /Scenario stopped.*auction must close/s);
    await desktop.screenshot({ path: path.join(preview, "idea-lab-desktop.png"), fullPage: true });

    await sidebar.getByRole("link", { name: "NightPass", exact: true }).click();
    const nightpass = desktop.getByRole("link", { name: "Run the NightPass simulator locally" });
    assert.match(await nightpass.getAttribute("href"), /apps\/nightpass\/README\.md$/);
    assert.match(await desktop.getByRole("link", { name: "NightAttest testnet evidence" }).getAttribute("href"), /\/pull\/117$/);
    assert.equal(await run.isVisible(), false);
    assert.equal(await desktop.evaluate(() => document.activeElement.id), "project");
    await sidebar.getByRole("link", { name: "DUST Planner Pro", exact: true }).click();
    assert.equal(await desktop.getByRole("link", { name: "Open the existing DUST Planner" }).getAttribute("href"), "../dust-planner/index.html");

    const mobile = await browser.newPage({ viewport: { width: 360, height: 850 }, isMobile: true, hasTouch: true });
    await mobile.goto(home + "#moonshroud");
    await mobile.getByRole("heading", { name: "Moonshroud Browser" }).waitFor();
    await mobile.getByLabel("Project", { exact: true }).selectOption("nightward");
    await mobile.getByRole("heading", { name: "NightWard", exact: true }).waitFor();
    await mobile.getByLabel("Scenario").selectOption({ label: "Consent revoked" });
    await mobile.getByRole("button", { name: "Run scenario" }).tap();
    assert.match(await mobile.getByRole("status").innerText(), /Consent is inactive/);
    assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth), 360);
    await mobile.screenshot({ path: path.join(preview, "idea-lab-mobile.png"), fullPage: true });
    console.log("Ideas Lab browser check passed at desktop and mobile widths.");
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
