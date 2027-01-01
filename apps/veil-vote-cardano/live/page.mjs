// The page itself on the Preview testnet: a browser opens the built page, and a
// wallet that stands in for Lace or 1AM hands each finished transaction to the
// test wallet of network.mjs, which adds the fee and sends it.
// Run `npm run build` in the app's folder first. VEILVOTE_SCREENSHOTS keeps pictures.
import { pathToFileURL } from "node:url";
import { openWallet } from "./network.mjs";

export async function votePage({ api }, choices = ["Yes"]) {
  const { chromium } = await import("../node_modules/playwright/index.mjs");
  const { preview } = await import("../node_modules/vite/dist/node/index.js");
  const server = await preview({ root: new URL("..", import.meta.url).pathname, preview: { host: "127.0.0.1", port: 0 } });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, ...(process.env.HTTPS_PROXY && { proxy: { server: process.env.HTTPS_PROXY, bypass: "127.0.0.1" } }) });
  const ballots = [];
  try {
    for (const choice of choices) {
      const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2, reducedMotion: "reduce" });
      page.setDefaultTimeout(300_000);
      page.on("pageerror", (error) => console.log("page error", error.message));
      page.on("console", (message) => { if (["error", "warning"].includes(message.type())) console.log(message.text().slice(0, 800)); });
      await page.exposeFunction("balanceForTest", async (tx) => (await api.balanceUnsealedTransaction(tx, { payFees: true })).tx);
      await page.exposeFunction("submitForTest", (tx) => api.submitTransaction(tx));
      await page.addInitScript(() => {
        globalThis.midnight = { test: { name: "Test wallet", connect: async () => ({
          getConfiguration: async () => ({ networkId: "preview" }),
          balanceUnsealedTransaction: async (tx) => ({ tx: await globalThis.balanceForTest(tx) }),
          submitTransaction: (tx) => globalThis.submitForTest(tx),
        }) } };
      });
      await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/`);
      await page.getByRole("button", { name: "Connect Test wallet" }).click();
      await page.locator("#real-booth").getByText(choice, { exact: true }).click();
      const started = Date.now();
      await page.getByRole("button", { name: "Seal it and send it" }).click();
      await page.getByText("Making the proof in your browser.").waitFor();
      const loaded = Date.now();
      await page.getByText("Approve the fee in your wallet.").waitFor();
      const proven = Date.now();
      await page.locator("#real-mine").waitFor();
      ballots.push(await page.locator("#real-mine").innerText());
      console.log(`✓ voted ${choice} from the page: ballot ${ballots.at(-1)} (prepared ${Math.round((loaded - started) / 1000)} s, proof ${Math.round((proven - loaded) / 1000)} s, network ${Math.round((Date.now() - proven) / 1000)} s)`);
      if (process.env.VEILVOTE_SCREENSHOTS) await page.locator("#real").screenshot({ path: `${process.env.VEILVOTE_SCREENSHOTS}/real-vote-${ballots.length}.png` });
      await page.close();
    }
  } finally { await browser.close(); await server.close(); }
  return ballots;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const wallet = await openWallet();
  await votePage(wallet, process.argv.slice(2).length ? process.argv.slice(2) : undefined);
  await wallet.provider.stop();
  process.exit(0);
}
