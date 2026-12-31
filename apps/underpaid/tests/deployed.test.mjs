import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";

// The page proves with the files this build makes. The network accepts those
// proofs only if they belong to the circuits that were deployed.
const keys = new URL("../managed/underpaid/keys/", import.meta.url);
test("this build has the same circuits as the contract on the test network", { skip: !existsSync(keys) && "needs the full compile" }, () => {
  const { circuits } = JSON.parse(readFileSync(new URL("../live/last-run-preview.json", import.meta.url), "utf8"));
  const built = readdirSync(keys).filter((name) => name.endsWith(".verifier")).sort()
    .map((name) => [name.replace(".verifier", ""), createHash("sha256").update(readFileSync(new URL(name, keys))).digest("hex")]);
  assert.deepEqual(Object.fromEntries(built), circuits);
});
