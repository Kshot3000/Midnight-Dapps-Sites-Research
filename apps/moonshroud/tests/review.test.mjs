import assert from "node:assert/strict";
import { test } from "node:test";
import { CONNECTOR_VERSION, REVIEWED_METHODS, TESTNETS, formatReview, methodLabel, networkLabel, reviewRequest } from "../src/review.mjs";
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

test("connect and hintUsage pin their exact shares, keeps-private, warnings and risk (CLAUDE-SHROUD-85)", () => {
  // Slice-85 pin sweep, part 2 of the review-core sweep: slice 84
  // pinned the nine simple reads; connect and hintUsage were still
  // covered only by fragment assertions (the GROK-57 F4 connect test
  // checks one keeps-private line; the slice-54 hintUsage test checks
  // shares only). Pin both reviewers in full.
  const c = reviewRequest({ method: "connect", origin: "https://workshop.example", network: "preview" });
  assert.deepEqual(c.shares, ["that a wallet is connected, and the network it connected to"]);
  assert.deepEqual(c.proves, []);
  assert.deepEqual(c.keepsPrivate, [
    "your wallet addresses — connect() hands over none; each address read is reviewed separately",
    "your seed phrase and private keys (never shared, ever)",
    "your browsing history and saved sign-ins (vault stays local)",
  ]);
  assert.deepEqual(c.warnings, ["connecting identifies this wallet to the site for the whole session"]);
  assert.equal(c.risk, "medium");

  const named = reviewRequest({ method: "hintUsage", origin: "https://workshop.example", network: "preview", params: { methods: ["getShieldedBalances", "signData"] } });
  assert.deepEqual(named.shares, ["which connector methods the site says it intends to use: getShieldedBalances, signData"]);
  assert.deepEqual(named.proves, []);
  assert.deepEqual(named.keepsPrivate, ["everything else — a usage hint grants no access by itself"]);
  assert.deepEqual(named.warnings, []);
  assert.equal(named.risk, "low");

  const unnamed = reviewRequest({ method: "hintUsage", origin: "https://workshop.example", network: "preview", params: {} });
  assert.deepEqual(unnamed.shares, ["that the site says it intends to use connector methods — no method list is shown in this request"]);
  assert.deepEqual(unnamed.keepsPrivate, ["everything else — a usage hint grants no access by itself"]);
  assert.deepEqual(unnamed.warnings, []);
  assert.equal(unnamed.risk, "low");
});

test("the shown-transaction reviews pin their exact shares, proves, keeps-private and low risk (CLAUDE-SHROUD-85)", () => {
  // Slices 43/46 pinned the UNSHOWN-transaction cases for the balance,
  // submit and proving reviews; their shown cases — the disclosure
  // text a user reads when a transaction IS shown — rested on the
  // reviewer code alone. Pin all four shown cases in full, including
  // getProvingProvider's invented-surface line.
  const bal = [
    "the transaction being balanced: tx-sample-1",
    "the transaction's public inputs and fee (DUST) structure",
  ];
  for (const method of ["balanceUnsealedTransaction", "balanceSealedTransaction"]) {
    const r = reviewRequest({ method, origin: "https://workshop.example", network: "preview", params: { transaction: "tx-sample-1" } });
    assert.deepEqual(r.shares, bal, method);
    assert.deepEqual(r.proves, ["the transaction balances — inputs cover outputs plus fees"], method);
    assert.deepEqual(r.keepsPrivate, ["your private state and witness data stay in the wallet"], method);
    assert.deepEqual(r.warnings, [], method);
    assert.equal(r.risk, "low", method);
  }

  const sub = reviewRequest({ method: "submitTransaction", origin: "https://workshop.example", network: "preview", params: { transaction: "tx-sample-1" } });
  assert.deepEqual(sub.shares, [
    "the transaction being submitted: tx-sample-1",
    "the proved transaction, submitted to the network the wallet is set to",
  ]);
  assert.deepEqual(sub.proves, []);
  assert.deepEqual(sub.keepsPrivate, ["nothing new — submission reveals only what the proof already carries"]);
  assert.deepEqual(sub.warnings, []);
  assert.equal(sub.risk, "low");

  const prov = reviewRequest({ method: "getProvingProvider", origin: "https://workshop.example", network: "preview", params: { transaction: "tx-sample-1" } });
  assert.deepEqual(prov.shares, [
    "the transaction being proved: tx-sample-1",
    "the resulting zero-knowledge proof and the transaction's public inputs",
  ]);
  assert.deepEqual(prov.proves, ["the transaction's circuits hold, without revealing the witnesses"]);
  assert.deepEqual(prov.keepsPrivate, ["every witness value the proof was built from"]);
  assert.deepEqual(prov.warnings, []);
  assert.equal(prov.invented[0], "a plain-language disclosure summary for a proof: the wallet sees a serialized preimage, not a labelled list of what the proof discloses — this summary is Moonshroud's invented surface");
  assert.equal(prov.risk, "low");
});

