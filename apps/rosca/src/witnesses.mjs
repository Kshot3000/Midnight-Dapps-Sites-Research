import { pureCircuits } from "../managed/rosca/contract/index.js";

// Private answers to the contract's questions, shared by both simulators and
// the testnet runner. The two paths are worked out here from the public trees
// and the member's own secret, and only their roots become public.

// Stands in when there is no path. The contract rejects it with its own message.
const missingPath = (depth) => ({
  leaf: new Uint8Array(32),
  path: Array.from({ length: depth }, () => ({ sibling: { field: 0n }, goes_left: false })),
});

export const witnesses = {
  organizerSecret: ({ privateState }) => [privateState, privateState.organizerSecret],
  memberSecret: ({ privateState }) => [privateState, privateState.memberSecret],
  memberSlot: ({ privateState }) => [privateState, privateState.memberSlot],
  memberPath: ({ ledger, privateState }) => [
    privateState,
    ledger.memberTree.findPathForLeaf(pureCircuits.memberCommitment(privateState.memberSecret)) ?? missingPath(3),
  ],
  contributionPath: ({ ledger, privateState }, round) => [
    privateState,
    ledger.contributionTree.findPathForLeaf(
      pureCircuits.contributionNullifier(round, privateState.memberSecret),
    ) ?? missingPath(6),
  ],
  drawSeed: ({ privateState }) => [privateState, privateState.drawSeed],
  drawSalt: ({ privateState }) => [privateState, privateState.drawSalt],
};
