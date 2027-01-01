import {
  JUBJUB_SCALAR_MODULUS,
  createCircuitContext,
  createConstructorContext,
  sampleContractAddress,
} from "@midnight-ntwrk/compact-runtime";
import { Contract, ledger, pureCircuits } from "../managed/silent-gavel/contract/index.js";

export const BID_CAPACITY = 8;
const coinPublicKey = "00".repeat(32); // Fixture context, without a wallet.
const emptyOpening = { amount: 0n, nonce: 0n };
export const contract = new Contract({
  bidOpening: ({ privateState }) => [privateState, privateState.bid],
  handoffScalar: ({ privateState }) => [privateState, privateState.scalar],
  reserveOpening: ({ privateState }) => [privateState, privateState.reserve],
  openedBids: ({ privateState }) => [privateState, privateState.openings],
});

export const { bidCommitment, reserveCommitment, handoffKey, readHandoff } = pureCircuits;

// 64 random bytes, so reducing by the group order leaves no usable bias.
export function randomScalar() {
  let scalar;
  do {
    const bytes = crypto.getRandomValues(new Uint8Array(64));
    scalar = bytes.reduce((value, byte) => (value << 8n) | BigInt(byte), 0n) % JUBJUB_SCALAR_MODULUS;
  } while (scalar === 0n);
  return scalar;
}

// Everything the auctioneer needs to finalize comes from the ledger and their key.
export function readOpenings(state, auctioneerSecret) {
  const openings = [];
  for (const [slot, handoff] of state.handoffs) {
    openings[Number(slot)] = readHandoff(state.auctionId, auctioneerSecret, handoff);
  }
  return openings;
}

export async function openSimulator({
  lot = "Practice lot", auctionId, commitDeadline, revealDeadline, finalizeDeadline, auctioneerKey, depositUnits, reserveDigest,
}) {
  const address = sampleContractAddress();
  const deployed = await contract.initialState(
    createConstructorContext({}, coinPublicKey),
    lot, auctionId, commitDeadline, revealDeadline, finalizeDeadline, auctioneerKey, depositUnits, reserveDigest,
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

  return {
    advanceTo(seconds) {
      if (pending) throw new Error("Wait for the current simulated circuit call.");
      if (!Number.isSafeInteger(seconds) || seconds < time) {
        throw new RangeError("Simulated time must be an integer that moves forward.");
      }
      time = seconds;
    },
    commit(bid) {
      return apply("commitBid", { bid });
    },
    reveal(slot, bid, scalar = randomScalar()) {
      return apply("revealBid", { bid, scalar }, slot);
    },
    finalize(reserve, openingsBySlot) {
      const openings = Array.from({ length: BID_CAPACITY }, (_, slot) =>
        openingsBySlot[slot] ?? emptyOpening);
      return apply("finalize", { reserve, openings });
    },
    cancel() {
      return apply("cancelUnfinalized", {});
    },
    evaluate,
    ledger: () => ledger(state),
  };
}