test("the shown value-moving reviews pin their exact shares, warnings and high risk (CLAUDE-SHROUD-85)", () => {
  // makeTransfer / makeIntent / signData / presentCredential had
  // their warning cases pinned per finding (slices 40, 42, 44, 45,
  // 51, 54), but a fully-shown request's complete review — every
  // share, prove, keeps-private line and the finality / linkability
  // warning, at high risk for the three connector methods — was
  // asserted only in fragments. Pin the shown cases in full; the
  // fresh presentation pins low with its two invented lines.
  const tr = reviewRequest({ method: "makeTransfer", origin: "https://workshop.example", network: "preview", params: { recipient: "addr-sample", amount: 25 } });
  assert.deepEqual(tr.shares, ["the recipient: addr-sample", "the amount: 25"]);
  assert.deepEqual(tr.proves, []);
  assert.deepEqual(tr.keepsPrivate, ["your remaining balance and other holdings"]);
  assert.deepEqual(tr.warnings, ["a transfer the user approves here is final once submitted"]);
  assert.equal(tr.risk, "high");

  const intent = reviewRequest({ method: "makeIntent", origin: "https://workshop.example", network: "preview", params: { recipient: "addr-sample", amount: "25" } });
  assert.deepEqual(intent.shares, ["the intended recipient: addr-sample", "the intended amount: 25"]);
  assert.deepEqual(intent.proves, []);
  assert.deepEqual(intent.keepsPrivate, ["your remaining balance and other holdings"]);
  assert.deepEqual(intent.warnings, ["an intent the user approves here is final once submitted"]);
  assert.equal(intent.risk, "high");

  const sig = reviewRequest({ method: "signData", origin: "https://workshop.example", network: "preview", params: { message: "hello" } });
  assert.deepEqual(sig.shares, ["a signature over the site's message", "the message being signed: hello"]);
  assert.deepEqual(sig.proves, []);
  assert.deepEqual(sig.keepsPrivate, ["the private key itself (only the signature leaves)"]);
  assert.deepEqual(sig.warnings, ["the signature is made with your unshielded key and is linkable to your unshielded address"]);
  assert.equal(sig.risk, "high");

  const pres = reviewRequest({ method: "presentCredential", origin: "https://workshop.example", network: "preview", params: { claim: "over 21", challenge: "ch-123", challengeFresh: true, originMatchesTab: true, contract: "nightpass-1" } });
  assert.deepEqual(pres.shares, [
    "the challenge that was answered (public once presented)",
    "which NightPass contract the credential belongs to: nightpass-1 (public)",
  ]);
  assert.deepEqual(pres.proves, ['the claim "over 21" holds for your credential — yes/no only']);
  assert.deepEqual(pres.keepsPrivate, [
    "the credential itself and every attribute behind the claim",
    "your identity — the verifier learns the boolean, nothing else",
  ]);
  assert.deepEqual(pres.warnings, []);
  assert.deepEqual(pres.invented.slice(0, 2), [
    "presentCredential is not a DApp Connector 4.1.0 method — it is the presentation surface Moonshroud would add",
    "origin binding: the connector carries no origin; only the browser knows it",
  ]);
  assert.equal(pres.risk, "low");
});

