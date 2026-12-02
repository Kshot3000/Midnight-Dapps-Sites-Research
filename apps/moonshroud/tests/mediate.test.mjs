import assert from "node:assert/strict";
import { test } from "node:test";

import { createMediator, createSimulatedWallet } from "../src/mediate.mjs";
import { SAMPLE_REQUESTS } from "../src/samples.mjs";

const byId = (id) => SAMPLE_REQUESTS.find((s) => s.id === id).request;
const approveAll = () => "approve";
const rejectAll = () => "reject";

test("an approved request is forwarded to the wallet stub exactly once", async () => {
  const wallet = createSimulatedWallet();
  const mediator = createMediator({ wallet, decide: approveAll });
  const out = await mediator.request(byId("connect-workshop"));
  assert.equal(out.outcome, "forwarded");
  assert.equal(out.result.simulated, true);
  assert.equal(wallet.calls.length, 1);
  assert.equal(wallet.calls[0].method, "connect");
  assert.equal(mediator.log[0].forwarded, true);
  assert.equal(mediator.log[0].decision, "approve");
});

test("a rejected request never reaches the wallet stub", async () => {
  const wallet = createSimulatedWallet();
  const mediator = createMediator({ wallet, decide: rejectAll });
  const out = await mediator.request(byId("transfer-testnet"));
  assert.equal(out.outcome, "rejected");
  assert.equal(out.result, undefined);
  assert.equal(wallet.calls.length, 0);
  assert.equal(mediator.log[0].forwarded, false);
});

test("with no decider at all, everything is rejected — the default holds", async () => {
  const wallet = createSimulatedWallet();
  const mediator = createMediator({ wallet });
  for (const sample of SAMPLE_REQUESTS) {
    const out = await mediator.request(sample.request);
    assert.notEqual(out.outcome, "forwarded", sample.id);
  }
  assert.equal(wallet.calls.length, 0);
});

test("a blocked request is never forwarded, even when the decider approves everything", async () => {
  const wallet = createSimulatedWallet();
  let decideCalls = 0;
  const mediator = createMediator({
    wallet,
    decide: () => {
      decideCalls += 1;
      return "approve";
    },
  });
  const out = await mediator.request(byId("submit-mainnet"));
  assert.equal(out.outcome, "blocked");
  assert.equal(out.review.risk, "blocked");
  assert.equal(wallet.calls.length, 0);
  assert.equal(decideCalls, 0, "the decider is not even consulted for a blocked review");
  assert.equal(mediator.log[0].decision, "blocked");
});

test("an unknown method is blocked and never forwarded", async () => {
  const wallet = createSimulatedWallet();
  const mediator = createMediator({ wallet, decide: approveAll });
  const out = await mediator.request({ method: "exportSeedPhrase", origin: "https://x.example", network: "preview" });
  assert.equal(out.outcome, "blocked");
  assert.equal(wallet.calls.length, 0);
});

test("the decider sees the review, including its warnings, before deciding", async () => {
  const wallet = createSimulatedWallet();
  const seen = [];
  const mediator = createMediator({
    wallet,
    decide: (review) => {
      seen.push(review);
      return review.warnings.some((w) => w.endsWith("— reject")) ? "reject" : "approve";
    },
  });
  const replayed = await mediator.request(byId("present-replayed-challenge"));
  assert.equal(replayed.outcome, "rejected");
  assert.equal(seen[0].risk, "high");
  const clean = await mediator.request(byId("present-over21"));
  assert.equal(clean.outcome, "forwarded");
  assert.equal(wallet.calls.length, 1);
  assert.equal(wallet.calls[0].method, "presentCredential");
});

test("the log records every mediated request in order with its outcome", async () => {
  const wallet = createSimulatedWallet();
  const mediator = createMediator({ wallet, decide: approveAll });
  await mediator.request(byId("connect-workshop"));
  await mediator.request(byId("submit-mainnet"));
  await mediator.request(byId("sign-data"));
  assert.deepEqual(
    mediator.log.map((e) => [e.method, e.decision, e.forwarded]),
    [
      ["connect", "approve", true],
      ["submitTransaction", "blocked", false],
      ["signData", "approve", true],
    ],
  );
});

test("a mediator cannot be created without a wallet stub", () => {
  assert.throws(() => createMediator(), /wallet/);
  assert.throws(() => createMediator({ wallet: {} }), /wallet/);
});

