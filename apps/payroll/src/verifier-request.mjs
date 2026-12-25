import { pureCircuits } from "../managed/payroll/contract/index.js";

// The verifier's half of a check. It needs no wallet and sends no
// transaction: make a request, hand it to the holder, then look for that
// exact request among the contract's accepted ones.

const requestKeys = {
  salary: pureCircuits.salaryRequestKey,
  tenure: pureCircuits.tenureRequestKey,
};

// A verifier is identified by its web origin, so a holder's app can
// recompute this from the address it is really talking to.
export async function verifierIdFor(url) {
  const { origin, protocol } = new URL(url);
  if (protocol !== "https:" && protocol !== "http:") throw new Error("A verifier is identified by its web address.");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`payroll:verifier:v1:${origin}`));
  return new Uint8Array(digest);
}

// fact is "salary" (whole currency units a year) or "tenure" (months).
// Make a new request for every check. Reusing one lets an earlier answer
// stand in for a new holder.
export async function createRequest(url, fact, threshold) {
  if (!Object.hasOwn(requestKeys, fact)) throw new Error("Ask about salary or tenure.");
  const minimum = BigInt(threshold);
  if (minimum <= 0n) throw new Error("Threshold must be positive.");
  return {
    fact,
    verifierId: await verifierIdFor(url),
    threshold: minimum,
    nonce: crypto.getRandomValues(new Uint8Array(32)),
  };
}

export function requestKeyOf({ fact, verifierId, threshold, nonce }) {
  return requestKeys[fact](verifierId, threshold, nonce);
}

// Pass the request the verifier kept, never values the holder sent back.
export function isAnswered(publicState, request) {
  return publicState.acceptedRequests.member(requestKeyOf(request));
}
