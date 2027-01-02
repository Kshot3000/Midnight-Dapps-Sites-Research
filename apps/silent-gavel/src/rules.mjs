// Where an auction is, going by its public record and the time. The network's
// clock runs a little behind and a proof takes a while, so each window ends a
// minute early here and the next one starts half a minute late.
import { OUTCOME } from "./contracts.mjs";

export const SEATS = 8, LIMIT = 1_000_000;
const EARLY = 60, LATE = 30;
/** The shortest time, in seconds, that bidders get to open their bids. */
export const OPENING = LATE + 5 * 60 + EARLY;
const DAY = 24 * 60 * 60;
/** The longest this page lets an auction take, in seconds: to bid, to open the bids, and to close it. Longer, and the money could be stuck. */
export const LONGEST = [DAY + EARLY, LATE + DAY + EARLY, 2 * DAY];

export function phaseOf(auction, now) {
  const [bids, opens, closes] = [auction.commitDeadline, auction.revealDeadline, auction.finalizeDeadline].map(Number);
  if (auction.outcome === OUTCOME.ABANDONED) return { name: "cancelled" };
  if (auction.outcome !== OUTCOME.RUNNING) return { name: "done" };
  if (now < bids - EARLY) return { name: "bidding", until: bids - EARLY };
  if (now < bids + LATE) return { name: "pause", next: "opening", until: bids + LATE };
  if (now < opens - EARLY) return { name: "opening", until: opens - EARLY };
  if (now < opens + LATE) return { name: "pause", next: "closing", until: opens + LATE };
  if (now < closes - EARLY) return { name: "closing", until: closes - EARLY };
  if (now < closes + LATE) return { name: "pause", next: "abandoned", until: closes + LATE };
  return { name: "abandoned" };
}

/** Bidding for so many minutes, then as long to open bids, but never less than five minutes. Closing takes up to two days. */
export function timetable(minutes, now = Math.floor(Date.now() / 1000)) {
  const bids = now + minutes * 60 + EARLY, opens = bids + LATE + Math.max(5 * 60, Math.min(minutes * 60, DAY)) + EARLY;
  return [bids, opens, opens + 2 * DAY].map(BigInt);
}

/** The eight places, each with what the public record says about it. own: the digests of this browser's bids. */
export function seatsOf(auction, own = []) {
  const counted = auction.outcome === OUTCOME.SOLD || auction.outcome === OUTCOME.UNSOLD;
  return Array.from({ length: SEATS }, (_, index) => {
    const slot = BigInt(index);
    if (!auction.bids.member(slot)) return { index, state: "empty" };
    const opened = auction.handoffs.member(slot);
    const state = auction.outcome === OUTCOME.SOLD && auction.winningSlot === slot ? "won" : opened ? "opened" : counted ? "lost" : "sealed";
    return { index, state, mine: own.indexOf(auction.bids.lookup(slot)), paid: auction.collected.member(slot) };
  });
}

/** The places whose money this browser can take out now: the host's winning one, and its own bids that didn't win. */
export function dueTo(auction, seats, hosting) {
  if (auction.outcome === OUTCOME.RUNNING) return [];
  return seats.filter(({ state, mine, paid }) => state !== "empty" && !paid && (state === "won" ? hosting : mine >= 0));
}

export function clock(seconds) {
  const left = Math.max(0, Math.floor(seconds)), pad = (value) => String(value).padStart(2, "0");
  if (left >= 48 * 3600) return `${Math.floor(left / 86400)} days`;
  return left >= 3600 ? `${Math.floor(left / 3600)}:${pad(Math.floor(left / 60) % 60)}:${pad(left % 60)}` : `${Math.floor(left / 60)}:${pad(left % 60)}`;
}
