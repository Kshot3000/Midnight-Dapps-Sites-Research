import assert from "node:assert/strict";
import { random } from "../scenario.mjs";

export default {
  witnesses: {
    issuerSecret: ({ privateState }) => [privateState, privateState.issuer],
    holderSecret: ({ privateState }) => [privateState, privateState.holder],
    // Somebody without a passport borrows the path of one that exists.
    holderPath: ({ privateState, ledger }, leaf) => [privateState, ledger.activeCredentials.findPathForLeaf(leaf) ?? ledger.activeCredentials.pathForLeaf(0n, leaf)],
  },

  async run({ deploy, pure, check }) {
    const issuer = { issuer: random() };
    const [alice, bob] = [{ holder: random() }, { holder: random() }];
    const [alicePass, bobPass] = [alice, bob].map(({ holder }) => pure.credentialCommitment(holder));
    const [shop, club] = [random(), random()];
    const challenge = random();

    const app = await deploy("The issuer opened a passport office", [pure.issuerKey(issuer.issuer)]);
    await app.refuses("Somebody else can't issue a passport", "Issuer authorization required", { issuer: random() }, "issue", alicePass, 1n);
    await app.does("The issuer gave Alice a passport for one period", issuer, "issue", alicePass, 1n);
    await app.does("The issuer gave Bob a passport for five periods", issuer, "issue", bobPass, 5n);
    await app.does("Alice answered the shop's question", alice, "present", challenge, 1n, shop);
    await app.refuses("Her answer can't be used again", "already been used", alice, "present", challenge, 1n, shop);
    await app.does("The same passport answered the club", alice, "present", random(), 1n, club);
    await app.refuses("She can't claim a later expiry date", "not in the current active tree", alice, "present", random(), 9n, shop);
    await app.does("A period passed", issuer, "advanceEpoch");
    await app.does("Another period passed", issuer, "advanceEpoch");
    await app.refuses("Alice's passport has expired", "Credential has expired", alice, "present", random(), 1n, shop);
    await app.does("Bob's passport still works", bob, "present", random(), 5n, shop);
    await app.does("The issuer took Bob's passport back", issuer, "revoke", bobPass);
    await app.refuses("Bob can't use it any more", "not in the current active tree", bob, "present", random(), 5n, shop);

    const now = await app.read();
    assert.deepEqual([now.issuedCount, now.epoch, now.acceptedChallenges.size()], [2n, 2n, 3n]);
    assert.ok(now.acceptedChallenges.member(pure.requestKey(shop, challenge)));
    assert.ok(!now.acceptedChallenges.member(pure.requestKey(club, challenge)));
    check("The public data shows three answers, each tied to the site that asked");
  },
};
