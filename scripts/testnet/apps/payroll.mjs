import assert from "node:assert/strict";
import { random } from "../scenario.mjs";

export default {
  witnesses: {
    issuerSecret: ({ privateState }) => [privateState, privateState.issuer],
    holderSecret: ({ privateState }) => [privateState, privateState.holder],
    holderSalary: ({ privateState }) => [privateState, privateState.salary],
    holderTenureMonths: ({ privateState }) => [privateState, privateState.months],
    // Somebody without a credential borrows the path of one that exists.
    holderPath: ({ privateState, ledger }, leaf) => [privateState, ledger.activeCredentials.findPathForLeaf(leaf) ?? ledger.activeCredentials.pathForLeaf(0n, leaf)],
  },

  async run({ deploy, pure, check }) {
    const issuer = { issuer: random() };
    const alice = { holder: random(), salary: 82_000n, months: 30n };
    const bob = { holder: random(), salary: 41_000n, months: 7n };
    const [aliceCard, bobCard] = [alice, bob].map(({ holder, salary, months }) => pure.credentialCommitment(pure.holderKey(holder), salary, months));
    const lender = random();
    const question = random();

    const app = await deploy("The payroll office opened the contract", [pure.issuerKey(issuer.issuer)]);
    await app.refuses("Somebody else can't vouch for pay", "Issuer authorization required", { issuer: random() }, "issue", aliceCard, 1n);
    await app.does("The office vouched for Alice's pay and months, without publishing them", issuer, "issue", aliceCard, 1n);
    await app.does("The office vouched for Bob's", issuer, "issue", bobCard, 1n);
    await app.does("Alice proved she earns at least 60,000", alice, "presentCompensation", lender, 60_000n, question, 1n);
    await app.refuses("Her answer can't be used again", "already been answered", alice, "presentCompensation", lender, 60_000n, question, 1n);
    await app.does("Alice proved at least 24 months in the job", alice, "presentTenure", lender, 24n, random(), 1n);
    await app.refuses("Bob can't prove he earns 60,000", "Salary does not meet the threshold", bob, "presentCompensation", lender, 60_000n, random(), 1n);
    await app.refuses("Bob can't lie about his pay either", "not in the current active tree", { ...bob, salary: 60_000n }, "presentCompensation", lender, 60_000n, random(), 1n);
    await app.refuses("Bob can't prove 24 months", "Tenure does not meet the threshold", bob, "presentTenure", lender, 24n, random(), 1n);
    await app.does("The office took Bob's credential back", issuer, "revoke", bobCard);
    await app.refuses("Bob can't use it any more", "not in the current active tree", bob, "presentTenure", lender, 6n, random(), 1n);
    await app.does("A period passed", issuer, "advanceEpoch");
    await app.does("Another period passed", issuer, "advanceEpoch");
    await app.refuses("Alice's credential has expired", "Credential has expired", alice, "presentTenure", lender, 24n, random(), 1n);

    const now = await app.read();
    assert.equal(now.acceptedCount, 2n);
    assert.ok(now.acceptedRequests.member(pure.salaryRequestKey(lender, 60_000n, question)));
    assert.ok(!now.acceptedRequests.member(pure.salaryRequestKey(lender, 80_000n, question)));
    check("The public data shows a yes to 60,000, and not to any other number");
  },
};
