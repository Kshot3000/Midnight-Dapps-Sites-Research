// The two contracts that the real part of this page uses, with the secrets each call asks for.
import { Contract as RealCircle, ledger, pureCircuits } from "../managed/real-circle/contract/index.js";
import { Contract as TestDollars } from "../managed/test-dollars/contract/index.js";

const given = (name) => ({ privateState }) => [privateState, privateState[name]];

export const realCircle = new RealCircle(Object.fromEntries(["link", "amount", "memberSecret", "mySeat", "seatPath", "theirSeat", "coinNonce", "myNumber", "quotient", "chosen"].map((name) => [name, given(name)])));
export const testDollars = new TestDollars({ freshNonce: given("freshNonce"), payTo: given("payTo") });

export { ledger, pureCircuits };
export const { holderKey, nameKey, numberSeal, paymentTag, questionKey, receiptLeaf, rollOf, seatKey, termsKey } = pureCircuits;

// The free test dollars on Preview, and their colour: the name the network gives this contract's
// coins. Nobody can change that contract. Its source is in the Escrow app.
export const TEST_DOLLARS = { address: "f771f6e18bd5e72158dcf7b8fde3297f6e15c954b509773fdf56ad5d47db1373", color: "0a5b410765eab6095a29d8ae7fd2938464094b944d40be15043d44d239d79a98" };

/** What a contract was started with, read back from its first record. */
export const startedWith = ({ token, title, terms, size, pace, seats, locked, seals }) => [token, title, terms, size, pace, ...[seats, locked, seals].map((each) => each.lookup(0n))];
