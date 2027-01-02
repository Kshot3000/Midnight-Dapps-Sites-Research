// A study on the small network, run through the page's own sender but without
// proofs, which tests/real-study.browser.mjs checks.
import { readContract } from "../src/chain.mjs";
import { codesFor, lockAbout, newLinkKey, newSecret, readStudy } from "../src/study.mjs";
import { deploy, prepare } from "../src/send.mjs";

const realNow = Date.now.bind(Date);
/** Makes readContract ask the small network. */
export const listen = (t, network) => t.mock.method(globalThis, "fetch", async (_, { body }) => Response.json(network.answer(JSON.parse(body).variables.address)));
export const USES = ["Train an AI on the scans", "Share them with other hospitals"];

export async function studyOn(t, network, prover, { names = ["Ben", "Cleo", "Dev"], title = "Sleep and heart scans", uses = USES, minutes = 60 } = {}) {
  listen(t, network);
  const link = newLinkKey(), seconds = () => Math.floor(network.time() / 1000);
  const people = names.map((name) => ({ name, invitation: newSecret(), secret: newSecret() }));
  const args = [await lockAbout({ title, uses }, link), BigInt(people.length), BigInt(seconds() + minutes * 60), codesFor(people.map(({ invitation }) => invitation))];
  let address;
  await deploy({ api: { balanceUnsealedTransaction: async (tx) => ({ tx }), submitTransaction: async (tx) => network.submit(tx) }, network: "preview", prover, onAddress: (at) => { address = at; }, args });
  const verifier = { lookupKey: async (circuit) => ({ verifierKey: await prover.verifierKey(circuit) }) };
  const does = async (circuit, privateState, args = [], send = (transaction) => network.submitUnproven(transaction)) => {
    const ahead = network.time() - realNow(), clock = t.mock.method(Date, "now", () => realNow() + ahead);
    try { return await send((await prepare(await readContract("preview", address), { network: "preview", address, circuit, privateState, args, prover: verifier })).unproven); } finally { clock.mock.restore(); }
  };
  const read = async () => (await readContract("preview", address)).ledger;
  return {
    link, people, address, args, title, uses, does, read,
    view: async (key = link) => readStudy(await read(), { address, link: key }, seconds()),
    join: (person, invitation = person.invitation) => does("join", { invitation, seatSecret: person.secret }),
    answer: (person, yes, send) => does("answer", { seatSecret: person.secret }, [Array.from({ length: 4 }, (_, i) => Boolean(yes[i]))], send),
  };
}
