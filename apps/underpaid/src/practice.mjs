// A practice group: the real contract, run in memory, with made-up coworkers.
import { CLAIMS, inviteKey, newSeat, randomBytes } from "./contract.mjs";
import { canClaim } from "./pay.mjs";
import { Room } from "./room.mjs";
import { openSimulator } from "./simulator.mjs";

export const COWORKERS = [62_000, 71_500, 58_400, 84_000, 66_250];
const RANGE = { lowest: 1_000, highest: 5_000_000 };

/**
 * Five coworkers who have already joined, waiting for you.
 * after(): called when a coworker has done something; it can wait a moment.
 */
export async function openPractice(after = async () => {}) {
  const contract = await openSimulator();
  const backend = { call: (circuit, secrets, args) => contract.call(circuit, secrets, ...args), ledger: async () => contract.ledger() };
  const id = randomBytes(), opener = randomBytes(), invite = randomBytes();
  await contract.call("openGroup", { opener }, id, inviteKey(invite), BigInt(RANGE.lowest), BigInt(RANGE.highest));
  const crowd = [];
  for (const pay of COWORKERS) {
    const person = { invite, seat: newSeat(pay) };
    await contract.call("join", person, id);
    crowd.push(person);
  }
  const room = new Room(backend, { id, invite, currency: "USD" });
  await room.refresh();
  return Object.assign(room, {
    practice: true,
    async everyoneIsHere() { await contract.call("closeSeats", { opener }, id); },
    async coworkersAdd() {
      for (const [number, person] of crowd.entries()) {
        await contract.call("addPay", person, id, BigInt(number));
        await after();
      }
      const total = COWORKERS.reduce((a, b) => a + b) + Number(room.mine.seat.pay);
      await contract.call("openTotal", {}, id, BigInt(total));
      for (const percent of CLAIMS) {
        for (const [number, person] of crowd.entries()) if (canClaim(COWORKERS[number], total, crowd.length + 1, percent)) await contract.call("speakUp", person, id, BigInt(percent));
      }
    },
  });
}
