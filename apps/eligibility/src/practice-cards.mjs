// The cards that visitors borrow on the open contract. Nobody real is behind
// them, and their secrets come from a public number on purpose, so that anyone
// can answer with one. Your own card would have a secret that only you know.
import { pureCircuits } from "../managed/eligibility/contract/index.js";

export const PEOPLE = [["Ivy", 16], ["Omar", 17], ["Bob", 19], ["June", 20], ["Theo", 24], ["Alice", 30], ["Priya", 42], ["Walt", 68]]
  .map(([name, age]) => ({ name, age }));

/** Every practice card of an open contract, with what the issuer vouches for. */
export function practiceCards({ seed }) {
  return Promise.all(PEOPLE.map(async (person, index) => {
    const secret = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`eligibility:practice-card:v1:${seed}:${index}`)));
    return { ...person, secret, commitment: pureCircuits.credentialCommitment(pureCircuits.holderKey(secret), BigInt(person.age)) };
  }));
}