test("a presentation's freshness counts only the boolean true — a truthy stand-in still warns at reject level (CLAUDE-SHROUD-92)", () => {
  // The freshness check is `challengeFresh !== true` on purpose:
  // a pasted request (slice 39) carries JSON the user supplies,
  // where "true" as a string, 1 or an object are all realistic —
  // and none of them is the wallet's boolean. Until this slice
  // the strictness rested on the code alone: relaxing either
  // check to a truthiness test passed every test while quietly
  // reviewing a replayable presentation clean.
  const base = { claim: "holder is over 21", challenge: "sample-challenge-7f3a", challengeFresh: true, originMatchesTab: true };
  for (const standIn of ["true", "yes", 1, {}, []]) {
    const r = reviewRequest({ method: "presentCredential", origin: "https://tickets.example", network: "preview", params: { ...base, challengeFresh: standIn } });
    assert.ok(r.warnings.includes("no fresh challenge: a presentation without one can be replayed — reject"), `challengeFresh=${JSON.stringify(standIn)}`);
    assert.equal(r.risk, "high", `challengeFresh=${JSON.stringify(standIn)}`);
  }
  const fresh = reviewRequest({ method: "presentCredential", origin: "https://tickets.example", network: "preview", params: base });
  assert.deepEqual(fresh.warnings, []);
  assert.equal(fresh.risk, "low");
});

test("a presentation's origin match counts only the boolean true — a truthy stand-in still warns at reject level (CLAUDE-SHROUD-92)", () => {
  // Same strictness as the freshness check above, on the flag
  // that binds the presentation to the tab the user is looking
  // at: `originMatchesTab !== true`, pinned for the same reason.
  const base = { claim: "holder is over 21", challenge: "sample-challenge-7f3a", challengeFresh: true, originMatchesTab: true };
  for (const standIn of ["true", "yes", 1, {}, []]) {
    const r = reviewRequest({ method: "presentCredential", origin: "https://tickets.example", network: "preview", params: { ...base, originMatchesTab: standIn } });
    assert.ok(r.warnings.includes("the requesting origin does not match the active tab — reject"), `originMatchesTab=${JSON.stringify(standIn)}`);
    assert.equal(r.risk, "high", `originMatchesTab=${JSON.stringify(standIn)}`);
  }
  const matching = reviewRequest({ method: "presentCredential", origin: "https://tickets.example", network: "preview", params: base });
  assert.deepEqual(matching.warnings, []);
  assert.equal(matching.risk, "low");
});

test("the testnet check folds the network's case — Preview and PREPROD review as the testnets they name (CLAUDE-SHROUD-92)", () => {
  // riskOf and the blocked-warning check both compare the
  // lower-cased network against TESTNETS; dropping the fold
  // passed every test until this slice while silently blocking
  // a request whose only fault was capitalisation — and leaving
  // it blocked with no labelled-testnet warning, because the
  // warning's own check still folded. Both directions are
  // pinned: a cased testnet reviews on its merits, and a cased
  // non-testnet is blocked AND named by the warning.
  const folded = reviewRequest({ method: "getConnectionStatus", origin: "https://workshop.example", network: "PREPROD" });
  assert.equal(folded.risk, "low");
  assert.deepEqual(folded.warnings, []);
  const cased = reviewRequest({ method: "connect", origin: "https://workshop.example", network: "Preview" });
  assert.equal(cased.risk, "medium");
  assert.ok(!cased.warnings.some((w) => w.includes("not a labelled testnet")), "a cased testnet draws no blocked warning");
  const blocked = reviewRequest({ method: "getConnectionStatus", origin: "https://workshop.example", network: "MAINNET" });
  assert.equal(blocked.risk, "blocked");
  assert.ok(blocked.warnings.includes('network "MAINNET" is not a labelled testnet (Preview / Preprod) — blocked'));
  // The warning's own fold matters separately: an unknown method
  // on a cased testnet is blocked for the METHOD, and the warning
  // check must not blame a network that folds to a testnet.
  const methodBlocked = reviewRequest({ method: "notAConnectorMethod", origin: "https://workshop.example", network: "Preview" });
  assert.equal(methodBlocked.risk, "blocked");
  assert.ok(!methodBlocked.warnings.some((w) => w.includes("not a labelled testnet")), "a cased testnet draws no network warning even when the review is blocked for another reason");
});

