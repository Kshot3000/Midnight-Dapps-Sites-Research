import assert from "node:assert/strict";
import { test } from "node:test";
import { CONNECTOR_VERSION, REVIEWED_METHODS, formatReview, reviewRequest } from "../src/review.mjs";
import { SAMPLE_REQUESTS } from "../src/samples.mjs";

test("the reviewed surface is the DApp Connector 4.1.0 methods plus the one invented presentation", () => {
  assert.equal(CONNECTOR_VERSION, "4.1.0");
  for (const m of ["connect", "hintUsage", "getConnectionStatus", "getConfiguration", "getShieldedAddresses", "getUnshieldedAddress", "getShieldedBalances", "getUnshieldedBalances", "getDustBalance", "getDustAddress", "getTxHistory", "balanceUnsealedTransaction", "balanceSealedTransaction", "makeTransfer", "makeIntent", "signData", "getProvingProvider", "submitTransaction", "presentCredential"]) {
    assert.ok(REVIEWED_METHODS.includes(m), m);
  }
  // GROK-57 F1: these names are NOT in DApp Connector 4.1.0 and must
  // never be reviewed as if they were.
  for (const m of ["balanceTransaction", "transferTransaction", "proveTransaction"]) {
    assert.ok(!REVIEWED_METHODS.includes(m), m);
    assert.equal(reviewRequest({ method: m, origin: "https://x.example", network: "preview" }).risk, "blocked", m);
  }
});

test("every review defaults to reject — the reviewer never approves", () => {
  for (const s of SAMPLE_REQUESTS) {
    assert.equal(reviewRequest(s.request).defaultAction, "reject", s.id);
  }
});

test("connect hands over no address in 4.1.0 — addresses leave through their own reviewed calls (GROK-57 F4)", () => {
  const r = reviewRequest({ method: "connect", origin: "https://workshop.example", network: "preview" });
  assert.ok(!r.shares.some((s) => s.includes("address")));
  assert.ok(r.keepsPrivate.some((s) => s.includes("connect() hands over none")));
  assert.ok(r.keepsPrivate.some((s) => s.includes("seed phrase")));
  assert.equal(r.risk, "medium");
  const a = reviewRequest({ method: "getUnshieldedAddress", origin: "https://workshop.example", network: "preview" });
  assert.ok(a.shares.some((s) => s.includes("unshielded wallet address")));
});

test("prototype-key method names review as blocked instead of throwing (GROK-57 F2)", () => {
  for (const m of ["constructor", "toString", "hasOwnProperty", "valueOf", "__proto__"]) {
    const r = reviewRequest({ method: m, origin: "https://x.example", network: "preview" });
    assert.equal(r.risk, "blocked", m);
    assert.ok(r.warnings.some((w) => w.includes("unknown method")), m);
  }
});

test("a presentation with no origin at all is reject-worthy and high risk (GROK-57 F3)", () => {
  const r = reviewRequest({
    method: "presentCredential",
    network: "preview",
    params: { claim: "holder is over 21", challenge: "sample-challenge-7f3a", challengeFresh: true, originMatchesTab: true },
  });
  assert.ok(r.warnings.some((w) => w.includes("no origin at all")));
  assert.equal(r.risk, "high");
});

test("every review marks the shown origin as browser-observed, sample data here (GROK-57 F3)", () => {
  const r = reviewRequest({ method: "connect", origin: "https://workshop.example", network: "preview" });
  assert.ok(r.invented.some((s) => s.includes("the browser would observe")));
});

test("a fresh, origin-matching presentation proves the claim and shares no attribute", () => {
  const r = reviewRequest(SAMPLE_REQUESTS.find((s) => s.id === "present-over21").request);
  assert.ok(r.proves.some((s) => s.includes("over 21")));
  assert.ok(r.keepsPrivate.some((s) => s.includes("credential itself")));
  assert.ok(!r.warnings.some((w) => w.endsWith("— reject")));
  assert.equal(r.risk, "low");
});

test("a reused challenge is flagged reject-worthy and high risk", () => {
  const r = reviewRequest(SAMPLE_REQUESTS.find((s) => s.id === "present-replayed-challenge").request);
  assert.ok(r.warnings.some((w) => w.includes("replayed")));
  assert.equal(r.risk, "high");
});

