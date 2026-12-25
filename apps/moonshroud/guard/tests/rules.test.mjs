import assert from "node:assert/strict";
import { test } from "node:test";
import { encodeAddress } from "../src/lib/address.mjs";
import { decodeTransaction } from "../src/lib/decode.mjs";
import { assess, withTransaction } from "../src/lib/rules.mjs";
import { coinTheft, contractCall, deploy, dustRedirect, ledger, maintenance, NIGHT, payment, shieldedPayment, splitTrade, strayPayment } from "./samples.mjs";

const me = encodeAddress("unshielded", "preview", new Uint8Array(32).fill(7));
const tag = (v) => {
  if (typeof v === "bigint") return { $: "n", v: `${v}` };
  if (v === undefined) return { $: "u" };
  if (Array.isArray(v)) return v.map(tag);
  if (v && typeof v === "object") return { $: "o", v: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, tag(x)])) };
  return v;
};
const review = (method, args = [], context = { known: [me] }, extra = {}) => assess({ method, args: JSON.stringify(tag(args)), origin: "https://shop.example", top: null, network: "preview", walletName: "W", ...extra }, context);
const codes = (r) => r.findings.map((f) => f.code);
const pay = (over) => [{ kind: "unshielded", type: NIGHT, value: 10_000_000n, recipient: me, ...over }];

test("a plain payment says what, where and who can see it", () => {
  const r = review("makeTransfer", [pay()]);
  assert.match(r.summary, /^Send 10 NIGHT to mn_addr_preview1/);
  assert.equal(r.level, "caution");
  assert.deepEqual(codes(r), []);
  assert.ok(r.facts.some((f) => f.value === me));
  assert.equal(r.canRemember, false);
});

test("bad payments are stopped", () => {
  assert.ok(codes(review("makeTransfer", [pay({ recipient: "mn_addr1nope" })])).includes("bad-address"));
  assert.ok(codes(review("makeTransfer", [pay({ recipient: encodeAddress("unshielded", "mainnet", new Uint8Array(32)) })])).includes("wrong-network"));
  assert.ok(codes(review("makeTransfer", [pay({ kind: "shielded" })])).includes("wrong-kind"));
  assert.ok(codes(review("makeTransfer", [pay({ value: 0n })])).includes("bad-amount"));
  for (const args of [[], [null], [[]], ["x"], [{}]]) assert.equal(review("makeTransfer", args).level, "critical", JSON.stringify(args));
  assert.ok(codes(review("makeTransfer", [pay()], { known: [] })).includes("new-recipient"));
  assert.ok(codes(review("makeTransfer", [[...pay(), ...pay()]])).includes("many"));
});

test("a trade that returns nothing is stopped", () => {
  assert.ok(codes(review("makeIntent", [[{ kind: "unshielded", type: NIGHT, value: 1n }], []])).includes("one-sided"));
  assert.equal(review("makeIntent", [[{ kind: "unshielded", type: NIGHT, value: 1n }], pay()]).level, "caution");
});

test("signing: other sites, hidden characters and coded data are called out", () => {
  const sign = (data, encoding = "text") => review("signData", [data, { encoding, keyType: "unshielded" }]);
  assert.deepEqual(codes(sign("shop.example wants you to sign in with your account")), []);
  assert.ok(codes(sign("lace.io wants you to sign in with your account")).includes("other-site"));
  assert.ok(codes(sign("Log in at https://bank.example/x")).includes("other-site"));
  const hidden = sign("pay \u202eecila");
  assert.ok(codes(hidden).includes("hidden"));
  assert.match(hidden.facts[0].value, /\[U\+202E\]/);
  for (const c of ["\u3164", "\u2800", "\u{e0041}", "\u00ad"]) assert.ok(codes(sign(`pay${c}`)).includes("hidden"), c.codePointAt(0).toString(16));
  assert.deepEqual(codes(sign("Welcome back ❤️")), []);
  assert.ok(codes(sign("ff00ff00", "hex")).includes("unreadable"));
  const decoded = sign(Buffer.from("hello").toString("hex"), "hex");
  assert.equal(decoded.facts[0].value, "hello");
  assert.ok(codes(sign("ab".repeat(32))).includes("unreadable"));
  assert.equal(sign("").level, "critical");
});

test("unknown methods and embedded pages are warned about", () => {
  assert.equal(review("drainEverything").level, "danger");
  assert.equal(review("toString").level, "danger");
  assert.ok(codes(review("connect", ["preview"], {}, { top: "https://other.example" })).includes("embedded"));
  assert.equal(review("connect", ["preview"]).level, "info");
});

const open = (sample, method = "balanceUnsealedTransaction", context = { known: [] }) => {
  const r = review(method, [sample.hex]);
  return withTransaction(r, decodeTransaction(ledger, r.transaction, "preview"), context);
};

test("a transaction that only takes money is exposed as a payment", () => {
  const sample = payment({ value: 4_200_000_000n });
  const r = open(sample);
  assert.equal(r.level, "danger");
  assert.ok(codes(r).includes("plain-payment"));
  assert.equal(r.facts[0].value, "4,200 NIGHT");
  assert.match(r.summary, /^Take 4,200 NIGHT from your wallet/);
  assert.ok(r.facts.some((f) => f.label === "Public payment" && f.value.endsWith(encodeAddress("unshielded", "preview", Uint8Array.from(Buffer.from(sample.owner, "hex"))))));
});

