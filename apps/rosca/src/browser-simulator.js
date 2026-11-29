import {
  createCircuitContext,
  createConstructorContext,
  dummyContractAddress,
} from "@midnight-ntwrk/compact-runtime";
import { Contract, ledger, pureCircuits } from "../managed/rosca/contract/index.js";

const coinPublicKey = "00".repeat(32); // Fixed simulator context, with no wallet involved.

// Fixed simulated setup so the role panels can share one circle: three
// members, a fixed contribution of 10 units, and fixed draw seeds
// (Ada 30, Bo 20, Cy 10) so the demo draw is deterministic — Ada wins
// round 1, then already-paid members are skipped, so Bo wins round 2
// and Cy round 3. Member secrets and draw salts are random per session
// and live only in this tab's memory; the simulated ledger holds
// commitments, nullifiers, revealed seeds and payout records. No proofs
// are generated and nothing leaves this tab.
export const UNITS = 10;
const CAPACITY = 3;
const SEEDS = { ada: 30n, bo: 20n, cy: 10n };
const NAMES = { ada: "Ada", bo: "Bo", cy: "Cy" };

function randomBytes() {
  let bytes;
  do {
    bytes = crypto.getRandomValues(new Uint8Array(32));
  } while (bytes.every((byte) => byte === 0));
  return bytes;
}

const contract = new Contract({
  organizerSecret: ({ privateState }) => [privateState, privateState.organizerSecret],
  memberSecret: ({ privateState }) => [privateState, privateState.memberSecret],
  memberSlot: ({ privateState }) => [privateState, privateState.memberSlot],
  drawSeed: ({ privateState }) => [privateState, privateState.drawSeed],
  drawSalt: ({ privateState }) => [privateState, privateState.drawSalt],
});

export async function openSimulator() {
  const organizerSecret = randomBytes();
  const circleId = randomBytes();
  const deployed = await contract.initialState(
    createConstructorContext({}, coinPublicKey),
    circleId,
    BigInt(CAPACITY),
    BigInt(UNITS),
    pureCircuits.organizerKey(organizerSecret),
  );
  let state = deployed.currentContractState.data;
  let pending = false;

  const members = {};
  for (const name of Object.keys(SEEDS)) {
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
      });
      const result = await contract.impureCircuits[circuit](context, ...args);
      state = result.context.callContext.currentQueryContext.state;
    } finally {
      pending = false;
    }
  }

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
    contribute(name) {
      return apply("contribute", asMember(name), BigInt(UNITS));
    },
    async commitDraw(name) {
      const draw = { drawSeed: SEEDS[name], drawSalt: randomBytes() };
      await apply("commitDraw", asMember(name, draw));
      members[name].draw = draw;
    },
    async revealDraw(name) {
      const member = members[name];
      if (!member.draw) throw new Error(NAMES[name] + " has not committed a draw seed this round.");
      await apply("revealDraw", asMember(name, member.draw));
    },
    draw() {
      return apply("draw", {});
    },
    claim(name) {
      return apply("claim", asMember(name));
    },
    snapshot() {
      const publicState = ledger(state);
      const round = Number(publicState.round);
      const contributions = publicState.roundContributions.member(BigInt(round))
        ? Number(publicState.roundContributions.lookup(BigInt(round)))
        : 0;
      let receiver = "—";
      if (publicState.receiverByRound.member(BigInt(round))) {
        const slot = Number(publicState.receiverByRound.lookup(BigInt(round)));
        receiver = Object.keys(members).find((name) => members[name].slot === slot) ?? "—";
        receiver = receiver === "—" ? "—" : NAMES[receiver];
      }
      const status = (name) => {
        const member = members[name];
        if (member.slot === null) return "Not joined";
        return publicState.paidSlots.member(BigInt(member.slot)) ? "Paid" : "Joined";
      };
      return {
        joined: Number(publicState.memberCount),
        started: publicState.started,
        round,
        contributions,
        receiver,
        paid: Number(publicState.paidCount),
        totalPaidOut: Number(publicState.totalPaidOut),
        completed: publicState.completed,
        ada: status("ada"),
        bo: status("bo"),
        cy: status("cy"),
      };
    },
  };
}