test("a non-string method never reviews as a known method — it is unknown and blocked (CLAUDE-SHROUD-94)", () => {
  // Object.hasOwn coerces its key: ["connect"] looked up the real
  // connect reviewer and reviewed at medium risk on a testnet —
  // a malformed request presented as a genuine connector call
  // (probe on main 6c1c39e). A method counts only as the exact
  // string; anything else takes the unknown-method path.
  const asArray = reviewRequest({ method: ["connect"], origin: "https://workshop.example", network: "preview" });
  assert.equal(asArray.risk, "blocked");
  // The label itself is the JSON shape since CLAUDE-SHROUD-100 —
  // slice 94's String() label read as a genuine connect call.
  assert.equal(asArray.method, '["connect"]');
  assert.ok(asArray.warnings.some((w) => w.startsWith('unknown method "["connect"]"')), "the array method is named as unknown, not reviewed as connect");
  assert.ok(!asArray.shares.some((s) => s.includes("a wallet is connected")), "no connect shares are listed for a non-string method");
  const asObject = reviewRequest({ method: { toString: () => "makeTransfer" }, origin: "https://workshop.example", network: "preview" });
  assert.equal(asObject.risk, "blocked");
  assert.equal(typeof asObject.method, "string");
  const asNumber = reviewRequest({ method: 42, origin: "https://workshop.example", network: "preview" });
  assert.equal(asNumber.risk, "blocked");
  assert.equal(asNumber.method, "42");
  assert.equal(typeof asNumber.method, "string");
});

test("a non-string method is named by its JSON shape, never its coercion (CLAUDE-SHROUD-100)", () => {
  // Slice 94 took non-string methods down the unknown-method path
  // but named them by String() coercion — the label slice 95/96
  // forbade for networks. ["connect"] was labelled "connect": the
  // formatted header read "Request: connect from …", identical to
  // a genuine connect review's header, and the warning called it
  // an unknown method named "connect" — a method that IS known
  // (probe on main 33ba5db). A non-string method is now named by
  // its JSON shape in the method field, the warning and the
  // header, exactly as networkLabel names a non-string network.
  const asArray = reviewRequest({ method: ["connect"], origin: "https://workshop.example", network: "preview" });
  assert.equal(asArray.risk, "blocked");
  assert.equal(asArray.method, '["connect"]');
  assert.ok(asArray.warnings.some((w) => w.startsWith('unknown method "["connect"]"')), "the array method is named by its shape, not its coercion");
  assert.ok(formatReview(asArray).startsWith('Request: ["connect"] from https://workshop.example on preview'), "the header names the shape, not a genuine connect call");
  const asObject = reviewRequest({ method: { toString: () => "signData" }, origin: "https://workshop.example", network: "preview" });
  assert.equal(asObject.risk, "blocked");
  assert.equal(asObject.method, "{}");
  assert.ok(asObject.warnings.some((w) => w.startsWith('unknown method "{}"')), "the object method is named by its shape, not its toString");
  const asNumber = reviewRequest({ method: 42, origin: "https://workshop.example", network: "preview" });
  assert.equal(asNumber.method, "42");
});

test("a string method that merely stringifies like a known one still reviews normally (CLAUDE-SHROUD-94)", () => {
  const real = reviewRequest({ method: "connect", origin: "https://workshop.example", network: "preview" });
  assert.equal(real.risk, "medium");
  assert.ok(real.shares.some((s) => s.includes("a wallet is connected")));
});

