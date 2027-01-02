// What a bidder and the host can work out from their own secrets, and nobody else can.
import { bidDigest, coinNonce, readHandoff, sealOf } from "./contracts.mjs";
import { SEATS } from "./rules.mjs";

/** A bid as its contract knows it: the amount, and a seal that only this bid's secret gives. */
export const sealed = ({ amount, secret }) => ({ amount, seal: sealOf(secret) });
export const digestOf = (auctionId, bid) => bidDigest(auctionId, sealed(bid));
/** The coin that a sealed bid locks in the contract. */
export const lockedCoin = ({ amount, seal }, color) => ({ nonce: coinNonce(seal), color, value: amount });

/** Every opened bid by its place, read with the host's secret. */
export const readBids = ({ auctionId, handoffs }, secret) => new Map([...handoffs].map(([slot, handoff]) => [Number(slot), readHandoff(auctionId, secret, handoff)]));
/** The same, the way the contract wants to count them. */
export const allPlaces = (read) => Array.from({ length: SEATS }, (_, slot) => read.get(slot) ?? { amount: 0n, seal: 0n });
