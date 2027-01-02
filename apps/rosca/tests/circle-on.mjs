// A circle on the small network, run through the page's own sender but without
// proofs, which tests/network.test.mjs checks.
import { readContract } from "../src/chain.mjs";
import { TEST_DOLLARS, pureCircuits, realCircle } from "../src/contracts.mjs";
import { deploy, prepare } from "../src/send.mjs";
import { choose, makeSeat, nameNumber, places, quotient, readCircle, receiptsOf, sealNumber, secretNumber, titleBytes } from "../src/seats.mjs";

export const random = () => crypto.getRandomValues(new Uint8Array(32));
const realNow = Date.now.bind(Date);
/** Makes readContract ask the small network. */
export const listen = (t, network) => t.mock.method(globalThis, "fetch", async (_, { body }) => Response.json(network.answer(JSON.parse(body).variables.address)));

export async function circleOn(t, network, prover, { names = ["Ada Moon", "Bo Night", "Cy Star"], title = "Sunday Savers", amount = 50n, pace = 3600n, wallets } = {}) {
  listen(t, network);
  const key = { link: secretNumber(), amount };
  const people = names.map((name, number) => ({ name, number, secret: random(), draw: secretNumber(), wallet: wallets?.[number] ?? network.wallet(prover).keys }));
  const taken = (person, number = person.number) => makeSeat({ ...person, number, link: key.link });
  const host = people[0], first = await taken(host);
  const args = [Buffer.from(TEST_DOLLARS.color, "hex"), titleBytes(title), pureCircuits.termsKey(amount, key.link), BigInt(names.length), pace, pureCircuits.seatKey(first.seat), first.note, sealNumber(host.draw, 0)];
  let address;
  await deploy({ api: { balanceUnsealedTransaction: async (tx) => ({ tx }), submitTransaction: async (tx) => network.submit(tx) }, network: "preview", contract: realCircle, prover, onAddress: (at) => { address = at; }, args });
  const read = async () => (await readContract("preview", address)).ledger, view = async () => readCircle(await read(), key);
  const stamp = () => BigInt(Math.floor(network.time() / 1000));
  const verifier = { lookupKey: async (circuit) => ({ verifierKey: await prover.verifierKey(circuit) }) };
  const does = async (circuit, privateState, args, payees) => {
    const ahead = network.time() - realNow(), clock = t.mock.method(Date, "now", () => realNow() + ahead);
    try { network.submitUnproven((await prepare(await readContract("preview", address), { network: "preview", contract: realCircle, address, calls: [{ circuit, privateState, args }], payees, prover: verifier })).unproven); } finally { clock.mock.restore(); }
  };
  const circle = {
    key, people, address, read, view, does, stamp, args,
    async join(person, more = {}) {
      const { seat, note } = await taken(person, more.number);
      await does("join", { ...key, memberSecret: person.secret, mySeat: seat, myNumber: person.draw, ...more }, [note]);
    },
    show: async (person, { number = person.draw, at = stamp(), seat = person.number } = {}) => does("show", { myNumber: number, quotient: quotient(await read(), number) }, [BigInt(seat), at]),
    async pay(person, round, { to, at = stamp(), as = person, ...more } = {}) {
      const now = await view(), record = await read(), me = now.seats[person.number], them = now.seats[to ?? now.rounds[round - 1]?.receiver ?? 0];
      await does("pay", { ...key, memberSecret: as.secret, mySeat: me.seat, seatPath: record.seatTree.findPathForLeaf(me.leaf), theirSeat: them.seat, coinNonce: random(), ...more }, [BigInt(round), at], [them]);
    },
    receipts: async (person) => { const now = await view(); return receiptsOf(now, await read(), now.seats[person.number]); },
    async prove(person, question, { picked, as = person } = {}) {
      picked ??= choose(await circle.receipts(person), question);
      await does("prove", { memberSecret: as.secret, chosen: places(await read(), picked) }, [nameNumber(question.name), question.minimum, question.since, question.nonce]);
    },
    async start() { for (const person of people.slice(1)) await circle.join(person); for (const person of people) await circle.show(person); },
  };
  return circle;
}