test("a non-string network never counts as a testnet — it is blocked (CLAUDE-SHROUD-95)", () => {
  // The testnet gate coerced with String(): ["preview"] and an
  // object whose toString returns "preview" passed it, so a
  // malformed request reviewed at medium risk as if genuinely on
  // Preview — the slice-94 coercion defect one field over (probe
  // on main 5676ed4). A network counts only as the exact string.
  const asArray = reviewRequest({ method: "connect", origin: "https://workshop.example", network: ["preview"] });
  assert.equal(asArray.risk, "blocked");
  assert.ok(asArray.warnings.includes('network "["preview"]" is not a labelled testnet (Preview / Preprod) — blocked'), "the array network is blocked under its JSON shape, not its coercion");
  const asObject = reviewRequest({ method: "connect", origin: "https://workshop.example", network: { toString: () => "preview" } });
  assert.equal(asObject.risk, "blocked");
  assert.ok(asObject.warnings.some((w) => w.includes("not a labelled testnet")), "the object network draws the blocked warning");
  const asNumber = reviewRequest({ method: "connect", origin: "https://workshop.example", network: 0 });
  assert.equal(asNumber.risk, "blocked");
});

test("a genuine cased testnet string still passes the gate (CLAUDE-SHROUD-95)", () => {
  const cased = reviewRequest({ method: "connect", origin: "https://workshop.example", network: "Preview" });
  assert.equal(cased.risk, "medium");
  assert.ok(!cased.warnings.some((w) => w.includes("not a labelled testnet")), "a cased testnet string draws no blocked warning");
});

test("the rendered header never names a non-string network as a testnet (CLAUDE-SHROUD-96)", () => {
  // Slice 95 blocked a non-string network and named it by its JSON
  // shape in the warning, but formatReview still printed the raw
  // network through template coercion: ["preview"] and an object
  // whose toString returns "preview" rendered as "on preview" —
  // the blocked, malformed request's header was indistinguishable
  // from a genuine Preview request's (probe on main 69fda3c).
  const asArray = reviewRequest({ method: "connect", origin: "https://workshop.example", network: ["preview"] });
  assert.equal(asArray.risk, "blocked");
  assert.ok(formatReview(asArray).startsWith('Request: connect from https://workshop.example on ["preview"]'), "the array network renders under its JSON shape, not its coercion");
  const asObject = reviewRequest({ method: "connect", origin: "https://workshop.example", network: { toString: () => "preview" } });
  assert.equal(asObject.risk, "blocked");
  assert.ok(!formatReview(asObject).split("\n")[0].endsWith("on preview"), "the object network never renders as the string preview");
  const asNumber = reviewRequest({ method: "connect", origin: "https://workshop.example", network: 0 });
  assert.ok(formatReview(asNumber).startsWith("Request: connect from https://workshop.example on 0"));
  const genuine = reviewRequest({ method: "connect", origin: "https://workshop.example", network: "preview" });
  assert.ok(formatReview(genuine).startsWith("Request: connect from https://workshop.example on preview"), "a genuine string network still renders as itself");
  const unset = reviewRequest({ method: "connect", origin: "https://workshop.example" });
  assert.ok(formatReview(unset).startsWith("Request: connect from https://workshop.example on (no network)"), "an unset network still renders as (no network)");
});

