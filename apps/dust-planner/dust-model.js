/**
 * DUST Planner Pro — generation and decay model.
 *
 * Protocol parameters and formulas are taken from current official Midnight
 * docs (ledger 9), not from Ledger 8-era guides or the older tokenomics
 * whitepaper speck ratio. This module does not read a wallet, indexer, or
 * network. Every computed balance or projection is a modelled estimate.
 *
 * Sources (parameters checked 2026-11-23; grace-period reading re-checked
 * 2026-11-24):
 * - https://docs.midnight.network/concepts/dust-architecture
 *   Initial parameters: night_dust_ratio = 5_000_000_000 (5 DUST per NIGHT),
 *   generation_decay_rate = 8_267, dust_grace_period = Duration::from_hours(3).
 *   Time to cap Δ = ρ ÷ g = 5,000,000,000 ÷ 8,267, rounded up to 604,815
 *   seconds. Units: 1 NIGHT = 1,000,000 STAR; 1 DUST = 10^15 SPECK.
 *   Spending rules: "Once the backing NIGHT is spent, DUST immediately
 *   starts to decay, even if it was still in the generation phase."
 *   "The grace period": because DUST usage is shielded, value is computed
 *   for the time of transaction creation; the grace period (initially
 *   3 hours) is the acceptance window for that timestamp relative to
 *   block time, to account for network delays.
 * - https://docs.midnight.network/guides/manage-dust
 *   Formulas: cap = night * nightDustRatio; generation per second =
 *   night * generationDecayRate; timeToCapSeconds is ρ / g rounded up.
 *   Linear generation to cap, then hold; after the backing NIGHT is spent,
 *   decay at the same rate to zero. Unregistered NIGHT does not generate
 *   a DUST UTXO. The guide also prints a Mainnet read at block 2,809,291
 *   with nightDustRatio 5000000000, generationDecayRate 8267,
 *   dustGracePeriodSeconds 10800, and timeToCapSeconds 604815. These are
 *   ledger parameters and can change.
 *   Why the manage-dust generation and decay formulas omit the grace
 *   period: that page lists dustGracePeriodSeconds as a separate field,
 *   "the maximum age, measured against the block time, of the time that
 *   a transaction's DUST spends and registrations declare. The ledger
 *   rejects the transaction when the declared time is older than that,
 *   or later than the block time." The cap, generation-per-second, and
 *   time-to-cap formulas use only nightDustRatio, generationDecayRate,
 *   and timeToCapSeconds. The official decay example starts subtracting
 *   at the spend second, with no grace-period offset: value at spentAt
 *   is the cap, at spentAt+1 is cap minus one second of rate, and at
 *   2*spentAt is zero. The same guide also notes that the grace period
 *   stays at 3 hours when describing unchanged DUST generation parameters.
 * - https://docs.midnight.network/relnotes/ledger-9
 *   "The DUST parameters stay the same: 5 DUST per NIGHT at the cap, and
 *   about 7 days to reach the cap."
 *
 * This model therefore does not add DUST_GRACE_PERIOD_SECONDS to decay
 * timing. The constant is exported so the planner can cite the official
 * parameter; it is not an extra delay before decay starts.
 */

export const STARS_PER_NIGHT = 1_000_000n;
export const SPECKS_PER_DUST = 1_000_000_000_000_000n;

/** SPECK per STAR. Source: dust-architecture initial parameters; manage-dust Mainnet example. */
export const NIGHT_DUST_RATIO = 5_000_000_000n;

/** SPECK per STAR per second. Source: dust-architecture initial parameters; manage-dust Mainnet example. */
export const GENERATION_DECAY_RATE = 8267n;

/** Seconds from empty to cap. Source: ρ / g, rounded up; manage-dust Mainnet example. */
export const TIME_TO_CAP_SECONDS = 604815n;

/**
 * Seconds. Source: dust-architecture initial dust_grace_period (3 hours);
 * manage-dust Mainnet example (10800) and field definition.
 *
 * This is the ledger's DUST transaction-timestamp validity window, not a
 * delay before decay. Decay timing in this file does not add it.
 */
export const DUST_GRACE_PERIOD_SECONDS = 10800n;

export const SECONDS_PER_DAY = 86400n;

export const SOURCES = Object.freeze({
  architecture: "https://docs.midnight.network/concepts/dust-architecture",
  manageDust: "https://docs.midnight.network/guides/manage-dust",
  ledger9: "https://docs.midnight.network/relnotes/ledger-9",
  parameterNote: "Documented initial ledger parameters, also printed as a Mainnet read at block 2,809,291 in the official DUST guide. Each network stores its own set; governance can replace it.",
});

export function capSpecks(nightStars) {
  return nightStars * NIGHT_DUST_RATIO;
}

export function generationPerSecond(nightStars) {
  return nightStars * GENERATION_DECAY_RATE;
}

