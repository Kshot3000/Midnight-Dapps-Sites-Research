// Everything the contract asks its caller for. Shared by the page, the tests and
// the testnet run.
import { jubjubSampleScalar } from "@midnight-ntwrk/compact-runtime";
import { Kind, pureCircuits } from "../managed/renters-pass/contract/index.js";

export const { badgeFor, companyLine, companyNode, householdId, incomeRecord, listingId, markerFor, screeningRecord, whoFor, wordPad } = pureCircuits;
export { Kind };

// The size of the field that the contract's numbers live in.
export const FIELD = 52435875175126190479447740508185965837690552500527637822603658699938581184513n;

export const randomBytes = (size = 32) => crypto.getRandomValues(new Uint8Array(size));
export const randomScalar = () => jubjubSampleScalar();

const from = (key, what) => ({ privateState }) => {
  if (privateState[key] === undefined) throw new Error(`${what} is missing.`);
  return [privateState, privateState[key]];
};

/**
 * Private state: { pass?, person?, screening?, incomes?, household?, contact?,
 * landlord? }. It never leaves the caller's computer.
 */
export const witnesses = {
  passSecret: from("pass", "Your pass"),
  person: from("person", "Your name"),
  screening: from("screening", "Your screening record"),
  incomes: from("incomes", "Your income"),
  householdSecret: from("household", "Your household's code"),
  contact: from("contact", "Your contact details"),
  landlordSecret: from("landlord", "The landlord's key"),
  // Fresh for every introduction, and never kept.
  sealSecret: ({ privateState }) => [privateState, randomScalar()],
};
