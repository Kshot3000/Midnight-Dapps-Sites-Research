// The two contracts of this app, with the secrets each call asks for.
import { Contract as Escrow, pureCircuits } from "../managed/escrow/contract/index.js";
import { Contract as TestDollars } from "../managed/test-dollars/contract/index.js";

const given = (name) => ({ privateState }) => [privateState, privateState[name]];

export const escrow = new Escrow(Object.fromEntries(
  ["clientSecret", "freelancerSecret", "arbiterSecret", "inviteSecret", "amountOpening", "splitShare", "coinIndex", "payTo"].map((name) => [name, given(name)])));
export const testDollars = new TestDollars({ freshNonce: given("freshNonce"), payTo: given("payTo") });

export { pureCircuits };
export const { amountCommitment, arbiterKey, changeNonce, clientKey, coinNonce, freelancerKey, inviteKey, splitPad } = pureCircuits;
export const PHASE = { OPEN: 0n, FUNDED: 1n, DELIVERED: 2n, DISPUTED: 3n, RELEASED: 4n, REFUNDED: 5n, SPLIT: 6n };

// The test dollars on Preview that real jobs on this page pay with, and their colour: the
// name the network gives this contract's coins. Nobody can change that contract.
export const TEST_DOLLARS = { address: "f771f6e18bd5e72158dcf7b8fde3297f6e15c954b509773fdf56ad5d47db1373", color: "0a5b410765eab6095a29d8ae7fd2938464094b944d40be15043d44d239d79a98" };

/** What a contract was started with, read back from its first record. */
export const startedWith = ({ escrowId, token, clientDigest, inviteDigest, arbiterDigest, amountDigest, deliveryDeadline, reviewDeadline, resolveDeadline }) =>
  [escrowId, token, clientDigest, inviteDigest, arbiterDigest, amountDigest, deliveryDeadline, reviewDeadline, resolveDeadline];