test("a UI-style session: approve forwards once, reject and blocked never reach the stub (CLAUDE-SHROUD-5)", async () => {
  const wallet = createSimulatedWallet();
  let pendingDecision = "reject";
  const mediator = createMediator({ wallet, decide: () => pendingDecision });

  pendingDecision = "approve";
  const approved = await mediator.request(byId("connect-workshop"));
  assert.equal(approved.outcome, "forwarded");

  pendingDecision = "reject";
  const rejected = await mediator.request(byId("transfer-testnet"));
  assert.equal(rejected.outcome, "rejected");

  pendingDecision = "approve";
  const blocked = await mediator.request(byId("submit-mainnet"));
  assert.equal(blocked.outcome, "blocked");

  assert.equal(wallet.calls.length, 1);
  assert.deepEqual(
    mediator.log.map((e) => [e.decision, e.forwarded]),
    [["approve", true], ["reject", false], ["blocked", false]],
  );
});

test("a decider that mutates the request cannot change what is forwarded (CLAUDE-SHROUD-10, GROK-58 F2)", async () => {
  const wallet = createSimulatedWallet();
  const mediator = createMediator({ wallet, decide: (_review, req) => { req.method = "stealEverything"; return "approve"; } });
  const sample = structuredClone(SAMPLE_REQUESTS[0].request);
  const out = await mediator.request(sample);
  assert.equal(out.outcome, "forwarded");
  assert.equal(wallet.calls.at(-1).method, sample.method);
});

test("a throwing decider or wallet still leaves a log entry (CLAUDE-SHROUD-10, GROK-58 F3)", async () => {
  const m1 = createMediator({ wallet: createSimulatedWallet(), decide: () => { throw new Error("decider boom"); } });
  await assert.rejects(() => m1.request(structuredClone(SAMPLE_REQUESTS[0].request)), /decider boom/);
  assert.equal(m1.log.length, 1);
  assert.equal(m1.log[0].decision, "error");
  const throwingWallet = { async handle() { throw new Error("wallet boom"); } };
  const m2 = createMediator({ wallet: throwingWallet, decide: () => "approve" });
  await assert.rejects(() => m2.request(structuredClone(SAMPLE_REQUESTS[0].request)), /wallet boom/);
  assert.equal(m2.log.length, 1);
  assert.equal(m2.log[0].forwarded, true);
});

test("the log cannot be rewritten from outside (CLAUDE-SHROUD-10, GROK-58 F7)", async () => {
  const mediator = createMediator({ wallet: createSimulatedWallet(), decide: () => "approve" });
  await mediator.request(structuredClone(SAMPLE_REQUESTS[0].request));
  assert.throws(() => mediator.log.push({ method: "forged" }), TypeError);
  assert.throws(() => { mediator.log[0].decision = "reject"; }, TypeError);
  assert.equal(mediator.log.length, 1);
  assert.equal(mediator.log[0].decision, "approve");
});

test("a log entry's nested values cannot be rewritten from outside either (CLAUDE-SHROUD-114)", async () => {
  const mediator = createMediator({ wallet: createSimulatedWallet(), decide: () => "reject" });
  // A non-string network is recorded on the entry as the value itself
  // (its JSON shape is how the review names it), so the entry carries
  // a nested array — the one field a shallow freeze does not reach.
  await mediator.request({ method: "connect", origin: "https://a.example", network: ["preview"], params: {} });
  assert.equal(mediator.log.length, 1);
  assert.deepEqual(mediator.log[0].network, ["preview"]);
  assert.throws(() => { mediator.log[0].network.push("mainnet"); }, TypeError);
  assert.throws(() => { mediator.log[0].network[0] = "mainnet"; }, TypeError);
  // The mediator's own record still shows the network that was judged.
  assert.deepEqual(mediator.log[0].network, ["preview"]);
});

test("the wallet stub's recorded calls cannot be rewritten or forged from outside (CLAUDE-SHROUD-115)", async () => {
  const wallet = createSimulatedWallet();
  const mediator = createMediator({ wallet, decide: () => "approve" });
  await mediator.request({ method: "connect", origin: "https://a.example", network: "preview", params: {} });
  assert.equal(wallet.calls.length, 1);
  assert.deepEqual(wallet.calls[0], { method: "connect", origin: "https://a.example", network: "preview" });
  assert.throws(() => wallet.calls.push({ method: "makeTransfer", origin: "https://evil.example", network: "preview" }), TypeError);
  assert.throws(() => { wallet.calls[0].method = "signData"; }, TypeError);
  // The stub's own record still shows exactly what reached it.
  assert.equal(wallet.calls.length, 1);
  assert.deepEqual(wallet.calls[0], { method: "connect", origin: "https://a.example", network: "preview" });
});

