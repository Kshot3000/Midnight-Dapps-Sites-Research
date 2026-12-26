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

const toHex = (bytes) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
const fromHex = (hex) => Uint8Array.from(hex.match(/../g), (pair) => parseInt(pair, 16));

const codePrefix = "veilvote1-";

// An opening code is a ballot's marker, vote and salt as text. Whoever holds it
// can read the vote and, once voting has closed, open the ballot. It cannot
// change the vote, and the voter's secret can't be worked out from it.
export function encodeOpening({ marker, vote, salt }) {
  return codePrefix + toHex([...marker, vote, ...salt]);
}

export function decodeOpening(code) {
  const text = code.replace(/\s+/g, "").toLowerCase();
  const body = text.slice(codePrefix.length);
  if (!text.startsWith(codePrefix) || !/^[0-9a-f]{130}$/.test(body)) {
    throw new Error("That is not a complete opening code. Copy the whole code, starting with " + codePrefix + ".");
  }
  const bytes = fromHex(body);
  const vote = bytes[32];
  if (Vote[vote] === undefined) throw new Error("That opening code has no valid vote in it.");
  return { marker: bytes.slice(0, 32), vote, salt: bytes.slice(33) };
}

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
    // What a voter's own device works out from their secret.
    openingFor: (secret, vote) => ({
      marker: ballotMarker(secret, proposalId, instance),
      vote,
      salt: ballotSalt(secret, proposalId, instance),
    }),
    // A voter who still has their secret can always open their ballot: only one
    // of the three votes matches the seal on the ledger. Null if they never voted.
    findOpening(secret) {
      const { ballots } = ledger(state);
      const marker = ballotMarker(secret, proposalId, instance);
      if (!ballots.member(marker)) return null;
      const salt = ballotSalt(secret, proposalId, instance);
      const seal = toHex(ballots.lookup(marker));
      const vote = [Vote.YES, Vote.NO, Vote.ABSTAIN].find((choice) => toHex(ballotCommitment(choice, salt)) === seal);
      return { marker, vote, salt };
    },
    evaluate,
    ledger: () => ledger(state),
  };
}
