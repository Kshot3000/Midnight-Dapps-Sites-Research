// A real box on the small network, run through the page's own sender but without proofs,
// which tests/real-box.browser.mjs checks.
import { codesFor, invitationCode, lockTitle, newLinkKey, newSecret, readBox } from "../real/src/box.mjs";
import { readContract } from "../real/src/chain.mjs";
import { fill, newLock, newPair, open } from "../real/src/envelope.mjs";
import { deploy, prepare } from "../real/src/send.mjs";

const realNow = Date.now.bind(Date);
/** Makes readContract ask the small network. */
export const listen = (t, network) => t.mock.method(globalThis, "fetch", async (_, { body }) => Response.json(network.answer(JSON.parse(body).variables.address)));

export async function boxOn(t, network, prover, { size = 5, needed = 3, minutes = 60, reader } = {}) {
  listen(t, network);
  reader ??= await newPair();
  const link = newLinkKey(), seconds = () => Math.floor(network.time() / 1000), { lock, check, parts } = await newLock(size, needed);
  const people = parts.map((part, i) => ({ name: `Person ${i + 1}`, part, invitation: newSecret(), secret: newSecret() }));
  const args = [await lockTitle("The Friday night shift", "Mia", link), BigInt(size), BigInt(needed), BigInt(seconds() + minutes * 60), reader.public, lock, check, codesFor(people.map(({ invitation }) => invitation))];
  let address;
  await deploy({ api: { balanceUnsealedTransaction: async (tx) => ({ tx }), submitTransaction: async (tx) => network.submit(tx) }, network: "preview", prover, onAddress: (at) => { address = at; }, args });
  const verifier = { lookupKey: async (circuit) => ({ verifierKey: await prover.verifierKey(circuit) }) };
  const does = async (circuit, privateState, args = [], send = (transaction) => network.submitUnproven(transaction)) => {
    const ahead = network.time() - realNow(), clock = t.mock.method(Date, "now", () => realNow() + ahead);
    try { return await send((await prepare(await readContract("preview", address), { network: "preview", address, circuit, privateState, args, prover: verifier })).unproven); } finally { clock.mock.restore(); }
  };
  const view = async (key = link) => readBox(address, (await readContract("preview", address)).ledger, key, seconds());
  return {
    address, args, link, people, reader, does, view, codeOf: ({ invitation }) => invitationCode(invitation),
    join: (who, invitation = who.invitation) => does("join", { invitation, seatSecret: who.secret }),
    put: async (who, report, send) => does("put", { seatSecret: who.secret }, [await fill({ address, reader: reader.public, lock }, { report, part: who.part })], send),
    opens: async (key = reader) => open(await view(), key),
  };
}
