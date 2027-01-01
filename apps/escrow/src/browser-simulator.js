import {
  createCircuitContext,
  createConstructorContext,
  dummyContractAddress,
} from "@midnight-ntwrk/compact-runtime";
import { ledger } from "../managed/escrow/contract/index.js";
import { amountCommitment, arbiterKey, clientKey, escrow as contract, freelancerKey, inviteKey } from "./contracts.mjs";

const coinPublicKey = "00".repeat(32); // Fixed simulator context, with no wallet involved.

function randomBytes() {
  let bytes;
  do {
    bytes = crypto.getRandomValues(new Uint8Array(32));
  } while (bytes.every((byte) => byte === 0));
  return bytes;
}

export const PHASE_LABEL = ["Open", "Funded", "Delivered", "Disputed", "Released", "Refunded", "Split"];
const DELIVERY_DEADLINE = 100;
const REVIEW_DEADLINE = 200;
const RESOLVE_DEADLINE = 300;

// Browser counterpart of src/simulator.mjs: same compiled contract and the
// same role separation (each call carries only that role's secret), with a
// fixed simulated setup so three people can share one escrow in one tab.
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
  let note;
  let split; // The latest offered share. On the ledger it is locked; only the two sides can read it.

  // The contract checks only that the caller is the side that must act, so
  // each call passes the secret of the side that pressed and no other.
  const secretOf = (role) => (role === "client" ? { clientSecret } : { freelancerSecret });

  async function apply(circuit, privateState, ...args) {
    if (!state) throw new Error("There is no job yet.");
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
      const invite = randomBytes();
      note = new Uint8Array([...randomBytes(), ...randomBytes(), ...randomBytes(), ...randomBytes()]);
      const deployed = await contract.initialState(
        createConstructorContext({}, coinPublicKey),
        escrowId,
        randomBytes(), // Stands for the token. This practice run has none.
        clientKey(clientSecret),
        inviteKey(invite),
        arbiterKey(arbiterSecret),
        amountCommitment(escrowId, amount.amount, amount.nonce),
        BigInt(DELIVERY_DEADLINE),
        BigInt(REVIEW_DEADLINE),
        BigInt(RESOLVE_DEADLINE),
      );
      state = deployed.currentContractState.data;
      time = 0;
      await apply("join", { inviteSecret: invite, freelancerSecret });
    },
    fund() {
      return apply("fund", { clientSecret, amountOpening: amount });
    },
    claimDelivery() {
      return apply("claimDelivery", { freelancerSecret }, note);
    },
    acceptRelease() {
      return apply("endEarly", { clientSecret }, false);
    },
    freelancerRefund() {
      return apply("endEarly", { freelancerSecret }, true);
    },
    settleOverdue() {
      return apply("settleOverdue", {});
    },
    clientDispute() {
      return apply("openDispute", { clientSecret }, false);
    },
    freelancerDispute() {
      return apply("openDispute", { freelancerSecret }, true);
    },
    resolveDispute(release) {
      return apply("resolveDispute", { arbiterSecret }, release);
    },
    // Cheats: each does somebody else's move with the only secret it has.
    clientTakesBack() {
      return apply("endEarly", { freelancerSecret: clientSecret }, true);
    },
    freelancerPaysSelf() {
      return apply("endEarly", { clientSecret: freelancerSecret }, false);
    },
    clientPlaysArbiter() {
      return apply("resolveDispute", { arbiterSecret: clientSecret }, false);
    },
    async offerSplit(role, share) {
      if (share === 0) throw new Error("A split must leave both sides something");
      await apply("offerSplit", { ...secretOf(role), amountOpening: amount, splitShare: BigInt(share) }, role === "freelancer");
      split = BigInt(share);
    },
    // A share other than the offered one is a cheat, and the contract refuses it.
    acceptSplit(role, share = split) {
      return apply("acceptSplit", { ...secretOf(role), amountOpening: amount, splitShare: BigInt(share) });
    },
    // The contract has no circuit of its own for this: an offer of nothing takes the open one back.
    withdrawSplit(role) {
      return apply("offerSplit", { ...secretOf(role), amountOpening: amount, splitShare: 0n }, role === "freelancer");
    },
    advanceTime() {
      if (!state) throw new Error("There is no job yet.");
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
          offerFrom: null,
          terms: null,
        };
      }
      const publicState = ledger(state);
      const offerFrom = [null, "client", "freelancer"][Number(publicState.splitFrom)];
      return {
        phase: PHASE_LABEL[Number(publicState.phase)] ?? String(publicState.phase),
        time,
        deliveryDeadline: Number(publicState.deliveryDeadline),
        reviewDeadline: Number(publicState.reviewDeadline),
        resolveDeadline: Number(publicState.resolveDeadline),
        offerFrom,
        // Private to the two sides. Never read from the ledger.
        terms: offerFrom && { freelancer: Number(split), client: Number(amount.amount - split) },
      };
    },
  };
}
