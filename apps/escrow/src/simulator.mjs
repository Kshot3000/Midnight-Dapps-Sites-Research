import {
  createCircuitContext,
  createConstructorContext,
  sampleContractAddress,
} from "@midnight-ntwrk/compact-runtime";
import { Contract, ledger, pureCircuits } from "../managed/escrow/contract/index.js";

const coinPublicKey = "00".repeat(32); // Fixture context, without a wallet.
const contract = new Contract({
  clientSecret: ({ privateState }) => [privateState, privateState.clientSecret],
  freelancerSecret: ({ privateState }) => [privateState, privateState.freelancerSecret],
  arbiterSecret: ({ privateState }) => [privateState, privateState.arbiterSecret],
  amountOpening: ({ privateState }) => [privateState, privateState.amount],
  splitTerms: ({ privateState }) => [privateState, privateState.split],
});

export const { amountCommitment, arbiterKey, clientKey, freelancerKey, splitCommitment } = pureCircuits;

export const PHASE = { OPEN: 0n, FUNDED: 1n, DELIVERED: 2n, DISPUTED: 3n, RELEASED: 4n, REFUNDED: 5n, SPLIT: 6n };

export async function openSimulator({ escrowId, clientDigest, freelancerDigest, arbiterDigest, amountDigest, deliveryDeadline, reviewDeadline, resolveDeadline }) {
  const address = sampleContractAddress();
  const deployed = await contract.initialState(
    createConstructorContext({}, coinPublicKey),
    escrowId, clientDigest, freelancerDigest, arbiterDigest, amountDigest, deliveryDeadline, reviewDeadline, resolveDeadline,
  );
  let state = deployed.currentContractState.data;
  let time = 0;
  let pending = false;

  function evaluate(circuit, privateState, ...args) {
    const context = createCircuitContext({
      circuitId: circuit,
      contractAddress: address,
      coinPublicKeyOrZswapState: coinPublicKey,
      contractState: state,
      privateState,
      time,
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

  // Each role call carries only that role's secret, the way separate
  // wallets would supply separate witnesses in a real deployment.
  const asClient = (extra = {}) => ({ clientSecret: extra.secret, amount: extra.amount });
  const asFreelancer = (extra = {}) => ({ freelancerSecret: extra.secret });
  const asArbiter = (extra = {}) => ({ arbiterSecret: extra.secret });

  return {
    advanceTo(seconds) {
      if (pending) throw new Error("Wait for the current simulated circuit call.");
      if (!Number.isSafeInteger(seconds) || seconds < time) {
        throw new RangeError("Simulated time must be an integer that moves forward.");
      }
      time = seconds;
    },
    fund(secret, amount) {
      return apply("fund", asClient({ secret, amount }));
    },
    claimDelivery(secret, workDigest) {
      return apply("claimDelivery", asFreelancer({ secret }), workDigest);
    },
    acceptRelease(secret) {
      return apply("acceptRelease", asClient({ secret }));
    },
    freelancerRefund(secret) {
      return apply("freelancerRefund", asFreelancer({ secret }));
    },
    releaseAfterReview() {
      return apply("releaseAfterReview", {});
    },
    refundIfExpired() {
      return apply("refundIfExpired", {});
    },
    clientDispute(secret) {
      return apply("clientDispute", asClient({ secret }));
    },
    freelancerDispute(secret) {
      return apply("freelancerDispute", asFreelancer({ secret }));
    },
    resolveDispute(secret, release) {
      return apply("resolveDispute", asArbiter({ secret }), release);
    },
    settleUndecidedDispute() {
      return apply("settleUndecidedDispute", {});
    },
    // A split needs the caller's secret, the amount opening and the split terms.
    clientOfferSplit(secret, amount, split) {
      return apply("clientOfferSplit", { clientSecret: secret, amount, split });
    },
    freelancerOfferSplit(secret, amount, split) {
      return apply("freelancerOfferSplit", { freelancerSecret: secret, amount, split });
    },
    clientWithdrawSplit(secret) {
      return apply("withdrawSplit", asClient({ secret }));
    },
    freelancerWithdrawSplit(secret) {
      return apply("withdrawSplit", asFreelancer({ secret }));
    },
    clientAcceptSplit(secret, amount, split) {
      return apply("acceptSplit", { clientSecret: secret, amount, split });
    },
    freelancerAcceptSplit(secret, amount, split) {
      return apply("acceptSplit", { freelancerSecret: secret, amount, split });
    },
    evaluate,
    ledger: () => ledger(state),
  };
}