test("an origin mismatch is flagged reject-worthy and high risk", () => {
  const r = reviewRequest(SAMPLE_REQUESTS.find((s) => s.id === "present-origin-mismatch").request);
  assert.ok(r.warnings.some((w) => w.includes("does not match the active tab")));
  assert.equal(r.risk, "high");
});

test("the presentation method is always marked invented — it is not in the connector", () => {
  const r = reviewRequest(SAMPLE_REQUESTS.find((s) => s.id === "present-over21").request);
  assert.ok(r.invented.some((s) => s.includes("not a DApp Connector 4.1.0 method")));
  assert.ok(r.invented.some((s) => s.includes("no origin")));
});

test("a non-testnet network is blocked, whatever the method", () => {
  const r = reviewRequest(SAMPLE_REQUESTS.find((s) => s.id === "submit-mainnet").request);
  assert.equal(r.risk, "blocked");
  assert.ok(r.warnings.some((w) => w.includes("not a labelled testnet")));
  assert.equal(reviewRequest({ method: "connect", origin: "https://x.example", network: "mainnet" }).risk, "blocked");
});

test("an unknown method is blocked and named", () => {
  const r = reviewRequest({ method: "exportSeedPhrase", origin: "https://x.example", network: "preview" });
  assert.equal(r.risk, "blocked");
  assert.ok(r.warnings.some((w) => w.includes("unknown method")));
});

test("signData warns the signature is linkable to the unshielded address", () => {
  const r = reviewRequest(SAMPLE_REQUESTS.find((s) => s.id === "sign-data").request);
  assert.ok(r.warnings.some((w) => w.includes("linkable to your unshielded address")));
  assert.equal(r.risk, "high");
});

test("a transfer with no recipient or amount shown cannot be judged — both warn at reject level (CLAUDE-SHROUD-40)", () => {
  for (const method of ["makeTransfer", "makeIntent"]) {
    const r = reviewRequest({ method, origin: "https://x.example", network: "preview" });
    assert.ok(r.warnings.some((w) => (w.includes("no recipient is shown") || w.includes("no intended recipient is shown")) && w.endsWith("— reject")), method);
    assert.ok(r.warnings.some((w) => (w.includes("no amount is shown") || w.includes("no intended amount is shown")) && w.endsWith("— reject")), method);
    assert.ok(!r.shares.some((s) => s.includes("recipient:")), method);
    assert.equal(r.risk, "high", method);
    assert.equal(r.defaultAction, "reject", method);
  }
});

test("a blank recipient or empty amount counts as not shown (CLAUDE-SHROUD-40)", () => {
  // CLAUDE-SHROUD-51 (GROK-78 F2): the blank case now runs for BOTH
  // methods, and the recipient and amount warnings must END in
  // "— reject" for both — before, makeIntent's blank recipient and
  // makeTransfer's reject suffix passed every behaviour test when
  // mutated.
  for (const method of ["makeTransfer", "makeIntent"]) {
    const r = reviewRequest({ method, origin: "https://x.example", network: "preview", params: { recipient: "   ", amount: "" } });
    assert.ok(r.warnings.some((w) => (w.includes("no recipient is shown") || w.includes("no intended recipient is shown")) && w.endsWith("— reject")), method);
    assert.ok(r.warnings.some((w) => (w.includes("no amount is shown") || w.includes("no intended amount is shown")) && w.endsWith("— reject")), method);
    assert.ok(!r.shares.some((s) => s.includes("recipient:")), method);
  }
  const ok = reviewRequest({ method: "makeTransfer", origin: "https://x.example", network: "preview", params: { recipient: "sample-recipient", amount: 0 } });
  assert.ok(ok.shares.some((s) => s.includes("the recipient: sample-recipient")));
  assert.ok(ok.shares.some((s) => s.includes("the amount: 0")));
  assert.ok(!ok.warnings.some((w) => w.includes("not shown")));
});

test("the shipped sign-data sample's review carries the cannot-read warning and lists no message (CLAUDE-SHROUD-51, GROK-78 F3)", () => {
  const sample = SAMPLE_REQUESTS.find((s) => s.id === "sign-data");
  assert.ok(sample, "the shipped sign-data sample exists");
  const r = reviewRequest(sample.request);
  assert.ok(r.warnings.some((w) => w.includes("never sign what you cannot read — reject")),
    "the sample carries no message, so its review must warn at reject level");
  assert.ok(!r.shares.some((s) => s.includes("the message being signed")),
    "no message may be listed as shown for the shipped sample");
});

