// The contracts behind a real auction, with the secrets each call asks for.
import { Contract as FundedAuction, pureCircuits } from "../managed/funded-auction/contract/index.js";
import { Contract as TestDollars } from "../managed/test-dollars/contract/index.js";

const given = (name) => ({ privateState }) => [privateState, privateState[name]];

export const fundedAuction = new FundedAuction(Object.fromEntries(
  ["theBid", "bidSecret", "handoffScalar", "hostSecret", "reserve", "openedBids", "coinIndex", "payTo"].map((name) => [name, given(name)])));
export const testDollars = new TestDollars({ freshNonce: given("freshNonce"), payTo: given("payTo") });

export const { bidDigest, coinNonce, publicHostKey, readHandoff, reserveCommitment, sealOf } = pureCircuits;
export const OUTCOME = { RUNNING: 0n, SOLD: 1n, UNSOLD: 2n, ABANDONED: 3n };

// The test dollars on Preview that real auctions on this page are paid in, and their colour: the
// name the network gives this contract's coins. Nobody can change that contract.
export const TEST_DOLLARS = { address: "f771f6e18bd5e72158dcf7b8fde3297f6e15c954b509773fdf56ad5d47db1373", color: "0a5b410765eab6095a29d8ae7fd2938464094b944d40be15043d44d239d79a98" };

/** What a contract was started with, read back from its first record. */
export const startedWith = ({ lot, auctionId, token, commitDeadline, revealDeadline, finalizeDeadline, hostKey, reserveDigest }) => [lot, auctionId, token, commitDeadline, revealDeadline, finalizeDeadline, hostKey, reserveDigest];
