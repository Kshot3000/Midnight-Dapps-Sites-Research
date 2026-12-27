import assert from "node:assert/strict";
import {
  createCircuitContext,
  createConstructorContext,
  sampleContractAddress,
} from "@midnight-ntwrk/compact-runtime";
import { Contract, ledger, pureCircuits } from "../managed/payroll/contract/index.js";

const coinPublicKey = "00".repeat(32); // Fixture context, without a wallet.
const contract = new Contract({
  issuerSecret: ({ privateState }) => [privateState, privateState.issuerSecret],
  holderSecret: ({ privateState }) => [privateState, privateState.holderSecret],
  holderSalary: ({ privateState }) => [privateState, privateState.holderSalary],
  holderTenureMonths: ({ privateState }) => [privateState, privateState.holderTenureMonths],
  holderPath: ({ privateState, ledger: publicState }, leaf) => {
    const path = privateState.path ?? publicState.activeCredentials.findPathForLeaf(leaf);
    assert.ok(path, "No active credential path available");
    return [privateState, path];
  },
});

export const { credentialCommitment, credentialLeaf, holderKey, issuerKey, salaryRequestKey, tenureRequestKey } = pureCircuits;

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
  // holder's salary and tenure travel as witnesses, never as arguments.
  const asIssuer = (secret) => ({ issuerSecret: secret });
  const asHolder = ({ secret, salary, tenureMonths, path }) => ({
    holderSecret: secret,
    holderSalary: salary,
    holderTenureMonths: tenureMonths,
    ...(path ? { path } : {}),
  });

  return {
    issue(secret, commitment, expiresAtEpoch) {
      return apply("issue", asIssuer(secret), commitment, expiresAtEpoch);
    },
    revoke(secret, commitment) {
      return apply("revoke", asIssuer(secret), commitment);
    },
    advanceEpoch(secret) {
      return apply("advanceEpoch", asIssuer(secret));
    },
    presentCompensation(holder, { verifierId, threshold, nonce }, expiresAtEpoch) {
      return apply("presentCompensation", asHolder(holder), verifierId, threshold, nonce, expiresAtEpoch);
    },
    presentTenure(holder, { verifierId, threshold, nonce }, expiresAtEpoch) {
      return apply("presentTenure", asHolder(holder), verifierId, threshold, nonce, expiresAtEpoch);
    },
    evaluate,
    ledger: () => ledger(state),
  };
}
