import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { JUBJUB_SCALAR_MODULUS } from "@midnight-ntwrk/midnight-js-protocol/v9/compact-runtime";
import { random, seconds, waitUntil } from "../scenario.mjs";

const scalar = () => BigInt(`0x${randomBytes(64).toString("hex")}`) % (JUBJUB_SCALAR_MODULUS - 1n) + 1n;
const nothing = { amount: 0n, nonce: 0n };

export default {
  witnesses: {
    bidOpening: ({ privateState }) => [privateState, privateState.bid],
    handoffScalar: ({ privateState }) => [privateState, privateState.scalar],
    reserveOpening: ({ privateState }) => [privateState, privateState.reserve],
    openedBids: ({ privateState }) => [privateState, privateState.openings],
  },

  async run({ deploy, pure, check }) {
    const key = scalar();
    const reserve = { amount: 100n, nonce: random() };
    const bidders = [320n, 450n, 90n, 700n].map((amount) => ({ bid: { amount, nonce: random() }, scalar: scalar() }));
    const [alice, bob, , dave] = bidders;

    const open = async (what, ...deadlines) => {
      const tag = random();
      const [commit, reveal, finalize] = deadlines.map((after) => seconds() + after);
      const auction = await deploy(what, ["A piece of black obsidian", tag, ...[commit, reveal, finalize].map(BigInt), pure.handoffKey(key), 1000n, pure.reserveCommitment(tag, reserve.amount, reserve.nonce)]);
      return { ...auction, tag, commit, reveal, finalize };
    };

    const auction = await open("An auction opened with a sealed reserve price", 360, 660, 2400);
    for (const [slot, bidder] of bidders.entries()) await auction.does(`Bidder ${slot + 1} sent a sealed bid`, bidder, "commitBid");
    await auction.refuses("The same sealed bid can't be sent twice", "already accepted", alice, "commitBid");
    await auction.refuses("Nobody can bid above the limit", "must fit the fixed deposit ceiling", { bid: { amount: 1001n, nonce: random() } }, "commitBid");
    await auction.refuses("Bids can't be opened early", "Reveal window is closed", alice, "revealBid", 0n);
    await waitUntil(auction.commit);
    await auction.refuses("It is too late to bid", "Commit window is closed", { bid: { amount: 800n, nonce: random() } }, "commitBid");
    await auction.refuses("A bid can't be changed when it is opened", "does not match accepted bid", { ...alice, bid: { ...alice.bid, amount: 900n } }, "revealBid", 0n);
    for (const slot of [0, 1, 2]) await auction.does(`Bidder ${slot + 1} opened their bid to the auctioneer only`, bidders[slot], "revealBid", BigInt(slot));
    await waitUntil(auction.reveal);
    await auction.refuses("It is too late for bidder 4", "Reveal window is closed", dave, "revealBid", 3n);

    // The auctioneer reads the bids from the public data with their own key.
    const { handoffs } = await auction.read();
    const openings = Array.from({ length: 8 }, (_, slot) => handoffs.member(BigInt(slot)) ? pure.readHandoff(auction.tag, key, handoffs.lookup(BigInt(slot))) : nothing);
    assert.deepEqual(openings.slice(0, 4).map(({ amount }) => amount), [320n, 450n, 90n, 0n]);
    check("The auctioneer read the three opened bids: 320, 450 and 90");
    await auction.refuses("The auctioneer can't hide the best bid", "must supply every accepted opening", { reserve, openings: openings.with(1, { amount: 1n, nonce: 1n }) }, "finalize");
    await auction.does("The auctioneer closed the auction", { reserve, openings }, "finalize");
    const now = await auction.read();
    assert.deepEqual([now.hasWinner, now.clearingPrice, now.forfeited.member(3n)], [true, 450n, true]);
    assert.deepEqual(now.winningCommitment, pure.bidCommitment(auction.tag, 450n, bob.bid.nonce));
    check("Bidder 2 won at 450, and bidder 4, who never opened a bid of 700, lost it");

    const abandoned = await open("A second auction opened", 60, 90, 120);
    await abandoned.refuses("It can't be cancelled while the auctioneer has time", "still has time to finalize", {}, "cancelUnfinalized");
    await waitUntil(abandoned.finalize);
    await abandoned.does("The auctioneer never came back, so anyone could cancel it", {}, "cancelUnfinalized");
    assert.equal((await abandoned.read()).cancelled, true);
    check("The second auction is cancelled");
  },
};
