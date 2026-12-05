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
  // forwarded is false since CLAUDE-SHROUD-125 (was true here):
  // the wallet handled nothing, so the log must not claim it did.
  assert.equal(m2.log[0].forwarded, false);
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

test("the wallet stub snapshots a cyclic network as a cycle pointing at the copy (CLAUDE-SHROUD-119)", async () => {
  const wallet = createSimulatedWallet();
  // Slice 118's snapshot claim — "cycles copied as cycles pointing
  // at the copy" — was behaviour-tested on the review side (slice
  // 117) but rested on the code comment alone for both mediation
  // records. A cyclic network is a malformed, blocked value, but
  // the stub's direct path records whatever it is handed.
  const network = ["preview"];
  network.push(network);
  await wallet.handle({ method: "connect", origin: "https://a.example", network });
  const recorded = wallet.calls[0].network;
  assert.notEqual(recorded, network, "the recorded call must not be the caller's own value");
  assert.equal(recorded[0], "preview");
  assert.equal(recorded[1], recorded, "the snapshot's cycle points at the copy, not back at the caller's value");
  assert.equal(Object.isFrozen(network), false, "the caller's cyclic value must not be frozen by recording it");
  assert.equal(Object.isFrozen(recorded), true, "the recorded copy is frozen deep, cycle included");
  assert.throws(() => { recorded.push("mainnet"); }, TypeError);
});

test("the mediation log snapshots a cyclic network as a cycle pointing at its own copy (CLAUDE-SHROUD-119)", async () => {
  const mediator = createMediator({ wallet: createSimulatedWallet(), decide: rejectAll });
  const network = ["preview"];
  network.push(network);
  const out = await mediator.request({ method: "connect", origin: "https://a.example", network });
  assert.equal(out.outcome, "blocked", "a cyclic (non-string) network is blocked, and still logged");
  const entry = mediator.log[0];
  assert.notEqual(entry.network, network, "the log entry must not be the caller's own value");
  assert.notEqual(entry.network, out.review.network, "the log entry must not share the returned review's value");
  assert.equal(entry.network[1], entry.network, "the log snapshot's cycle points at the log's own copy");
  assert.equal(out.review.network[1], out.review.network, "the review snapshot's cycle points at the review's own copy");
  assert.equal(Object.isFrozen(out.review.network), false, "the returned review's network must not be frozen by logging it");
  assert.throws(() => { entry.network.push("mainnet"); }, TypeError);
});

