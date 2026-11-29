import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { auditContract, formatReport } from "../src/auditor.mjs";

const LEAKY = `
pragma language_version 0.28;
import CompactStandardLibrary;
export ledger lastSecret: Bytes<32>;
export ledger counter: Counter;
witness mySecret(): Bytes<32>;
export circuit reveal(): [] {
  counter.increment(1);
  lastSecret = mySecret();
}
export circuit revealViaDisclose(): [] {
  const v = disclose(mySecret());
  counter.increment(1);
}
`;

const CLEAN = `
pragma language_version 0.28;
import CompactStandardLibrary;
export sealed ledger ownerDigest: Bytes<32>;
export ledger accepted: Set<Bytes<32>>;
witness ownerSecret(): Bytes<32>;
witness myPath(x: Bytes<32>): MerkleTreePath<10, Bytes<32>>;
export pure circuit keyOf(secret: Bytes<32>): Bytes<32> {
  return persistentHash<Vector<2, Bytes<32>>>([pad(32, "clean:owner"), secret]);
}
export circuit present(challenge: Bytes<32>): [] {
  const nonce = disclose(challenge);
  assert(disclose(keyOf(ownerSecret()) == ownerDigest), "not owner");
  accepted.insert(nonce);
}
`;

test("empty source is rejected", () => {
  assert.throws(() => auditContract("  "), /non-empty/);
});

test("ledger fields and disclose() expressions are reported as shared", () => {
  const r = auditContract(CLEAN, "clean");
  assert.deepEqual(r.share.ledgerFields, ["ownerDigest", "accepted"]);
  assert.ok(r.share.disclosedExpressions.some((e) => e.includes("challenge")));
});

test("a witness used only behind hashed assert checks stays private and counts as proving", () => {
  const r = auditContract(CLEAN, "clean");
  assert.ok(r.keepPrivate.includes("ownerSecret"));
  assert.ok(r.keepPrivate.includes("myPath"));
  const present = r.prove.find((p) => p.circuit === "present");
  assert.ok(present, "present should be a proving circuit");
  assert.ok(present.privateInputs.includes("ownerSecret"));
  assert.equal(r.warnings.filter((w) => w.witness === "ownerSecret").length, 0);
});

test("a raw witness written to a ledger field is flagged and not listed as private", () => {
  const r = auditContract(LEAKY, "leaky");
  assert.ok(r.warnings.some((w) => w.kind === "possible-raw-witness-to-ledger" && w.witness === "mySecret"));
  assert.ok(!r.keepPrivate.includes("mySecret"));
});

test("a witness passed bare to disclose() is flagged", () => {
  const r = auditContract(LEAKY, "leaky");
  assert.ok(r.warnings.some((w) => w.kind === "witness-disclosed" && w.circuit === "revealViaDisclose"));
});

test("the report renders the three buckets in plain English", () => {
  const md = formatReport(auditContract(CLEAN, "clean"));
  assert.match(md, /## It SHARES/);
  assert.match(md, /## It PROVES/);
  assert.match(md, /## It KEEPS PRIVATE/);
  assert.match(md, /not a security proof/);
});

// The auditor run against this repo's own shipped contracts: the
// credential secret witnesses must stay private in all three.
for (const [app, file, secret] of [
  ["nightattest", "nightattest.compact", "holderSecret"],
  ["nightpass", "nightpass.compact", "holderSecret"],
]) {
  test(`${app}: ${secret} stays private`, async () => {
    const src = await readFile(new URL(`../../${app}/contract/${file}`, import.meta.url), "utf8");
    const r = auditContract(src, app);
    assert.ok(r.share.ledgerFields.length > 0, "expected public ledger fields");
    assert.ok(r.keepPrivate.includes(secret), `${secret} should be private in ${app}`);
    assert.ok(!r.warnings.some((w) => w.witness === secret), `no warning should name ${secret} in ${app}`);
  });
}

test("silent-gavel: the bid-amount witness is never disclosed raw", async () => {
  const src = await readFile(new URL("../../silent-gavel/contract/silent-gavel.compact", import.meta.url), "utf8");
  const r = auditContract(src, "silent-gavel");
  assert.ok(r.share.ledgerFields.length > 0);
  for (const w of r.warnings.filter((x) => x.kind === "witness-disclosed")) {
    assert.ok(!/amount|bid/i.test(w.detail) || /hash|commit/i.test(w.detail),
      `unexpected raw bid disclosure: ${w.detail}`);
  }
});
