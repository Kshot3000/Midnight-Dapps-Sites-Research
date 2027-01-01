import assert from "node:assert/strict";
// The app's own code for an organization's list of insiders. Needs apps/blackbox installed and compiled.
import { buildOrgTree, pathFromRoster } from "../../../apps/blackbox/src/credentials.mjs";
import { random } from "../scenario.mjs";

export default {
  source: "apps/blackbox/contract/threshold-escrow.compact",
  witnesses: {
    registryAdminSecret: ({ privateState }) => [privateState, privateState.admin],
    reporterSecret: ({ privateState }) => [privateState, privateState.secret],
    membershipPath: ({ privateState }, leaf) => [privateState, { ...privateState.path, leaf }],
  },

  async run({ deploy, pure, check }) {
    const admin = { admin: random() };
    const company = random();
    const [category, target] = [random(), random()];
    const insiders = [1, 2, 3, 4].map(() => ({ secret: random() }));
    const leaves = insiders.map(({ secret }) => pure.insiderLeaf(secret, company));
    const tree = buildOrgTree(leaves);

    const app = await deploy("The registry opened the contract", [pure.adminCommitment(admin.admin)]);
    await app.refuses("Somebody else can't list a company", "Registry admin authorization required", { admin: random() }, "registerOrg", company, tree.root, random(), 3n);
    await app.refuses("One person can't be enough to open a case", "Threshold must be at least 2", admin, "registerOrg", company, tree.root, random(), 1n);
    await app.does("The registry listed a company with four insiders, who made their own secrets", admin, "registerOrg", company, tree.root, random(), 3n);
    await app.refuses("A company can't be listed twice", "already registered", admin, "registerOrg", company, tree.root, random(), 3n);

    const { insiderRoot } = (await app.read()).organizations.lookup(company);
    for (const [index, insider] of insiders.entries()) insider.path = pathFromRoster(leaves, leaves[index], insiderRoot);
    check("Each insider checked that the public list holds them");

    const report = (secrets) => [secrets, "submitReport", company, category, target, random(), random()];
    const incident = async () => (await app.read()).incidents.lookup(pure.incidentTag(company, category, target));
    await app.does("The first insider reported an incident", ...report(insiders[0]));
    await app.refuses("They can't back up their own report", "already reported this incident", ...report(insiders[0]));
    await app.refuses("Somebody from outside can't report", "not a verified insider", ...report({ ...insiders[1], secret: random() }));
    await app.does("A second insider backed it up", ...report(insiders[1]));
    assert.equal((await incident()).unlocked, false);
    check("Two reports leave it locked");
    await app.does("A third insider backed it up", ...report(insiders[2]));
    assert.deepEqual([(await incident()).reportCount, (await incident()).unlocked], [3n, true]);
    check("Three reports unlocked it");
    await app.does("The first insider reported something else, and nothing links the two", insiders[0], "submitReport", company, random(), target, random(), random());
    const now = await app.read();
    assert.deepEqual([now.incidents.size(), now.usedNullifiers.size()], [2n, 4n]);
    check("The public data shows two cases and four reports, and no insider");
  },
};
