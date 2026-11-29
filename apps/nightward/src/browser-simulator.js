import {
  createCircuitContext,
  createConstructorContext,
  dummyContractAddress,
} from "@midnight-ntwrk/compact-runtime";
import { Contract, ledger, pureCircuits } from "../managed/nightward/contract/index.js";

const coinPublicKey = "00".repeat(32); // Fixed simulator context, with no wallet involved.

// Fixed simulated setup so the three role panels can share one widget:
// Alice consented to purpose 1 ("AI training") / class 1 ("cohort A")
// and Bob to purpose 2 ("clinical research") / class 2 ("cohort B").
// The consent window ends at epoch 3 so the issuer's Advance epoch
// control can walk a session past expiry.
const WINDOW_END = 3n;
const LICENCE_PAYMENT = 250n;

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
  holderPurpose: ({ privateState }) => [privateState, privateState.holderPurpose],
  holderCriteriaClass: ({ privateState }) => [privateState, privateState.holderCriteriaClass],
  holderPath: ({ privateState, ledger: publicState }, leaf) => {
    const path = privateState.path ?? publicState.activeConsents.findPathForLeaf(leaf);
    if (!path) throw new Error("No active consent path available");
    return [privateState, path];
  },
});

// Browser counterpart of src/simulator.mjs: same compiled contract and
// the same role separation (each call carries only that role's secrets,
// and the holder's purpose and criteria class travel as witnesses, never
// as arguments). Two demo donors are fixed for the session — Alice
// (purpose 1 / class 1) and Bob (purpose 2 / class 2) — with random
// secrets per session. The secrets and scope witnesses live only in
// this tab's memory; the simulated ledger holds commitments, status
// records, licences and accepted challenges. No proofs are generated
// and nothing leaves this tab.
//
// Buyer and auditor share one challenge store: the contract's
// acceptedChallenges set is shared by every presentation type, so a
// challenge spent by one presentation cannot be reused by any other.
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
    alice: { secret: randomBytes(), purpose: 1n, criteriaClass: 1n },
    bob: { secret: randomBytes(), purpose: 2n, criteriaClass: 2n },
  };
  const commitments = {
    alice: pureCircuits.consentCommitment(holders.alice.secret, holders.alice.purpose, holders.alice.criteriaClass),
    bob: pureCircuits.consentCommitment(holders.bob.secret, holders.bob.purpose, holders.bob.criteriaClass),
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
  const asHolder = (holder) => ({
    holderSecret: holder.secret,
    holderPurpose: holder.purpose,
    holderCriteriaClass: holder.criteriaClass,
  });

  function requireChallenge() {
    if (!challenge) throw new Error("The buyer–auditor has not issued a challenge yet. Open the Buyer–Auditor panel and choose New challenge.");
    return challenge;
  }

  return {
    windowEnd: Number(WINDOW_END),
    licencePayment: Number(LICENCE_PAYMENT),
    grant(name) {
      return apply("grant", asIssuer(), commitments[name], WINDOW_END);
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
    presentCriteria(name, purpose, criteriaClass) {
      return apply("presentCriteria", asHolder(holders[name]), requireChallenge(), BigInt(purpose), BigInt(criteriaClass), WINDOW_END);
    },
    async licence(name, purpose, criteriaClass) {
      const licenceId = randomBytes();
      await apply("licence", asHolder(holders[name]), licenceId, requireChallenge(), BigInt(purpose), BigInt(criteriaClass), LICENCE_PAYMENT, WINDOW_END);
      return shortHex(licenceId);
    },
    presentAudit(name, purpose, criteriaClass) {
      return apply("presentAudit", asHolder(holders[name]), requireChallenge(), BigInt(purpose), BigInt(criteriaClass), WINDOW_END);
    },
    snapshot() {
      const publicState = ledger(state);
      const status = (name) => {
        try {
          return publicState.consents.lookup(commitments[name]).active ? "Active" : "Revoked";
        } catch {
          return "Not granted";
        }
      };
      return {
        granted: Number(publicState.grantedCount),
        presentations: Number(publicState.presentationCount),
        audits: Number(publicState.auditCount),
        licences: Number(publicState.licenceCount),
        epoch: Number(publicState.epoch),
        alice: status("alice"),
        bob: status("bob"),
        challenge: challenge ? shortHex(challenge) : "None",
      };
    },
  };
}
