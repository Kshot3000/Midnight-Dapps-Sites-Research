import {
  createCircuitContext,
  createConstructorContext,
  sampleContractAddress,
} from "@midnight-ntwrk/compact-runtime";
import { Contract, ledger, pureCircuits } from "../managed/rosca/contract/index.js";
import { witnesses } from "./witnesses.mjs";

export const MEMBER_CAPACITY = 8;
const coinPublicKey = "00".repeat(32); // Fixture context, without a wallet.

const contract = new Contract(witnesses);

export const {
  organizerKey,
  memberCommitment,
  drawCommitment,
  drawKey,
  drawTicket,
  contributionNullifier,
} = pureCircuits;
export const DRAW_WINDOW_SECONDS = 3600;

export async function openSimulator({
  circleId,
  capacity,
  contributionUnits,
  organizerSecret,
  drawWindowSeconds = DRAW_WINDOW_SECONDS,
}) {
  const address = sampleContractAddress();
  const organizer = { organizerSecret };
  const deployed = await contract.initialState(
    createConstructorContext({}, coinPublicKey),
    circleId,
    BigInt(capacity),
    BigInt(contributionUnits),
    organizerKey(organizerSecret),
    BigInt(drawWindowSeconds),
  );
  let state = deployed.currentContractState.data;
  let pending = false;
  let time = 1_800_000_000; // Simulated block time, in seconds.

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
    payMissedRound(who, round, amount) {
      return apply("payMissedRound", who, BigInt(round), BigInt(amount));
    },
    now: () => time,
    advance(seconds) {
      time += seconds;
    },
    commitDraw(who, draw, now = time) {
      return apply("commitDraw", { ...who, drawSeed: BigInt(draw.seed), drawSalt: draw.salt }, BigInt(now));
    },
    revealDraw(who, draw, now = time) {
      return apply("revealDraw", { ...who, drawSeed: BigInt(draw.seed), drawSalt: draw.salt }, BigInt(now));
    },
    draw(now = time) {
      return apply("draw", {}, BigInt(now));
    },
    claim(who) {
      return apply("claim", who);
    },
    setPotAside() {
      return apply("setPotAside", {});
    },
    claimSetAsidePot(who, round) {
      return apply("claimSetAsidePot", who, BigInt(round));
    },
    giveCloseNotice(who, now = time) {
      return apply("giveCloseNotice", who, BigInt(now));
    },
    closeCircle() {
      return apply("closeCircle", {});
    },
    takeRefund(who) {
      return apply("takeRefund", who);
    },
    evaluate,
    // Ledger states are immutable, so tests can return to an earlier one.
    save: () => state,
    restore(saved) {
      state = saved;
    },
    ledger: () => ledger(state),
  };
}
