import assert from "node:assert/strict";
import { test } from "node:test";
import { encodeAddress, findLookalike, parseAddress } from "../src/lib/address.mjs";
import { inspectSite } from "../src/lib/site.mjs";
import { tokenAmount, units } from "../src/lib/format.mjs";
import { applyAnswer, decide, disconnect, logActivity, newSite } from "../src/lib/state.mjs";
import { PASS_THROUGH, READ_METHODS } from "../src/lib/rules.mjs";

const codes = (origin) => inspectSite(origin).findings.map((f) => f.code);
const bytes = (seed) => Uint8Array.from({ length: 32 }, (_, i) => (i * 31 + seed) & 255);

test("a real Midnight address is read, and one changed letter is caught", () => {
  const real = "mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q";
  const parsed = parseAddress(real);
  assert.deepEqual([parsed.ok, parsed.kind, parsed.network, parsed.bytes.length], [true, "shielded", "mainnet", 64]);
  assert.equal(parseAddress(real.replace("k5vrk8", "k5vrk9")).ok, false);
  for (const bad of ["", null, {}, "addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v"]) assert.equal(parseAddress(bad).ok, false);
});

test("addresses survive a round trip on every network", () => {
  for (const network of ["mainnet", "preprod", "preview"]) {
    const parsed = parseAddress(encodeAddress("unshielded", network, bytes(9)));
    assert.deepEqual([parsed.kind, parsed.network, [...parsed.bytes]], ["unshielded", network, [...bytes(9)]]);
  }
});

test("an address made to look like a known one is caught", () => {
  const known = encodeAddress("unshielded", "preview", bytes(1));
  const first = Uint8Array.from(bytes(1));
  // Search for a different address with the same visible start and end.
  let twin = null;
  for (let i = 0; i < 4_000_000 && !twin; i += 1) {
    first[20] = i & 255; first[21] = (i >> 8) & 255; first[22] = (i >> 16) & 255;
    const candidate = encodeAddress("unshielded", "preview", first);
    if (candidate !== known && candidate.slice(-4) === known.slice(-4)) twin = candidate;
  }
  assert.ok(twin);
  assert.equal(findLookalike(twin, [known]), known);
  assert.equal(findLookalike(known, [known]), null);
  assert.equal(findLookalike(encodeAddress("unshielded", "preview", bytes(77)), [known]), null);
});

test("reported and typical scam addresses are flagged", () => {
  for (const url of ["https://midlnight.network", "https://register-midnight.network", "https://midnight.network.claim-now.com", "https://rnidnight.network", "https://m1dnight.network", "https://midnihgt.org"]) assert.ok(codes(url).includes("imitates"), url);
  for (const url of ["https://claim-midnight.com", "https://midnight-airdrop.app"]) assert.ok(codes(url).includes("bait"), url);
  assert.ok(codes(new URL("https://m\u0456dnight.network").origin).includes("letters"));
  assert.ok(codes("http://example.com").includes("insecure"));
  assert.ok(codes("null").includes("no-origin"));
});

test("official and ordinary sites are not flagged", () => {
  for (const url of ["https://midnight.network", "https://docs.midnight.network", "https://www.lace.io", "https://1am.xyz", "https://kshot3000.github.io", "https://uniswap.org", "https://example.com", "https://moonlight.org", "https://place.com"]) assert.deepEqual(codes(url), [], url);
  assert.deepEqual(codes("https://midnightexplorer.com"), ["unofficial"]);
  assert.deepEqual(codes("http://localhost:4173"), ["local"]);
});

test("amounts are exact, however large", () => {
  assert.equal(tokenAmount(10_000_000n, "0".repeat(64), "unshielded"), "10 NIGHT");
  assert.equal(units(1_234_567_890_123_456_789n, 6), "1,234,567,890,123.456789");
  assert.equal(units(1n, 6), "0.000001");
  assert.match(tokenAmount(5n, "ab".repeat(32), "shielded"), /^5 units of token abababab…/);
  assert.equal(tokenAmount("10", "0".repeat(64)), "an unreadable amount");
});

const rules = { passThrough: PASS_THROUGH, isRead: (m) => READ_METHODS.includes(m) };
const request = (method, extra) => ({ method, wallet: "w", walletName: "W", network: "preview", ...extra });

test("permissions: only remembered answers skip the question, and money never does", () => {
  const site = newSite(0);
  assert.equal(decide(null, request("connect"), rules).action, "ask");
  assert.equal(decide(null, request("getUnshieldedAddress"), rules).code, "Disconnected");
  applyAnswer(site, request("connect"), true, true);
  assert.equal(decide(site, request("connect"), rules).action, "allow");
  assert.equal(decide(site, request("connect", { network: "mainnet" }), rules).action, "ask", "remembering a testnet does not cover real money");
  assert.equal(decide(site, request("getConnectionStatus"), rules).action, "allow");
  applyAnswer(site, request("getUnshieldedAddress"), true, true);
  applyAnswer(site, request("getTxHistory"), false, true);
  assert.equal(decide(site, request("getUnshieldedAddress"), rules).action, "allow");
  assert.equal(decide(site, request("getTxHistory"), rules).action, "deny");
  for (const method of ["makeTransfer", "makeIntent", "signData", "balanceUnsealedTransaction", "balanceSealedTransaction", "submitTransaction", "anythingElse", "__proto__", "constructor"]) assert.equal(decide(site, request(method), rules).action, "ask", method);
  disconnect(site);
  assert.equal(decide(site, request("getUnshieldedAddress"), rules).code, "Disconnected");
  assert.equal(decide(site, request("connect"), rules).action, "ask");
  site.mode = "blocked";
  assert.equal(decide(site, request("connect"), rules).action, "deny");
});

test("activity stays bounded and counts repeats", () => {
  const list = [];
  const entry = (at) => ({ at, origin: "o", method: "getUnshieldedBalances", decision: "auto-allowed", quiet: true });
  logActivity(list, entry(1)); logActivity(list, entry(2));
  assert.deepEqual([list.length, list[0].count, list[0].at], [1, 2, 2]);
  for (let i = 0; i < 700; i += 1) logActivity(list, { at: i, origin: "o", method: "makeTransfer", decision: "approved" });
  assert.equal(list.length, 500);
});
