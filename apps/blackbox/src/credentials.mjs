// BlackBox Identity Credential Adapter — MVP mode (spec §5).
//
// Each insider makes their own random secret on their own device and hands
// the org administrator only the leaf, insiderLeaf(secret, orgId) =
// persistentHash(secret, orgId), exactly as the spec fixes it. The
// administrator builds a depth-10 Merkle tree over the leaves, registers
// only its root with the contract, and gives every insider the full leaf
// list. A reporter proves membership with a Merkle path and never
// discloses which leaf is theirs.
//
// The administrator must never hold the secrets. A report publishes
// reportNullifier(secret, tag) and the tag can be guessed, so anyone with
// a list of secrets can work out who reported. A leaf does not allow that.
// The leaf list matters for the same reason: a reporter who has to ask the
// administrator for a path has told them who is about to report.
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

function requireLeaf(leaf) {
  if (!(leaf instanceof Uint8Array) || leaf.length !== 32) throw new TypeError("An insider leaf must be 32 bytes");
  if (leaf.every((byte) => byte === 0)) throw new Error("An insider leaf must be nonzero");
}

const same = (a, b) => a.length === b.length && a.every((byte, i) => byte === b[i]);

// Insider, on their own device: make a credential for one organization.
// Keep `secret` and send only `leaf` to the administrator. Make a new one
// for every organization.
export function createInsiderCredential(orgId) {
  const secret = globalThis.crypto.getRandomValues(new Uint8Array(32));
  return { secret, leaf: insiderLeaf(secret, orgId) };
}

// Administrator: build an org's insider tree from the leaves the insiders
// sent in, one per person. Returns the root to register on-chain plus a
// path lookup by leaf.
export function buildOrgTree(leaves) {
  if (!Array.isArray(leaves) || leaves.length === 0) throw new TypeError("Pass the list of insider leaves");
  if (leaves.length > 2 ** TREE_DEPTH) throw new Error(`An organization can have at most ${2 ** TREE_DEPTH} insiders`);
  leaves.forEach((leaf, index) => {
    requireLeaf(leaf);
    if (leaves.slice(0, index).some((other) => same(other, leaf))) throw new Error("The same insider leaf is listed twice");
  });
  let tree = new StateBoundedMerkleTree(TREE_DEPTH);
  leaves.forEach((leaf, index) => {
    tree = tree.update(BigInt(index), aligned(leaf));
  });
  tree = tree.rehash();
  return {
    root: CompactTypeMerkleTreeDigest.fromValue(tree.root().value),
    pathFor(leaf) {
      const found = tree.findPathForLeaf(aligned(leaf));
      return found ? decodePath(found) : undefined;
    },
  };
}

// Insider, on their own device: work out the path from the full leaf list,
// without asking the administrator, and check that the list is the one
// registered on-chain (`organizations.lookup(orgId).insiderRoot`).
export function pathFromRoster(leaves, leaf, registeredRoot) {
  const tree = buildOrgTree(leaves);
  if (!same(insiderRootHash(tree.root), registeredRoot)) throw new Error("This leaf list is not the one registered for the organization");
  const path = tree.pathFor(leaf);
  if (!path) throw new Error("Your leaf is not in the organization's list");
  return path;
}
