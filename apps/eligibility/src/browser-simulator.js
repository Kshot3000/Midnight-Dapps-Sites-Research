import {
  createCircuitContext,
  createConstructorContext,
  dummyContractAddress,
} from "@midnight-ntwrk/compact-runtime";
import { Contract, ledger, pureCircuits } from "../managed/eligibility/contract/index.js";

const coinPublicKey = "00".repeat(32); // Fixed simulator context, with no wallet involved.

// Fixed simulated setup so the three role panels can share one widget:
// the relying site's public policy is "attested attribute >= 21" (an
// over-21 check in the demo's terms), and credentials expire at epoch 3
// so the issuer's Advance epoch control can walk a session past expiry.
const THRESHOLD = 21n;
const EXPIRES_AT_EPOCH = 3n;

function randomBytes() {
  let bytes;
  do {
    bytes = crypto.getRandomValues(new Uint8Array(32));
  } while (bytes.every((byte) => byte === 0));
  return bytes;
}

function shortHex(bytes) {
  return Array.from(bytes.slice(0, 8), (byte) => byte.toString(16).padStart(2, "0")).join("") + "…";
}

const contract = new Contract({
  issuerSecret: ({ privateState }) => [privateState, privateState.issuerSecret],
  holderSecret: ({ privateState }) => [privateState, privateState.holderSecret],
  holderAttribute: ({ privateState }) => [privateState, privateState.holderAttribute],
  holderPath: ({ privateState, ledger: publicState }, leaf) => {
    const path = privateState.path ?? publicState.activeCredentials.findPathForLeaf(leaf);
    if (!path) throw new Error("No active credential path available");
    return [privateState, path];
  },
});

// Browser counterpart of src/simulator.mjs: same compiled contract and the
// same role separation (each call carries only that role's secrets, and the
// holder's attribute travels as a witness, never as an argument). Two demo
// holders are fixed for the session — Alice (attested attribute 30, meets
// the site's threshold) and Bob (attested 19, below it) — with random
// secrets per session. The attributes live only in this tab's memory; the
// simulated ledger holds commitments, status records and accepted
// challenges. No proofs are generated and nothing leaves this tab.
export async function openSimulator() {
  const issuerSecret = randomBytes();
  const deployed = await contract.initialState(
    createConstructorContext({}, coinPublicKey),
    pureCircuits.issuerKey(issuerSecret),
  );
  let state = deployed.currentContractState.data;
  let pending = false;
  let challenge = null;

  const holders = {
    alice: { secret: randomBytes(), attribute: 30n },
    bob: { secret: randomBytes(), attribute: 19n },
  };
  const commitments = {
    alice: pureCircuits.credentialCommitment(holders.alice.secret, holders.alice.attribute),
    bob: pureCircuits.credentialCommitment(holders.bob.secret, holders.bob.attribute),
  };

  async function apply(circuit, privateState, ...args) {
    if (pending) throw new Error("Wait for the current simulated circuit call.");
    pending = true;
    try {
      const context = createCircuitContext({
        circuitId: circuit,
        contractAddress: dummyContractAddress(),
        coinPublicKeyOrZswapState: coinPublicKey,
        contractState: state,
        privateState,
      });
      const result = await contract.impureCircuits[circuit](context, ...args);
      state = result.context.callContext.currentQueryContext.state;
    } finally {
      pending = false;
    }
  }

  const asIssuer = () => ({ issuerSecret });
  const asHolder = (holder) => ({ holderSecret: holder.secret, holderAttribute: holder.attribute });

  return {
    threshold: Number(THRESHOLD),
    expiresAtEpoch: Number(EXPIRES_AT_EPOCH),
    issue(name) {
      return apply("issue", asIssuer(), commitments[name], EXPIRES_AT_EPOCH);
    },
    revoke(name) {
      return apply("revoke", asIssuer(), commitments[name]);
    },
    advanceEpoch() {
      return apply("advanceEpoch", asIssuer());
    },
    newChallenge() {
      challenge = randomBytes();
      return shortHex(challenge);
    },
    present(name) {
      if (!challenge) throw new Error("The relying site has not issued a challenge yet. Open the Relying site panel and choose New challenge.");
      return apply("presentEligibility", asHolder(holders[name]), challenge, THRESHOLD, EXPIRES_AT_EPOCH);
    },
    snapshot() {
      const publicState = ledger(state);
      const status = (name) => {
        try {
          return publicState.credentials.lookup(commitments[name]).active ? "Active" : "Revoked";
        } catch {
          return "Not issued";
        }
      };
      return {
        issued: Number(publicState.issuedCount),
        accepted: Number(publicState.acceptedCount),
        epoch: Number(publicState.epoch),
        alice: status("alice"),
        bob: status("bob"),
        challenge: challenge ? shortHex(challenge) : "None",
      };
    },
  };
}
