import assert from "node:assert/strict";
import { test } from "node:test";
import { CheckError, explainCoins, explainStake, readAddress, readCoins, readStake, shortDust } from "../apps/dust-planner/address-check.js";

// Public Preview testnet address used by this repo's own test runs.
const address = "mn_addr_preview1man7yj2s2na7592v4nxlxkdaark7dv5tyuuktv290tatvnd8kwxseqhh6d";
const NIGHT = "0".repeat(64);
const coin = (id, value, registered, extra = {}) => ({
  tokenType: NIGHT, value, ctime: 1_000, intentHash: id, outputIndex: 0, registeredForDustGeneration: registered, spentAtTransaction: null, ...extra,
});
const tx = (id, createdUtxos, spentUtxos = []) => ({ transaction: { id }, createdUtxos, spentUtxos });

/** An indexer that sends the given events, then closes if told to. */
function indexer(events, { close = false, raw = [] } = {}) {
  return class {
    static urls = [];
    static sent = [];
    constructor(url) {
      this.constructor.urls.push(url);
      queueMicrotask(() => this.onopen());
    }
    send(text) {
      const message = JSON.parse(text);
      this.constructor.sent.push(message);
      queueMicrotask(() => {
        if (message.type === "connection_init") return this.push({ type: "connection_ack" });
        if (message.type !== "subscribe") return;
        for (const event of events) this.push({ type: "next", payload: { data: { unshieldedTransactions: event } } });
        for (const message of raw) this.push(message);
        if (close) this.onclose();
      });
    }
    push(message) { this.onmessage({ data: JSON.stringify(message) }); }
    close() {}
  };
}
const read = (WebSocket, extra) => readCoins({ address, network: "preview", WebSocket, quietMs: 50, ...extra });

test("only complete public addresses are accepted, each on its own network", () => {
  assert.deepEqual(readAddress(` ${address} `), { kind: "midnight", address, network: "preview" });
  assert.equal(readAddress("mn_addr1asujt0dayj4pelgq97wv75hjhscqv9epmzzpapkf8sy8c87jhh9s6e0fs3").network, "mainnet");
  assert.deepEqual(readAddress("stake1" + "q".repeat(53)).kind, "cardano");
  assert.equal(readAddress("stake_test1" + "q".repeat(53)).network, null);
  for (const [text, reason] of [
    ["", /Paste an address/],
    ["abandon ability able about", /nothing was sent.*recovery phrase/],
    ["mn_shield-addr1qqqq", /shielded address/],
    ["mn_dust1qqqq", /DUST address/],
    ["addr1qqqq", /stake address/],
    [address.slice(0, -1), /not a complete/],
    ["a".repeat(64), /not a complete/],
  ]) assert.throws(() => readAddress(text), (error) => error instanceof CheckError && reason.test(error.message), text);
});

test("the NIGHT still at an address is what was created and not spent", async () => {
  const socket = indexer([
    { highestTransactionId: 9 },
    tx(3, [coin("a", "5000000", false), coin("token", "7", false, { tokenType: "4c".repeat(32) })]),
    tx(5, [coin("b", "2000000", true), coin("gone", "1000000", true, { spentAtTransaction: { id: 9 } })], [{ intentHash: "a", outputIndex: 0 }]),
    tx(9, [coin("c", "3000000", false)]),
  ]);
  assert.deepEqual(await read(socket), [
    { stars: 2_000_000n, registered: true, since: 1_000 },
    { stars: 3_000_000n, registered: false, since: 1_000 },
  ]);
  assert.deepEqual(socket.urls, ["wss://indexer.preview.midnight.network/api/v4/graphql/ws"]);
  assert.deepEqual(await read(indexer([{ highestTransactionId: 0 }])), []);
});

