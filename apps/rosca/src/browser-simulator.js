import {
  createCircuitContext,
  createConstructorContext,
  dummyContractAddress,
} from "@midnight-ntwrk/compact-runtime";
import { Contract, ledger, pureCircuits } from "../managed/rosca/contract/index.js";
import { witnesses } from "./witnesses.mjs";

const coinPublicKey = "00".repeat(32); // Fixed simulator context, with no wallet involved.

// Fixed simulated setup so the role panels can share one circle: three
// members and a contribution of 10 units. Each member's draw number, salt and
// secret come from the browser's secure random source and live only in this
// tab's memory; the simulated ledger holds commitments, nullifiers, revealed
// numbers and payout records. Block time is simulated and moves only when the
// page asks. No proofs are generated and nothing leaves this tab.
export const UNITS = 10;
export const LARGEST_NUMBER = 2n ** 64n - 1n;
const CAPACITY = 3;
const DRAW_WINDOW_SECONDS = 3600;
const NAMES = { ada: "Ada", bo: "Bo", cy: "Cy" };

function randomBytes() {
  let bytes;
  do {
    bytes = crypto.getRandomValues(new Uint8Array(32));
  } while (bytes.every((byte) => byte === 0));
  return bytes;
}

function randomNumber() {
  return crypto.getRandomValues(new BigUint64Array(1))[0];
}

const contract = new Contract(witnesses);

