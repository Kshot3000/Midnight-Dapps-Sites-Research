import { ContractOperation, ContractState } from "@midnight-ntwrk/compact-runtime";
import { LedgerParameters } from "@midnightntwrk/ledger-v9";
import { existsSync, readFileSync } from "node:fs";
import { badgeFor, listingId, markerFor, randomBytes, randomScalar } from "../src/contract.mjs";
import { landlordKey, makeListing, readHome, readIntroduction } from "../src/homes.mjs";
import { PAYROLL, PRACTICE_COMPANIES, SCREENER, renterState, signIncome, signScreening } from "../src/records.mjs";
import { packContact } from "../src/words.mjs";
import { openSimulator } from "../src/simulator.mjs";

export const NOW = Math.floor(Date.UTC(2026, 11, 31) / 1000);
export const TODAY = "2026-12-20";

export function renter(name = "Jordan Ellis", { jobs = [["Harbor Clinic", 5700]], born = "1991-04-12", lastFiled, signedOn = TODAY, household = randomBytes(), pass = randomBytes(), contact = "555-0142" } = {}) {
  const person = { name, born }, badge = badgeFor(pass);
  return {
    pass, person, household, contact: packContact(contact),
    incomes: jobs.map(([employer, monthly]) => signIncome(PAYROLL, { badge, person, employer, monthly, signedOn })),
    screening: signScreening(SCREENER, { badge, person, lastFiled, signedOn }),
  };
}

export async function start({ now = NOW, ...rules } = {}) {
  const chain = await openSimulator();
  chain.clock.now = now;
  const landlord = randomScalar();
  const listing = makeListing({ advert: "2B Alder Street", landlord: landlordKey(landlord), rent: 1850, companies: PRACTICE_COMPANIES.root, now, closes: now + 86_400, ...rules });
  const id = listingId(listing);
  const self = {
    chain, landlord, listing, id,
    list: (value = listing, secret = landlord) => chain.call("list", { landlord: secret }, value),
    apply: (who, share = listing.rent, over = {}) => chain.call("apply", { ...renterState(who, PRACTICE_COMPANIES), ...over }, over.listing ?? id, BigInt(share)),
    invite: (household, secret = landlord) => chain.call("invite", { landlord: secret }, household),
    introduce: (who, over = {}) => chain.call("introduce", { ...renterState(who, PRACTICE_COMPANIES), ...over }, id),
    withdraw: (who) => chain.call("withdraw", { pass: who.pass }, id),
    home: () => readHome(chain.ledger(), id),
    read: (who, secret = landlord) => readIntroduction(self.home().households.flatMap(({ members }) => members).find(({ marker }) => marker === markerFor(who.pass, id)), secret),
  };
  await self.list();
  return self;
}

/** What the test network's indexer would answer if the simulator's contract were on it. */
export function onChain(chain) {
  const state = new ContractState();
  state.data = chain.raw();
  for (const circuit of ["apply", "introduce", "invite", "list", "withdraw"]) {
    const operation = new ContractOperation(), key = new URL(`../public/keys/${circuit}.verifier`, import.meta.url);
    if (existsSync(key)) operation.verifierKey = readFileSync(key);
    state.setOperation(circuit, operation);
  }
  const hex = (value) => Buffer.from(value.serialize()).toString("hex");
  return { data: { block: { timestamp: chain.clock.now * 1000, ledgerParameters: hex(LedgerParameters.initialParameters()) }, contract: { state: hex(state) } } };
}
