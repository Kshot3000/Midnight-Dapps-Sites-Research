// Turns the public counts into the plain answer a person wants.
import { BARS } from "./contract.mjs";

export const money = (cents) => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: cents % 100 ? 2 : 0 });

export function barRange({ lowCents, stepCents }, index) {
  const from = lowCents + index * stepCents;
  if (index === 0) return `under ${money(from + stepCents)}`;
  if (index === BARS - 1) return `${money(from)} or more`;
  return `${money(from)} to ${money(from + stepCents - 1)}`;
}

/** Where one price range stands among the other people. `mine` is counted in `counts`. */
export function standing(counts, mine) {
  const others = counts.map((count, index) => count - (index === mine ? 1 : 0));
  const total = others.reduce((sum, count) => sum + count, 0);
  const below = others.slice(0, mine).reduce((sum, count) => sum + count, 0);
  const above = others.slice(mine + 1).reduce((sum, count) => sum + count, 0);
  return { total, below, above, percentAbove: total ? Math.round(100 * below / total) : 0, percentBelow: total ? Math.round(100 * above / total) : 0 };
}

/** The range the middle person falls in. */
export function middleBar(counts) {
  const half = counts.reduce((sum, count) => sum + count, 0) / 2;
  let seen = 0;
  return counts.findIndex((count) => (seen += count) >= half && count > 0);
}