test("signData shows the message being signed, and warns at reject level when it is not shown (CLAUDE-SHROUD-40)", () => {
  const shown = reviewRequest({ method: "signData", origin: "https://x.example", network: "preview", params: { message: "sample message" } });
  assert.ok(shown.shares.some((s) => s.includes("the message being signed: sample message")));
  assert.ok(!shown.warnings.some((w) => w.includes("never sign what you cannot read")));
  const hidden = reviewRequest({ method: "signData", origin: "https://x.example", network: "preview", params: { message: "  " } });
  assert.ok(hidden.warnings.some((w) => w.includes("never sign what you cannot read — reject")));
  assert.equal(hidden.risk, "high");
});

test("a presentation with no claim shown cannot be judged — it warns at reject level and lists no proof (CLAUDE-SHROUD-42)", () => {
  const base = { method: "presentCredential", origin: "https://x.example", network: "preview" };
  for (const params of [
    { challenge: "sample-challenge-7f3a", challengeFresh: true, originMatchesTab: true },
    { claim: "   ", challenge: "sample-challenge-7f3a", challengeFresh: true, originMatchesTab: true },
    { claim: 42, challenge: "sample-challenge-7f3a", challengeFresh: true, originMatchesTab: true },
  ]) {
    const r = reviewRequest({ ...base, params });
    assert.ok(r.warnings.some((w) => w.includes("no claim is shown")), JSON.stringify(params));
    assert.ok(r.warnings.some((w) => w.endsWith("— reject")), JSON.stringify(params));
    assert.equal(r.proves.length, 0, JSON.stringify(params));
    assert.equal(r.risk, "high", JSON.stringify(params));
    assert.equal(r.defaultAction, "reject", JSON.stringify(params));
  }
  const shown = reviewRequest({ ...base, params: { claim: "holder is over 21", challenge: "sample-challenge-7f3a", challengeFresh: true, originMatchesTab: true } });
  assert.ok(shown.proves.some((s) => s.includes('the claim "holder is over 21" holds')));
  assert.ok(!shown.warnings.some((w) => w.includes("no claim is shown")));
});

test("a transaction request with no transaction shown cannot be judged — it warns at reject level (CLAUDE-SHROUD-43)", () => {
  for (const method of ["balanceUnsealedTransaction", "balanceSealedTransaction", "submitTransaction"]) {
    for (const params of [undefined, {}, { transaction: "   " }, { transaction: 42 }]) {
      const r = reviewRequest({ method, origin: "https://x.example", network: "preview", params });
      assert.ok(r.warnings.some((w) => w.includes("no transaction is shown")), `${method} ${JSON.stringify(params)}`);
      assert.ok(r.warnings.some((w) => w.endsWith("— reject")), method);
      assert.ok(!r.shares.some((s) => s.includes("the transaction")), method);
      // CLAUDE-SHROUD-54 (GROK-79 F3): no share at all may survive —
      // the old check missed submitTransaction's second share, "the
      // proved transaction, submitted to the network…", which does
      // not contain "the transaction".
      assert.equal(r.shares.length, 0, method);
      assert.ok(!r.shares.some((s) => s.includes("transaction")), method);
      assert.equal(r.proves.length, 0, method);
      assert.equal(r.risk, "high", method);
      assert.equal(r.defaultAction, "reject", method);
    }
  }
  for (const method of ["balanceUnsealedTransaction", "balanceSealedTransaction"]) {
    const shown = reviewRequest({ method, origin: "https://x.example", network: "preview", params: { transaction: "sample transaction summary" } });
    assert.ok(shown.shares.some((s) => s.includes("the transaction being balanced: sample transaction summary")), method);
    assert.ok(shown.proves.some((s) => s.includes("the transaction balances")), method);
    assert.ok(!shown.warnings.some((w) => w.includes("no transaction is shown")), method);
  }
  const shownSubmit = reviewRequest({ method: "submitTransaction", origin: "https://x.example", network: "preview", params: { transaction: "sample transaction summary" } });
  assert.ok(shownSubmit.shares.some((s) => s.includes("the transaction being submitted: sample transaction summary")));
  assert.ok(!shownSubmit.warnings.some((w) => w.includes("no transaction is shown")));
});

