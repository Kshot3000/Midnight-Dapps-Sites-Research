import assert from "node:assert/strict";
import { test } from "node:test";
import { PEOPLE, practiceCards } from "../src/practice-cards.mjs";
import { issuerKey, openSimulator } from "../src/simulator.mjs";
import { createRequest, isAnswered } from "../src/site-request.mjs";

const issuer = new Uint8Array(32).fill(1), UNTIL = 1_000_000n;

test("a borrowed card answers as often as you like, for its own age only", async () => {
  const cards = await practiceCards({ seed: "test" }), sim = await openSimulator(issuerKey(issuer));
  for (const { commitment } of cards) await sim.issue(issuer, commitment, UNTIL);
  for (const { name, age, secret } of cards) {
    for (const limit of [18, 21]) {
      const question = await createRequest("https://ride.example", limit), answer = sim.presentEligibility({ secret, attribute: BigInt(age) }, question, UNTIL);
      if (age >= limit) await answer; else await assert.rejects(answer, /does not meet the threshold/, name);
      assert.equal(isAnswered(sim.ledger(), question), age >= limit);
    }
  }
});

test("cards differ from each other and between contracts", async () => {
  const all = [...await practiceCards({ seed: "one" }), ...await practiceCards({ seed: "two" })];
  assert.equal(new Set(all.map(({ commitment }) => commitment.join())).size, 2 * PEOPLE.length);
  assert.equal(new Set(all.map(({ secret }) => secret.join())).size, 2 * PEOPLE.length);
  assert.ok(PEOPLE.some(({ age }) => age < 18) && PEOPLE.some(({ age }) => age >= 65), "every question has a yes and a no");
});
