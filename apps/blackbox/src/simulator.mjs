// BlackBox local simulator — drives the compiled threshold-escrow
// contract through the Compact runtime's in-memory ledger. Simulated
// only: no proof server, no wallet, no network, nothing leaves this
// process. The Phase 4 UI and the Phase 5 Preview runbook build on
// this same driver shape as the sibling apps.
import {
  createCircuitContext,
  createConstructorContext,
  sampleContractAddress,
} from "@midnight-ntwrk/compact-runtime";
import { Contract, ledger } from "../managed/threshold-escrow/contract/index.js";
import { adminCommitment, buildOrgTree, incidentTag, insiderLeaf, pathFromRoster } from "./credentials.mjs";

const coinPublicKey = "00".repeat(32); // Fixture context, without a wallet.

const contract = new Contract({
  registryAdminSecret: ({ privateState }) => [privateState, privateState.registryAdminSecret],
  reporterSecret: ({ privateState }) => [privateState, privateState.reporterSecret],
  membershipPath: ({ privateState }, leaf) => {
    return [privateState, privateState.pathFor(leaf)];
  },
});

export { incidentTag };

export async function openSimulator({ adminSecret }) {
  const address = sampleContractAddress();
  const admin = { registryAdminSecret: adminSecret };
  const deployed = await contract.initialState(
    createConstructorContext({}, coinPublicKey),
    adminCommitment(adminSecret),
  );
  let state = deployed.currentContractState.data;
  let pending = false;

  async function apply(circuit, privateState, ...args) {
    if (pending) throw new Error("Wait for the current simulated circuit call.");
    pending = true;
    try {
      const context = createCircuitContext({
        circuitId: circuit,
        contractAddress: address,
        coinPublicKeyOrZswapState: coinPublicKey,
        contractState: state,
        privateState,
      });
      const result = await contract.impureCircuits[circuit](context, ...args);
      state = result.context.callContext.currentQueryContext.state;
    } finally {
      pending = false;
    }
  }

  return {
    admin,
    ledger: () => ledger(state),

    // Register an org from the leaves its insiders sent in. The
    // administrator never handles a secret. Returns the leaf list that
    // every insider receives.
    async registerOrg(orgId, { insiderLeaves, investigatorKeyHash, threshold }) {
      const tree = buildOrgTree(insiderLeaves);
      await apply("registerOrg", admin, orgId, tree.root, investigatorKeyHash, BigInt(threshold));
      return { orgId, leaves: [...insiderLeaves] };
    },

    // A reporter combines their own secret with the org's leaf list and
    // works out their path locally.
    reporter(secret, org) {
      return {
        reporterSecret: secret,
        pathFor: () => pathFromRoster(org.leaves, insiderLeaf(secret, org.orgId), ledger(state).organizations.lookup(org.orgId).insiderRoot),
      };
    },

    submitReport(who, orgId, category, targetId, evidencePointer, capsuleHash) {
      return apply("submitReport", who, orgId, category, targetId, evidencePointer, capsuleHash);
    },

    incident(orgId, category, targetId) {
      const view = ledger(state);
      const tag = incidentTag(orgId, category, targetId);
      return view.incidents.member(tag) ? view.incidents.lookup(tag) : undefined;
    },
  };
}