test("a blank amount or blank challenge is no amount / no challenge — both warn at reject level (CLAUDE-SHROUD-44)", () => {
  for (const method of ["makeTransfer", "makeIntent"]) {
    for (const amount of ["   ", NaN, Infinity]) {
      const r = reviewRequest({ method, origin: "https://x.example", network: "preview", params: { recipient: "sample-recipient", amount } });
      assert.ok(r.warnings.some((w) => w.includes("no amount is shown") || w.includes("no intended amount is shown")), `${method} ${String(amount)}`);
      assert.ok(r.warnings.some((w) => w.endsWith("— reject")), method);
      assert.ok(!r.shares.some((s) => s.includes("amount:")), method);
      assert.equal(r.risk, "high", method);
    }
    const shown = reviewRequest({ method, origin: "https://x.example", network: "preview", params: { recipient: "sample-recipient", amount: "10 (sample units)" } });
    assert.ok(shown.shares.some((s) => s.includes("amount: 10 (sample units)")), method);
    assert.ok(!shown.warnings.some((w) => w.includes("amount is shown")), method);
  }
  const blankChallenge = reviewRequest({ method: "presentCredential", origin: "https://x.example", network: "preview", params: { claim: "holder is over 21", challenge: "   ", challengeFresh: true, originMatchesTab: true } });
  assert.ok(blankChallenge.warnings.some((w) => w.includes("no fresh challenge")));
  assert.ok(blankChallenge.warnings.some((w) => w.endsWith("— reject")));
  assert.equal(blankChallenge.risk, "high");
  const fresh = reviewRequest({ method: "presentCredential", origin: "https://x.example", network: "preview", params: { claim: "holder is over 21", challenge: "sample-challenge-7f3a", challengeFresh: true, originMatchesTab: true } });
  assert.ok(!fresh.warnings.some((w) => w.includes("no fresh challenge")));
});

test("a non-scalar amount is no amount, and an unshown challenge is not listed as answered (CLAUDE-SHROUD-45)", () => {
  for (const method of ["makeTransfer", "makeIntent"]) {
    for (const amount of [true, { value: 10 }, []]) {
      const r = reviewRequest({ method, origin: "https://x.example", network: "preview", params: { recipient: "sample-recipient", amount } });
      assert.ok(r.warnings.some((w) => w.includes("no amount is shown") || w.includes("no intended amount is shown")), `${method} ${String(amount)}`);
      assert.ok(r.warnings.some((w) => w.endsWith("— reject")), method);
      assert.ok(!r.shares.some((s) => s.includes("amount:")), method);
      assert.equal(r.risk, "high", method);
    }
  }
  for (const challenge of [undefined, "   ", 42]) {
    const r = reviewRequest({ method: "presentCredential", origin: "https://x.example", network: "preview", params: { claim: "holder is over 21", challenge, challengeFresh: true, originMatchesTab: true } });
    assert.ok(!r.shares.some((s) => s.includes("challenge that was answered")), String(challenge));
    assert.ok(r.warnings.some((w) => w.includes("no fresh challenge")), String(challenge));
  }
  const answered = reviewRequest({ method: "presentCredential", origin: "https://x.example", network: "preview", params: { claim: "holder is over 21", challenge: "sample-challenge-7f3a", challengeFresh: true, originMatchesTab: true } });
  assert.ok(answered.shares.some((s) => s.includes("challenge that was answered")));
});

test("a proving request with no transaction shown cannot be judged — it warns at reject level and claims no proof (CLAUDE-SHROUD-46)", () => {
  for (const params of [undefined, {}, { transaction: "" }, { transaction: "   " }, { transaction: 42 }, { transaction: {} }]) {
    const r = reviewRequest({ method: "getProvingProvider", origin: "https://x.example", network: "preview", params });
    assert.ok(r.warnings.some((w) => w.includes("no transaction is shown")), JSON.stringify(params));
    assert.ok(r.warnings.some((w) => w.endsWith("— reject")));
    assert.ok(!r.shares.some((s) => s.includes("zero-knowledge proof")), JSON.stringify(params));
    assert.equal(r.proves.length, 0);
    assert.equal(r.risk, "high");
    assert.equal(r.defaultAction, "reject");
  }
  const shown = reviewRequest({ method: "getProvingProvider", origin: "https://x.example", network: "preview", params: { transaction: "sample transaction summary" } });
  assert.ok(shown.shares.some((s) => s.includes("the transaction being proved: sample transaction summary")));
  assert.ok(shown.shares.some((s) => s.includes("the resulting zero-knowledge proof")));
  assert.ok(shown.proves.some((s) => s.includes("the transaction's circuits hold")));
  assert.ok(!shown.warnings.some((w) => w.includes("no transaction is shown")));
});

