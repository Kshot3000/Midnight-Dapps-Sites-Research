// Reads a group's total once everyone's lock has cancelled out.
//
// The contract then holds the total as a point: the generator added to itself
// once for every unit of pay. Baby steps and giant steps find how many times.
import { ecMulGenerator } from "@midnight-ntwrk/compact-runtime";
import { normalizeZ } from "@noble/curves/abstract/curve.js";
import { jubjub } from "@noble/curves/misc.js";

const { Point } = jubjub;
const G = Point.fromAffine(ecMulGenerator(1n));
const name = (point) => { const { x, y } = point.toAffine(); return `${x},${y}`; };
const pause = () => new Promise((resolve) => setTimeout(resolve));

/** Finds n with target = n * G and from <= n <= to. */
export async function countUp(target, from, to) {
  const span = to - from + 1;
  const size = Math.max(1, Math.ceil(Math.sqrt(span)));
  const chunk = 4096; // Keeps the page responsive.
  const seen = new Map();
  let point = Point.ZERO;
  for (let done = 0; done < size; done += chunk) {
    const batch = [];
    for (let i = done; i < Math.min(size, done + chunk); i++, point = point.add(G)) batch.push(point);
    normalizeZ(Point, batch).forEach((p, i) => seen.set(name(p), done + i));
    await pause();
  }
  const back = point.negate();
  let at = Point.fromAffine(target);
  if (from > 0) at = at.add(G.multiply(BigInt(from)).negate());
  for (let done = 0; done <= size; done += chunk) {
    const batch = [];
    for (let i = done; i < Math.min(size + 1, done + chunk); i++, at = at.add(back)) batch.push(at);
    for (const [i, p] of normalizeZ(Point, batch).entries()) {
      const found = seen.get(name(p));
      if (found !== undefined) return from + (done + i) * size + found;
    }
    await pause();
  }
  throw new Error("No total fits.");
}

/** The sum of everyone's pay. Works only once all of them have added it. */
export function readTotal(group) {
  if (group.stage === "done") return group.total;
  if (group.stage !== "adding" || group.added < group.seats.length) throw new Error("Not everyone has added their pay yet.");
  return countUp(group.lockedSum, group.lowest * group.seats.length, group.highest * group.seats.length);
}
