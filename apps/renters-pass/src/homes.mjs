// A home for rent, and what the public record shows about it.
import { ecMul, ecMulGenerator } from "@midnight-ntwrk/compact-runtime";
import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { FIELD, wordPad } from "./contract.mjs";
import { dayOf } from "./records.mjs";
import { unpackWords } from "./words.mjs";

const DAY = 86_400_000;
export const landlordKey = (secret) => ecMulGenerator(secret);

/** Ties the listing to one exact advert. */
export const advertId = (text) => sha256(utf8ToBytes(JSON.stringify(["renters-pass:advert:v1", text])));

/** rules: { rent, times: 3, clearYears: 3, freshDays: 60 }. now and closes are in seconds. */
export function makeListing({ advert, landlord, rent, times = 3, clearYears = 3, freshDays = 60, companies, now, closes }) {
  if (!Number.isInteger(rent) || rent < 1 || rent > 1_000_000) throw new Error("Type the rent in whole dollars.");
  const back = new Date(now * 1000);
  back.setUTCFullYear(back.getUTCFullYear() - clearYears);
  return {
    home: advertId(advert), landlord, rent: BigInt(rent), times: BigInt(Math.round(times * 10)),
    signedAfter: dayOf(now * 1000 - freshDays * DAY), clearAfter: dayOf(back), companies, closes: BigInt(closes),
  };
}

/** Everything public about one home: its rules and the households that applied. */
export function readHome(state, listing) {
  if (!state.listings.member(listing)) return undefined;
  const rules = state.listings.lookup(listing);
  const households = new Map();
  for (const [id, household] of state.households) {
    if (household.listing === listing) households.set(id, { id, people: Number(household.people), covered: household.covered, invited: household.invited, whole: household.covered === rules.rent, members: [] });
  }
  for (const [marker, { household, share }] of state.applications) {
    households.get(household)?.members.push({ marker, share, introduction: state.introductions.member(marker) ? state.introductions.lookup(marker) : undefined });
  }
  return { ...rules, households: [...households.values()] };
}

/** Only the landlord can do this: the name and contact details in an introduction. */
export function readIntroduction({ marker, introduction }, landlordSecret) {
  const shared = ecMul(introduction.hint, landlordSecret);
  return unpackWords(introduction.words.map((word, place) => (word - wordPad(shared, marker, BigInt(place)) + FIELD) % FIELD));
}
