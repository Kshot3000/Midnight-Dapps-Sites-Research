// The records a renter collects, and the companies that sign them.
import { CompactTypeField, CompactTypeVector, ecMulGenerator, jubjubSchnorrSign } from "@midnight-ntwrk/compact-runtime";
import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { FIELD, Kind, badgeFor, companyLine, companyNode, incomeRecord, screeningRecord } from "./contract.mjs";
import { packName, tidy } from "./words.mjs";

const DAY = 86_400_000;
/** Days since 1 January 1970, for a "YYYY-MM-DD" date or a Date. */
export const dayOf = (date) => BigInt(Math.floor(new Date(date).getTime() / DAY));
export const dateOf = (day) => new Date(Number(day) * DAY).toISOString().slice(0, 10);

const number = (text) => sha256(utf8ToBytes(text)).reduce((total, byte) => (total << 8n) + BigInt(byte), 0n);

// ---- Companies ------------------------------------------------------------------

export const DEPTH = 6;

/** companies: [{ kind, key, name }]. A listing holds only the root. */
export function buildCompanies(companies) {
  if (!companies.length || companies.length > 2 ** DEPTH) throw new Error(`A list holds 1 to ${2 ** DEPTH} companies.`);
  const levels = [companies.map(({ kind, key }) => companyLine(kind, key))];
  const empty = [0n];
  for (let depth = 0; depth < DEPTH; depth++) {
    const below = levels[depth];
    levels.push(Array.from({ length: Math.ceil(below.length / 2) }, (_, i) => companyNode(below[2 * i], below[2 * i + 1] ?? empty[depth])));
    empty.push(companyNode(empty[depth], empty[depth]));
  }
  return {
    companies,
    root: levels[DEPTH][0],
    /** Where a company sits on the list. A company that isn't on it gets a place that won't check out. */
    find(kind, key) {
      const index = Math.max(0, companies.findIndex((each) => each.kind === kind && each.key.x === key.x && each.key.y === key.y));
      const siblings = [], right = [];
      for (let depth = 0, i = index; depth < DEPTH; depth++, i >>= 1) {
        siblings.push(levels[depth][i ^ 1] ?? empty[depth]);
        right.push((i & 1) === 1);
      }
      return { key, siblings, right };
    },
  };
}

// Made-up companies for trying the app. Their keys come from their names, so
// anyone can sign with them and their records prove nothing about real people.
const practice = (kind, name) => {
  const secret = number(`renters-pass practice company: ${name}`) >> 8n;
  return { kind, name, secret, key: ecMulGenerator(secret) };
};
export const PAYROLL = practice(Kind.INCOME, "Practice Payroll Co.");
export const BENEFITS = practice(Kind.INCOME, "Practice Benefits Office");
export const SCREENER = practice(Kind.SCREENING, "Practice Screening Co.");
export const PRACTICE_COMPANIES = buildCompanies([PAYROLL, BENEFITS, SCREENER]);

// ---- Records ----------------------------------------------------------------------

const MESSAGE = new CompactTypeVector(1, CompactTypeField);
const sign = (record, { secret, key }) => ({ signature: jubjubSchnorrSign(MESSAGE, [record], secret), key });

/** Stands for an employer's tax number, so one job can't be counted twice. */
export const employerId = (name) => number(`renters-pass employer: ${tidy(name).toLowerCase()}`) % FIELD;

/** person: { name, born: "YYYY-MM-DD" }. Dates are the days the company signed on. */
export function signIncome(company, { badge, person, employer, monthly, signedOn }) {
  const record = { employer: employerId(employer), monthly: BigInt(monthly), signedOn: dayOf(signedOn) };
  return { ...record, ...sign(incomeRecord(badge, packName(person.name), dayOf(person.born), record.employer, record.monthly, record.signedOn), company) };
}

/** lastFiled: the date of the latest eviction the company found, if any. */
export function signScreening(company, { badge, person, lastFiled, signedOn }) {
  const record = { lastFiled: lastFiled ? dayOf(lastFiled) : 0n, signedOn: dayOf(signedOn) };
  return { ...record, ...sign(screeningRecord(badge, packName(person.name), dayOf(person.born), record.lastFiled, record.signedOn), company) };
}

const NO_JOB = {
  used: false, employer: 0n, monthly: 0n, signedOn: 0n, signature: { announcement: ecMulGenerator(1n), response: 0n },
  company: { key: ecMulGenerator(1n), siblings: Array(DEPTH).fill(0n), right: Array(DEPTH).fill(false) },
};

/** What the contract asks a renter for. incomes and screening come from the functions above. */
export function renterState({ pass, person, incomes, screening, household, contact }, companies) {
  if (incomes.length > 3) throw new Error("Pick up to three jobs.");
  const placed = ({ key, ...record }, kind) => ({ ...record, company: companies.find(kind, key) });
  return {
    pass, household, contact,
    person: { name: packName(person.name), born: dayOf(person.born) },
    screening: placed(screening, Kind.SCREENING),
    incomes: [0, 1, 2].map((i) => (incomes[i] ? { used: true, ...placed(incomes[i], Kind.INCOME) } : NO_JOB)),
  };
}

export { badgeFor };