export async function openSimulator() {
  const organizerSecret = randomBytes();
  const circleId = randomBytes();
  const deployed = await contract.initialState(
    createConstructorContext({}, coinPublicKey),
    circleId,
    BigInt(CAPACITY),
    BigInt(UNITS),
    pureCircuits.organizerKey(organizerSecret),
    BigInt(DRAW_WINDOW_SECONDS),
  );
  let state = deployed.currentContractState.data;
  let pending = false;
  let time = 1_800_000_000; // Simulated block time, in seconds.

  // Payments seen so far this round, read from the public ledger only: each
  // one's one-time code and, for a late payment, the earlier round it is for.
  let payments = [];

  const members = {};
  for (const name of Object.keys(NAMES)) {
    members[name] = { secret: randomBytes(), slot: null, draw: null };
  }

  async function apply(circuit, privateState, ...args) {
    if (pending) throw new Error("Wait for the current simulated circuit call.");
    pending = true;
    try {
      const context = createCircuitContext({
        circuitId: circuit,
        contractAddress: dummyContractAddress(),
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

  async function pay(privateState, round, lateFor) {
    const before = ledger(state).spentNullifiers;
    await apply("contribute", privateState, BigInt(round), BigInt(UNITS));
    for (const nullifier of ledger(state).spentNullifiers) {
      if (before.member(nullifier)) continue;
      const code = Array.from(nullifier.slice(0, 4), (byte) => byte.toString(16).padStart(2, "0")).join("");
      payments.push({ code, lateFor });
    }
  }

  const receiverName = (round) => {
    const { receiverByRound } = ledger(state);
    if (!receiverByRound.member(BigInt(round))) return "—";
    const slot = Number(receiverByRound.lookup(BigInt(round)));
    return NAMES[Object.keys(members).find((name) => members[name].slot === slot)] ?? "—";
  };

  // Pots waiting for a receiver who did not claim in time.
  const setAsidePots = () => {
    const { setAsideRounds, claimedRounds, roundContributions } = ledger(state);
    return Array.from(setAsideRounds)
      .filter((round) => !claimedRounds.member(round))
      .map((round) => ({
        round: Number(round),
        name: receiverName(round),
        units: Number(roundContributions.lookup(round)) * UNITS,
      }));
  };

  function clearRound() {
    for (const member of Object.values(members)) member.draw = null;
    payments = [];
  }

  // Earlier rounds a member has not paid for. Only the member can work this
  // out, because it takes their secret to recognise their own codes.
  const missedRounds = (name) => {
    const { round, spentNullifiers } = ledger(state);
    const missed = [];
    for (let earlier = 1n; earlier < round; earlier += 1n) {
      if (!spentNullifiers.member(pureCircuits.contributionNullifier(earlier, members[name].secret))) missed.push(Number(earlier));
    }
    return missed;
  };

  const asMember = (name, draw) => {
    const member = members[name];
    if (member.slot === null) throw new Error(NAMES[name] + " has not joined the circle yet.");
    return {
      memberSecret: member.secret,
      memberSlot: BigInt(member.slot),
      ...(draw ?? {}),
    };
  };

  return {
    units: UNITS,
    async join(name) {
      const member = members[name];
      const slot = Number(ledger(state).memberCount);
      await apply("join", { memberSecret: member.secret, memberSlot: BigInt(slot) });
      member.slot = slot;
      return slot;
    },
    start() {
      return apply("startCircle", { organizerSecret });
    },
    async contribute(name) {
      await pay(asMember(name), ledger(state).round, null);
    },
    // Pays for the member's earliest missed round and says where it went.
    async payMissedRound(name) {
      const who = asMember(name);
      const [round] = missedRounds(name);
      if (round === undefined) throw new Error(NAMES[name] + " has not missed an earlier round.");
      await pay(who, round, round);
      return {
        round,
        receiver: receiverName(round),
        setAside: !ledger(state).claimedRounds.member(BigInt(round)),
        stillMissed: missedRounds(name).length,
      };
    },
    async commitDraw(name, number = randomNumber()) {
      const draw = { drawSeed: number, drawSalt: randomBytes() };
      await apply("commitDraw", asMember(name, draw), BigInt(time));
      members[name].draw = draw;
    },
    // number: a cheat, for someone who wants to change theirs after seeing the others.
    async revealDraw(name, number) {
      const member = members[name];
      if (!member.draw) throw new Error(NAMES[name] + " has not committed a number this round.");
      await apply("revealDraw", asMember(name, number === undefined ? member.draw : { ...member.draw, drawSeed: number }), BigInt(time));
    },
    draw() {
      return apply("draw", {}, BigInt(time));
    },
    waitOneWindow() {
      time += DRAW_WINDOW_SECONDS;
    },
    // Every line of the draw, rebuilt from public ledger data only.
    drawLines() {
      const publicState = ledger(state);
      const round = publicState.round;
      if (!publicState.receiverByRound.member(round)) return [];
      const winner = Number(publicState.receiverByRound.lookup(round));
      const total = publicState.seedTotals.lookup(round);
      return Object.keys(members).flatMap((name) => {
        const { slot } = members[name];
        if (slot === null) return [];
        const key = pureCircuits.drawKey(round, BigInt(slot));
        if (!publicState.drawCommitments.member(key)) return [];
        if (!publicState.revealedSeeds.member(key)) return [{ name: NAMES[name], forfeited: true }];
        return [{
          name: NAMES[name],
          number: publicState.revealedSeeds.lookup(key),
          ticket: pureCircuits.drawTicket(publicState.circleId, key, total),
          won: slot === winner,
        }];
      });
    },
    async claim(name) {
      await apply("claim", asMember(name), ledger(state).round);
      clearRound();
    },
    async setPotAside() {
      if (receiverName(ledger(state).round) === "—") throw new Error("This round has not been drawn yet.");
      await apply("moveOn", {});
      clearRound();
    },
    async claimSetAsidePot(name) {
      const pot = setAsidePots().find((candidate) => candidate.name === NAMES[name]);
      if (!pot) throw new Error("No pot is set aside for " + NAMES[name] + ".");
      await apply("claim", asMember(name), BigInt(pot.round));
      return pot;
    },
    async giveCloseNotice(name) {
      await apply("giveCloseNotice", asMember(name), BigInt(time));
    },
    closeCircle() {
      if (receiverName(ledger(state).round) !== "—") throw new Error("This round has a receiver, so the circle can't close.");
      return apply("moveOn", {});
    },
    async takeRefund(name) {
      await apply("takeRefund", asMember(name));
    },
    snapshot() {
      const publicState = ledger(state);
      const round = Number(publicState.round);
      const contributions = publicState.roundContributions.member(BigInt(round))
        ? Number(publicState.roundContributions.lookup(BigInt(round)))
        : 0;
      const setAside = setAsidePots();
      const status = (name) => {
        const member = members[name];
        if (member.slot === null) return "Not joined";
        if (setAside.some((pot) => pot.name === NAMES[name])) return "Pot set aside";
        return publicState.paidSlots.member(BigInt(member.slot)) ? "Paid" : "Joined";
      };
      const awaitingClaim = publicState.receiverByRound.member(BigInt(round)) && !publicState.completed;
      const notice = publicState.closeNoticeEndsAt.member(BigInt(round))
        ? Number(publicState.closeNoticeEndsAt.lookup(BigInt(round)))
        : null;
      // Only the member can work this out, as with missed rounds.
      const canRefund = (name) => {
        const code = pureCircuits.contributionNullifier(BigInt(round), members[name].secret);
        return publicState.closedEarly && publicState.spentNullifiers.member(code) && !publicState.refundedNullifiers.member(code);
      };
      return {
        noticeSecondsLeft: notice === null ? null : Math.max(0, notice - time),
        claimSecondsLeft: awaitingClaim
          ? Math.max(0, Number(publicState.claimsCloseAt.lookup(BigInt(round))) - time)
          : null,
        setAside,
        closedEarly: publicState.closedEarly,
        totalRefunded: Number(publicState.totalRefunded),
        refundable: Object.fromEntries(Object.keys(members).map((name) => [name, canRefund(name)])),
        joined: Number(publicState.memberCount),
        started: publicState.started,
        round,
        contributions,
        payments: payments.map((payment) => ({
          ...payment,
          wentTo: payment.lateFor === null ? null : receiverName(payment.lateFor),
        })),
        receiver: receiverName(round),
        missed: Object.fromEntries(Object.keys(members).map((name) => [
          name, publicState.completed ? [] : missedRounds(name),
        ])),
        paid: Number(publicState.paidCount) - setAside.length,
        totalPaidOut: Number(publicState.totalPaidOut),
        completed: publicState.completed,
        ada: status("ada"),
        bo: status("bo"),
        cy: status("cy"),
      };
    },
  };
}
