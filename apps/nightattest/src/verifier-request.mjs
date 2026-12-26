import { pureCircuits } from "../managed/nightattest/contract/index.js";

// The verifying site's half of a check. It needs no wallet and sends no
// transaction: make a request, hand its challenge to the holder, then look
// for that exact request among the contract's accepted ones.

// A site is identified by its web origin, so a holder's app can recompute
// this from the address it is really talking to.
export async function verifierIdFor(url) {
  const { origin, protocol } = new URL(url);
  if (protocol !== "https:" && protocol !== "http:") throw new Error("A site is identified by its web address.");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`nightattest:verifier:v1:${origin}`));
  return new Uint8Array(digest);
}

// Make a new request for every check. Reusing one lets an earlier answer
// stand in for a new holder.
export async function createRequest(url) {
  return {
    verifierId: await verifierIdFor(url),
    challenge: crypto.getRandomValues(new Uint8Array(32)),
  };
}

// Pass the request the site kept, never values the holder sent back.
export function isAnswered(publicState, { verifierId, challenge }) {
  return publicState.acceptedChallenges.member(pureCircuits.requestKey(verifierId, challenge));
}
