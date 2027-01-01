// A group's vote on the small network, run through the page's own sender but
// without proofs, which tests/group-vote.browser.mjs checks.
import { readContract } from "../src/chain.mjs";
import { lockName, lockQuestion, newLinkKey, newSecret, readVote, seatKey } from "../src/group.mjs";
import { deploy, prepare } from "../src/send.mjs";

const realNow = Date.now.bind(Date);
/** Makes readContract ask the small network. */
export const listen = (t, network) => t.mock.method(globalThis, "fetch", async (_, { body }) => Response.json(network.answer(JSON.parse(body).variables.address)));

export async function voteOn(t, network, prover, { names = ["Ada", "Ben", "Cleo"], question = "Where do we eat?", answers = ["Pizza", "Tacos"], minutes = 60 } = {}) {
  listen(t, network);
  const link = newLinkKey(), seconds = () => Math.floor(network.time() / 1000);
  const people = names.map((name, number) => ({ name, number, secret: newSecret() }));
  const args = [await lockQuestion(question, answers, link), BigInt(answers.length), BigInt(names.length), BigInt(seconds() + minutes * 60), seatKey(people[0].secret), await lockName(names[0], link)];
  let address;
  await deploy({ api: { balanceUnsealedTransaction: async (tx) => ({ tx }), submitTransaction: async (tx) => network.submit(tx) }, network: "preview", prover, onAddress: (at) => { address = at; }, args });
  const verifier = { lookupKey: async (circuit) => ({ verifierKey: await prover.verifierKey(circuit) }) };
  const does = async (circuit, privateState, args) => {
    const ahead = network.time() - realNow(), clock = t.mock.method(Date, "now", () => realNow() + ahead);
    try { network.submitUnproven((await prepare(await readContract("preview", address), { network: "preview", address, circuit, privateState, args, prover: verifier })).unproven); } finally { clock.mock.restore(); }
  };
  const read = async () => (await readContract("preview", address)).ledger;
  const vote = {
    link, people, address, args, does, read,
    view: async (key = link) => readVote(await read(), key, seconds()),
    join: async (person) => does("join", { seatSecret: person.secret }, [await lockName(person.name, link)]),
    vote: (person, choice, seat = person.number) => does("vote", { seatSecret: person.secret, choice: BigInt(choice) }, [BigInt(seat)]),
    release: (person, seat = person.number) => does("release", { seatSecret: person.secret }, [BigInt(seat)]),
    async start() { for (const person of people.slice(1)) await vote.join(person); },
  };
  return vote;
}
