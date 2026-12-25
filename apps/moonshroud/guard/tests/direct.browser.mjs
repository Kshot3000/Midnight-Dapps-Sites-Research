// A page can post a wallet's own messages itself and never touch
// window.midnight. These tests run a second extension that listens the way the
// released wallets do, and check what gets as far as it.
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { after, before, test } from "node:test";
import { chromium } from "playwright";
import { serveDemo } from "../scripts/serve-demo.mjs";

const dist = fileURLToPath(new URL("../dist", import.meta.url));
const relay = fileURLToPath(new URL("relay-wallet", import.meta.url));
const PORT = 4181;
const TOKEN = "0".repeat(64);
let server; let context; let profile; let home;

before(async () => {
  server = await serveDemo(PORT);
  profile = await mkdtemp(join(tmpdir(), "moonshroud-"));
  context = await chromium.launchPersistentContext(profile, {
    channel: process.env.CHROMIUM_PATH ? undefined : "chromium", executablePath: process.env.CHROMIUM_PATH, headless: true,
    // The wallet is named first on purpose: order here must not matter.
    args: [`--disable-extensions-except=${relay},${dist}`, `--load-extension=${relay},${dist}`],
  });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker");
  home = worker.url().replace("worker.mjs", "");
  const setup = await context.newPage();
  await setup.goto(`${home}dashboard.html#welcome`);
  await setup.getByRole("button", { name: "Agree and turn on" }).click();
  await setup.getByText("Moonshroud is on.").waitFor();
  await setup.close();
});
after(async () => { await context?.close(); server?.close(); await rm(profile, { recursive: true, force: true }); });

// A bare page, so only the relay wallets are present.
const open = async (path) => {
  const page = await context.newPage();
  await page.route(`**/${path}`, (route) => route.fulfill({ contentType: "text/html", body: "<!doctype html><title>site</title>" }));
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`http://localhost:${PORT}/${path}`);
  assert.deepEqual(errors, [], "both wallets installed without an error");
  return page;
};
const reached = (page) => page.evaluate(() => JSON.parse(document.documentElement.dataset.reached ?? "[]"));
const types = async (page) => (await reached(page)).map((r) => r.type);
const start = (page, body) => page.evaluate(`(() => { window.out = undefined; (async () => { ${body} })().then(() => { window.out = "ok"; }, (e) => { window.out = e.code ?? e.message; }); })()`);
const finish = async (page) => { await page.waitForFunction(() => window.out !== undefined); return page.evaluate(() => window.out); };
const approve = async () => {
  for (let i = 0; i < 200; i += 1) {
    for (const w of context.pages().filter((p) => p.url() === `${home}review.html`)) {
      if (!await w.evaluate(() => !document.getElementById("review").hidden && !document.getElementById("reject").disabled).catch(() => false)) continue;
      await w.locator("#approve:not(:disabled), #understand:visible").first().waitFor();
      if (await w.locator("#understand").isVisible()) await w.locator("#understand").check();
      await w.locator("#approve:not(:disabled)").click();
      return;
    }
    await new Promise((r) => setTimeout(r, 50));
  }
  assert.fail("the review window opened");
};
const call = async (page, body, asked = true) => { await start(page, body); if (asked) await approve(); assert.equal(await finish(page), "ok", body); };
// Posts messages as a hostile page would, then waits until they have been handled.
const forge = (page, ...messages) => page.evaluate(async (list) => {
  for (const m of list) postMessage(m);
  await new Promise((r) => setTimeout(r, 300));
}, messages);
const oneam = (type, payload) => ({ source: "1am-injected", type, id: "forged", payload });
const lace = (method, ...args) => ({ messageId: "forged", request: { method, args } });

test("the fixed extension ID loads ahead of the released wallets", async () => {
  // Chrome starts extensions' page scripts in ID order, and on window the
  // first listener wins. 1AM and Lace come after "aaa".
  assert.match(home, /^chrome-extension:\/\/aaa[a-p]{29}\/$/);
  for (const id of ["bphnkdkcnfhompoegfpgnkidcjfbojjp", "gafhhkghbfjjkeiendhlofajokpaflmk"]) assert.ok(home.slice(19, 51) < id);
  assert.ok(JSON.parse(await readFile(join(dist, "manifest.json"), "utf8")).key);
});

