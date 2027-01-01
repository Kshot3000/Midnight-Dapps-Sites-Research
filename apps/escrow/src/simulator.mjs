import {
  createCircuitContext,
  createConstructorContext,
  decodeZswapLocalState,
  sampleContractAddress,
} from "@midnight-ntwrk/compact-runtime";
import { ledger } from "../managed/escrow/contract/index.js";
import { escrow as contract } from "./contracts.mjs";

export { PHASE, amountCommitment, arbiterKey, clientKey, freelancerKey, inviteKey } from "./contracts.mjs";

const coinPublicKey = "00".repeat(32); // Fixture context, without a wallet.

export async function openSimulator({ escrowId, token, clientDigest, inviteDigest, arbiterDigest, amountDigest, deliveryDeadline, reviewDeadline, resolveDeadline }) {
  const address = sampleContractAddress();
  const deployed = await contract.initialState(
    createConstructorContext({}, coinPublicKey),
    escrowId, token, clientDigest, inviteDigest, arbiterDigest, amountDigest, deliveryDeadline, reviewDeadline, resolveDeadline,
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
      // The coins this call moves. On the network it only counts together with them.
      return decodeZswapLocalState(result.context.callContext.currentZswapLocalState);
    } finally {
      pending = false;
    }
  }

  // Each role call carries only that role's secret, the way separate
  // wallets would supply separate witnesses in a real deployment.
  const asClient = (extra = {}) => ({ clientSecret: extra.secret, amountOpening: extra.amount });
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
    join(invite, secret) {
      return apply("join", { inviteSecret: invite, freelancerSecret: secret });
    },
    claimDelivery(secret, note) {
      return apply("claimDelivery", asFreelancer({ secret }), note);
    },
    acceptRelease(secret) {
      return apply("endEarly", asClient({ secret }), false);
    },
    freelancerRefund(secret) {
      return apply("endEarly", asFreelancer({ secret }), true);
    },
    settleOverdue() {
      return apply("settleOverdue", {});
    },
    clientDispute(secret) {
      return apply("openDispute", asClient({ secret }), false);
    },
    freelancerDispute(secret) {
      return apply("openDispute", asFreelancer({ secret }), true);
    },
    resolveDispute(secret, release) {
      return apply("resolveDispute", asArbiter({ secret }), release);
    },
    // A split needs the caller's secret, the amount opening and the share. An offer of 0 withdraws the open one.
    clientOfferSplit(secret, amount, share) {
      return apply("offerSplit", { clientSecret: secret, amountOpening: amount, splitShare: share }, false);
    },
    freelancerOfferSplit(secret, amount, share) {
      return apply("offerSplit", { freelancerSecret: secret, amountOpening: amount, splitShare: share }, true);
    },
    clientAcceptSplit(secret, amount, share) {
      return apply("acceptSplit", { clientSecret: secret, amountOpening: amount, splitShare: share });
    },
    freelancerAcceptSplit(secret, amount, share) {
      return apply("acceptSplit", { freelancerSecret: secret, amountOpening: amount, splitShare: share });
    },
    clientCollect(secret, amount, payTo) {
      return apply("collect", { clientSecret: secret, amountOpening: amount, coinIndex: 0n, payTo: { bytes: payTo } }, false);
    },
    freelancerCollect(secret, amount, payTo) {
      return apply("collect", { freelancerSecret: secret, amountOpening: amount, coinIndex: 0n, payTo: { bytes: payTo } }, true);
    },
    evaluate,
    address,
    ledger: () => ledger(state),
  };
}