test("a history that stops early is an error, never a partial answer", async () => {
  const some = [{ highestTransactionId: 9 }, tx(3, [coin("a", "5000000", true)])];
  await assert.rejects(read(indexer(some, { close: true })), /before the whole history was read/);
  await assert.rejects(read(indexer(some)), /stopped answering/);
  await assert.rejects(read(indexer(some, { raw: [{ type: "complete" }] })), /ended the lookup early/);
  await assert.rejects(read(indexer([{ highestTransactionId: 9 }, tx(9, [coin("a", "-1", true)])])), /cannot read/);
  const refused = [{ type: "next", payload: { data: null, errors: [{ message: "invalid address: cannot bech32m-decode" }] } }];
  await assert.rejects(read(indexer([], { raw: refused })), /does not accept that address/);
});

test("Mainnet and Preprod need a project ID, sent only to Blockfrost", async () => {
  const socket = indexer([{ highestTransactionId: 0 }]);
  assert.throws(() => read(socket, { network: "mainnet" }), /needs a Blockfrost project ID/);
  assert.deepEqual(socket.urls, []);
  await read(socket, { network: "mainnet", project: " a&b " });
  assert.deepEqual(socket.urls, ["wss://midnight-mainnet.blockfrost.io/api/v0/ws?project_id=a%26b"]);
  await read(socket, { network: "preview", project: "secret" });
  assert.doesNotMatch(socket.urls[1], /secret/);
});

test("the answer says yes, partly, no or nothing here", () => {
  const on = { stars: 100_000_000n, registered: true, since: 1_000 };
  const off = { stars: 40_000_000n, registered: false, since: 1_000 };
  const later = 1_000 + 86_400;
  const yes = explainCoins([on], later);
  assert.match(yes.title, /^Yes\. All 100 NIGHT/);
  assert.match(yes.advice, /full in 6 days, 1 minute/);
  assert.deepEqual(yes.figures.map(([, value]) => value), ["71.4268 DUST", "71.4268 DUST", "500 DUST"]);
  assert.match(explainCoins([on], 1_000 + 604_815).advice, /still long enough to be full/);
  assert.equal(explainCoins([on], 0).rows[0].made, 0n, "a slow clock must not give a negative age");

  const partly = explainCoins([off, on], later);
  assert.match(partly.title, /^Partly\. 40 NIGHT is not/);
  assert.deepEqual(partly.figures, yes.figures);
  assert.equal(partly.rows[0].stars, on.stars);

  const no = explainCoins([off], later);
  assert.match(no.title, /^No\. None of this 40 NIGHT/);
  assert.deepEqual(no.figures, []);
  assert.match(explainCoins([], later).title, /No NIGHT at this address/);
  assert.equal(shortDust(1n), "under 0.0001 DUST");
});

test("a Cardano stake address shows what the indexer reports", async () => {
  // The amounts in Midnight's DUST guide example.
  const status = { registered: true, nightBalance: "674500000", generationRate: "5576091500000", maxCapacity: "3372500000000000000", currentCapacity: "3372500000000000000" };
  const answer = (body) => async () => ({ json: async () => body });
  const get = (body) => readStake({ address: "stake1x", network: "preview", fetch: answer(body) });
  const yes = explainStake(await get({ data: { dustGenerationStatus: [status] } }));
  assert.match(yes.title, /^Yes\. 674\.5 NIGHT/);
  assert.deepEqual(yes.figures.map(([, value]) => value), ["3372.5 DUST", "481.7743 DUST", "3372.5 DUST"]);
  const none = { registered: false, nightBalance: "0", generationRate: "0", maxCapacity: "0", currentCapacity: "0" };
  assert.match(explainStake(await get({ data: { dustGenerationStatus: [none] } })).title, /not registered/);
  assert.match(explainStake(await get({ data: { dustGenerationStatus: [{ ...none, registered: true }] } })).title, /no NIGHT/);
  await assert.rejects(get({ errors: [{ message: "invalid Cardano reward address: x" }] }), /does not accept/);
  await assert.rejects(get({ data: {} }), /cannot read/);
  await assert.rejects(readStake({ address: "stake1x", network: "preview", fetch: async () => { throw new TypeError("offline"); } }), /Could not read the indexer/);
});