test("a padded origin is normalised to the origin itself — the raw padding never reaches the review (CLAUDE-SHROUD-97)", () => {
  // normalizeOrigin judged an origin by its trimmed value since
  // slice 16 (a blank origin is no origin) but returned the RAW
  // string, so a request whose origin was " https://x.example "
  // reviewed with that padded string as its origin: the rendered
  // header showed the padding, the mediation log recorded it,
  // and the origin a user compared against their tab was not
  // the origin the core had judged (probe on main 38a65a4).
  const padded = reviewRequest({ method: "connect", origin: "  https://workshop.example  ", network: "preview" });
  assert.equal(padded.origin, "https://workshop.example");
  assert.ok(formatReview(padded).startsWith("Request: connect from https://workshop.example on preview"), "the header names the trimmed origin, not the padded raw string");
  const tabbed = reviewRequest({ method: "presentCredential", origin: "\thttps://tickets.example\n", network: "preview", params: { claim: "holder is over 21", challenge: "c-1", challengeFresh: true, originMatchesTab: true } });
  assert.equal(tabbed.origin, "https://tickets.example");
  assert.ok(!tabbed.warnings.some((w) => w.includes("no origin at all")), "a padded-but-real origin still counts as an origin for the presentation binding");
  const genuine = reviewRequest({ method: "connect", origin: "https://workshop.example", network: "preview" });
  assert.equal(genuine.origin, "https://workshop.example", "an unpadded origin is unchanged");
  const blank = reviewRequest({ method: "connect", origin: "   ", network: "preview" });
  assert.equal(blank.origin, null, "a whitespace-only origin is still no origin (slice 16)");
});

// CLAUDE-SHROUD-98: shown details are displayed trimmed — the
// value judged (blank = not shown) is the value shown, for the
// recipient, amount, message, transaction, claim and contract.
test("slice 98: padded shown details display trimmed", () => {
  const t = reviewRequest({ method: "makeTransfer", origin: "https://x.example", network: "preview", params: { recipient: "  addr1xyz  ", amount: "  5  " } });
  assert.deepEqual(t.shares.slice(0, 2), ["the recipient: addr1xyz", "the amount: 5"]);
  const i = reviewRequest({ method: "makeIntent", origin: "https://x.example", network: "preview", params: { recipient: "  addr1xyz  ", amount: 7 } });
  assert.deepEqual(i.shares.slice(0, 2), ["the intended recipient: addr1xyz", "the intended amount: 7"]);
  const s = reviewRequest({ method: "signData", origin: "https://x.example", network: "preview", params: { message: "  hello  " } });
  assert.ok(s.shares.includes("the message being signed: hello"));
  for (const m of ["balanceUnsealedTransaction", "balanceSealedTransaction", "submitTransaction", "getProvingProvider"]) {
    const r = reviewRequest({ method: m, origin: "https://x.example", network: "preview", params: { transaction: "  txabc  " } });
    assert.ok(r.shares.some((x) => x.includes(": txabc")), m);
    assert.ok(!r.shares.some((x) => x.includes("  txabc")), m);
  }
  const pc = reviewRequest({ method: "presentCredential", origin: "https://x.example", network: "preview", params: { claim: "  over-21  ", challenge: "ch", challengeFresh: true, originMatchesTab: true, contract: "  nightpass  " } });
  assert.ok(pc.proves.includes('the claim "over-21" holds for your credential — yes/no only'));
  assert.ok(pc.shares.includes("which NightPass contract the credential belongs to: nightpass (public)"));
});

// CLAUDE-SHROUD-99: the hintUsage method list is a shown detail
// too — slice 98 trimmed every other shown detail, but the usage
// hint's methods were filtered by their trimmed value (blank
// entries dropped, slice 54) yet joined RAW, so a padded method
// name displayed with padding the judgement had discarded.
test("slice 99: padded hintUsage method names display trimmed", () => {
  const r = reviewRequest({ method: "hintUsage", origin: "https://x.example", network: "preview", params: { methods: ["  connect  ", " signData "] } });
  assert.deepEqual(r.shares.slice(0, 1), ["which connector methods the site says it intends to use: connect, signData"]);
  const blank = reviewRequest({ method: "hintUsage", origin: "https://x.example", network: "preview", params: { methods: ["   "] } });
  assert.ok(blank.shares.includes("that the site says it intends to use connector methods — no method list is shown in this request"), "a blank-only method list still counts as no list shown (slice 54)");
});

