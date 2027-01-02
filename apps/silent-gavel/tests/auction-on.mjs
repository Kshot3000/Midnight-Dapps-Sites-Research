// A funded auction on a pretend ledger: the contract's own rules, without proofs or coins.
import { createCircuitContext, createConstructorContext, decodeZswapLocalState, sampleContractAddress } from "@midnight-ntwrk/compact-runtime";
import { ledger } from "../managed/funded-auction/contract/index.js";
import { allPlaces, lockedCoin, readBids, sealed } from "../src/bids.mjs";
import { fundedAuction, publicHostKey, reserveCommitment } from "../src/contracts.mjs";
import { timetable } from "../src/rules.mjs";
import { randomScalar } from "../src/simulator.mjs";

const NOBODY = "00".repeat(32);
export const START = 1_800_000_000;
export const random = () => crypto.getRandomValues(new Uint8Array(32));
export const newBid = (amount) => ({ amount, secret: random(), scalar: randomScalar() });

export async function openAuction({ lowest = 100n, minutes = 5, color = random() } = {}) {
  const auctionId = random(), secret = randomScalar(), reserve = { amount: lowest, seal: randomScalar() }, address = sampleContractAddress();
  const made = await fundedAuction.initialState(createConstructorContext({}, NOBODY), "A watch", auctionId, color, ...timetable(minutes, START), publicHostKey(secret), reserveCommitment(auctionId, reserve));
  let state = made.currentContractState.data, time = START;
  /** Gives the coins the call moved, and everything about it that goes public. */
  async function call(circuit, privateState, ...args) {
    const context = createCircuitContext({ circuitId: circuit, contractAddress: address, coinPublicKeyOrZswapState: NOBODY, contractState: state, privateState: { coinIndex: 7n, payTo: { bytes: random() }, ...privateState }, time });
    const { callContext, callProofDataTrace: [{ publicTranscript }] } = (await fundedAuction.impureCircuits[circuit](context, ...args)).context;
    state = callContext.currentQueryContext.state;
    return { ...decodeZswapLocalState(callContext.currentZswapLocalState), publicTranscript };
  }
  const now = () => ledger(state);
  const at = (slot, who) => who.secret ? { theBid: sealed(who), bidSecret: who.secret } : { theBid: who };
  return {
    auctionId, color, secret, reserve, call, now,
    time: () => time, wait: (until) => { time = Number(until); },
    bid: (bid) => call("placeBid", { theBid: sealed(bid) }),
    open: (slot, bid) => call("openBid", { theBid: sealed(bid), handoffScalar: bid.scalar }, BigInt(slot)),
    close: (change = {}) => call("close", { reserve, openedBids: allPlaces(readBids(now(), secret)), ...change }),
    abandon: () => call("abandon", {}),
    takeBack: (slot, bid, change = {}) => call("collect", { ...at(slot, bid), hostSecret: 1n, ...change }, BigInt(slot), false),
    collect: (slot, change = {}) => call("collect", { theBid: readBids(now(), secret).get(slot) ?? { amount: 1n, seal: 1n }, hostSecret: secret, bidSecret: random(), ...change }, BigInt(slot), true),
    coin: (bid) => lockedCoin(sealed(bid), color),
  };
}
