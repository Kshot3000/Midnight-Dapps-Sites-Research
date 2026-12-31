// The page itself with real proofs: three browsers, one test wallet behind all
// of them, on the public Preview testnet. The wallet stands in for an extension
// and answers through the same connector, so this covers everything but the
// extension's own windows. Run `npm run build` in the app's folder first.
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { environment, openWallet } from "./network.mjs";

const PAYS = ["58,000", "71,500", "64,000"];

/** Runs in the page: a wallet whose answers come from this script. */
function standIn() {
  const pack = (bytes) => { let text = ""; for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768)); return btoa(text); };
  const unpack = (text) => Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0));
  const plain = (name) => (...args) => globalThis.testWallet(name, args);
  const api = Object.fromEntries(["getConfiguration", "getShieldedAddresses", "balanceUnsealedTransaction", "submitTransaction"].map((name) => [name, plain(name)]));
  api.getProvingProvider = async (material) => {
    const send = async (name, preimage, location, binding) => {
      const files = (await Promise.all([material.getZKIR(location), material.getProverKey(location), material.getVerifierKey(location)])).map(pack);
      return globalThis.testWallet(name, [pack(preimage), location, binding === undefined ? null : String(binding), files]);
    };
    return { check: (preimage, location) => send("check", preimage, location), prove: async (preimage, location, binding) => unpack(await send("prove", preimage, location, binding)) };
  };
  globalThis.midnight = { test: { name: "Test wallet", apiVersion: "4.1.0", connect: async () => api } };
}

export async function runPage({ api }) {
  const { chromium } = await import("../node_modules/playwright/index.mjs");
  const { preview } = await import("../node_modules/vite/dist/node/index.js");
  const shots = process.env.UNDERPAID_SCREENSHOTS;
  if (shots) await mkdir(shots, { recursive: true });
  const bytes = (text) => new Uint8Array(Buffer.from(text, "base64"));
  let queue = Promise.resolve();
  const answer = async (name, args) => {
    if (name !== "check" && name !== "prove") return api[name](...args);
    const [preimage, location, binding, files] = args;
    const [zkir, prover, verifier] = files.map(bytes);
    const provider = await api.getProvingProvider({ getZKIR: async () => zkir, getProverKey: async () => prover, getVerifierKey: async () => verifier });
    if (name === "check") return provider.check(bytes(preimage), location);
    return Buffer.from(await provider.prove(bytes(preimage), location, binding === null ? undefined : BigInt(binding))).toString("base64");
  };
  // One wallet cannot build two payments at once.
  const testWallet = (name, args) => { const result = queue.then(() => answer(name, args)); queue = result.catch(() => {}); return result; };

  const server = await preview({ root: new URL("..", import.meta.url).pathname, preview: { host: "127.0.0.1", port: 0 } });
  const url = `http://127.0.0.1:${server.httpServer.address().port}/`;
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, ...(process.env.HTTPS_PROXY && { proxy: { server: process.env.HTTPS_PROXY, bypass: "127.0.0.1" } }) });
  const steps = [];
  const step = async (text, work) => { const started = Date.now(); const result = await work(); steps.push({ step: text, seconds: Math.round((Date.now() - started) / 1000) }); console.log(`✓ ${text} (${steps.at(-1).seconds} s)`); return result; };
  try {
    const people = [];
    for (const pay of PAYS) {
      const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2, reducedMotion: "reduce" });
      await context.exposeFunction("testWallet", testWallet);
      await context.addInitScript(standIn);
      const page = await context.newPage();
      page.setDefaultTimeout(240_000);
      page.on("pageerror", (error) => console.log("page error", error.message));
      page.on("console", (message) => { if (["error", "warning"].includes(message.type())) console.log(message.text().slice(0, 1500)); });
      people.push({ page, pay });
    }
    const press = (page, name) => page.getByRole("button", { name, exact: true }).click();
    const [first] = people;
    await first.page.goto(url);
    await step("group started from the page", async () => { await press(first.page, "Start the group"); await first.page.getByRole("heading", { name: "Seal your pay" }).waitFor(); await first.page.waitForURL(/#group=/); });
    const link = first.page.url();
    for (const [index, { page, pay }] of people.entries()) {
      if (index) await page.goto(link);
      await step(`browser ${index + 1} joined`, async () => {
        await page.getByLabel("Your pay in USD").fill(pay);
        await press(page, "Seal my pay");
        await page.getByRole("heading", { name: "Invite the others" }).waitFor();
      });
    }
    if (shots) await first.page.screenshot({ path: `${shots}/real-group.png`, fullPage: true });
    await step("list closed", async () => { await press(first.page, "Close the list"); await first.page.getByRole("heading", { name: "Say your envelope’s name" }).waitFor(); });
    for (const [index, { page }] of people.entries()) {
      await step(`browser ${index + 1} added their pay`, async () => {
        await press(page, "Everyone’s here, add my pay");
        await page.getByRole("heading", { name: index === people.length - 1 ? "The average is open" : "Waiting for the others" }).waitFor();
      });
    }
    await first.page.getByRole("heading", { name: "You’re paid 10% less than average" }).waitFor();
    await step("browser 1 opened the average on the network and spoke up", async () => {
      await press(first.page, "Add mine without my name: at least 10% under the average");
      await first.page.getByText("Counted. Nobody can tell it was you.").waitFor();
    });
    if (shots) await first.page.screenshot({ path: `${shots}/real-answer.png`, fullPage: true });
    await people[1].page.getByRole("heading", { name: "You’re paid 11% more than average" }).waitFor();
    // Coming back later in the same browser shows the same answer.
    await people[2].page.reload();
    await people[2].page.getByRole("heading", { name: "You’re paid 1% less than average" }).waitFor();
    assert.match(await people[2].page.locator("#claims").innerText(), /1\s+of 3 has proven they’re paid at least 10% under/);
    steps.push({ step: "all three browsers read the same average" });
    await writeFile(new URL(`./last-page-run-${environment.networkId}.json`, import.meta.url), `${JSON.stringify({ network: environment.networkId, date: new Date().toISOString(), steps }, null, 2)}\n`);
    console.log("page done");
  } finally { await browser.close(); await server.close(); }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const wallet = await openWallet();
  await runPage(wallet);
  await wallet.provider.stop();
  process.exit(0);
}