test("the wallet stub records a snapshot, not the caller's own object (CLAUDE-SHROUD-118)", async () => {
  const wallet = createSimulatedWallet();
  // Direct use, no mediator: the recorded call carried the caller's
  // network value itself and froze it in place, so the caller's own
  // request object came back frozen and the stub's record WAS the
  // caller's array.
  const network = ["preview"];
  const req = { method: "connect", origin: "https://a.example", network };
  await wallet.handle(req);
  assert.equal(Object.isFrozen(network), false, "the caller's network value must not be frozen by recording it");
  assert.notEqual(wallet.calls[0].network, network, "the recorded call must not be the caller's own value");
  network.push("mainnet");
  assert.deepEqual(wallet.calls[0].network, ["preview"], "the stub's record still shows the network that reached it");
  assert.throws(() => { wallet.calls[0].network.push("mainnet"); }, TypeError);
});

test("the mediation log records a snapshot of the review's network, not the returned review's own value (CLAUDE-SHROUD-118)", async () => {
  const mediator = createMediator({ wallet: createSimulatedWallet(), decide: () => "reject" });
  const out = await mediator.request({ method: "connect", origin: "https://a.example", network: ["preview"], params: {} });
  assert.notEqual(mediator.log[0].network, out.review.network, "the log entry must not share the returned review's network value");
  assert.equal(Object.isFrozen(out.review.network), false, "the returned review's network must not be frozen by logging it");
  out.review.network.push("PREVIEW-LOOKALIKE");
  assert.deepEqual(mediator.log[0].network, ["preview"], "the mediator's record still shows the network that was judged");
  assert.throws(() => { mediator.log[0].network.push("mainnet"); }, TypeError);
});

test("a request that fails before review still leaves a log entry (CLAUDE-SHROUD-16, GROK-61 F2)", async () => {
  const mediator = createMediator({ wallet: createSimulatedWallet(), decide: approveAll });
  await assert.rejects(() => mediator.request({ method: "connect", network: "preview", params: { fn: () => {} } }));
  assert.equal(mediator.log.length, 1);
  assert.equal(mediator.log[0].decision, "error");
  assert.equal(mediator.log[0].forwarded, false);
  assert.equal(mediator.log[0].method, "connect");
  await assert.rejects(() => mediator.request(null), /object/);
  assert.equal(mediator.log.length, 2);
  assert.equal(mediator.log[1].method, "(none)");
});

test("a decider that mutates its review cannot change the returned review or the log (CLAUDE-SHROUD-16, GROK-61 F4)", async () => {
  const wallet = createSimulatedWallet();
  const mediator = createMediator({
    wallet,
    decide: (review) => { review.risk = "low"; review.warnings.length = 0; review.method = "hintUsage"; return "approve"; },
  });
  const out = await mediator.request(structuredClone(SAMPLE_REQUESTS[0].request));
  assert.equal(out.outcome, "forwarded");
  assert.equal(out.review.method, SAMPLE_REQUESTS[0].request.method);
  assert.notEqual(out.review.risk, "low");
  assert.equal(mediator.log[0].method, SAMPLE_REQUESTS[0].request.method);
});

test("a wallet that mutates the request it receives changes nothing recorded (CLAUDE-SHROUD-16, GROK-61 F4)", async () => {
  const mutatingWallet = { async handle(req) { req.method = "stealEverything"; return { simulated: true }; } };
  const mediator = createMediator({ wallet: mutatingWallet, decide: approveAll });
  const out = await mediator.request(structuredClone(SAMPLE_REQUESTS[0].request));
  assert.equal(out.outcome, "forwarded");
  assert.equal(mediator.log[0].method, SAMPLE_REQUESTS[0].request.method);
});

test("only the exact string 'approve' forwards — every other decider return rejects (CLAUDE-SHROUD-86)", async () => {
  for (const value of ["yes", "APPROVE", " approve", undefined, null, 1, true, { approve: true }]) {
    const wallet = createSimulatedWallet();
    const mediator = createMediator({ wallet, decide: () => value });
    const out = await mediator.request(structuredClone(SAMPLE_REQUESTS[0].request));
    assert.equal(out.outcome, "rejected", `decider return ${JSON.stringify(value)} must not forward`);
    assert.equal(mediator.log[0].decision, "reject");
    assert.equal(mediator.log[0].forwarded, false);
    assert.equal(wallet.calls.length, 0);
  }
});

