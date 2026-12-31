// The page itself on the Preview test network. A browser opens the built page and
// connects to a wallet that stands in for Lace or 1AM: it hands each finished
// transaction to the test wallet of network.mjs, which adds the fee and sends it.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { preview } from "vite";
import { fileURLToPath } from "node:url";
import { patient } from "./patient.mjs";

export async function run({ api: wallet }) {
  const api = patient(wallet);
  const root = fileURLToPath(new URL("..", import.meta.url));
  const server = await preview({ root, preview: { host: "127.0.0.1", port: 0 } });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, ...(process.env.HTTPS_PROXY && { proxy: { server: process.env.HTTPS_PROXY, bypass: "127.0.0.1" } }) });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce", deviceScaleFactor: 2 });
    page.on("pageerror", (error) => console.log("page error", error.message));
    page.on("console", (message) => message.type() === "error" && console.log("console", message.text()));
    await page.exposeFunction("balanceForTest", async (tx) => (await api.balanceUnsealedTransaction(tx, { payFees: true })).tx);
    await page.exposeFunction("submitForTest", (tx) => api.submitTransaction(tx));
    await page.addInitScript(() => {
      window.midnight = { test: { name: "test wallet", connect: async () => ({
        getConfiguration: async () => ({ networkId: "preview" }),
        balanceUnsealedTransaction: async (tx) => ({ tx: await window.balanceForTest(tx) }),
        submitTransaction: (tx) => window.submitForTest(tx),
      }) } };
    });
    const started = Date.now();
    const seen = async (selector, text) => { await page.waitForSelector(selector, { timeout: 420_000 }); console.log(`✓ ${text} (${Math.round((Date.now() - started) / 1000)} s)`); };
    await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/`);
    await page.waitForSelector("#apply:enabled");
    await page.click("text=Midnight test network");
    await page.click("text=Connect Test wallet");
    await page.waitForSelector("#post:enabled");
    await page.fill("#advert", "Garden flat on Hope Street");
    await page.fill("#rent", "1200");
    await page.click("#post");
    await seen("#building:visible", "home posted from the page");
    await page.fill("#pay", "3599");
    await page.click("#apply");
    await seen("#status.bad:visible", "too little pay was refused in the page");
    assert.match(await page.textContent("#status"), /income is below/);
    await page.fill("#pay", "3600");
    await page.click("#apply");
    await seen("#step-wait:visible", "applied from the page");
    await page.locator(".own button").click();
    await seen("#step-introduce:visible", "invited from the page");
    // A reload has to find the same home, pass and landlord's key again.
    await page.reload();
    await page.waitForSelector("#step-introduce:visible", { timeout: 60_000 });
    await page.click("text=Connect Test wallet");
    await page.waitForSelector("text=connected on Preview");
    await page.fill("#contact", "555-0199");
    await page.click("#introduce");
    await seen("#step-done:visible", "introduced from the page");
    assert.match(await page.textContent(".own .met"), /Jordan Ellis 555-0199/);
    if (process.env.RENTERSPASS_SCREENSHOTS) await page.locator("#try").screenshot({ path: `${process.env.RENTERSPASS_SCREENSHOTS}/testnet.png` });
    return page.url();
  } finally { await browser.close(); await server.close(); }
}
