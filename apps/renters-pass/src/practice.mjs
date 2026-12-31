// Runs the whole thing in memory with made-up people, homes and companies. The
// rules are the compiled contract's own. No proof is made and nothing is sent.
import { badgeFor, listingId, randomBytes, randomScalar } from "./contract.mjs";
import { landlordKey, makeListing } from "./homes.mjs";
import { BENEFITS, PAYROLL, PRACTICE_COMPANIES, SCREENER, dateOf, renterState, signIncome, signScreening } from "./records.mjs";
import { openSimulator } from "./simulator.mjs";
import { packContact } from "./words.mjs";

export const HOMES = [
  { name: "Studio on Alder Street", rent: 1250 },
  { name: "One-bedroom on Quay Road", rent: 1850 },
  { name: "Three-bedroom on Mill Lane", rent: 3300 },
];
export const BORN = "1991-04-12";

/**
 * Has the practice companies sign a renter's records.
 * jobs: [{ employer, monthly }]. lastFiled: "YYYY-MM-DD" or undefined.
 */
export function makeRenter({ name, jobs, lastFiled, contact = "none yet", born = BORN, pass = randomBytes(), household = randomBytes(), today = new Date() }) {
  const person = { name, born }, badge = badgeFor(pass), signedOn = today.toISOString().slice(0, 10);
  return {
    pass, person, household, contact: packContact(contact),
    incomes: jobs.map((job, i) => signIncome(i ? BENEFITS : PAYROLL, { badge, person, signedOn, ...job })),
    screening: signScreening(SCREENER, { badge, person, lastFiled, signedOn }),
  };
}
export const stateOf = (renter) => renterState(renter, PRACTICE_COMPANIES);

/** Splits a rent into whole dollars that add up to it. */
export const splitRent = (rent, people) => Array.from({ length: people }, (_, i) => Math.floor(rent / people) + (i < rent % people ? 1 : 0));

export async function openPractice() {
  const chain = await openSimulator();
  const now = Math.floor(Date.now() / 1000);
  chain.clock.now = now;
  const homes = new Map();
  return {
    chain,
    /** Lists a home the first time it is asked for, with a few households that got there first. */
    async home(index) {
      if (!homes.has(index)) homes.set(index, (async () => {
        const { name, rent } = HOMES[index], landlord = randomScalar();
        const listing = makeListing({ advert: name, landlord: landlordKey(landlord), rent, companies: PRACTICE_COMPANIES.root, now, closes: now + 30 * 86_400 });
        await chain.call("list", { landlord }, listing);
        const id = listingId(listing);
        for (const people of index === 2 ? [3, 2] : [1, 2]) {
          const household = randomBytes();
          for (const [i, share] of splitRent(rent, people).entries()) {
            const who = makeRenter({ name: `Neighbour ${i + 1}`, jobs: [{ employer: `Employer ${i}`, monthly: share * 4 }], household });
            await chain.call("apply", stateOf(who), id, BigInt(share));
          }
        }
        return { id, landlord, listing };
      })());
      return homes.get(index);
    },
  };
}
export { dateOf };
