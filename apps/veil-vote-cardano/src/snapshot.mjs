// The stake snapshot as a hash tree. The contract holds only its root, so anyone
// can rebuild it from public Cardano data and compare.
import { snapshotLine, snapshotNode } from "./contract.mjs";

export const DEPTH = 20;

/**
 * accounts: [{ hash: Uint8Array(28), ada: bigint }], in the snapshot's own order.
 * onProgress gets how much is done, from 0 to 1.
 */
export function buildSnapshot(accounts, onProgress = () => {}) {
  if (!accounts.length || accounts.length > 2 ** DEPTH) throw new Error("A snapshot holds 1 to 1,048,576 accounts.");
  // One hash for each line, then about as many again for the tree above them.
  let hashes = 0;
  const counted = (hash) => { if (++hashes % 256 === 0) onProgress(Math.min(1, hashes / (2 * accounts.length + DEPTH))); return hash; };
  const levels = [accounts.map(({ hash, ada }) => counted(snapshotLine(hash, ada)))];
  const empty = [0n];
  for (let depth = 0; depth < DEPTH; depth++) {
    const below = levels[depth];
    levels.push(Array.from({ length: Math.ceil(below.length / 2) }, (_, i) => counted(snapshotNode(below[2 * i], below[2 * i + 1] ?? empty[depth]))));
    empty.push(snapshotNode(empty[depth], empty[depth]));
  }
  return {
    root: levels[DEPTH][0],
    path(index) {
      const siblings = [], right = [];
      for (let depth = 0, i = index; depth < DEPTH; depth++, i >>= 1) {
        siblings.push(levels[depth][i ^ 1] ?? empty[depth]);
        right.push((i & 1) === 1);
      }
      return { siblings, right };
    },
  };
}
