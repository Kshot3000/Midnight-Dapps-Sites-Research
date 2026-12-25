import { pureCircuits } from "../managed/nightward/contract/index.js";

// The buyer's or auditor's half of a check. It needs no wallet and sends
// no transaction: make a request, hand it to the donor, then look for
// that exact request among the contract's accepted ones.

const requestKeys = {
  criteria: ({ askerId, purpose, criteriaClass, nonce }) => pureCircuits.criteriaRequestKey(askerId, purpose, criteriaClass, nonce),
  audit: ({ askerId, purpose, criteriaClass, nonce }) => pureCircuits.auditRequestKey(askerId, purpose, criteriaClass, nonce),
  licence: ({ askerId, purpose, criteriaClass, payment, nonce }) => pureCircuits.licenceRequestKey(askerId, purpose, criteriaClass, payment, nonce),
};

// An asker is identified by its web origin, so a donor's app can
// recompute this from the address it is really talking to.
export async function askerIdFor(url) {
  const { origin, protocol } = new URL(url);
  if (protocol !== "https:" && protocol !== "http:") throw new Error("An asker is identified by its web address.");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`nightward:asker:v1:${origin}`));
  return new Uint8Array(digest);
}

// kind is "criteria" (yes/no), "licence" (needs a payment) or "audit".
// Make a new request for every check. Reusing one lets an earlier answer
// stand in for a new donor.
export async function createRequest(url, kind, { purpose, criteriaClass, payment }) {
  if (!Object.hasOwn(requestKeys, kind)) throw new Error("Ask for criteria, a licence or an audit.");
  if (kind === "licence" && !(BigInt(payment ?? 0) > 0n)) throw new Error("Licence payment must be positive.");
  return {
    kind,
    askerId: await askerIdFor(url),
    purpose: BigInt(purpose),
    criteriaClass: BigInt(criteriaClass),
    ...(kind === "licence" ? { payment: BigInt(payment) } : {}),
    nonce: crypto.getRandomValues(new Uint8Array(32)),
  };
}

export function requestKeyOf(request) {
  return requestKeys[request.kind](request);
}

// Pass the request the asker kept, never values the donor sent back.
export function isAnswered(publicState, request) {
  return publicState.acceptedRequests.member(requestKeyOf(request));
}
