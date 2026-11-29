import {
  createCircuitContext,
  createConstructorContext,
  sampleContractAddress,
} from "@midnight-ntwrk/compact-runtime";
import { Contract, ledger, pureCircuits } from "../managed/silent-gavel/contract/index.js";

export const BID_CAPACITY = 8;
const coinPublicKey = "00".repeat(32); // Fixture context, without a wallet.
const emptyOpening = { amount: 0n, nonce: new Uint8Array(32) };
const contract = new Contract({
  bidOpening: ({ privateState }) => [privateState, privateState.bid],
  reserveOpening: ({ privateState }) => [privateState, privateState.reserve],
  openedBids: ({ privateState }) => [privateState, privateState.openings],
});

export const { bidCommitment, reserveCommitment } = pureCircuits;

export async function openSimulator({ auctionId, commitDeadline, revealDeadline, depositUnits, reserveDigest }) {
  const address = sampleContractAddress();
  const deployed = await contract.initialState(
    createConstructorContext({}, coinPublicKey),
    auctionId, commitDeadline, revealDeadline, depositUnits, reserveDigest,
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
    reveal(slot, bid) {
      return apply("revealBid", { bid }, slot);
    },
    finalize(reserve, openingsBySlot) {
      const openings = Array.from({ length: BID_CAPACITY }, (_, slot) =>
        openingsBySlot[slot] ?? emptyOpening);
      return apply("finalize", { reserve, openings });
    },
    evaluate,
    ledger: () => ledger(state),
  };
}