test("a presentation lists the NightPass contract only when the request names one (CLAUDE-SHROUD-54, GROK-79 F4)", () => {
  const base = { method: "presentCredential", origin: "https://x.example", network: "preview" };
  const cred = { claim: "holder is over 21", challenge: "sample-challenge-7f3a", challengeFresh: true, originMatchesTab: true };
  for (const params of [cred, { ...cred, contract: "   " }, { ...cred, contract: 42 }, { ...cred, contract: null }]) {
    const r = reviewRequest({ ...base, params });
    assert.ok(!r.shares.some((s) => s.includes("which NightPass contract the credential belongs to")), JSON.stringify(params));
    assert.ok(r.shares.some((s) => s.includes("is not shown in this request")), JSON.stringify(params));
    assert.equal(r.risk, "low", JSON.stringify(params));
  }
  const shown = reviewRequest({ ...base, params: { ...cred, contract: "sample-nightpass-contract" } });
  assert.ok(shown.shares.some((s) => s.includes("sample-nightpass-contract")), "the named contract is shown by name");
  assert.ok(!shown.shares.some((s) => s.includes("is not shown in this request")));
  assert.equal(shown.risk, "low");
});

test("hintUsage lists the methods when the request names them, and says none are shown otherwise (CLAUDE-SHROUD-54, GROK-79 F5)", () => {
  const base = { method: "hintUsage", origin: "https://x.example", network: "preview" };
  const shown = reviewRequest({ ...base, params: { methods: ["makeTransfer", "signData"] } });
  assert.ok(shown.shares.some((s) => s.includes("makeTransfer") && s.includes("signData")), "the named methods are listed");
  assert.equal(shown.risk, "low");
  for (const params of [undefined, {}, { methods: [] }, { methods: "makeTransfer" }, { methods: [42, "  "] }, { methods: null }]) {
    const r = reviewRequest({ ...base, params });
    assert.ok(r.shares.some((s) => s.includes("no method list is shown")), JSON.stringify(params));
    assert.ok(!r.shares.some((s) => s.includes("makeTransfer")), JSON.stringify(params));
    assert.equal(r.risk, "low", JSON.stringify(params));
  }
});

test("a request without an origin gets the connector-has-no-origin warning", () => {
  const r = reviewRequest({ method: "getProvingProvider", network: "preview" });
  assert.ok(r.warnings.some((w) => w.includes("connector carries none")));
});

test("malformed requests throw instead of reviewing silently", () => {
  assert.throws(() => reviewRequest(null), /object/);
  assert.throws(() => reviewRequest({ network: "preview" }), /method/);
});

test("formatReview renders every non-empty section in plain terms", () => {
  const text = formatReview(reviewRequest(SAMPLE_REQUESTS.find((s) => s.id === "present-over21").request));
  for (const s of ["Shares:", "Proves:", "Keeps private:", "Invented surface:", "default action: reject"]) {
    assert.ok(text.includes(s), s);
  }
});

test("samples are schematic only — no real addresses, keys or funds language", () => {
  const raw = JSON.stringify(SAMPLE_REQUESTS);
  assert.doesNotMatch(raw, /addr1|mn_shield|seed phrase is|private key is/i);
  for (const s of SAMPLE_REQUESTS) assert.ok(["preview", "preprod", "mainnet"].includes(s.request.network));
});

