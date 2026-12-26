import {
  createCircuitContext,
  createConstructorContext,
  dummyContractAddress,
} from "@midnight-ntwrk/compact-runtime";
import { Contract, ledger, pureCircuits } from "../managed/escrow/contract/index.js";

const coinPublicKey = "00".repeat(32); // Fixed simulator context, with no wallet involved.

function randomBytes() {
  let bytes;
  do {
    bytes = crypto.getRandomValues(new Uint8Array(32));
  } while (bytes.every((byte) => byte === 0));
  return bytes;
}

export const PHASE_LABEL = ["Open", "Funded", "Delivered", "Disputed", "Released", "Refunded"];
const DELIVERY_DEADLINE = 100;
const REVIEW_DEADLINE = 200;
const RESOLVE_DEADLINE = 300;

const contract = new Contract({
  clientSecret: ({ privateState }) => [privateState, privateState.clientSecret],
  freelancerSecret: ({ privateState }) => [privateState, privateState.freelancerSecret],
  arbiterSecret: ({ privateState }) => [privateState, privateState.arbiterSecret],
  amountOpening: ({ privateState }) => [privateState, privateState.amount],
});

// Plain-words answer to "what happens if nobody does anything?", read from the
// public state. It mirrors the contract's deadline rules; it decides nothing.
function nextStep(state, time) {
  const phase = Number(state.phase);
  if (phase === 0) {
    return time < state.deliveryDeadline
      ? "The client can fund it before " + state.deliveryDeadline + "."
      : "The deadline to fund it has passed. Nothing is locked.";
  }
  if (phase === 1) {
    return time < state.deliveryDeadline
      ? "Refunds from " + state.deliveryDeadline + " unless delivery is claimed or someone disputes. The freelancer can refund sooner."
      : "Anyone can trigger the refund. It is too late to dispute.";
  }
  if (phase === 2) {
    return time < state.reviewDeadline
      ? "Releases from " + state.reviewDeadline + " unless someone disputes. The client can release, or the freelancer refund, sooner."
      : "Anyone can trigger the release. It is too late to dispute.";
  }
  if (phase === 3) {
    const ending = Number(state.disputedFrom) === 2 ? "release" : "refund";
    return time < state.resolveDeadline
      ? "The arbiter decides before " + state.resolveDeadline + ". If they do not, it can " + ending + ". Either side can give in sooner."
      : "The arbiter ran out of time. Anyone can trigger the " + ending + ".";
  }
  return "Finished. Nothing can change it.";
}

// Browser counterpart of src/simulator.mjs: same compiled contract and the
// same role separation (each call carries only that role's secret), with a
// fixed simulated setup so the three role panels can share one escrow.
// The amount (500, unitless) and its nonce stay in this tab's memory; the
// ledger only ever holds their commitment. No tokens move, no proofs are
// generated, and nothing leaves this tab.
export async function openSimulator() {
  const address = dummyContractAddress();
  let state;
  let time = 0;
  let pending = false;
  let clientSecret;
  let freelancerSecret;
  let arbiterSecret;
  let amount;
  let workDigest;

  async function apply(circuit, privateState, ...args) {
    if (!state) throw new Error("Create a simulated escrow first.");
    if (pending) throw new Error("Wait for the current simulated circuit call.");
    pending = true;
    try {
      const context = createCircuitContext({
        circuitId: circuit,
        contractAddress: address,
        coinPublicKeyOrZswapState: coinPublicKey,
        contractState: state,
        privateState,
        time,
      });
      const result = await contract.impureCircuits[circuit](context, ...args);
      state = result.context.callContext.currentQueryContext.state;
    } finally {
      pending = false;
    }
  }

  return {
    async createEscrow() {
      if (state) throw new Error("This session already has a simulated escrow. Reload to start over.");
      clientSecret = randomBytes();
      freelancerSecret = randomBytes();
      arbiterSecret = randomBytes();
      const escrowId = randomBytes();
      amount = { amount: 500n, nonce: randomBytes() };
      workDigest = randomBytes();
      const deployed = await contract.initialState(
        createConstructorContext({}, coinPublicKey),
        escrowId,
        pureCircuits.clientKey(clientSecret),
        pureCircuits.freelancerKey(freelancerSecret),
        pureCircuits.arbiterKey(arbiterSecret),
        pureCircuits.amountCommitment(escrowId, amount.amount, amount.nonce),
        BigInt(DELIVERY_DEADLINE),
        BigInt(REVIEW_DEADLINE),
        BigInt(RESOLVE_DEADLINE),
      );
      state = deployed.currentContractState.data;
      time = 0;
    },
    fund() {
      return apply("fund", { clientSecret, amount });
    },
    claimDelivery() {
      return apply("claimDelivery", { freelancerSecret }, workDigest);
    },
    acceptRelease() {
      return apply("acceptRelease", { clientSecret, amount });
    },
    freelancerRefund() {
      return apply("freelancerRefund", { freelancerSecret });
    },
    releaseAfterReview() {
      return apply("releaseAfterReview", {});
    },
    refundIfExpired() {
      return apply("refundIfExpired", {});
    },
    clientDispute() {
      return apply("clientDispute", { clientSecret, amount });
    },
    freelancerDispute() {
      return apply("freelancerDispute", { freelancerSecret });
    },
    resolveDispute(release) {
      return apply("resolveDispute", { arbiterSecret }, release);
    },
    settleUndecidedDispute() {
      return apply("settleUndecidedDispute", {});
    },
    advanceTime() {
      if (!state) throw new Error("Create a simulated escrow first.");
      if (time < DELIVERY_DEADLINE) time = DELIVERY_DEADLINE;
      else if (time < REVIEW_DEADLINE) time = REVIEW_DEADLINE;
      else if (time < RESOLVE_DEADLINE) time = RESOLVE_DEADLINE;
      else throw new Error("Simulated time is already at the last deadline.");
    },
    snapshot() {
      if (!state) {
        return {
          phase: "Not created",
          time,
          deliveryDeadline: DELIVERY_DEADLINE,
          reviewDeadline: REVIEW_DEADLINE,
          resolveDeadline: RESOLVE_DEADLINE,
          next: "Create the escrow to begin.",
        };
      }
      const publicState = ledger(state);
      return {
        phase: PHASE_LABEL[Number(publicState.phase)] ?? String(publicState.phase),
        time,
        deliveryDeadline: Number(publicState.deliveryDeadline),
        reviewDeadline: Number(publicState.reviewDeadline),
        resolveDeadline: Number(publicState.resolveDeadline),
        next: nextStep(publicState, time),
      };
    },
  };
}
