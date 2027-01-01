import assert from "node:assert/strict";
import { random } from "../scenario.mjs";

export default {
  witnesses: {
    issuerSecret: ({ privateState }) => [privateState, privateState.issuer],
    holderSecret: ({ privateState }) => [privateState, privateState.holder],
    holderAttribute: ({ privateState }) => [privateState, privateState.age],
    // Somebody without a credential borrows the path of one that exists.
    holderPath: ({ privateState, ledger }, leaf) => [privateState, ledger.activeCredentials.findPathForLeaf(leaf) ?? ledger.activeCredentials.pathForLeaf(0n, leaf)],
  },

  async run({ deploy, pure, check }) {
    const issuer = { issuer: random() };
    const [alice, bob] = [{ holder: random(), age: 34n }, { holder: random(), age: 19n }];
    const [aliceCard, bobCard] = [alice, bob].map(({ holder, age }) => pure.credentialCommitment(pure.holderKey(holder), age));
    const site = random();
    const question = random();

    const app = await deploy("The issuer opened the contract", [pure.issuerKey(issuer.issuer)]);
    await app.refuses("Somebody else can't issue a credential", "Issuer authorization required", { issuer: random() }, "issue", aliceCard, 1n);
    await app.does("The issuer vouched for Alice's age, 34, without publishing it", issuer, "issue", aliceCard, 1n);
    await app.does("The issuer vouched for Bob's age, 19", issuer, "issue", bobCard, 1n);
    await app.does("Alice proved she is at least 21", alice, "presentEligibility", site, 21n, question, 1n);
    await app.refuses("Her answer can't be used again", "already been answered", alice, "presentEligibility", site, 21n, question, 1n);
    await app.refuses("Bob can't prove he is at least 21", "does not meet the threshold", bob, "presentEligibility", site, 21n, random(), 1n);
    await app.refuses("Bob can't lie about his age either", "not in the current active tree", { ...bob, age: 21n }, "presentEligibility", site, 21n, random(), 1n);
    await app.does("Bob proved he is at least 18", bob, "presentEligibility", site, 18n, random(), 1n);
    await app.does("The issuer took Bob's credential back", issuer, "revoke", bobCard);
    await app.refuses("Bob can't use it any more", "not in the current active tree", bob, "presentEligibility", site, 18n, random(), 1n);
    await app.does("A period passed", issuer, "advanceEpoch");
    await app.does("Another period passed", issuer, "advanceEpoch");
    await app.refuses("Alice's credential has expired", "Credential has expired", alice, "presentEligibility", site, 21n, random(), 1n);

    const now = await app.read();
    assert.equal(now.acceptedCount, 2n);
    assert.ok(now.acceptedRequests.member(pure.requestKey(site, 21n, question)));
    assert.ok(!now.acceptedRequests.member(pure.requestKey(site, 25n, question)));
    check("The public data shows a yes to 21, and not to any other number");
  },
};
