import assert from "node:assert/strict";
import { test } from "node:test";
import { CONNECTOR_VERSION, REVIEWED_METHODS, formatReview, reviewRequest } from "../src/review.mjs";
import { SAMPLE_REQUESTS } from "../src/samples.mjs";

test("the reviewed surface is the DApp Connector 4.1.0 methods plus the one invented presentation", () => {
  assert.equal(CONNECTOR_VERSION, "4.1.0");
  for (const m of ["connect", "getShieldedBalances", "getUnshieldedBalances", "balanceTransaction", "transferTransaction", "signData", "proveTransaction", "submitTransaction", "presentCredential"]) {
    assert.ok(REVIEWED_METHODS.includes(m), m);
  }
});

test("every review defaults to reject — the reviewer never approves", () => {
  for (const s of SAMPLE_REQUESTS) {
    assert.equal(reviewRequest(s.request).defaultAction, "reject", s.id);
  }
});

test("connect states the honest cost: the unshielded address is shared and linkable", () => {
  const r = reviewRequest({ method: "connect", origin: "https://workshop.example", network: "preview" });
  assert.ok(r.shares.some((s) => s.includes("unshielded wallet address")));
  assert.ok(r.keepsPrivate.some((s) => s.includes("seed phrase")));
  assert.equal(r.risk, "medium");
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

test("a request without an origin gets the connector-has-no-origin warning", () => {
  const r = reviewRequest({ method: "proveTransaction", network: "preview" });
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
