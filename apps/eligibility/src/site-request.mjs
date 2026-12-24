import { pureCircuits } from "../managed/eligibility/contract/index.js";

// The relying site's half of a check. It needs no wallet and sends no
// transaction: make a request, hand it to the visitor, then look for that
// exact request among the contract's accepted ones.

// A site is identified by its web origin, so a visitor's app can recompute
// this from the address it is really talking to.
export async function siteIdFor(url) {
  const { origin, protocol } = new URL(url);
  if (protocol !== "https:" && protocol !== "http:") throw new Error("A site is identified by its web address.");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`eligibility:site:v1:${origin}`));
  return new Uint8Array(digest);
}

// Make a new request for every check. Reusing one lets an earlier answer
// stand in for a new visitor.
export async function createRequest(url, threshold) {
  const minimum = BigInt(threshold);
  if (minimum <= 0n) throw new Error("Threshold must be positive.");
  return {
    siteId: await siteIdFor(url),
    threshold: minimum,
    nonce: crypto.getRandomValues(new Uint8Array(32)),
  };
}

export function requestKeyOf({ siteId, threshold, nonce }) {
  return pureCircuits.requestKey(siteId, threshold, nonce);
}

// Pass the request the site kept, never values the visitor sent back.
export function isAnswered(publicState, request) {
  return publicState.acceptedRequests.member(requestKeyOf(request));
}
