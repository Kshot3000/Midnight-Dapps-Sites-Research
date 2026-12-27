import { pureCircuits } from "../managed/nightward/contract/index.js";

// The donor's half of a grant, for the donor's own device. Keep `secret`
// there and back it up: without it the donor can neither answer nor
// withdraw, and nobody can recover it. Send only `donorKey`, and only to
// the issuer. Make a new credential for every consent, so that two
// issuers cannot match one donor by comparing keys.
export function createDonorCredential() {
  const secret = crypto.getRandomValues(new Uint8Array(32));
  return { secret, donorKey: pureCircuits.donorKey(secret) };
}

// What the issuer grants, computed from the donor's key and the scope
// the two agreed. It needs no secret.
export function consentFor(donorKey, { purpose, criteriaClass }) {
  return pureCircuits.consentCommitment(donorKey, BigInt(purpose), BigInt(criteriaClass));
}

// The donor's check after the grant: the public record for exactly this
// key and scope, or null when the issuer recorded something else.
export function grantedConsent(publicState, donorKey, scope) {
  const commitment = consentFor(donorKey, scope);
  return publicState.consents.member(commitment) ? publicState.consents.lookup(commitment) : null;
}
