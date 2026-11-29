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
import { adminCommitment, buildOrgTree, incidentTag } from "./credentials.mjs";

const coinPublicKey = "00".repeat(32); // Fixture context, without a wallet.

const contract = new Contract({
  registryAdminSecret: ({ privateState }) => [privateState, privateState.registryAdminSecret],
  reporterSecret: ({ privateState }) => [privateState, privateState.reporterSecret],
  membershipPath: ({ privateState }, leaf) => {
    const path = privateState.pathFor(privateState.reporterSecret, leaf);
    if (!path) throw new Error("No insider path available for this reporter");
    return [privateState, path];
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

    // Register an org from its issued insider secrets; returns the
    // reporter's path lookup bound to this org's tree.
    async registerOrg(orgId, { insiderSecrets, investigatorKeyHash, threshold }) {
      const tree = buildOrgTree(orgId, insiderSecrets);
      await apply("registerOrg", admin, orgId, tree.root, investigatorKeyHash, BigInt(threshold));
      return { pathFor: (secret) => tree.pathFor(secret) };
    },

    // A reporter handle binds a secret to its org's path lookup.
    reporter(secret, org) {
      return { reporterSecret: secret, pathFor: (_secret, _leaf) => org.pathFor(secret) };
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
