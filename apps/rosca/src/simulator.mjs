import {
  createCircuitContext,
  createConstructorContext,
  sampleContractAddress,
} from "@midnight-ntwrk/compact-runtime";
import { Contract, ledger, pureCircuits } from "../managed/rosca/contract/index.js";

export const MEMBER_CAPACITY = 8;
const coinPublicKey = "00".repeat(32); // Fixture context, without a wallet.

const contract = new Contract({
  organizerSecret: ({ privateState }) => [privateState, privateState.organizerSecret],
  memberSecret: ({ privateState }) => [privateState, privateState.memberSecret],
  memberSlot: ({ privateState }) => [privateState, privateState.memberSlot],
  drawSeed: ({ privateState }) => [privateState, privateState.drawSeed],
  drawSalt: ({ privateState }) => [privateState, privateState.drawSalt],
});

export const { organizerKey, memberCommitment, drawCommitment, drawKey, contributionNullifier } =
  pureCircuits;

export async function openSimulator({ circleId, capacity, contributionUnits, organizerSecret }) {
  const address = sampleContractAddress();
  const organizer = { organizerSecret };
  const deployed = await contract.initialState(
    createConstructorContext({}, coinPublicKey),
    circleId,
    BigInt(capacity),
    BigInt(contributionUnits),
    organizerKey(organizerSecret),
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

  // A member handle binds a secret to the slot the ledger assigned at join.
  function member(secret, slot, draw) {
    return { memberSecret: secret, memberSlot: BigInt(slot), ...(draw ?? {}) };
  }

  return {
    organizer,
    member,
    async join(secret) {
      const slot = Number(ledger(state).memberCount);
      await apply("join", member(secret, slot));
      return slot;
    },
    start() {
      return apply("startCircle", organizer);
    },
    contribute(who, amount) {
      return apply("contribute", who, BigInt(amount));
    },
    commitDraw(who, draw) {
      return apply("commitDraw", { ...who, drawSeed: BigInt(draw.seed), drawSalt: draw.salt });
    },
    revealDraw(who, draw) {
      return apply("revealDraw", { ...who, drawSeed: BigInt(draw.seed), drawSalt: draw.salt });
    },
    draw() {
      return apply("draw", {});
    },
    claim(who) {
      return apply("claim", who);
    },
    evaluate,
    ledger: () => ledger(state),
  };
}
