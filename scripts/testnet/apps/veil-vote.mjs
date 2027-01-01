import assert from "node:assert/strict";
import { random, seconds, waitUntil } from "../scenario.mjs";

const [YES, NO, ABSTAIN] = [0, 1, 2];

export default {
  witnesses: {
    secretKey: ({ privateState }) => [privateState, privateState.secret],
    ballotVote: ({ privateState }) => [privateState, privateState.vote],
    // Somebody who isn't on the list borrows the path of a voter who is.
    voterPath: ({ privateState, ledger }, key) => [privateState, ledger.voters.findPathForLeaf(key) ?? ledger.voters.pathForLeaf(0n, key)],
  },

  async run({ deploy, pure, check }) {
    const organizer = { secret: random() };
    const voters = [YES, YES, NO, ABSTAIN, NO].map((vote) => ({ secret: random(), vote }));
    const proposal = random();
    const closes = seconds() + 600;
    const counted = closes + 420;

    const ballot = await deploy("The organizer set up a vote", [proposal, BigInt(closes), BigInt(counted)], organizer);
    const marker = ({ secret }) => pure.ballotMarker(secret, proposal, Uint8Array.from(Buffer.from(ballot.address, "hex")));
    const salt = ({ secret }) => pure.ballotSalt(secret, proposal, Uint8Array.from(Buffer.from(ballot.address, "hex")));

    await ballot.refuses("Somebody else can't add voters", "Only the organizer can do this", { secret: random() }, "enrol", random());
    for (const [index, { secret }] of voters.entries()) await ballot.does(`The organizer added voter ${index + 1}`, organizer, "enrol", pure.voterKey(secret));
    await ballot.refuses("Nobody can vote before it opens", "Voting is not open", voters[0], "cast");
    await ballot.does("The organizer opened the vote", organizer, "openVoting");
    for (const [index, voter] of voters.entries()) await ballot.does(`Voter ${index + 1} sent a sealed vote`, voter, "cast");
    await ballot.refuses("Nobody can vote twice", "already voted", { ...voters[0], vote: NO }, "cast");
    await ballot.refuses("Somebody who isn't on the list can't vote", "Not an enrolled voter", { secret: random(), vote: NO }, "cast");
    await ballot.refuses("Votes can't be opened early", "Voting is still open", {}, "count", marker(voters[0]), YES, salt(voters[0]));
    await waitUntil(closes);
    await ballot.refuses("Nobody can vote late", "Voting has closed", voters[0], "cast");
    await ballot.refuses("An opened vote can't be changed", "does not match the ballot", {}, "count", marker(voters[0]), NO, salt(voters[0]));
    for (const index of [0, 1, 2]) await ballot.does(`Voter ${index + 1}'s vote was opened`, {}, "count", marker(voters[index]), voters[index].vote, salt(voters[index]));
    await ballot.does("A helper with voter 4's code opened theirs", {}, "count", marker(voters[3]), ABSTAIN, salt(voters[3]));
    await ballot.refuses("A vote can't be counted twice", "already counted", {}, "count", marker(voters[0]), YES, salt(voters[0]));
    await waitUntil(counted);
    await ballot.refuses("Voter 5 was too late to open theirs", "Counting has ended", {}, "count", marker(voters[4]), NO, salt(voters[4]));

    const now = await ballot.read();
    assert.deepEqual([now.yes, now.no, now.abstain, now.ballots.size()], [2n, 1n, 1n, 5n]);
    check("The count is 2 yes, 1 no and 1 abstain, with 1 vote never opened");
  },
};