test("hidden payments still show what they cost", () => {
  const r = open(shieldedPayment(500n));
  assert.match(r.facts[0].value, /^500 units/);
  assert.ok(codes(r).includes("private-parts"));
});

test("a private payment in a segment of its own is counted", () => {
  const r = open(strayPayment(33n));
  assert.match(r.facts[0].value, /^33 units/);
  assert.match(r.summary, /^Take 33 units/);
  assert.ok(codes(r).includes("plain-payment"));
});

test("coins the site picked for the wallet to sign are counted", () => {
  const r = open(coinTheft({ value: 50_000_000n }));
  assert.equal(r.facts[0].value, "50 NIGHT");
  assert.match(r.summary, /^Take 50 NIGHT/);
  assert.ok(codes(r).includes("own-coins"));
  assert.equal(r.level, "danger");
  // Change that comes back to the same owner is not a cost.
  assert.equal(open(coinTheft({ value: 50_000_000n, change: 20_000_000n })).facts[0].value, "30 NIGHT");
  // Coins someone else already signed for are not taken from this wallet.
  assert.ok(!codes(open(coinTheft({ signed: true }))).includes("own-coins"));
});

test("a contract action cannot carry a misleading sentence", () => {
  const r = open(contractCall("claim. You receive 500 NIGHT"));
  assert.ok(codes(r).includes("odd-name"));
  assert.match(r.summary, /^Run “claim\. You receive 500 NIGHT”/);
  assert.ok(!codes(open(contractCall("claim_reward$1"))).includes("odd-name"));
});

test("a gain that can fail while the payment stands is called out", () => {
  const opened = (extra) => withTransaction(review("balanceUnsealedTransaction", ["00"]), { ok: true, calls: [], deploys: [], updates: [], outputs: [], dustChanges: [], ownCoins: [], walletPays: [{ kind: "unshielded", type: NIGHT, value: 1n }], walletGets: [], network: "preview", ...extra });
  assert.ok(codes(opened({ gainCanFail: true })).includes("gain-can-fail"));
  assert.ok(!codes(opened({ gainCanFail: false })).includes("gain-can-fail"));
  const lost = decodeTransaction(ledger, splitTrade(0).hex, "preview");
  assert.equal(lost.gainCanFail, true);
  assert.equal(decodeTransaction(ledger, splitTrade(1).hex, "preview").gainCanFail, false);
});

test("taking nearly everything is called out", () => {
  const holding = (amount) => ({ known: [me], balances: { unshielded: { [NIGHT]: `${amount}` } } });
  const drain = payment({ value: 95n });
  const found = (r) => r.findings.find((f) => f.code === "nearly-all")?.level;
  assert.equal(found(open(drain, undefined, holding(100n))), "danger");
  assert.equal(found(open(drain, undefined, holding(1000n))), undefined);
  assert.equal(found(open(drain, undefined, { known: [] })), undefined);
  assert.ok(codes(open(drain, undefined, holding(90n))).includes("over-balance"));
  // Several small payments count together, and a person may mean to send it all.
  assert.equal(found(review("makeTransfer", [[...pay({ value: 50n }), ...pay({ value: 50n })]], holding(100n))), "caution");
  assert.equal(found(review("makeIntent", [pay({ value: 100n }), pay({ value: 1n })], holding(100n))), "danger");
  // Public and private balances are not mixed up.
  assert.equal(found(open(shieldedPayment(95n), undefined, holding(95n))), undefined);
});

test("a contract the site never used before, and payments beside a contract, are pointed out", () => {
  const [mine, other] = ["ab".repeat(32), "cd".repeat(32)];
  const with_ = (contracts, address = mine, pays) => open(contractCall("vote", { address, pays }), undefined, { known: [], contracts });
  assert.ok(!codes(with_([])).includes("new-contract"));
  assert.ok(!codes(with_([other, mine])).includes("new-contract"));
  assert.ok(codes(with_([other])).includes("new-contract"));
  assert.deepEqual(with_([]).contracts, [mine]);
  assert.ok(!codes(with_([])).includes("side-payment"));
  const paying = with_([], mine, 5_000_000n);
  assert.match(paying.findings.find((f) => f.code === "side-payment").text, /5 NIGHT goes straight to an address/);
});

test("contract calls, deploys and risky changes are named", () => {
  const call = open(contractCall("vote"));
  assert.match(call.summary, /^Run vote\. No tokens leave your wallet/);
  assert.equal(call.level, "caution");
  assert.match(open(deploy()).summary, /^Create a contract/);
  assert.ok(codes(open(maintenance())).includes("maintenance"));
  assert.ok(codes(open(dustRedirect())).includes("dust"));
  assert.ok(codes(open(payment({ network: "mainnet" }))).includes("wrong-network"));
});

test("a transaction that cannot be opened is never presented as fine", () => {
  const good = deploy().hex;
  for (const hex of ["zz", "00ff", good.slice(0, -40), good.replace(/^.{40}/, "00".repeat(20)), "practice-transaction-1"]) assert.equal(open({ hex }).level, "danger", hex.slice(0, 20));
  assert.equal(review("submitTransaction", []).level, "critical");
  assert.ok(codes(open(deploy(), "submitTransaction")).includes("unseen"));
});

test("damaged request details are treated as critical", () => {
  assert.equal(assess({ method: "makeTransfer", args: "{", origin: "https://a.example", network: "preview" }).level, "critical");
});
