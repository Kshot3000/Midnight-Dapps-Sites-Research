import { pureCircuits } from "../managed/eligibility/contract/index.js";

// The holder's half of issuing, for the holder's own device. Keep `secret`
// there and back it up: without it the holder cannot answer, and nobody
// can recover it. Send only `holderKey`, and only to the issuer. Make a new
// credential for every issuer, so that two issuers cannot match one holder
// by comparing keys.
export function createHolderCredential() {
  const secret = crypto.getRandomValues(new Uint8Array(32));
  return { secret, holderKey: pureCircuits.holderKey(secret) };
}

// What the issuer issues, computed from the holder's key and the attribute
// it checked. It needs no secret.
export function credentialFor(holderKey, attribute) {
  return pureCircuits.credentialCommitment(holderKey, BigInt(attribute));
}

// The holder's check afterwards: the public record for exactly this key and
// attribute, or null when the issuer recorded something else.
export function issuedCredential(publicState, holderKey, attribute) {
  const commitment = credentialFor(holderKey, attribute);
  return publicState.credentials.member(commitment) ? publicState.credentials.lookup(commitment) : null;
}
