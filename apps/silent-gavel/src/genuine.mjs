// Is the contract behind a link really one of this page's auctions, is it certain
// that nobody can change it, and is there money behind every bid? Whoever deploys a
// contract also writes its first record, so a host could send a look-alike. Its
// lowest price and its record would look right, and its rules would keep the money.
import { ContractOperation } from "@midnight-ntwrk/compact-runtime";
import { OUTCOME, TEST_DOLLARS } from "./contracts.mjs";
import { LONGEST, OPENING } from "./rules.mjs";

const CIRCUITS = ["abandon", "close", "collect", "openBid", "placeBid"];
const BEFORE = ["cancelUnfinalized", "commitBid", "finalize", "revealBid"];
const same = (a, b) => a.length === b.length && a.every((byte, i) => byte === b[i]);
const toHex = (bytes) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");

export class NotGenuine extends Error {}
/** An auction from before bids were real money. */
export class Older extends Error {}

const circuitsOf = (state) => state.operations().map(String).sort().join();

/**
 * verifierKey(circuit): the public key this page's own circuit has. coins: how many coins were ever locked in it.
 * Throws NotGenuine when something is off.
 */
export async function checkAuction({ state, ledger }, { verifierKey, coins, color = TEST_DOLLARS.color, now = Date.now() / 1000 }) {
  const { committee, threshold } = state.maintenanceAuthority;
  // With no keyholders and none asked for, the ledger takes changes from anyone.
  if (committee.length || threshold < 1) throw new NotGenuine("Its rules can still be changed.");
  if (circuitsOf(state) !== CIRCUITS.join()) throw new NotGenuine("It has other circuits.");
  for (const circuit of CIRCUITS) {
    // The whole slot is compared, because it can hold keys for other proof versions too.
    const expected = new ContractOperation();
    expected.verifierKey = await verifierKey(circuit);
    if (!same(state.operation(circuit).serialize(), expected.serialize())) throw new NotGenuine(`${circuit} has other rules.`);
  }
  if (toHex(ledger.token) !== color) throw new NotGenuine("It takes other money.");
  // Only a real bid can lock a coin. A place that was filled in when the contract was made has none.
  if (BigInt(coins) !== ledger.bidCount || ledger.bids.size() !== ledger.bidCount) throw new NotGenuine("Places were filled in before anyone bid.");
  // A bid marked as open or as paid out before anyone made it would lose its money.
  const taken = (slot) => slot < ledger.bidCount;
  if (ledger.outcome === OUTCOME.RUNNING && ledger.collected.size()) throw new NotGenuine("It says money has already left.");
  if (![...ledger.collected, ...[...ledger.handoffs].map(([slot]) => slot), ...[...ledger.bids].map(([slot]) => slot)].every(taken)) throw new NotGenuine("Places were filled in before anyone bid.");
  const [bids, opens, closes] = [ledger.commitDeadline, ledger.revealDeadline, ledger.finalizeDeadline].map(Number);
  if (opens - bids < OPENING) throw new NotGenuine("It leaves too little time to open a bid.");
  // A little room, for a clock that isn't quite right.
  if (bids - now > LONGEST[0] + 600 || opens - bids > LONGEST[1] || closes - opens > LONGEST[2]) throw new NotGenuine("It could keep the money for too long.");
}

export const isOlder = (state) => circuitsOf(state) === BEFORE.join();