test("each stub record snapshots the caller's shared value as it stood at record time (CLAUDE-SHROUD-119)", async () => {
  const wallet = createSimulatedWallet();
  // One array handed to two direct calls, mutated in between: the
  // first record keeps the value it recorded, the second records
  // the value as it then stood — neither record is the array, and
  // neither moves when the array moves afterwards.
  const network = ["preview"];
  const req = { method: "connect", origin: "https://a.example", network };
  await wallet.handle(req);
  network.push("preprod");
  await wallet.handle(req);
  assert.deepEqual(wallet.calls[0].network, ["preview"], "the first record still shows the network that reached it first");
  assert.deepEqual(wallet.calls[1].network, ["preview", "preprod"], "the second record shows the network as it stood at its own record time");
  network.push("mainnet");
  assert.deepEqual(wallet.calls[1].network, ["preview", "preprod"], "a later mutation rewrites neither record");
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
  // forwarded is false here since CLAUDE-SHROUD-125: this pin
  // originally expected true (the flag was set before the wallet
  // call), which let the log claim a forwarding the wallet's own
  // record contradicts; the pin is superseded, not silently moved.
  assert.deepEqual(m2.log[0], {
    method: sample.method, origin: sample.origin, network: sample.network,
    risk: "medium", decision: "approve", forwarded: false, error: "wallet boom",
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

test("the wallet stub refuses a request it cannot name, and records nothing for it (CLAUDE-SHROUD-124)", async () => {
  const wallet = createSimulatedWallet();
  // The stub's calls are the record surfaces read to prove what did
  // and did not reach the wallet side, but handle() read req.method
  // blindly: null/undefined died on a raw TypeError, and a string,
  // number or array "request" was recorded as a call with NO method
  // and answered "simulated undefined result" — a call in the record
  // that names nothing, indistinguishable from a real one at a glance.
  for (const bad of [null, undefined, "connect", 42, [], {}, { method: ["connect"] }, { method: "" }, { method: "   " }, { method: 42 }]) {
    await assert.rejects(() => wallet.handle(bad), /the simulated wallet can only handle a request object with a method name/);
  }
  assert.equal(wallet.calls.length, 0, "a refused request is never recorded as a call");
  // A genuine request still records and answers exactly as before.
  const out = await wallet.handle({ method: "connect", origin: "https://a.example", network: "preview" });
  assert.equal(out.simulated, true);
  assert.equal(wallet.calls.length, 1);
  assert.deepEqual(wallet.calls[0], { method: "connect", origin: "https://a.example", network: "preview" });
});

test("a request the wallet refuses is logged as not forwarded (CLAUDE-SHROUD-125)", async () => {
  // The mediator set entry.forwarded = true BEFORE calling the
  // wallet, so a wallet whose handle() threw — it handled nothing
  // and recorded nothing — still left a log entry claiming the
  // request was forwarded, contradicting the wallet's own record.
  // The log and the wallet's calls are the two records surfaces
  // read to prove what reached the wallet side; they must agree.
  const sample = structuredClone(SAMPLE_REQUESTS[0].request);
  const refusingWallet = { async handle() { throw new Error("wallet refused"); } };
  const mediator = createMediator({ wallet: refusingWallet, decide: () => "approve" });
  await assert.rejects(() => mediator.request(structuredClone(sample)), /wallet refused/);
  assert.equal(mediator.log.length, 1);
  assert.equal(mediator.log[0].decision, "approve");
  assert.equal(mediator.log[0].forwarded, false, "a refused request was never forwarded");
  assert.equal(mediator.log[0].error, "wallet refused");
  // The success path is unchanged: a handled request logs forwarded.
  const ok = createMediator({ wallet: createSimulatedWallet(), decide: () => "approve" });
  const out = await ok.request(structuredClone(sample));
  assert.equal(out.outcome, "forwarded");
  assert.equal(ok.log[0].forwarded, true);
});

test("the wallet stub records and answers the method it judged, trimmed (CLAUDE-SHROUD-126)", async () => {
  const wallet = createSimulatedWallet();
  // Slice 124 made the stub judge a method by its trimmed value —
  // a non-blank string counts — but the recorded call and the
  // canned answer still carried the RAW string: a " connect "
  // request was recorded as a call to a method named " connect ",
  // padding included, and answered "simulated  connect  result",
  // so the stub's own record named a method that is not the one
  // it judged — the slice-97 defect (judged trimmed, recorded
  // raw) in the wallet's record. The calls list is the record
  // surfaces read to prove what reached the wallet side; the
  // method it names must be the method that counted.
  const out = await wallet.handle({ method: " connect ", origin: "https://a.example", network: "preview" });
  assert.equal(wallet.calls.length, 1);
  assert.equal(wallet.calls[0].method, "connect", "the recorded call names the trimmed method that was judged");
  assert.equal(out.method, "connect");
  assert.equal(out.result, "simulated connect result — nothing was signed, proved, or submitted");
});

test("the wallet stub records the origin it judged, normalised (CLAUDE-SHROUD-127)", async () => {
  const wallet = createSimulatedWallet();
  // Slice 126 made the stub record the method it judged (trimmed),
  // but the recorded call still carried the RAW origin: the review
  // core counts an origin only as a non-blank string and judges its
  // trimmed value (normalizeOrigin, slice 97), yet a direct handle()
  // recorded " https://a.example " with its padding, a blank origin
  // as "   " instead of no origin, and a non-string origin (42) as
  // itself — so the stub's record named an origin that is not the
  // one the review judged, and disagreed with the mediation log's
  // normalised origin for the same request. The calls list is the
  // record surfaces read to prove what reached the wallet side;
  // the origin it names must be the origin that counted.
  await wallet.handle({ method: "connect", origin: " https://a.example ", network: "preview" });
  await wallet.handle({ method: "connect", origin: "   ", network: "preview" });
  await wallet.handle({ method: "connect", origin: 42, network: "preview" });
  await wallet.handle({ method: "connect", network: "preview" });
  assert.equal(wallet.calls.length, 4);
  assert.equal(wallet.calls[0].origin, "https://a.example", "the recorded call names the trimmed origin that was judged");
  assert.equal(wallet.calls[1].origin, null, "a blank origin records as no origin");
  assert.equal(wallet.calls[2].origin, null, "a non-string origin records as no origin");
  assert.equal(wallet.calls[3].origin, null, "a missing origin records as no origin");
  // Through the mediator the stub's record and the log now agree.
  const mediated = createSimulatedWallet();
  const mediator = createMediator({ wallet: mediated, decide: () => "approve" });
  await mediator.request({ method: "connect", origin: " https://a.example ", network: "preview", params: {} });
  assert.equal(mediated.calls[0].origin, "https://a.example");
  assert.equal(mediator.log[0].origin, mediated.calls[0].origin, "the two records name the same origin");
});
