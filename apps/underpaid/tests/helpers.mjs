import { inviteKey, newSeat, randomBytes, readGroup } from "../src/contract.mjs";
import { openSimulator } from "../src/simulator.mjs";

/** A group on a fresh contract, with one seat for each pay. */
export async function start(pays, { lowest = 20_000, highest = 500_000, contract, close = true } = {}) {
  contract ??= await openSimulator();
  const id = randomBytes(), opener = randomBytes(), invite = randomBytes();
  await contract.call("openGroup", { opener }, id, inviteKey(invite), BigInt(lowest), BigInt(highest));
  const people = [];
  for (const pay of pays) {
    const person = { invite, seat: newSeat(pay) };
    await contract.call("join", person, id);
    people.push(person);
  }
  if (close) await contract.call("closeSeats", { opener }, id);
  return { contract, id, opener, invite, people, group: () => readGroup(contract.ledger(), id) };
}