test("a blank or whitespace origin is no origin at all (CLAUDE-SHROUD-16, GROK-61 F1)", () => {
  for (const origin of ["", "   "]) {
    const r = reviewRequest({
      method: "presentCredential",
      origin,
      network: "preview",
      params: { claim: "holder is over 21", challenge: "sample-challenge-7f3a", challengeFresh: true, originMatchesTab: true },
    });
    assert.equal(r.origin, null, JSON.stringify(origin));
    assert.equal(r.risk, "high", JSON.stringify(origin));
    assert.ok(r.warnings.some((w) => w.includes("no origin at all")), JSON.stringify(origin));
    assert.match(formatReview(r), /from \(no origin\)/);
  }
  const c = reviewRequest({ method: "connect", origin: "  ", network: "preview" });
  assert.equal(c.origin, null);
  assert.ok(c.warnings.some((w) => w.includes("no origin supplied")));
});

test("the warning-free read reviews pin their exact shares, keeps-private and low risk (CLAUDE-SHROUD-84)", () => {
  // Slice-84 pin sweep: the simple read reviewers were covered only
  // by the surface test (the method exists) and the default-reject
  // test — their actual disclosure text rested on the code alone.
  // Pin each one's exact shares / keeps-private, no proves, no
  // warnings, low risk.
  const cases = [
    ["getConnectionStatus", ["whether the wallet is currently connected"], ["your addresses, balances and history"]],
    ["getConfiguration", ["the wallet's network configuration (which network it is set to)"], ["your addresses, balances and history"]],
    ["getShieldedBalances", ["your shielded balance totals"], ["which transactions built those balances"]],
    ["getDustBalance", ["your DUST balance total (fee capacity)"], ["the NIGHT that generates that DUST and its registration state"]],
  ];
  for (const [method, shares, keepsPrivate] of cases) {
    const r = reviewRequest({ method, origin: "https://workshop.example", network: "preview" });
    assert.deepEqual(r.shares, shares, method);
    assert.deepEqual(r.proves, [], method);
    assert.deepEqual(r.keepsPrivate, keepsPrivate, method);
    assert.deepEqual(r.warnings, [], method);
    assert.equal(r.risk, "low", method);
  }
});

test("the warned read reviews pin their exact shares, keeps-private, warnings and medium risk (CLAUDE-SHROUD-84)", () => {
  // The read reviewers that carry a recognition / linkability /
  // fingerprint warning review medium on that warning alone — pin
  // the exact warning text alongside the shares and keeps-private.
  const cases = [
    ["getShieldedAddresses", ["your shielded address for this session"], ["which transactions and balances belong to that address"], ["a shielded address you hand to a site can be recognised by that site on later visits"]],
    ["getUnshieldedAddress", ["your unshielded wallet address (public, linkable across sites)"], ["your shielded addresses and private state"], ["the unshielded address is public and linkable — every site you give it to can correlate you"]],
    ["getDustAddress", ["your DUST address"], ["your shielded and unshielded addresses"], ["a DUST address you hand to a site can be recognised by that site on later visits"]],
    ["getTxHistory", ["your transaction history entries the wallet returns"], ["witness data and private state behind those transactions"], ["transaction history is a rich fingerprint — a site can correlate it across visits"]],
  ];
  for (const [method, shares, keepsPrivate, warnings] of cases) {
    const r = reviewRequest({ method, origin: "https://workshop.example", network: "preview" });
    assert.deepEqual(r.shares, shares, method);
    assert.deepEqual(r.proves, [], method);
    assert.deepEqual(r.keepsPrivate, keepsPrivate, method);
    assert.deepEqual(r.warnings, warnings, method);
    assert.equal(r.risk, "medium", method);
  }
});

test("getUnshieldedBalances shares the totals and their linkable address, and keeps nothing listed private (CLAUDE-SHROUD-84)", () => {
  // The one read review with an empty keeps-private list: the
  // balances and the address they belong to are public-chain data,
  // so the review lists nothing as kept private — pin that as the
  // honest current behaviour, not an oversight to fill in silently.
  const r = reviewRequest({ method: "getUnshieldedBalances", origin: "https://workshop.example", network: "preview" });
  assert.deepEqual(r.shares, ["your unshielded balance totals", "the unshielded address those balances belong to (public, linkable)"]);
  assert.deepEqual(r.proves, []);
  assert.deepEqual(r.keepsPrivate, []);
  assert.deepEqual(r.warnings, ["unshielded balances are public-chain data; the site can correlate them"]);
  assert.equal(r.risk, "medium");
});
