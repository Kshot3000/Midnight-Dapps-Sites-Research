import assert from "node:assert/strict";
import {
  createCircuitContext,
  createConstructorContext,
  sampleContractAddress,
} from "@midnight-ntwrk/compact-runtime";
import { Contract, ledger, pureCircuits } from "../managed/nightward/contract/index.js";

const coinPublicKey = "00".repeat(32); // Fixture context, without a wallet.
const contract = new Contract({
  issuerSecret: ({ privateState }) => [privateState, privateState.issuerSecret],
  holderSecret: ({ privateState }) => [privateState, privateState.holderSecret],
  holderPurpose: ({ privateState }) => [privateState, privateState.holderPurpose],
  holderCriteriaClass: ({ privateState }) => [privateState, privateState.holderCriteriaClass],
  holderPath: ({ privateState, ledger: publicState }, leaf) => {
    const path = privateState.path ?? publicState.activeConsents.findPathForLeaf(leaf);
    assert.ok(path, "No active consent path available");
    return [privateState, path];
  },
});

export const { consentCommitment, consentLeaf, issuerKey } = pureCircuits;

export async function openSimulator(issuerDigest) {
  const address = sampleContractAddress();
  const deployed = await contract.initialState(
    createConstructorContext({}, coinPublicKey),
    issuerDigest,
  );
  let state = deployed.currentContractState.data;
  let pending = false;

  function evaluate(circuit, privateState, ...args) {
    const context = createCircuitContext({
      circuitId: circuit,
      contractAddress: address,
      coinPublicKeyOrZswapState: coinPublicKey,
      contractState: state,
      privateState,
    });
    return contract.impureCircuits[circuit](context, ...args);
  }

  async function apply(circuit, privateState, ...args) {
    if (pending) throw new Error("Wait for the current simulated circuit call.");
    pending = true;
    try {
      const result = await evaluate(circuit, privateState, ...args);
      state = result.context.callContext.currentQueryContext.state;
    } finally {
      pending = false;
    }
  }

  // Each role call carries only that role's secrets, the way separate
  // wallets would supply separate witnesses in a real deployment. The
  // holder's purpose and criteria class travel as witnesses, never as
  // arguments — the asked scope at presentation time is the public part.
  const asIssuer = (secret) => ({ issuerSecret: secret });
  const asHolder = ({ secret, purpose, criteriaClass, path }) => ({
    holderSecret: secret,
    holderPurpose: purpose,
    holderCriteriaClass: criteriaClass,
    ...(path ? { path } : {}),
  });

  return {
    grant(secret, commitment, expiresAtEpoch) {
      return apply("grant", asIssuer(secret), commitment, expiresAtEpoch);
    },
    revoke(secret, commitment) {
      return apply("revoke", asIssuer(secret), commitment);
    },
    advanceEpoch(secret) {
      return apply("advanceEpoch", asIssuer(secret));
    },
    presentCriteria(holder, challenge, purpose, criteriaClass, expiresAtEpoch) {
      return apply("presentCriteria", asHolder(holder), challenge, purpose, criteriaClass, expiresAtEpoch);
    },
    licence(holder, licenceId, challenge, purpose, criteriaClass, payment, expiresAtEpoch) {
      return apply("licence", asHolder(holder), licenceId, challenge, purpose, criteriaClass, payment, expiresAtEpoch);
    },
    presentAudit(holder, challenge, purpose, criteriaClass, expiresAtEpoch) {
      return apply("presentAudit", asHolder(holder), challenge, purpose, criteriaClass, expiresAtEpoch);
    },
    evaluate,
    ledger: () => ledger(state),
  };
}