export function generatedSpecks(nightStars, secondsElapsed, registered) {
  if (!registered || nightStars <= 0n || secondsElapsed <= 0n) {
    return 0n;
  }
  const cap = capSpecks(nightStars);
  const grown = generationPerSecond(nightStars) * secondsElapsed;
  return grown < cap ? grown : cap;
}

export function secondsToCapFrom(nightStars, currentSpecks) {
  if (nightStars <= 0n) {
    return 0n;
  }
  const cap = capSpecks(nightStars);
  if (currentSpecks >= cap) {
    return 0n;
  }
  const rate = generationPerSecond(nightStars);
  const remaining = cap - currentSpecks;
  return (remaining + rate - 1n) / rate;
}

export function secondsToZero(nightStars, currentSpecks) {
  if (nightStars <= 0n || currentSpecks <= 0n) {
    return 0n;
  }
  const rate = generationPerSecond(nightStars);
  return (currentSpecks + rate - 1n) / rate;
}

/**
 * Official manage-dust linear decay from the spend instant: value falls
 * by generationPerSecond each second, with no dustGracePeriodSeconds
 * offset. secondsSinceNightSpent = 0 returns the pre-decay balance.
 */
export function decayedSpecks(nightStars, currentSpecks, secondsSinceNightSpent) {
  if (currentSpecks <= 0n) {
    return 0n;
  }
  if (secondsSinceNightSpent <= 0n || nightStars <= 0n) {
    return currentSpecks;
  }
  const lost = generationPerSecond(nightStars) * secondsSinceNightSpent;
  return currentSpecks > lost ? currentSpecks - lost : 0n;
}

export function remainingAfterSpend(currentSpecks, plannedSpendSpecks) {
  return currentSpecks >= plannedSpendSpecks ? currentSpecks - plannedSpendSpecks : 0n;
}

/**
 * Seconds until one planned fee fits, if nothing else is spent. 0n when it
 * already fits; null when it never will: unregistered NIGHT, or a fee above
 * the cap.
 */
export function secondsUntilAffordable(nightStars, currentSpecks, feeSpecks, registered) {
  if (currentSpecks >= feeSpecks) return 0n;
  if (!registered || feeSpecks > capSpecks(nightStars)) return null;
  const rate = generationPerSecond(nightStars);
  return (feeSpecks - currentSpecks + rate - 1n) / rate;
}

/** Smallest NIGHT amount (in STAR) whose cap holds one fee of this size. */
export function nightStarsForSingleFee(feeSpecks) {
  return (feeSpecks + NIGHT_DUST_RATIO - 1n) / NIGHT_DUST_RATIO;
}

/**
 * NIGHT needed to pay a steady number of equal fees every day.
 *
 * The amount is the smallest that generates one day of fees per day. Starting
 * with one day of generation, it covers each day's fees at any time in that
 * day: the balance is back to a full day of fees when the next day begins. The
 * cap does not break this, because it holds about 7 days of generation. That
 * would not be true of a weekly allowance, so this works in days only.
 */
export function planNightNeeded({ feeSpecks, transactionsPerDay }) {
  if (feeSpecks <= 0n) throw new Error("Fee per transaction must be more than 0.");
  if (transactionsPerDay <= 0n) throw new Error("Transactions per day must be at least 1.");
  const dailyFeesSpecks = feeSpecks * transactionsPerDay;
  const perStarPerDay = GENERATION_DECAY_RATE * SECONDS_PER_DAY;
  const nightStars = (dailyFeesSpecks + perStarPerDay - 1n) / perStarPerDay;
  const cap = capSpecks(nightStars);
  return {
    dailyFeesSpecks,
    nightStars,
    capSpecks: cap,
    waitSeconds: SECONDS_PER_DAY,
    transactionsWhenFull: cap / feeSpecks,
  };
}

/**
 * @param {object} input
 * @param {bigint} input.nightStars
 * @param {boolean} input.registered
 * @param {bigint} input.secondsElapsed
 * @param {bigint} input.plannedSpendSpecks
 */
