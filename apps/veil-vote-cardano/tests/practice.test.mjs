import assert from "node:assert/strict";
import { test } from "node:test";
import { MAINNET, TESTNET } from "../src/cardano.mjs";
import { practiceSign, practiceWallet } from "../src/made-up.mjs";
import { openPractice } from "../src/practice.mjs";
import { walletSign } from "./helpers.mjs";

test("the practice wallet answers exactly like Emurgo's CIP-8 library", () => {
  const you = practiceWallet(1000n);
  const text = "x".repeat(160);
  assert.deepEqual(practiceSign(you, text), walletSign(you.secretKey, Uint8Array.of(you.tag, ...you.hash), text));
});

for (const tag of [TESTNET, MAINNET]) {
  test(`a practice vote counts everyone once (${tag === MAINNET ? "mainnet" : "testnet"} address)`, async () => {
    const you = practiceWallet(1000n, tag);
    let record;
    const practice = await openPractice(you, (now) => { record = now; });
    await practice.signIn(practiceSign(you, practice.text));
    await practice.vote("no");
    await assert.rejects(practice.voteAgain("yes"), /already voted/);
    assert.equal(record.signedIn.length, 7);
    assert.equal(record.ballots.length, 7);
    assert.equal(record.result, undefined);
    assert.deepEqual(await practice.count(), { yes: 93_960n, no: 55_800n, abstain: 75_500n });
    assert.deepEqual(record.result, { yes: 93_960n, no: 55_800n, abstain: 75_500n });
  });
}
