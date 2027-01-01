// Is the contract behind a link really one of this page's auctions, and is it
// certain that nobody can change it? Whoever deploys a contract also writes its
// first record, so a host could send a look-alike. Its lowest price and its
// record would look right, and its rules would crown a friend.
import { ContractOperation } from "@midnight-ntwrk/compact-runtime";
import { LIMIT, OPENING } from "./rules.mjs";

const CIRCUITS = ["cancelUnfinalized", "commitBid", "finalize", "revealBid"];
const same = (a, b) => a.length === b.length && a.every((byte, i) => byte === b[i]);

export class NotGenuine extends Error {}

/** verifierKey(circuit): the public key this page's own circuit has. Throws NotGenuine when something is off. */
export async function checkAuction({ state, ledger }, verifierKey) {
  const { committee, threshold } = state.maintenanceAuthority;
  // With no keyholders and none asked for, the ledger takes changes from anyone.
  if (committee.length || threshold < 1) throw new NotGenuine("Its rules can still be changed.");
  if (state.operations().map(String).sort().join() !== CIRCUITS.join()) throw new NotGenuine("It has other circuits.");
  for (const circuit of CIRCUITS) {
    // The whole slot is compared, because it can hold keys for other proof versions too.
    const expected = new ContractOperation();
    expected.verifierKey = await verifierKey(circuit);
    if (!same(state.operation(circuit).serialize(), expected.serialize())) throw new NotGenuine(`${circuit} has other rules.`);
  }
  // A bid marked as open before anyone made it could never be opened, and would lose.
  const taken = (slot) => slot < ledger.bidCount && ledger.bids.member(slot);
  const marked = [...ledger.opened, ...ledger.forfeited, ...[...ledger.handoffs].map(([slot]) => slot), ...[...ledger.bids].map(([slot]) => slot)];
  if (!marked.every(taken)) throw new NotGenuine("Places were filled in before anyone bid.");
  if (ledger.depositUnits !== BigInt(LIMIT)) throw new NotGenuine("It takes other amounts.");
  if (ledger.revealDeadline - ledger.commitDeadline < BigInt(OPENING)) throw new NotGenuine("It leaves too little time to open a bid.");
}
