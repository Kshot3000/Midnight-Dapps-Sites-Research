import assert from "node:assert/strict";
import { random } from "../scenario.mjs";

const [CANCER, HEART] = [1n, 2n]; // Purposes
const [ADULTS, CHILDREN] = [1n, 2n]; // Kinds of records

export default {
  witnesses: {
    issuerSecret: ({ privateState }) => [privateState, privateState.issuer],
    holderSecret: ({ privateState }) => [privateState, privateState.donor],
    holderPurpose: ({ privateState }) => [privateState, privateState.purpose],
    holderCriteriaClass: ({ privateState }) => [privateState, privateState.records],
    // Somebody without a consent borrows the path of one that exists.
    holderPath: ({ privateState, ledger }, leaf) => [privateState, ledger.activeConsents.findPathForLeaf(leaf) ?? ledger.activeConsents.pathForLeaf(0n, leaf)],
  },

  async run({ deploy, pure, check }) {
    const registry = { issuer: random() };
    const donors = [CANCER, CANCER, HEART].map((purpose) => ({ donor: random(), purpose, records: ADULTS }));
    const [alice, bob, carol] = donors;
    const [aliceCard, bobCard, carolCard] = donors.map(({ donor, purpose, records }) => pure.consentCommitment(pure.donorKey(donor), purpose, records));
    const lab = random();
    const question = random();

    const app = await deploy("The registry opened the contract", [pure.issuerKey(registry.issuer)]);
    await app.refuses("Somebody else can't record a consent", "Issuer authorization required", { issuer: random() }, "grant", aliceCard, 1n);
    await app.does("The registry recorded Alice's consent to cancer research", registry, "grant", aliceCard, 1n);
    await app.does("The registry recorded Bob's", registry, "grant", bobCard, 1n);
    await app.does("The registry recorded Carol's, for heart research", registry, "grant", carolCard, 1n);
    await app.does("Alice showed a lab that she agreed to this use", alice, "presentCriteria", lab, CANCER, ADULTS, random(), 1n);
    await app.refuses("Her consent doesn't cover heart research", "does not cover the asked purpose", alice, "presentCriteria", lab, HEART, ADULTS, random(), 1n);
    await app.refuses("Nor children's records", "does not cover the asked class", alice, "presentCriteria", lab, CANCER, CHILDREN, random(), 1n);
    await app.does("The lab got a licence for 250", alice, "licence", lab, CANCER, ADULTS, 250n, question, 1n);
    await app.refuses("That licence can't be recorded twice", "already been answered", alice, "licence", lab, CANCER, ADULTS, 250n, question, 1n);
    await app.does("Alice answered an auditor", alice, "presentAudit", lab, CANCER, ADULTS, random(), 1n);
    await app.does("Bob took back his own consent", bob, "withdraw");
    await app.refuses("Bob's consent no longer counts", "not in the current active tree", bob, "presentCriteria", lab, CANCER, ADULTS, random(), 1n);
    await app.refuses("He can't take it back twice", "already ended", bob, "withdraw");
    await app.does("The registry ended Carol's", registry, "revoke", carolCard);
    await app.refuses("Carol's consent no longer counts", "not in the current active tree", carol, "presentAudit", lab, HEART, ADULTS, random(), 1n);
    await app.does("A period passed", registry, "advanceEpoch");
    await app.does("Another period passed", registry, "advanceEpoch");
    await app.refuses("Alice's consent has expired", "Consent has expired", alice, "presentCriteria", lab, CANCER, ADULTS, random(), 1n);

    const now = await app.read();
    assert.deepEqual([now.grantedCount, now.presentationCount, now.licenceCount, now.auditCount], [3n, 2n, 1n, 1n]);
    assert.equal(now.licences.lookup(pure.licenceRequestKey(lab, CANCER, ADULTS, 250n, question)).payment, 250n);
    check("The public data shows the licence and its price, and no donor");
  },
};
