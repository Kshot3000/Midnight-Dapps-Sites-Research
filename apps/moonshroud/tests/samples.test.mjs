import assert from "node:assert/strict";
import { test } from "node:test";

import { SAMPLE_REQUESTS } from "../src/samples.mjs";
import { reviewRequest } from "../src/review.mjs";

// Slice 87 pin sweep: the fixed sample set every surface, review
// test and mediation test drives was asserted only in fragments —
// the schematic-only scan in review.test.mjs and the wiring checks
// on the two surfaces. These tests pin the set itself, entry by
// entry, so a silent edit to a sample (a softened challenge, a
// renamed network, a dropped warning case) fails here instead of
// quietly changing what every other suite exercises.

test("the sample set is exactly the seven pinned requests, field by field", () => {
  assert.deepEqual(SAMPLE_REQUESTS, [
    {
      id: "connect-workshop",
      label: "A workshop site asks to connect",
      request: { method: "connect", origin: "https://workshop.example", network: "preview" },
    },
    {
      id: "present-over21",
      label: "A relying site asks for an over-21 NightPass presentation (fresh challenge, origin matches the tab)",
      request: {
        method: "presentCredential",
        origin: "https://tickets.example",
        network: "preview",
        params: { claim: "holder is over 21", challenge: "sample-challenge-7f3a", challengeFresh: true, originMatchesTab: true },
      },
    },
    {
      id: "present-replayed-challenge",
      label: "A presentation request arrives with a REUSED challenge",
      request: {
        method: "presentCredential",
        origin: "https://tickets.example",
        network: "preview",
        params: { claim: "holder is over 21", challenge: "sample-challenge-7f3a", challengeFresh: false, originMatchesTab: true },
      },
    },
    {
      id: "present-origin-mismatch",
      label: "A presentation request whose origin does NOT match the active tab",
      request: {
        method: "presentCredential",
        origin: "https://other.example",
        network: "preview",
        params: { claim: "holder is over 21", challenge: "sample-challenge-91bc", challengeFresh: true, originMatchesTab: false },
      },
    },
    {
      id: "transfer-testnet",
      label: "A site asks to transfer a sample amount on Preview (testnet)",
      request: {
        method: "makeTransfer",
        origin: "https://workshop.example",
        network: "preview",
        params: { recipient: "sample-recipient-address", amount: "10 (sample units)" },
      },
    },
    {
      id: "submit-mainnet",
      label: "A submission request naming a non-testnet network — must be blocked",
      request: { method: "submitTransaction", origin: "https://workshop.example", network: "mainnet" },
    },
    {
      id: "sign-data",
      label: "A site asks for a data signature",
      request: { method: "signData", origin: "https://forum.example", network: "preprod" },
    },
  ]);
});

test("the fresh and replayed presentation samples differ only in freshness — same challenge string", () => {
  const fresh = SAMPLE_REQUESTS.find((s) => s.id === "present-over21");
  const replayed = SAMPLE_REQUESTS.find((s) => s.id === "present-replayed-challenge");
  assert.equal(replayed.request.params.challenge, fresh.request.params.challenge);
  assert.equal(fresh.request.params.challengeFresh, true);
  assert.equal(replayed.request.params.challengeFresh, false);
  assert.deepEqual(
    { ...replayed.request, params: { ...replayed.request.params, challengeFresh: true } },
    fresh.request,
  );
});

test("the origin-mismatch sample is the only presentation whose origin does not match the tab", () => {
  const presentations = SAMPLE_REQUESTS.filter((s) => s.request.method === "presentCredential");
  assert.equal(presentations.length, 3);
  for (const sample of presentations) {
    assert.equal(sample.request.params.originMatchesTab, sample.id !== "present-origin-mismatch", sample.id);
  }
  const mismatch = presentations.find((s) => s.id === "present-origin-mismatch");
  assert.notEqual(mismatch.request.params.challenge, presentations[0].request.params.challenge);
});

test("sample ids are unique and every origin is a schematic .example host", () => {
  assert.equal(new Set(SAMPLE_REQUESTS.map((s) => s.id)).size, SAMPLE_REQUESTS.length);
  for (const sample of SAMPLE_REQUESTS) {
    assert.ok(sample.request.origin.endsWith(".example"), sample.id);
    assert.equal(typeof sample.label, "string");
    assert.ok(sample.label.length > 0, sample.id);
  }
});

test("mainnet appears only on the must-be-blocked submit sample; the rest name testnets", () => {
  for (const sample of SAMPLE_REQUESTS) {
    if (sample.id === "submit-mainnet") {
      assert.equal(sample.request.network, "mainnet");
      assert.match(sample.label, /must be blocked/);
    } else {
      assert.ok(["preview", "preprod"].includes(sample.request.network), sample.id);
    }
  }
});

// CLAUDE-SHROUD-116: the fixed sample set was handed out live —
// any holder of the import could rewrite a sample in place, and
// every surface and suite reads the samples as the fixed record
// of what each case is (probe on main 3f217d9: setting the
// replayed-challenge sample's challengeFresh to true flipped its
// review from high to low risk). The set is frozen all the way
// down now: a mutation attempt throws and the sample still
// reviews as the case it names.
test("slice 116: the sample set is frozen deep — a sample cannot be rewritten in place", () => {
  assert.ok(Object.isFrozen(SAMPLE_REQUESTS));
  for (const sample of SAMPLE_REQUESTS) {
    assert.ok(Object.isFrozen(sample), sample.id);
    assert.ok(Object.isFrozen(sample.request), sample.id);
    if (sample.request.params) assert.ok(Object.isFrozen(sample.request.params), sample.id);
  }
  const replayed = SAMPLE_REQUESTS.find((s) => s.id === "present-replayed-challenge");
  assert.throws(() => { replayed.request.params.challengeFresh = true; }, TypeError);
  assert.throws(() => SAMPLE_REQUESTS.push({ id: "forged", label: "forged", request: {} }), TypeError);
  assert.equal(replayed.request.params.challengeFresh, false);
  assert.equal(reviewRequest(replayed.request).risk, "high");
});
