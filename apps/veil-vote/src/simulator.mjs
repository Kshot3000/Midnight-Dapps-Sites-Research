import {
  createCircuitContext,
  createConstructorContext,
  sampleContractAddress,
} from "@midnight-ntwrk/compact-runtime";
import { Contract, Phase, Vote, ledger, pureCircuits } from "../managed/veil-vote/contract/index.js";

export { Phase, Vote };
export const { organizerKey, voterKey, ballotMarker, ballotSalt, ballotCommitment } = pureCircuits;

const coinPublicKey = "00".repeat(32); // Fixture context, without a wallet.
const contract = new Contract({
  secretKey: ({ privateState }) => [privateState, privateState.secret],
  ballotVote: ({ privateState }) => [privateState, privateState.vote],
  // Someone who is not enrolled has no path of their own, so they borrow an
  // enrolled voter's and put their key on it. The contract has to refuse that.
  voterPath: ({ privateState, ledger: state }, key) => {
    const path = privateState.path ?? state.voters.findPathForLeaf(key);
    if (path) return [privateState, path];
    const [enrolledKey] = state.voterKeys;
    return [privateState, { ...state.voters.findPathForLeaf(enrolledKey), leaf: key }];
  },
});

const fromHex = (hex) => Uint8Array.from(hex.match(/../g), (pair) => parseInt(pair, 16));

export async function openSimulator({ organizerSecret, proposalId, castDeadline, countDeadline }) {
  const address = sampleContractAddress();
  const instance = fromHex(address);
  const deployed = await contract.initialState(
    createConstructorContext({ secret: organizerSecret }, coinPublicKey),
    proposalId, BigInt(castDeadline), BigInt(countDeadline),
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
    enrol: (secret, key) => apply("enrol", { secret }, key),
    openVoting: (secret) => apply("openVoting", { secret }),
    cast: (secret, vote, path) => apply("cast", { secret, vote, path }),
    count: ({ marker, vote, salt }) => apply("count", {}, marker, vote, salt),
    // What a voter's own device works out from their secret. The vote itself has
    // to be remembered: the ledger only holds its commitment.
    openingFor: (secret, vote) => ({
      marker: ballotMarker(secret, proposalId, instance),
      vote,
      salt: ballotSalt(secret, proposalId, instance),
    }),
    evaluate,
    ledger: () => ledger(state),
  };
}
