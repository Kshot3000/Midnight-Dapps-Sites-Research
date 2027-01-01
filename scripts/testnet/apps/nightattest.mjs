import assert from "node:assert/strict";
import { random } from "../scenario.mjs";

export default {
  witnesses: {
    issuerSecret: ({ privateState }) => [privateState, privateState.issuer],
    holderSecret: ({ privateState }) => [privateState, privateState.holder],
    // Somebody without a credential borrows the path of one that exists.
    holderPath: ({ privateState, ledger }, leaf) => [privateState, ledger.activeCredentials.findPathForLeaf(leaf) ?? ledger.activeCredentials.pathForLeaf(0n, leaf)],
  },

  async run({ deploy, pure, check }) {
    const issuer = { issuer: random() };
    const [alice, bob] = [{ holder: random() }, { holder: random() }];
    const [aliceCard, bobCard] = [alice, bob].map(({ holder }) => pure.credentialCommitment(holder));
    const [cafe, library] = [random(), random()];
    const challenge = random();

    const app = await deploy("The issuer opened a workshop", [pure.issuerKey(issuer.issuer)]);
    await app.refuses("Somebody else can't issue a credential", "Issuer authorization required", { issuer: random() }, "issue", aliceCard);
    await app.does("The issuer gave Alice a credential", issuer, "issue", aliceCard);
    await app.does("The issuer gave Bob a credential", issuer, "issue", bobCard);
    await app.refuses("The same credential can't be issued twice", "already been issued", issuer, "issue", aliceCard);
    await app.does("Alice answered the cafe's question", alice, "present", challenge, cafe);
    await app.refuses("Her answer can't be used again", "already been used", alice, "present", challenge, cafe);
    await app.refuses("Somebody without a credential can't answer", "not in the current active tree", { holder: random() }, "present", random(), cafe);
    await app.does("The issuer took Bob's credential back", issuer, "revoke", bobCard);
    await app.refuses("Bob can't answer any more", "not in the current active tree", bob, "present", random(), cafe);

    const now = await app.read();
    assert.equal(now.issuedCount, 2n);
    assert.ok(now.acceptedChallenges.member(pure.requestKey(cafe, challenge)));
    assert.ok(!now.acceptedChallenges.member(pure.requestKey(library, challenge)));
    assert.equal(now.credentials.lookup(bobCard).active, false);
    check("The public data counts Alice's answer for the cafe and not for the library");
  },
};
