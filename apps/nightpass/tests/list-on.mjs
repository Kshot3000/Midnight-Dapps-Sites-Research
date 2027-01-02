// A guest list on the small network, run through the page's own sender but without
// proofs, which tests/guest-list.browser.mjs checks.
import { readContract } from "../src/chain.mjs";
import { codesFor, lockTitle, newDoorCode, newLinkKey, newSecret, questionFor, readList } from "../src/list.mjs";
import { deploy, prepare } from "../src/send.mjs";

const realNow = Date.now.bind(Date);
/** Makes readContract ask the small network. */
export const listen = (t, network) => t.mock.method(globalThis, "fetch", async (_, { body }) => Response.json(network.answer(JSON.parse(body).variables.address)));

export async function listOn(t, network, prover, { names = ["Ben", "Cleo", "Dev"], title = "Ada’s birthday", minutes = 60 } = {}) {
  listen(t, network);
  const link = newLinkKey(), seconds = () => Math.floor(network.time() / 1000);
  const guests = names.map((name) => ({ name, invitation: newSecret(), secret: newSecret() }));
  const args = [await lockTitle(title, link), BigInt(guests.length), BigInt(seconds() + minutes * 60), codesFor(guests.map(({ invitation }) => invitation))];
  let address;
  await deploy({ api: { balanceUnsealedTransaction: async (tx) => ({ tx }), submitTransaction: async (tx) => network.submit(tx) }, network: "preview", prover, onAddress: (at) => { address = at; }, args });
  const verifier = { lookupKey: async (circuit) => ({ verifierKey: await prover.verifierKey(circuit) }) };
  const does = async (circuit, privateState, args = [], send = (transaction) => network.submitUnproven(transaction)) => {
    const ahead = network.time() - realNow(), clock = t.mock.method(Date, "now", () => realNow() + ahead);
    try { return await send((await prepare(await readContract("preview", address), { network: "preview", address, circuit, privateState, args, prover: verifier })).unproven); } finally { clock.mock.restore(); }
  };
  const read = async () => (await readContract("preview", address)).ledger;
  return {
    link, guests, address, args, title, does, read,
    view: async (key = link) => readList(await read(), key, seconds()),
    take: (guest, invitation = guest.invitation) => does("take", { invitation, passSecret: guest.secret }),
    enter: async (guest, code = newDoorCode(), send) => does("enter", { passSecret: guest.secret }, [await questionFor(address, code)], send),
  };
}
