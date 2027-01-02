// What each person can do with a job right now, going by its public record and
// the time. The network's clock runs a little behind and a proof takes a while,
// so each deadline comes a minute early here, and what follows it half a minute late.
export const LIMIT = 10_000;
const EARLY = 60, LATE = 30, DAY = 24 * 60 * 60, SHORTEST = 30 * 60, LONGEST = 3 * DAY;

/** So many seconds to deliver, then as long again to check the work and for an arbiter, but between half an hour and three days. */
export function timetable(seconds, now = Math.floor(Date.now() / 1000)) {
  const after = Math.min(Math.max(seconds, SHORTEST), LONGEST) + EARLY;
  // Locking the money takes a few minutes of the client's own.
  const deliver = now + seconds + 5 * 60 + EARLY, review = deliver + after;
  return [deliver, review, review + after].map(BigInt);
}

/**
 * Does a job somebody was sent leave the times this page gives? Whoever deploys a contract writes its
 * deadlines. With a review that ends in a hundred years, a silent client never pays. With an arbiter's
 * time that is already over, a client can dispute and take the money back while the work goes on.
 */
export function fairTimes({ deliveryDeadline, reviewDeadline, resolveDeadline }) {
  return [reviewDeadline - deliveryDeadline, resolveDeadline - reviewDeadline].every((gap) => gap >= SHORTEST && gap <= LONGEST + EARLY);
}

/** How long the client has to look at the work, in words. */
export function reviewTime({ deliveryDeadline, reviewDeadline }) {
  const minutes = Math.floor((Number(reviewDeadline - deliveryDeadline) - EARLY) / 60);
  const [count, unit] = minutes < 120 ? [minutes, "minute"] : minutes < 1440 ? [Math.floor(minutes / 60), "hour"] : [Math.floor(minutes / 1440), "day"];
  return `${count} ${unit}${count === 1 ? "" : "s"}`;
}

export const NAMES = ["open", "funded", "delivered", "disputed", "released", "refunded", "split"];

/**
 * role: "client", "freelancer", "arbiter", "invited" for somebody with an unused invitation, or undefined.
 * Gives the phase, when it ends by itself, and the steps this person can take, the likeliest first.
 */
export function stepsFor(state, role, now) {
  const name = NAMES[Number(state.phase)], taken = state.freelancerDigest !== 0n, sides = role === "client" || role === "freelancer";
  const end = { open: state.deliveryDeadline, funded: state.deliveryDeadline, delivered: state.reviewDeadline, disputed: state.resolveDeadline }[name];
  const until = end && Number(end) - EARLY, inTime = until && now < until, over = until && now >= Number(end) + LATE;
  const mayDeliver = now < Number(state.deliveryDeadline) - EARLY;
  const steps = [];
  const add = (step, when = true) => { if (when) steps.push(step); };

  if (name === "open") add("fund", role === "client" && inTime);
  else if (["released", "refunded", "split"].includes(name)) {
    add("collect", (role === "freelancer" && name !== "refunded" && !state.freelancerCollected) || (role === "client" && name !== "released" && !state.clientCollected));
  } else if (over) add("settle");
  else {
    add("join", role === "invited" && name === "funded" && !taken && mayDeliver);
    add("decide", role === "arbiter" && name === "disputed" && inTime);
    add("callOff", role === "client" && name === "funded" && !taken);
    add("deliver", role === "freelancer" && mayDeliver && (name === "funded" || (name === "disputed" && state.disputedFrom === 1n)));
    add("release", role === "client" && name !== "funded");
    const offer = [undefined, "client", "freelancer"][Number(state.splitFrom)];
    if (sides && taken && inTime) {
      add("acceptSplit", Boolean(offer) && offer !== role);
      add("withdrawSplit", offer === role);
      add("offerSplit");
      add("dispute", name !== "disputed" && state.arbiterDigest !== 0n);
    }
    add("giveBack", role === "freelancer");
  }
  return { name, taken, steps, until: inTime ? until : undefined, waiting: Boolean(until) && !inTime && !over };
}

export function clock(seconds) {
  const left = Math.max(0, Math.floor(seconds)), pad = (value) => String(value).padStart(2, "0");
  if (left >= 48 * 3600) return `${Math.floor(left / 86400)} days`;
  return left >= 3600 ? `${Math.floor(left / 3600)}:${pad(Math.floor(left / 60) % 60)}:${pad(left % 60)}` : `${Math.floor(left / 60)}:${pad(left % 60)}`;
}
