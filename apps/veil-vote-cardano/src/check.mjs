// Checks a finished count from the public record alone. Nothing here needs a
// key, so anyone can run it. What it can't check is in the README.
import { ecAdd, ecMulGenerator } from "@midnight-ntwrk/compact-runtime";
import { bytesToHex, hexToBytes } from "@noble/hashes/utils.js";
import { readStakeAddress } from "./cardano.mjs";
import { CHOICES } from "./contract.mjs";
import { buildSnapshot } from "./snapshot.mjs";
import { unlock } from "./tally.mjs";

const same = (p, q) => p.x === q.x && p.y === q.y;

/** Adds every locked ballot together again and compares that with the contract's own sum. */
export function ballotsAddUp(state) {
  const ballots = [...state.ballots];
  if (!ballots.length || state.added.size() !== state.ballots.size() || ballots.some(([marker]) => !state.added.member(marker))) return false;
  if (state.ballots.size() > state.signedIn.size()) return false;
  return CHOICES.every((_, k) => {
    const sum = state.sum.answers[k];
    return ["hint", "spare", "body"].every((part) => same(ballots.map(([, { answers }]) => answers[k][part]).reduce(ecAdd), sum[part]));
  });
}

/** Locks the published totals again with two keepers' parts. Only the right totals give the same sum. */
export function totalsFit(state, totals = state.result.value) {
  const slots = [0n, 1n, 2n].filter((slot) => state.opened.member(slot)).slice(0, 2);
  if (slots.length < 2) return false;
  const [first, second] = slots.map((slot) => state.opened.lookup(slot));
  return CHOICES.every((choice, k) => {
    const { spare, body } = state.sum.answers[k];
    return same(ecAdd(ecMulGenerator(totals[choice]), unlock(slots, spare, first[k], second[k])), body);
  });
}

/** Rebuilds the list of who had how much ADA. lines: [[key hash in hex, ADA]] in the list's own order. */
export function listMatches(state, lines, onProgress) {
  const ada = new Map(lines.map(([hash, amount]) => [hash, BigInt(amount)]));
  if ([...state.signedIn].some(([hash, amount]) => ada.get(bytesToHex(hash)) !== amount)) return false;
  return buildSnapshot(lines.map(([hash, amount]) => ({ hash: hexToBytes(hash), ada: BigInt(amount) })), onProgress).root === state.snapshotRoot;
}

/** The practice voters of a live run, as lines for the end of the list. */
export const practiceLines = (voters) => voters.map(([address, ada]) => [bytesToHex(readStakeAddress(address).hash), ada]);
