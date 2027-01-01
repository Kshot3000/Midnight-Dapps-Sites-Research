// VeilVote's second contract, the one where a group of friends really votes.
import assert from "node:assert/strict";
import { readContract } from "../../../apps/veil-vote/src/chain.mjs";
import { contract, lockName, lockQuestion, newLinkKey, newSecret, readVote, seatKey } from "../../../apps/veil-vote/src/group.mjs";
import * as sender from "../../../apps/veil-vote/src/send.mjs";
import { loadForPage } from "../page-sender.mjs";
import { seconds, waitUntil } from "../scenario.mjs";

export default {
  source: "apps/veil-vote/contract/group-vote.compact",
  // The page's own sender runs it, with the page's proving files.
  load: (provider) => loadForPage(provider, "veil-vote", { contract, pure: {}, sender, read: (address) => readContract("preview", address) }),

  async run({ deploy, check }) {
    const PIZZA = 0n, TACOS = 1n, SUSHI = 2n;
    async function open(what, names, answers, lasts) {
      const link = newLinkKey(), ends = seconds() + lasts, people = names.map((name, number) => ({ name, number, secret: newSecret() }));
      const vote = await deploy(what, [await lockQuestion("Where do we eat on Friday?", answers, link), BigInt(answers.length), BigInt(names.length), BigInt(ends), seatKey(people[0].secret), await lockName(names[0], link)]);
      return Object.assign(vote, {
        ends, people, view: async () => readVote(await vote.read(), link, seconds()),
        joins: async ({ name, secret }) => [{ seatSecret: secret }, "join", await lockName(name, link)],
        votes: ({ secret, number }, choice, seat = number) => [{ seatSecret: secret, choice }, "vote", BigInt(seat)],
        releases: ({ secret, number }, seat = number) => [{ seatSecret: secret }, "release", BigInt(seat)],
      });
    }

    const vote = await open("Ada asked three friends where to eat, with three answers, and took the first seat", ["Ada", "Ben", "Cleo", "Dev"], ["Pizza", "Tacos", "Sushi"], 3600), [ada, ben, cleo, dev] = vote.people;
    await sender.inspect(await readContract("preview", vote.address), vote.prover);
    check("It is this page's contract, and nobody can change it");
    await vote.does("Ben took a seat", ...await vote.joins(ben));
    await vote.does("Cleo took a seat", ...await vote.joins(cleo));
    await vote.refuses("Nobody can vote before everyone is here", "Not everybody has a seat yet", ...vote.votes(ada, TACOS));
    await vote.does("Dev took the last seat", ...await vote.joins(dev));
    await vote.refuses("A fifth person doesn't fit", "Every seat is taken", ...await vote.joins({ name: "Eve", secret: newSecret() }));
    await vote.does("Dev voted", ...vote.votes(dev, TACOS));
    await vote.refuses("Nobody votes twice", "This seat has already voted", ...vote.votes(dev, PIZZA));
    await vote.refuses("Nobody can vote from somebody else's seat", "This isn't your seat", ...vote.votes(dev, PIZZA, ben.number));
    await vote.refuses("A vote can only be for one of the three answers", "There is no such answer", ...vote.votes(ben, 3n));
    await vote.does("Ada voted", ...vote.votes(ada, SUSHI));
    await vote.does("Ben voted", ...vote.votes(ben, TACOS));
    assert.equal((await vote.view()).counts, undefined);
    check("With three of four votes in, there is no total to read");
    await vote.does("Cleo cast the last vote", ...vote.votes(cleo, TACOS));
    const { question, counts } = await vote.view();
    assert.deepEqual([question, counts], ["Where do we eat on Friday?", [0, 3, 1]]);
    check("The total came out by itself: pizza 0, tacos 3, sushi 1. No ballot was opened");

    const late = await open("A second vote, where one person won't turn up", ["Ada", "Ben", "Cleo", "Dev"], ["Yes", "No"], 540), [host, second, third, missing] = late.people;
    for (const person of [second, third, missing]) await late.does(`${person.name} took a seat`, ...await late.joins(person));
    for (const [person, choice] of [[host, 0n], [second, 1n], [third, 0n]]) await late.does(`${person.name} voted`, ...late.votes(person, choice));
    await late.refuses("Nobody can be left out while they can still vote", "People can still vote", ...late.releases(host));
    await waitUntil(late.ends);
    await late.refuses("It is too late to vote", "Voting has ended", ...late.votes(missing, 1n));
    await late.refuses("Dev didn't vote, so Dev has no say in counting without Dev", "This seat didn't vote", ...late.releases(missing));
    for (const person of [host, second]) await late.does(`${person.name} agreed to count without Dev`, ...late.releases(person));
    await late.refuses("Once is enough", "This seat has already done this", ...late.releases(host));
    assert.equal((await late.view()).counts, undefined);
    check("With two of the three agreed, there is still no total");
    await late.does("Cleo agreed too", ...late.releases(third));
    assert.deepEqual((await late.view()).counts, [2, 1]);
    check("The total of the three came out: yes 2, no 1");
  },
};