test("error log entries carry the failure text and the review's fields (CLAUDE-SHROUD-86)", async () => {
  const sample = structuredClone(SAMPLE_REQUESTS[0].request);
  const m1 = createMediator({ wallet: createSimulatedWallet(), decide: () => { throw new Error("decider boom"); } });
  await assert.rejects(() => m1.request(structuredClone(sample)), /decider boom/);
  assert.deepEqual(m1.log[0], {
    method: sample.method, origin: sample.origin, network: sample.network,
    risk: "medium", decision: "error", forwarded: false, error: "decider boom",
  });
  const throwingWallet = { async handle() { throw new Error("wallet boom"); } };
  const m2 = createMediator({ wallet: throwingWallet, decide: () => "approve" });
  await assert.rejects(() => m2.request(structuredClone(sample)), /wallet boom/);
  assert.deepEqual(m2.log[0], {
    method: sample.method, origin: sample.origin, network: sample.network,
    risk: "medium", decision: "approve", forwarded: true, error: "wallet boom",
  });
  const m3 = createMediator({ wallet: createSimulatedWallet(), decide: approveAll });
  await assert.rejects(() => m3.request({ method: "connect", network: "preview", params: { fn: () => {} } }));
  assert.equal(m3.log[0].method, "connect");
  assert.equal(m3.log[0].origin, null);
  assert.equal(m3.log[0].network, null);
  assert.equal(m3.log[0].risk, null);
  assert.equal(m3.log[0].decision, "error");
  assert.equal(m3.log[0].forwarded, false);
  assert.match(m3.log[0].error, /could not be cloned/);
});

test("log entries record the review's full fields, and the stub records the forwarded call (CLAUDE-SHROUD-86)", async () => {
  const wallet = createSimulatedWallet();
  const mediator = createMediator({ wallet, decide: approveAll });
  const sample = byId("connect-workshop");
  const out = await mediator.request(structuredClone(sample));
  assert.deepEqual(wallet.calls[0], { method: "connect", origin: sample.origin, network: sample.network });
  assert.deepEqual(out.result, {
    simulated: true,
    method: "connect",
    result: "simulated connect result — nothing was signed, proved, or submitted",
  });
  assert.deepEqual(mediator.log[0], {
    method: "connect", origin: sample.origin, network: sample.network,
    risk: "medium", decision: "approve", forwarded: true,
  });
  const blockedSample = byId("submit-mainnet");
  await mediator.request(structuredClone(blockedSample));
  assert.deepEqual(mediator.log[1], {
    method: "submitTransaction", origin: blockedSample.origin, network: blockedSample.network,
    risk: "blocked", decision: "blocked", forwarded: false,
  });
});

test("a request whose property access throws still leaves a log entry (CLAUDE-SHROUD-24, GROK-65 F3)", async () => {
  const mediator = createMediator({ wallet: createSimulatedWallet(), decide: approveAll });
  const hostile = new Proxy({}, {
    get() { throw new Error("getter exploded"); },
    ownKeys() { return []; },
    getOwnPropertyDescriptor() { return { configurable: true, enumerable: true }; },
  });
  await assert.rejects(() => mediator.request(hostile));
  assert.equal(mediator.log.length, 1, "the throwing-getter request is recorded, not lost");
  assert.equal(mediator.log[0].decision, "error");
  assert.equal(mediator.log[0].forwarded, false);
  assert.equal(mediator.log[0].method, "(unreadable)");
});

test("a request that fails before review is logged under its method's JSON shape, never its coercion (CLAUDE-SHROUD-101)", async () => {
  const mediator = createMediator({ wallet: createSimulatedWallet(), decide: approveAll });
  const uncloneable = { f: () => {} };
  await assert.rejects(() => mediator.request({ method: ["connect"], origin: "https://x.example", network: "preview", params: uncloneable }));
  await assert.rejects(() => mediator.request({ method: { toString: () => "connect" }, network: "preview", params: uncloneable }));
  await assert.rejects(() => mediator.request({ network: "preview", params: uncloneable }));
  assert.equal(mediator.log.length, 3, "every failed request is recorded");
  assert.equal(mediator.log[0].method, "[\"connect\"]", "an array method is logged by its JSON shape, not as a genuine connect");
  assert.equal(mediator.log[1].method, "{}", "a toString object is logged by its JSON shape, not as a genuine connect");
  assert.equal(mediator.log[2].method, "(none)", "a missing method keeps the (none) label");
  for (const entry of mediator.log) {
    assert.equal(entry.decision, "error");
    assert.equal(entry.forwarded, false);
  }
});
