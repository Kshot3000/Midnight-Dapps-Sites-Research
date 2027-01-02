// Keepers' keys, and reading a total once two keepers have opened it.
import { ecAdd, ecMulGenerator, ecNeg, jubjubSampleScalar } from "@midnight-ntwrk/compact-runtime";
import { normalizeZ } from "@noble/curves/abstract/curve.js";
import { jubjub } from "@noble/curves/misc.js";

export const randomScalar = () => jubjubSampleScalar();
export const publicKeyOf = (secret) => ecMulGenerator(secret);
export const randomLocks = () => [randomScalar(), randomScalar(), randomScalar()];

const toPoint = ({ x, y }) => jubjub.Point.fromAffine({ x, y });

/**
 * Finds how many times the generator was added to itself, up to a limit, by
 * baby steps and giant steps: about 2 * sqrt(limit / unit) additions.
 * unit: a number that divides every possible answer.
 */
export function countUp(target, limit, unit = 1n) {
  const generator = toPoint(ecMulGenerator(unit));
  const size = Math.ceil(Math.sqrt(Number(limit / unit) + 1));
  const baby = [jubjub.Point.ZERO];
  for (let i = 1; i < size; i++) baby.push(baby[i - 1].add(generator));
  const seen = new Map(normalizeZ(jubjub.Point, baby).map((point, i) => { const { x, y } = point.toAffine(); return [`${x},${y}`, i]; }));
  const step = baby[size - 1].add(generator).negate();
  let points = [toPoint(target)];
  for (let i = 1; i <= size; i++) points.push(points[i - 1].add(step));
  points = normalizeZ(jubjub.Point, points);
  for (let i = 0; i <= size; i++) {
    const { x, y } = points[i].toAffine();
    const found = seen.get(`${x},${y}`);
    if (found !== undefined) return BigInt(i * size + found) * unit;
  }
  throw new Error("No total fits. Check that both keepers opened the same ballots.");
}

/**
 * What hides a locked amount, worked out from its spare part and the parts of
 * keepers i and j, lowest first. The contract's unlock circuit does the same.
 */
export function unlock([i, j], spare, first, second) {
  const twice = ecAdd(spare, spare);
  if (i === 1n) return ecAdd(ecAdd(spare, first), ecAdd(second, second));
  if (j === 1n) return ecAdd(ecAdd(twice, spare), ecNeg(ecAdd(ecAdd(first, first), second)));
  return ecAdd(twice, ecAdd(second, ecNeg(first)));
}

/** Reads the public totals out of the contract once two keepers have opened them. */
export function readTotals(state) {
  const slots = [0n, 1n, 2n].filter((slot) => state.opened.member(slot)).slice(0, 2);
  if (slots.length < 2) throw new Error("Two keepers have to open the totals first.");
  const [i, j] = slots;
  const first = state.opened.lookup(i), second = state.opened.lookup(j);
  const most = [...state.signedIn].reduce((total, [, ada]) => total + ada, 0n);
  const [yes, no, abstain] = state.sum.answers.map(({ spare, body }, k) => countUp(ecAdd(body, ecNeg(unlock([i, j], spare, first[k], second[k]))), most));
  return { totals: { yes, no, abstain }, keepers: [i, j] };
}
