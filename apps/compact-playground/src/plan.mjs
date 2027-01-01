// Adds up pieces into one circuit: how many rows, and how big a proof that makes.
import { COSTS } from "./costs.mjs?v=4";

// A proof's table has a power of two of rows, and a few of them are always taken.
const SPARE = 10;
// What a row of that table adds to the proving file, in bytes. The least and the most
// across the 19 circuits of VeilVote for Cardano, Underpaid and Renter's Pass.
const FILE = [1025, 2210];

export const pieces = COSTS.pieces;

/** counts: { pieceId: how many }. size is the table's size as a power of two. */
export function plan(counts) {
  const used = pieces.map((piece) => ({ ...piece, count: counts[piece.id] ?? 0 })).filter(({ count }) => count > 0);
  const rows = used.reduce((sum, piece) => sum + piece.first + piece.rows * (piece.count - 1), COSTS.base);
  const size = Math.max(6, Math.ceil(Math.log2(rows + SPARE)), ...used.map(({ smallest }) => smallest));
  const table = 2 ** size;
  return { used, rows, size, table, full: rows / table, file: FILE.map((bytes) => bytes * table) };
}
