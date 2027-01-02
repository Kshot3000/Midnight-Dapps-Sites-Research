// Everything the contract asks its caller for. Shared by the page, the tests and
// the testnet run.
import { Contract, pureCircuits } from "../managed/veil-vote-cardano/contract/index.js";

export const { ballotMarker, rollEntry, snapshotLine, snapshotNode, ticketFor } = pureCircuits;
export { CHOICES } from "./choices.mjs";

const FIELD = 52435875175126190479447740508185965837690552500527637822603658699938581184513n;
const ONES = (1n << 64n) - 1n;

// The contract asks for the bits of a sum. It holds sums as 2^64 - 1 - 2 * sum,
// which wraps around the field once the sum is large. See settle().
const sumOf = (packed) => (ONES - (packed > FIELD / 2n ? packed - FIELD : packed)) / 2n;

const needed = (value, what) => {
  if (value === undefined) throw new Error(`${what} is missing.`);
  return value;
};

/**
 * Private state: { signature?, snapshotPath?, ticket?: { secret, ada }, choice?,
 * locks?, keeperSecret? }. Only ticket, choice, locks and keeperSecret are secret.
 */
export const witnesses = {
  wordBits: ({ privateState }, packed) => {
    const sum = sumOf(packed);
    return [privateState, Array.from({ length: 64 }, (_, i) => ((sum >> BigInt(i)) & 1n) === 1n)];
  },
  wordCarry: ({ privateState }, packed) => [privateState, sumOf(packed) >> 64n],
  halfOf: ({ privateState }, byte) => [privateState, byte >> 1n],
  highDigit: ({ privateState }, byte) => [privateState, byte >> 4n],
  walletSignature: ({ privateState }) => [privateState, needed(privateState.signature, "The wallet's signature")],
  snapshotPath: ({ privateState }) => [privateState, needed(privateState.snapshotPath, "The snapshot path")],
  ticketSecret: ({ privateState }) => [privateState, needed(privateState.ticket, "Your ticket").secret],
  ticketAda: ({ privateState }) => [privateState, needed(privateState.ticket, "Your ticket").ada],
  ticketPath: ({ privateState, ledger }, entry) => {
    const path = ledger.roll.findPathForLeaf(entry);
    if (!path) throw new Error("Your ticket is not on the roll yet.");
    return [privateState, path];
  },
  choice: ({ privateState }) => [privateState, needed(privateState.choice, "Your vote")],
  locks: ({ privateState }) => [privateState, needed(privateState.locks, "The ballot's random numbers")],
  keeperSecret: ({ privateState }) => [privateState, needed(privateState.keeperSecret, "The keeper's key")],
};

export const bigContract = new Contract(witnesses);
