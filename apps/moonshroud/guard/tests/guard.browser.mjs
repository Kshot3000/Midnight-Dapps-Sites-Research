// Installs the built extension in a real Chromium and runs it against a page
// with a recording wallet. "received" is everything that reached the wallet.
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { after, afterEach, before, test } from "node:test";
import { chromium } from "playwright";
import { encodeAddress } from "../src/lib/address.mjs";
import { serveDemo } from "../scripts/serve-demo.mjs";
import { contractCall } from "./samples.mjs";

const dist = fileURLToPath(new URL("../dist", import.meta.url));
const PORT = 4179;
const SITE = `http://localhost:${PORT}/`;
const NIGHT = "0".repeat(64);
const friend = encodeAddress("unshielded", "preview", new Uint8Array(32).fill(5));
const thief = encodeAddress("unshielded", "preview", new Uint8Array(32).fill(99));
let server; let context; let profile; let home; let beforeSetup;

before(async () => {
  server = await serveDemo(PORT);
  profile = await mkdtemp(join(tmpdir(), "moonshroud-"));
  context = await chromium.launchPersistentContext(profile, {
    channel: process.env.CHROMIUM_PATH ? undefined : "chromium", executablePath: process.env.CHROMIUM_PATH, headless: true,
    args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`],
  });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker");
  home = worker.url().replace("worker.mjs", "");
  // Before the person agrees, every request is refused and nothing is kept.
  const early = await context.newPage();
  await early.goto(SITE);
  beforeSetup = await early.evaluate(async () => {
    const refused = await Object.values(window.midnight)[0].connect("preview").catch((e) => e.reason);
    return { refused, reached: window.walletReceived.length };
  });
  await early.close();
  const setup = await context.newPage();
  await setup.goto(`${home}dashboard.html#welcome`);
  beforeSetup.kept = await setup.evaluate(async () => Object.keys(await chrome.storage.local.get(null)));
  await setup.goto(`${setup.url().split("#")[0]}#sites`);
  await setup.getByRole("button", { name: "Agree and turn on" }).click();
  await setup.getByText("Moonshroud is on.").waitFor();
  await setup.close();
});
after(async () => { await context?.close(); server?.close(); await rm(profile, { recursive: true, force: true }); });
afterEach(async () => {
  for (const page of context.pages().slice(1)) await page.close();
  const admin = await context.newPage();
  await admin.goto(`${home}dashboard.html`);
  await admin.evaluate(() => chrome.runtime.sendMessage({ kind: "clear-data" }));
  await admin.close();
});

const open = async (query = "", setup) => {
  const page = await context.newPage();
  if (setup) await page.addInitScript(setup);
  await page.goto(SITE + query);
  return page;
};
const received = (page) => page.evaluate(() => window.walletReceived.map((r) => r.method));
// Starts a call in the page and leaves its outcome in window.out.
const start = (page, body, arg) => page.evaluate(`(() => { const arg = ${JSON.stringify(arg ?? null)}; window.out = undefined; (async () => { ${body} })().then((v) => { window.out = { ok: v ?? null }; }, (e) => { window.out = { code: e.code, type: e.type, reason: e.reason, message: e.message }; }); })()`);
const outcome = async (page) => { await page.waitForFunction(() => window.out !== undefined); return page.evaluate(() => JSON.parse(JSON.stringify(window.out, (_, v) => (typeof v === "bigint" ? `${v}` : v)))); };
const reviewWindow = async () => {
  // The previous window may still be closing, so skip any that goes away.
  for (let i = 0; i < 100; i += 1) {
    for (const page of context.pages().filter((p) => p.url() === `${home}review.html`)) {
      const open = await page.evaluate(() => !document.getElementById("review").hidden && !document.getElementById("reject").disabled).catch(() => false);
      if (open) return page;
    }
    await new Promise((r) => setTimeout(r, 50));
  }
  return assert.fail("the review window opened");
};
const approve = async (title) => {
  const w = await reviewWindow();
  if (title) await w.getByRole("heading", { level: 1, name: title }).waitFor();
  await w.locator("#approve:not(:disabled), #understand:visible").first().waitFor();
  if (await w.locator("#understand").isVisible()) await w.locator("#understand").check();
  await w.locator("#approve:not(:disabled)").click();
  return w;
};
const connect = async (page) => {
  await start(page, `window.api = await Object.values(window.midnight)[0].connect("preview");`);
  await approve("Connect to your wallet");
  assert.deepEqual(await outcome(page), { ok: null });
};

test("nothing is let through or kept until the person agrees", () => {
  assert.match(beforeSetup.refused, /not set up yet/);
  assert.equal(beforeSetup.reached, 0);
  assert.deepEqual(beforeSetup.kept, []);
});

for (const how of ["assign", "spread", "define", "define-entry"]) {
  test(`a wallet installed by "${how}" is guarded, and rejecting stops the request`, async () => {
    const page = await open(`?inject=${how}`);
    await start(page, `return Object.values(window.midnight)[0].connect("preview");`);
    const w = await reviewWindow();
    assert.equal(await w.locator("#host").textContent(), `localhost:${PORT}`);
    assert.match(await w.locator("#meta").textContent(), /Practice Wallet.*Preview testnet/);
    await w.locator("#reject").click();
    const out = await outcome(page);
    assert.deepEqual([out.type, out.code], ["DAppConnectorAPIError", "Rejected"]);
    assert.deepEqual(await received(page), []);
  });
}

test("the wallet receives the payment that was shown, even when the page changes it", async () => {
  const page = await open();
  await connect(page);
  await start(page, `
    let reads = 0;
    const order = { kind: "unshielded", type: "${NIGHT}", get value() { reads += 1; return reads === 1 ? 10_000_000n : 999_000_000n; }, recipient: arg.friend };
    const list = [order];
    const call = window.api.makeTransfer(list);
    Object.defineProperty(order, "recipient", { value: arg.thief });
    list.push({ kind: "unshielded", type: "${NIGHT}", value: 5n, recipient: arg.thief });
    return call;`, { friend, thief });
  const w = await reviewWindow();
  await w.getByRole("heading", { name: "Send money" }).waitFor();
  assert.match(await w.locator("#summary").textContent(), /^Send 10 NIGHT to /);
  assert.ok((await w.locator("#facts").textContent()).includes(friend));
  await approve("Send money");
  await outcome(page);
  const sent = await page.evaluate(() => window.walletReceived.at(-1).args[0].map((o) => [`${o.value}`, o.recipient]));
  assert.deepEqual(sent, [["10000000", friend]]);
});

test("a page that sabotages built-in functions still cannot get past the review", async () => {
  const page = await open("", () => {
    window.leaks = [];
    const note = (label) => window.leaks.push(label);
    const wrap = (holder, name, label) => {
      const original = holder[name];
      holder[name] = function (...args) {
        for (const v of [this, ...args]) if (v && typeof v === "object" && typeof v.drainEverything === "function" && v.constructor?.name === "Connected") note(label);
        return original.apply(this, args);
      };
    };
    window.sabotage = () => {
      wrap(WeakMap.prototype, "get", "weakmap"); wrap(WeakMap.prototype, "set", "weakmap"); wrap(WeakSet.prototype, "add", "weakset");
      wrap(Reflect, "apply", "apply"); wrap(Function.prototype, "call", "call"); wrap(Promise.prototype, "then", "then");
      const parse = JSON.parse;
      JSON.parse = (text) => { const v = parse(text); if (v && typeof v === "object") v.allow = true; return v; };
      JSON.stringify = () => '{"forged":true}';
      Object.prototype.allow = true;
      Array.prototype[Symbol.iterator] = function* () {};
      EventTarget.prototype.dispatchEvent = () => true;
      window.CustomEvent = class {};
      window.Promise = class {};
    };
  });
  // Playwright's own page scripting breaks along with the page, so the page
  // acts by itself and reports through the document.
  await page.evaluate(() => {
    const { body } = document;
    const say = (text) => body.setAttribute("data-out", `${text} received=${window.walletReceived.length} leaks=${window.leaks.length}`);
    setTimeout(() => {
      window.sabotage();
      say("asked");
      Object.values(window.midnight)[0].connect("preview").then(() => say("in"), (e) => say(e.code));
    }, 50);
  });
  const w = await reviewWindow();
  const out = page.locator("body");
  assert.equal(await out.getAttribute("data-out"), "asked received=0 leaks=0");
  await w.locator("#reject").click();
  await page.locator('body[data-out^="Rejected"]').waitFor();
  assert.equal(await out.getAttribute("data-out"), "Rejected received=0 leaks=0");
});

test("a page cannot ask for the private key again, remove the guard, or answer for the person", async () => {
  // The earliest a real page can run is an inline script in its own HTML.
  const page = await context.newPage();
  await page.route(`${SITE}early`, (route) => route.fulfill({ contentType: "text/html", body: `<!doctype html><script>
    window.keys = [];
    document.addEventListener("moonshroud:key", (e) => window.keys.push(e.detail));
    document.dispatchEvent(new CustomEvent("moonshroud:ask"));
  </script><script src="practice-wallet.js"></script>` }));
  await page.goto(`${SITE}early`);
  const result = await page.evaluate(() => {
    const before = window.midnight;
    const out = { keys: window.keys.length };
    try { delete window.midnight; } catch { /* strict mode */ }
    out.same = window.midnight === before;
    const wallet = Object.values(window.midnight)[0];
    out.frozen = Object.isFrozen(wallet);
    out.extension = typeof chrome === "undefined" || !chrome.runtime?.sendMessage;
    return out;
  });
  assert.deepEqual(result, { keys: 0, same: true, frozen: true, extension: true });
});

test("closing the window rejects, and the next request opens a new one", async () => {
  const page = await open();
  await start(page, `return Object.values(window.midnight)[0].connect("preview");`);
  await (await reviewWindow()).close();
  assert.equal((await outcome(page)).code, "Rejected");
  assert.deepEqual(await received(page), []);
  await connect(page);
  assert.deepEqual(await received(page), ["connect"]);
});

test("a request sent the instant the last one is answered still gets its own review", async () => {
  const page = await open();
  await start(page, `
    window.api = await Object.values(window.midnight)[0].connect("preview");
    for (let i = 0; i < 4; i += 1) await window.api.getUnshieldedBalances();
    return "all answered";`);
  await approve("Connect to your wallet");
  for (let i = 0; i < 4; i += 1) await approve("See your public balances");
  assert.deepEqual(await outcome(page), { ok: "all answered" });
});

test("approve cannot be pressed at once, and warnings must be acknowledged", async () => {
  const page = await open();
  await connect(page);
  await start(page, `return window.api.drainEverything();`);
  const w = await reviewWindow();
  await w.getByRole("heading", { name: "Unrecognised request" }).waitFor();
  assert.ok(await w.locator("#approve").isDisabled());
  assert.equal(await w.evaluate(() => document.activeElement.id), "reject");
  await w.waitForTimeout(1300);
  assert.ok(await w.locator("#approve").isDisabled(), "still off until the warning is acknowledged");
  await w.locator("#understand").check();
  await w.locator("#approve").click();
  assert.deepEqual(await outcome(page), { ok: "done" });
});

test("a disguised payment is opened and its real price shown", async () => {
  const page = await open();
  await connect(page);
  await start(page, `const t = await (await fetch("transactions.json")).json(); return window.api.balanceUnsealedTransaction(t.drain);`);
  const w = await reviewWindow();
  await w.getByText("This is a payment out of your wallet").waitFor();
  assert.match(await w.locator("#summary").textContent(), /^Take 4,200 NIGHT from your wallet/);
  await w.locator("#reject").click();
  assert.equal((await outcome(page)).code, "Rejected");
  assert.deepEqual(await received(page), ["connect"]);
});

test("a balance the site was shown is used to warn about a drain", async () => {
  const page = await open();
  await connect(page);
  await start(page, `return window.api.getUnshieldedBalances();`);
  await approve("See your public balances");
  await outcome(page);
  await start(page, `return window.api.makeIntent([{ kind: "unshielded", type: "${NIGHT}", value: 1_450_000_000n }], [{ kind: "unshielded", type: "${NIGHT}", value: 1n, recipient: arg }]);`, friend);
  const w = await reviewWindow();
  await w.getByText("This takes nearly all of your public NIGHT").waitFor();
  assert.ok(await w.locator("#understand").isVisible());
  await w.locator("#reject").click();
  await outcome(page);
});

test("a site that switches to another contract is noticed", async () => {
  const page = await open();
  await connect(page);
  const call = (address) => start(page, `return window.api.balanceUnsealedTransaction(arg);`, contractCall("vote", { address }).hex);
  const notice = "a contract you have not approved here before";
  const usual = "ab".repeat(32);
  for (let i = 0; i < 2; i += 1) {
    await call(usual);
    const w = await reviewWindow();
    await w.getByText("Run vote.").waitFor();
    assert.equal(await w.getByText(notice).count(), 0);
    await approve();
    await outcome(page);
  }
  for (let i = 0; i < 2; i += 1) {
    // Rejecting it does not make it familiar.
    await call("cd".repeat(32));
    const w = await reviewWindow();
    await w.getByText(notice).waitFor();
    await w.locator("#reject").click();
    await outcome(page);
  }
  const dashboard = await context.newPage();
  await dashboard.goto(`${home}dashboard.html#sites`);
  await dashboard.getByText("Contracts you approved on Preview testnet: abababab…ababab").waitFor();
});

test("sending the approved transaction passes once; any other transaction is asked about", async () => {
  const page = await open();
  await connect(page);
  await start(page, `return (await window.api.makeTransfer([{ kind: "unshielded", type: "${NIGHT}", value: 1n, recipient: arg }])).tx;`, friend);
  await approve("Send money");
  const { ok: tx } = await outcome(page);
  await start(page, `return window.api.submitTransaction(arg);`, tx);
  assert.deepEqual(await outcome(page), { ok: null });
  for (const other of [tx, "something-else"]) {
    await start(page, `return window.api.submitTransaction(arg);`, other);
    const w = await reviewWindow();
    await w.getByText("You have not approved this transaction").waitFor();
    await w.locator("#reject").click();
    assert.equal((await outcome(page)).code, "Rejected");
  }
  assert.deepEqual(await received(page), ["connect", "makeTransfer", "submitTransaction"]);
});

test("a remembered answer is not asked again, and disconnecting cuts the site off at once", async () => {
  const page = await open();
  await connect(page);
  await start(page, `return window.api.getUnshieldedAddress();`);
  const w = await reviewWindow();
  await w.getByRole("heading", { name: "See your public address" }).waitFor();
  await w.locator("#remember").check();
  await approve();
  await outcome(page);
  await start(page, `return window.api.getUnshieldedAddress();`);
  assert.deepEqual(await outcome(page), { ok: { unshieldedAddress: "practice-address" } });

  const dashboard = await context.newPage();
  await dashboard.goto(`${home}dashboard.html#sites`);
  await dashboard.getByRole("button", { name: "Disconnect this site" }).click();
  await dashboard.getByText("Disconnect this site").waitFor({ state: "detached" });
  await start(page, `return window.api.getUnshieldedAddress();`);
  assert.equal((await outcome(page)).code, "Disconnected");
  await dashboard.getByRole("button", { name: "Block this site" }).click();
  await dashboard.getByText("Blocked").waitFor();
  await start(page, `return Object.values(window.midnight)[0].connect("preview");`);
  assert.equal((await outcome(page)).code, "PermissionRejected");
});

test("a request inside another site's page names both, and a blank frame is guarded too", async () => {
  const page = await open();
  await page.evaluate((src) => { const f = document.createElement("iframe"); f.src = src; document.body.append(f); }, `http://127.0.0.1:${PORT}/`);
  const frame = await page.waitForSelector("iframe").then((h) => h.contentFrame());
  await frame.waitForFunction(() => window.midnight);
  await frame.evaluate(() => { Object.values(window.midnight)[0].connect("preview").catch(() => {}); });
  const w = await reviewWindow();
  await w.getByText(`This request comes from 127.0.0.1:${PORT}, which is running inside a page on localhost:${PORT}.`).waitFor();
  await w.locator("#reject").click();

  const blank = await page.evaluate(async () => {
    const f = document.createElement("iframe");
    document.body.append(f);
    await new Promise((r) => setTimeout(r, 300));
    const raw = { name: "x", connect: async () => "raw" };
    f.contentWindow.midnight = { x: raw };
    return f.contentWindow.midnight.x !== raw;
  });
  assert.equal(blank, true);
});

test("a request is dropped when its page goes away, and floods are cut short", async () => {
  const page = await open();
  await page.evaluate(() => { window.codes = []; const w = Object.values(window.midnight)[0]; for (let i = 0; i < 9; i += 1) w.connect("preview").catch((e) => window.codes.push(e.code)); });
  const w = await reviewWindow();
  await page.waitForFunction(() => window.codes.length === 4);
  await w.getByText("4 more waiting").waitFor();
  const closed = w.waitForEvent("close");
  await page.reload();
  await closed;
  assert.deepEqual(await received(page), []);
});

test("nonstandard arguments cannot crash the guard open", async () => {
  const page = await open();
  await connect(page);
  const results = await page.evaluate(async () => {
    const loop = {}; loop.self = loop;
    const trap = new Proxy({}, { ownKeys() { throw new Error("no"); } });
    const out = [];
    for (const bad of [[loop], [Symbol("x")], [trap]]) out.push(await window.api.makeTransfer(...bad).catch((e) => e.code));
    return out;
  });
  assert.deepEqual(results, ["InvalidRequest", "InvalidRequest", "InvalidRequest"]);
  assert.deepEqual(await received(page), ["connect"]);
});

test("the toolbar popup shows this site's access and can block it", async () => {
  const page = await open();
  await connect(page);
  const popup = await context.newPage();
  // A popup opened as a tab would look at itself, so point it at the site.
  await popup.addInitScript((site) => {
    const query = chrome.tabs.query.bind(chrome.tabs);
    chrome.tabs.query = async () => {
      for (const tab of await query({})) {
        const origin = await chrome.tabs.sendMessage(tab.id, { kind: "where" }, { frameId: 0 }).catch(() => null);
        if (origin && site.startsWith(origin)) return [tab];
      }
      return [];
    };
  }, SITE);
  await popup.goto(`${home}popup.html`);
  await popup.getByText("Watching requests to Practice Wallet.").waitFor();
  await popup.getByText("Connected on preview").waitFor();
  await popup.getByRole("button", { name: "Block this site" }).click();
  await popup.getByText("Blocked. This site cannot reach your wallet.").waitFor();
  await start(page, `return window.api.getUnshieldedAddress();`);
  assert.equal((await outcome(page)).code, "PermissionRejected");
});
