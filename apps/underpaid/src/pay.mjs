// Pay as a person types it, and the answer they get back.
export const UNITS = { year: 1, month: 12, hour: 2080 }; // 40 hours, 52 weeks
export const CURRENCIES = ["USD", "EUR", "GBP", "CAD", "AUD", "INR"];
export const MOST_PAY = 100_000_000;

/** Whole units a year, or NaN. */
export function yearly(text, unit = "year") {
  const clean = String(text).trim().replace(/^[^\d.-]+/, "").replace(/[\s,]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return Number.NaN;
  return Math.round(Number(clean) * UNITS[unit]);
}

export const money = (amount, currency) => Math.round(amount).toLocaleString("en-US", { style: "currency", currency, maximumFractionDigits: 0 });

/** How far one person's pay is from the group's average, in whole percent. */
export function standing(pay, total, people) {
  const average = total / people;
  const percent = Math.round(100 * Math.abs(average - pay) / average);
  const words = percent < 1 ? "You’re paid about the average" : `You’re paid ${percent}% ${pay < average ? "less" : "more"} than average`;
  return { average, percent, below: pay < average, words };
}

/** The contract's own test for a claim, in whole numbers. */
export const canClaim = (pay, total, people, percentBelow) => pay * people * 100 < total * (100 - percentBelow);