// CLAUDE-SHROUD-102: the network label the core formats with is
// exported for the review page UI — slice 96 fixed formatReview's
// header, but shroud-ui.js rendered its own header (and the
// mediation log) from the RAW network through template coercion,
// so a pasted request with network ["preview"] — blocked by the
// core — still displayed "on preview" on the page, identical to a
// genuine Preview request (probe on main e10ba29).
test("slice 102: networkLabel names a non-string network by its JSON shape, never its coercion", () => {
  assert.equal(networkLabel(["preview"], "(no network)"), '["preview"]');
  assert.equal(networkLabel({ toString: () => "preview" }, "(no network)"), "{}");
  assert.equal(networkLabel("preview", "(no network)"), "preview");
  assert.equal(networkLabel(null, "(no network)"), "(no network)");
  assert.equal(networkLabel(undefined, "(unset)"), "(unset)");
  const r = reviewRequest({ method: "connect", origin: "https://x.example", network: ["preview"] });
  assert.equal(r.risk, "blocked");
  assert.equal(`on ${networkLabel(r.network, "(no network)")}`, 'on ["preview"]', "the UI header line built from the label must not read as a genuine testnet");
});

// CLAUDE-SHROUD-104: the JSON-shape rule itself threw on values
// JSON cannot serialize — a BigInt or a circular network/method
// made networkLabel/methodLabel throw inside reviewRequest, so a
// malformed request got no review at all instead of a blocked one
// named safely (probe on main 64c02a0: reviewRequest with network
// 10n throws "Do not know how to serialize a BigInt"; a circular
// network throws "Converting circular structure to JSON"). A value
// with no JSON shape is named by an unserializable-type tag, which
// no genuine string value can read as.
test("slice 104: an unserializable network is named by its type tag and blocked, never thrown", () => {
  assert.equal(networkLabel(10n, "(no network)"), "(unserializable bigint)");
  const circ = {}; circ.self = circ;
  assert.equal(networkLabel(circ, "(no network)"), "(unserializable object)");
  for (const network of [10n, circ]) {
    const r = reviewRequest({ method: "connect", origin: "https://x.example", network });
    assert.equal(r.risk, "blocked");
    assert.ok(r.warnings.some((w) => w.includes("(unserializable") && w.includes("is not a labelled testnet")), "the blocking warning names the network by its type tag");
    assert.ok(formatReview(r).includes("(unserializable"), "the formatted header names the network by its type tag");
  }
});

test("slice 104: an unserializable method takes the unknown-method path under its type tag", () => {
  const circ = {}; circ.self = circ;
  for (const method of [10n, circ]) {
    const r = reviewRequest({ method, origin: "https://x.example", network: "preview" });
    assert.equal(r.risk, "blocked");
    assert.ok(r.method.startsWith("(unserializable "), "the review's method field is the type tag, not a coercion");
    assert.ok(r.warnings.some((w) => w.includes("unknown method") && w.includes("(unserializable")), "the unknown-method warning names the method by its type tag");
  }
});

// CLAUDE-SHROUD-116: the core's shared constants were handed out
// live — TESTNETS is the very array the testnet gate reads, so any
// holder of the import could push "mainnet" into it and a mainnet
// submission stopped being blocked (probe on main 3f217d9: risk
// blocked -> high after the push); REVIEWED_METHODS was the same
// live hand-out. Both are frozen now: a mutation attempt throws
// and the gate is unchanged.
test("slice 116: the testnet gate list is frozen — mainnet cannot be pushed into it", () => {
  assert.ok(Object.isFrozen(TESTNETS));
  assert.throws(() => TESTNETS.push("mainnet"), TypeError);
  assert.deepEqual([...TESTNETS], ["preview", "preprod"]);
  const r = reviewRequest({ method: "submitTransaction", origin: "https://x.example", network: "mainnet" });
  assert.equal(r.risk, "blocked");
});

test("slice 116: the reviewed-method list is frozen", () => {
  assert.ok(Object.isFrozen(REVIEWED_METHODS));
  assert.throws(() => REVIEWED_METHODS.push("makeTransfer"), TypeError);
  assert.ok(!REVIEWED_METHODS.includes("balanceTransaction"));
});

