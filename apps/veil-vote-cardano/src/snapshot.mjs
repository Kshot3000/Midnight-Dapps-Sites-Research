// The stake snapshot as a hash tree. The contract holds only its root, so anyone
// can rebuild it from public Cardano data and compare.
import { snapshotLine, snapshotNode } from "./contract.mjs";

export const DEPTH = 20;

/** accounts: [{ hash: Uint8Array(28), ada: bigint }], in the snapshot's own order. */
export function buildSnapshot(accounts) {
  if (!accounts.length || accounts.length > 2 ** DEPTH) throw new Error("A snapshot holds 1 to 1,048,576 accounts.");
  const levels = [accounts.map(({ hash, ada }) => snapshotLine(hash, ada))];
  const empty = [0n];
  for (let depth = 0; depth < DEPTH; depth++) {
    const below = levels[depth];
    levels.push(Array.from({ length: Math.ceil(below.length / 2) }, (_, i) => snapshotNode(below[2 * i], below[2 * i + 1] ?? empty[depth])));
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
