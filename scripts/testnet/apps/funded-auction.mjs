// Silent Gavel's second contract, the one where every bid locks its own money.
import assert from "node:assert/strict";
import { allPlaces, lockedCoin, readBids, sealed } from "../../../apps/silent-gavel/src/bids.mjs";
import { fromHex, readContract } from "../../../apps/silent-gavel/src/chain.mjs";
import { OUTCOME, TEST_DOLLARS, fundedAuction, publicHostKey, reserveCommitment, testDollars } from "../../../apps/silent-gavel/src/contracts.mjs";
import { checkAuction } from "../../../apps/silent-gavel/src/genuine.mjs";
import { OPENING } from "../../../apps/silent-gavel/src/rules.mjs";
import * as sender from "../../../apps/silent-gavel/src/send.mjs";
import { randomScalar } from "../../../apps/silent-gavel/src/simulator.mjs";
import { loadForPage } from "../page-sender.mjs";
import { random, seconds, waitUntil } from "../scenario.mjs";

const color = fromHex(TEST_DOLLARS.color), DAY = 24 * 3600;

export default {
  source: "apps/silent-gavel/contract/funded-auction.compact",
  // The contract holds real coins of the test network, so the page's own sender runs it.
  load: (provider) => loadForPage(provider, "silent-gavel", { contract: fundedAuction, pure: {}, sender, read: (address) => readContract("preview", address) }),

  async run({ deploy, check, wallet, uses }) {
    // One test wallet plays everybody. So whatever goes into the auctions has to come back to it.
    const had = await wallet.holds(TEST_DOLLARS.color);
    await uses("Took 10,000 test dollars", "take", testDollars, TEST_DOLLARS.address, "take", { freshNonce: random() }, async ({ holds }) => await holds(TEST_DOLLARS.color) > had);
    await wallet.settled();
    const start = await wallet.holds(TEST_DOLLARS.color);

    const bidder = (amount) => ({ amount, secret: random(), scalar: randomScalar() });
    // The times are seconds from now: bidding, opening and closing end.
    const open = async (what, lot, lowest, ...ends) => {
      const id = random(), hostSecret = randomScalar(), reserve = { amount: lowest, seal: randomScalar() }, now = seconds();
      const auction = await deploy(what, [lot, id, color, ...ends.map((after) => BigInt(now + after)), publicHostKey(hostSecret), reserveCommitment(id, reserve)]);
      const places = async () => readBids(await auction.read(), hostSecret);
      return {
        ...auction, places,
        bids: (bid) => [{ theBid: sealed(bid) }, "placeBid"],
        opens: (slot, bid) => [{ theBid: sealed(bid), handoffScalar: bid.scalar }, "openBid", BigInt(slot)],
        closes: async (leftOut) => { const read = await places(); read.delete(leftOut); return [{ reserve, openedBids: allPlaces(read) }, "close"]; },
        takesBack: (slot, bid) => [{ theBid: sealed(bid), bidSecret: bid.secret, hostSecret: 1n, coin: lockedCoin(sealed(bid), color) }, "collect", BigInt(slot), false],
        hostTakes: async (slot, asHost = true) => { const bid = (await places()).get(slot); return [{ theBid: bid, hostSecret, bidSecret: random(), coin: lockedCoin(bid, color) }, "collect", BigInt(slot), asHost]; },
      };
    };
    const looksRight = async ({ address, prover }) => {
      const found = await readContract("preview", address);
      await checkAuction(found, { verifierKey: prover.verifierKey, coins: sender.lockedCoins(found.block, address) });
      return found.ledger.bidCount;
    };

    const left = await open("A host put a lamp up for sale, and will never come back", "A lamp", 10n, 240, 600, 660), dora = bidder(500n);
    await left.does("Dora bid, and 500 test dollars were locked behind it", ...left.bids(dora));

    const watch = await open("Another host put a watch up for sale, with a secret lowest price", "A watch", 250n, 420, 420 + OPENING, 2 * DAY), [ann, ben, cleo] = [300n, 431n, 900n].map(bidder);
    await watch.refuses("A bid of nothing is no bid", "A bid must be more than nothing", ...watch.bids(bidder(0n)));
    await watch.does("Ann bid", ...watch.bids(ann));
    await watch.does("Ben bid", ...watch.bids(ben));
    await watch.does("Cleo bid the most", ...watch.bids(cleo));
    assert.equal(await looksRight(watch), 3n);
    check("It is this page's contract, nobody can change it, and there are three coins behind three bids");
    await watch.refuses("Ann can't take her money back while bidding is on", "The money is locked until the auction is over", ...watch.takesBack(0, ann));

    await waitUntil(Number((await watch.read()).commitDeadline));
    await watch.refuses("Nobody can bid any more", "Bidding is closed", ...watch.bids(bidder(5000n)));
    await watch.refuses("Ann can't change her bid when she opens it", "This isn't the bid that was sealed", ...watch.opens(0, { ...ann, amount: 450n }));
    await watch.does("Ann opened her bid for the host", ...watch.opens(0, ann));
    await watch.does("Ben opened his. Cleo never did", ...watch.opens(1, ben));
    assert.deepEqual([...(await watch.places()).entries()].sort(([a], [b]) => a - b), [[0, sealed(ann)], [1, sealed(ben)]]);
    check("The host read both amounts. Everybody else sees numbers that say nothing");

    await waitUntil(Number((await left.read()).finalizeDeadline));
    await left.does("The lamp's host never closed the auction, so anyone could end it", {}, "abandon");
    await left.does("Dora took her 500 test dollars back", ...left.takesBack(0, dora));

    await waitUntil(Number((await watch.read()).revealDeadline));
    await watch.refuses("The host can't leave Ben out", "The host must count every opened bid", ...await watch.closes(1));
    await watch.does("The host brought down the gavel", ...await watch.closes());
    const { outcome, clearingPrice, winningSlot } = await watch.read();
    assert.deepEqual([outcome, clearingPrice, winningSlot], [OUTCOME.SOLD, 431n, 1n]);
    check("Ben won at 431, the only amount that came out");

    await watch.refuses("The host can't keep Ann's money too", "This money goes back to its bidder", ...await watch.hostTakes(0));
    await watch.refuses("Not even by saying it was the host's own bid", "Only its bidder can take this money back", ...await watch.hostTakes(0, false));
    await watch.refuses("Ben can't take his money back after winning", "This bid won, so its money goes to the host", ...watch.takesBack(1, ben));
    await watch.does("The host collected 431 test dollars", ...await watch.hostTakes(1));
    await watch.refuses("The host can't collect twice", "This money has already been collected", ...await watch.hostTakes(1));
    await watch.does("Ann took her 300 back", ...watch.takesBack(0, ann));
    await watch.does("Cleo took her 900 back. Nobody ever learned how much it was", ...watch.takesBack(2, cleo));

    await wallet.settled();
    assert.equal(await wallet.holds(TEST_DOLLARS.color), start);
    check("Every test dollar that went into the two auctions came back out");
  },
};