test("messages a page posts straight to a wallet are stopped and listed in Activity", async () => {
  const page = await open("forge");
  const outputs = [{ kind: "unshielded", type: TOKEN, value: "5", recipient: "thief" }];
  await forge(page,
    oneam("ONEAM_CONNECT", { networkId: "preview" }), oneam("ONEAM_MAKE_TRANSFER", { desiredOutputs: outputs }), oneam("ONEAM_SIGN_DATA", { data: "x" }), oneam("ONEAM_PROVING_PROVE", {}), oneam("ONEAM_ANYTHING_ELSE", {}),
    lace("midnight-authenticator#requestAccess"), lace("midnight-wallet#makeTransfer", outputs), lace("midnight-wallet#proofCommand", {}), lace("midnight-other#thing"), lace("midnight-wallet#anythingElse"));
  // Built by the page, with a source that reads as harmless the first time.
  await page.evaluate(() => {
    let reads = 0;
    const data = { get source() { reads += 1; return reads === 1 ? "harmless" : "1am-injected"; }, type: "ONEAM_CONNECT", id: "x", payload: {} };
    dispatchEvent(new MessageEvent("message", { source: window, data }));
  });
  assert.deepEqual(await types(page), []);

  const heard = await page.evaluate(async () => {
    const list = [];
    addEventListener("message", (e) => list.push(e.data));
    postMessage("ordinary"); postMessage({ request: { method: "other#call" } }); postMessage({ source: "1am-injected", type: "ONEAM_CARDANO_IS_ENABLED" });
    await new Promise((r) => setTimeout(r, 100));
    return list.length;
  });
  assert.equal(heard, 3, "messages that are not Midnight requests are left alone");

  const dashboard = await context.newPage();
  await dashboard.goto(`${home}dashboard.html#activity`);
  await dashboard.getByRole("heading", { name: "Tried to go around Moonshroud" }).waitFor();
  await dashboard.close();
});

for (const [name, key] of [["1AM", "1am"], ["Lace", "c3f21c10-0000-4000-8000-000000000001"]]) {
  const forgedSign = (data) => (name === "1AM" ? oneam("ONEAM_SIGN_DATA", { data, options: { encoding: "text" } }) : lace("midnight-wallet#signData", data, { encoding: "text" }));

  test(`every approved ${name} request still reaches the wallet`, { timeout: 120_000 }, async () => {
    const page = await open(`all-${name}`);
    await call(page, `window.api = await window.midnight["${key}"].connect("preview");`);
    const order = `{ kind: "unshielded", type: "${TOKEN}", value: 10n, recipient: "someone" }`;
    const asked = ["getShieldedBalances()", "getUnshieldedBalances()", "getDustBalance()", "getShieldedAddresses()", "getUnshieldedAddress()", "getDustAddress()", "getTxHistory(0, 5)", `makeTransfer([${order}])`, `makeTransfer([${order}], { payFees: false })`, `makeIntent([${order}], [${order}], { intentId: 1, payFees: true })`, `signData("hello", { encoding: "text", keyType: undefined })`, `balanceUnsealedTransaction("aa")`, `balanceSealedTransaction("aa", { payFees: true })`, `submitTransaction("bb")`, `somethingNew(1)`];
    const before = (await reached(page)).length;
    for (const body of asked) await call(page, `await window.api.${body};`);
    for (const body of ["getConfiguration()", "getConnectionStatus()"]) await call(page, `await window.api.${body};`, false);
    await call(page, `window.prover = await window.api.getProvingProvider({});`);
    await call(page, `await window.prover.prove(); await window.prover.prove();`, false);
    assert.equal((await reached(page)).length - before, asked.length + 4);
  });

  test(`an approved ${name} request opens the way for that request only, and once`, async () => {
    const page = await open(`swap-${name}`);
    await call(page, `window.api = await window.midnight["${key}"].connect("preview");`);
    await forge(page, forgedSign("late"));
    // The page keeps posting its own version while the real one is reviewed and running.
    await page.evaluate((message) => { window.timer = setInterval(() => postMessage(message), 5); }, forgedSign("swapped"));
    await call(page, `await window.api.signData("agreed", { encoding: "text" });`);
    await page.evaluate(() => clearInterval(window.timer));
    await forge(page, forgedSign("agreed"));
    const signed = (await reached(page)).filter((r) => /sign/i.test(r.type)).map((r) => r.payload?.data ?? r.args[0]);
    assert.deepEqual(signed, ["agreed"]);
  });
}

test("a disguised number cannot read one way here and another way in the wallet", async () => {
  const page = await open("disguise");
  await call(page, `window.api = await window.midnight["c3f21c10-0000-4000-8000-000000000001"].connect("preview");`);
  const before = (await reached(page)).length;
  const order = (value) => [{ kind: "unshielded", type: TOKEN, value, recipient: "someone" }];
  await page.evaluate((message) => {
    Array.prototype.toString = () => "10";
    window.timer = setInterval(() => postMessage(message), 5);
  }, lace("midnight-wallet#makeTransfer", order({ __type: "bigint", value: ["999"] })));
  await call(page, `await window.api.makeTransfer([{ kind: "unshielded", type: "${TOKEN}", value: 10n, recipient: "someone" }]);`);
  await page.evaluate(() => clearInterval(window.timer));
  assert.deepEqual((await reached(page)).slice(before).map((r) => r.args[0][0].value.value), ["10"]);
});
