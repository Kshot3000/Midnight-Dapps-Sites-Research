// BlackBox Identity Credential Adapter — MVP mode (spec §5).
//
// The org administrator issues each insider a secret off-chain. The
// insider's leaf is insiderLeaf(secret, orgId) = persistentHash(secret,
// orgId), exactly as the spec fixes it. The administrator builds a
// depth-10 Merkle tree over the issued leaves off-chain and registers
// only its root with the contract; a reporter proves membership with a
// Merkle path and never discloses which leaf is theirs.
//
// Issuance honesty (spec §5): the administrator knows who they issued
// secrets to. The chain never learns it, and reports on different
// incidents cannot be linked without the secret.
//
// The ECDSA / DKIM / did:midnight modes named in the spec sit behind
// this same interface as extension points; each is gated on its own
// verification spike (spec §2, correction 2) and makes no claim here.
//
// Encoding note: the off-chain tree is the runtime's own
// StateBoundedMerkleTree (immutable — update() returns a new tree, and
// rehash() materialises node hashes). Its AlignedValues are converted
// to the generated bindings' plain JS shapes ({field} digests, path
// entries) by sequential CompactType decoding, verified against the
// compiled contract by the simulator tests.
import {
  CompactTypeBoolean,
  CompactTypeBytes,
  CompactTypeMerkleTreeDigest,
  StateBoundedMerkleTree,
} from "@midnight-ntwrk/compact-runtime";
import { pureCircuits } from "../managed/threshold-escrow/contract/index.js";

export const TREE_DEPTH = 10;
export const { adminCommitment, insiderLeaf, incidentTag, reportNullifier, pointerKey, capsuleKey, insiderRootHash } =
  pureCircuits;

const bytes32 = new CompactTypeBytes(32);
const aligned = (leaf) => ({ value: bytes32.toValue(leaf), alignment: bytes32.alignment() });

function decodePath(alignedPath) {
  const value = [...alignedPath.value];
  const leaf = bytes32.fromValue(value);
  const path = [];
  for (let i = 0; i < TREE_DEPTH; i++) {
    path.push({
      sibling: CompactTypeMerkleTreeDigest.fromValue(value),
      goes_left: CompactTypeBoolean.fromValue(value),
    });
  }
  return { leaf, path };
}

// Build an org's insider tree from the issued secrets. Returns the root
// to register on-chain plus a path lookup for reporters.
export function buildOrgTree(orgId, secrets) {
  let tree = new StateBoundedMerkleTree(TREE_DEPTH);
  secrets.forEach((secret, index) => {
    tree = tree.update(BigInt(index), aligned(insiderLeaf(secret, orgId)));
  });
  tree = tree.rehash();
  return {
    root: CompactTypeMerkleTreeDigest.fromValue(tree.root().value),
    pathFor(secret) {
      const found = tree.findPathForLeaf(aligned(insiderLeaf(secret, orgId)));
      return found ? decodePath(found) : undefined;
    },
  };
}