// CLAUDE-SHROUD-117: the review record held the caller's network
// value by reference — reviewRequest stored `req.network` itself,
// so a caller (or the site-side code that supplied the request)
// mutating that value after the review changed what the review
// said: a blocked review of the array ["preview"] read
// ["PREVIEW-LOOKALIKE"] in its own formatted header after the
// caller rewrote the array in place (probe on main 041a99a).
// Every other field the review carries is a string extracted at
// review time; the network is now snapshotted the same way — a
// deep copy taken at review time — so the record of what was
// judged cannot be rewritten through the request afterwards.
test("slice 117: mutating the caller's network array after review does not change the review", () => {
  const network = ["preview"];
  const r = reviewRequest({ method: "submitTransaction", origin: "https://x.example", network, params: { transaction: "tx-1" } });
  assert.equal(r.risk, "blocked");
  assert.deepEqual(r.network, ["preview"]);
  assert.notEqual(r.network, network, "the review must not hold the caller's array itself");
  network[0] = "PREVIEW-LOOKALIKE";
  network.push("mainnet");
  assert.deepEqual(r.network, ["preview"], "the review still records the network that was judged");
  assert.ok(formatReview(r).startsWith('Request: submitTransaction from https://x.example on ["preview"]'), "the formatted header still names the judged network");
});

test("slice 117: mutating a nested network object after review does not change the review", () => {
  const network = { id: "preview" };
  const r = reviewRequest({ method: "connect", origin: "https://x.example", network });
  assert.equal(r.risk, "blocked");
  network.id = "mainnet";
  assert.deepEqual(r.network, { id: "preview" });
  assert.ok(formatReview(r).includes('on {"id":"preview"}'), "the formatted header still names the judged network shape");
});

test("slice 117: a cyclic network value is snapshotted without throwing and stays blocked", () => {
  const network = { id: "preview" };
  network.self = network;
  const r = reviewRequest({ method: "connect", origin: "https://x.example", network });
  assert.equal(r.risk, "blocked");
  assert.notEqual(r.network, network);
  assert.equal(r.network.id, "preview");
  assert.equal(r.network.self, r.network, "the snapshot keeps the cycle's shape, pointing at the copy");
  network.id = "mainnet";
  assert.equal(r.network.id, "preview");
});

test("an unknown string method is named trimmed, the name that counted (CLAUDE-SHROUD-128)", () => {
  // Every other string the review SHOWS is shown as judged:
  // the origin trimmed (slice 97), the shown details trimmed
  // (slice 98), a usage hint's method names trimmed (slice 99),
  // and the wallet stub records and answers the trimmed method
  // (slice 126). The one shown string still carrying padding the
  // judgement discarded was the unknown method's own name:
  // methodLabel returned a string method as itself, so a
  // " connect " request was headed "Request:  connect  from ...",
  // warned as unknown method " connect ", and recorded in the
  // mediation log under " connect " — a name with padding no
  // other layer keeps (probe on main dde8306). A string method
  // is named by its trimmed value; a non-string keeps its JSON
  // shape (slice 100), and an unserializable value its type tag
  // (slice 104).
  assert.equal(methodLabel(" connect "), "connect");
  assert.equal(methodLabel("  signEverything  "), "signEverything");
  assert.equal(methodLabel("connect"), "connect");
  const r = reviewRequest({ method: " connect ", origin: "https://a.example", network: "preview", params: {} });
  assert.equal(r.method, "connect", "the review names the trimmed method that counted");
  assert.equal(r.risk, "blocked", "a padded known name is still not the exact known method — blocked, as slice 94 held");
  assert.ok(r.warnings.some((w) => w.startsWith('unknown method "connect"')), "the warning names the trimmed method");
  assert.ok(formatReview(r).startsWith("Request: connect from https://a.example on preview"), "the header names the trimmed method");
});