export function plan(input) {
  const nightStars = input.nightStars;
  const registered = Boolean(input.registered);
  const secondsElapsed = input.secondsElapsed;
  const plannedSpendSpecks = input.plannedSpendSpecks;
  const cap = capSpecks(nightStars);
  const rate = generationPerSecond(nightStars);
  const current = generatedSpecks(nightStars, secondsElapsed, registered);
  const remaining = remainingAfterSpend(current, plannedSpendSpecks);
  const shortfall = plannedSpendSpecks > current ? plannedSpendSpecks - current : 0n;
  const atCap = registered && nightStars > 0n && current === cap && cap > 0n;

  return {
    nightStars,
    registered,
    secondsElapsed,
    plannedSpendSpecks,
    capSpecks: cap,
    generationPerSecondSpecks: rate,
    generationPerDaySpecks: rate * SECONDS_PER_DAY,
    currentSpecks: current,
    remainingAfterSpendSpecks: remaining,
    shortfallSpecks: shortfall,
    secondsUntilSpendFits: secondsUntilAffordable(nightStars, current, plannedSpendSpecks, registered),
    nightStarsForSpend: nightStarsForSingleFee(plannedSpendSpecks),
    atCap,
    secondsToCap: registered ? secondsToCapFrom(nightStars, current) : TIME_TO_CAP_SECONDS,
    secondsToCapAfterSpend: registered ? secondsToCapFrom(nightStars, remaining) : TIME_TO_CAP_SECONDS,
    decaySecondsIfNightSpentNow: secondsToZero(nightStars, current),
    decaySecondsAfterSpendIfNightSpent: secondsToZero(nightStars, remaining),
    timeToCapSeconds: TIME_TO_CAP_SECONDS,
  };
}

export function formatDecimal(units, scale, options = {}) {
  const negative = units < 0n;
  const value = negative ? -units : units;
  const whole = value / scale;
  let fraction = (value % scale).toString().padStart(scale.toString().length - 1, "0");
  if (options.stripTrailingZeros !== false) {
    fraction = fraction.replace(/0+$/, "");
  }
  const sign = negative ? "-" : "";
  return fraction.length > 0 ? `${sign}${whole}.${fraction}` : `${sign}${whole}`;
}

export function formatDust(specks, options) {
  return formatDecimal(specks, SPECKS_PER_DUST, options);
}

export function formatNight(stars, options) {
  return formatDecimal(stars, STARS_PER_NIGHT, options);
}

export function parseFixed(text, scale, label, maxFractionDigits, emptyMessage) {
  const raw = String(text ?? "").trim();
  if (raw === "") {
    throw new Error(emptyMessage ?? `Enter a ${label}.`);
  }
  if (/^-\d+(\.\d+)?$/.test(raw)) {
    throw new Error(`${label} must be a non-negative number.`);
  }
  if (!/^\d+(\.\d+)?$/.test(raw)) {
    throw new Error(`${label} is not a valid number.`);
  }
  const [whole, fraction = ""] = raw.split(".");
  if (fraction.length > maxFractionDigits) {
    throw new Error(`${label} can have at most ${maxFractionDigits} decimal places.`);
  }
  const combined = (whole + fraction.padEnd(maxFractionDigits, "0")).replace(/^0+(?=\d)/, "");
  return BigInt(combined);
}

export function parseNight(text) {
  return parseFixed(text, STARS_PER_NIGHT, "NIGHT amount", 6);
}

export function parseDust(text) {
  return parseFixed(text, SPECKS_PER_DUST, "Planned DUST spend", 15);
}

export function parseFee(text) {
  return parseFixed(text, SPECKS_PER_DUST, "Fee per transaction", 15);
}

export function parseTransactions(text) {
  const raw = String(text ?? "").trim();
  if (raw === "") throw new Error("Enter transactions per day.");
  if (!/^\d+$/.test(raw)) throw new Error("Transactions per day must be a whole number.");
  return BigInt(raw);
}

export function parseDaysToSeconds(text) {
  const dayScale = 1_000_000_000n;
  const daysScaled = parseFixed(
    text,
    dayScale,
    "Days since registration",
    9,
    "Enter days since registration.",
  );
  return (daysScaled * SECONDS_PER_DAY) / dayScale;
}

/** A wait in days, hours and minutes, rounded up to the next minute. */
export function formatWait(seconds) {
  const minutes = (seconds + 59n) / 60n;
  const parts = [[minutes / 1440n, "day"], [(minutes % 1440n) / 60n, "hour"], [minutes % 60n, "minute"]]
    .filter(([count]) => count > 0n)
    .map(([count, unit]) => `${count} ${unit}${count === 1n ? "" : "s"}`);
  return parts.join(", ") || "0 minutes";
}

export function formatSeconds(seconds) {
  const value = seconds < 0n ? 0n : seconds;
  const days = value / SECONDS_PER_DAY;
  const rem = value % SECONDS_PER_DAY;
  const hours = rem / 3600n;
  const minutes = (rem % 3600n) / 60n;
  const secs = rem % 60n;
  const parts = [];
  if (days > 0n) parts.push(`${days} day${days === 1n ? "" : "s"}`);
  if (hours > 0n) parts.push(`${hours} hour${hours === 1n ? "" : "s"}`);
  if (minutes > 0n) parts.push(`${minutes} minute${minutes === 1n ? "" : "s"}`);
  if (secs > 0n || parts.length === 0) parts.push(`${secs} second${secs === 1n ? "" : "s"}`);
  const exact = `${value.toString()} second${value === 1n ? "" : "s"}`;
  const readable = parts.join(", ");
  return readable === exact ? exact : `${exact} (${readable})`;
}
