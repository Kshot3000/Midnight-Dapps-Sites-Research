// Privacy Score Directory — scoring core (CLAUDE-SCORE-1, backlog idea #8).
//
// Scores a dApp entry by what the entry itself declares, in the same
// share / prove / keep-private language as the "What Does This dApp See?"
// auditor (apps/dapp-auditor):
//
//   shares          data that becomes public (on-ledger or published)
//   proves          facts proven in zero knowledge — the value stays hidden
//   keepsPrivate    data that never leaves the user's side
//   collectsOffChain data handed to a server, an operator or other software
//                    off-chain, where someone else may be able to read it
//
// Rubric (deliberately simple, and printed in the README so anyone can
// recompute a score by hand):
//   start at 100
//   -15 per collectsOffChain item  (someone else may see it)
//   -10 per shares item flagged sensitive
//    -5 per shares item not flagged sensitive (public by design)
//     0 for proves / keepsPrivate items (they reduce exposure)
//   floor 0. Grades: A >= 90, B >= 75, C >= 60, D >= 40, F < 40.
//
// A score is only as honest as its entry. Entries in directory.mjs are
// self-assessed from this repository's own READMEs — not third-party
// audits — and each entry names the file its claims were read from.

export const NETWORKS = [
  "local-only",
  "local simulator",
  "Preview testnet",
  "Preprod testnet",
  "mainnet",
];

const DEDUCT_OFFCHAIN = 15;
const DEDUCT_SHARE_SENSITIVE = 10;
const DEDUCT_SHARE = 5;

function isStringList(value) {
  return Array.isArray(value) && value.every((v) => typeof v === "string" && v.length > 0);
}

export function validateEntry(entry) {
  if (entry === null || typeof entry !== "object") throw new TypeError("entry must be an object");
  for (const field of ["id", "name", "appPath", "evidence", "summary"]) {
    if (typeof entry[field] !== "string" || entry[field].length === 0) {
      throw new TypeError(`entry.${field} must be a non-empty string`);
    }
  }
  if (!NETWORKS.includes(entry.network)) {
    throw new TypeError(`entry.network must be one of: ${NETWORKS.join(", ")}`);
  }
  if (entry.page !== undefined && !/^https:\/\/midnight\.kshot\.tech\/[a-z\/-]+\/$/.test(entry.page)) {
    throw new TypeError("entry.page must be an address on the hub");
  }
  if (!Array.isArray(entry.shares)) throw new TypeError("entry.shares must be an array");
  for (const share of entry.shares) {
    if (share === null || typeof share !== "object" || typeof share.item !== "string" || share.item.length === 0 || typeof share.sensitive !== "boolean") {
      throw new TypeError("each entry.shares item must be { item: string, sensitive: boolean }");
    }
  }
  for (const field of ["proves", "keepsPrivate", "collectsOffChain"]) {
    if (!isStringList(entry[field])) throw new TypeError(`entry.${field} must be an array of non-empty strings`);
  }
  return entry;
}

export function gradeFor(score) {
  if (score >= 90) return "A";
  if (score >= 75) return "B";
  if (score >= 60) return "C";
  if (score >= 40) return "D";
  return "F";
}

// A simulator evaluates the contract's rules but makes no proof, so its
// card must not say that it proves anything today.
export function provesHeading(entry) {
  return entry.network === "local simulator"
    ? "Designed to prove (simulated, no real proofs yet)"
    : "Proves without revealing";
}

export function scoreEntry(entry) {
  validateEntry(entry);
  const findings = [];
  let score = 100;
  for (const item of entry.collectsOffChain) {
    score -= DEDUCT_OFFCHAIN;
    findings.push(`Hands data off-chain (−${DEDUCT_OFFCHAIN}): ${item}`);
  }
  for (const share of entry.shares) {
    const deduction = share.sensitive ? DEDUCT_SHARE_SENSITIVE : DEDUCT_SHARE;
    score -= deduction;
    findings.push(`Makes public (−${deduction})${share.sensitive ? " — sensitive" : ""}: ${share.item}`);
  }
  if (entry.proves.length > 0) {
    findings.push(`${provesHeading(entry)}: ${entry.proves.join("; ")}`);
  }
  if (entry.keepsPrivate.length > 0) {
    findings.push(`Never leaves the user's side: ${entry.keepsPrivate.join("; ")}`);
  }
  if (findings.length === 0) findings.push("Declares no data exposure at all.");
  score = Math.max(0, score);
  return { id: entry.id, name: entry.name, score, grade: gradeFor(score), findings };
}

export function scoreDirectory(entries) {
  if (!Array.isArray(entries) || entries.length === 0) throw new TypeError("entries must be a non-empty array");
  const seen = new Set();
  for (const entry of entries) {
    validateEntry(entry);
    if (seen.has(entry.id)) throw new TypeError(`duplicate entry id: ${entry.id}`);
    seen.add(entry.id);
  }
  return entries
    .map((entry) => ({ entry, result: scoreEntry(entry) }))
    .sort((a, b) => b.result.score - a.result.score || a.entry.name.localeCompare(b.entry.name));
}
