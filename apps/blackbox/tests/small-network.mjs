// A Midnight network in one process. It runs the ledger's own code, so a
// transaction only lands if its proofs are right and the contract allows it.
// It asks for no fees. Its clock can be moved ahead.
import * as ledger from "@midnightntwrk/ledger-v9";

const toHex = (bytes) => Buffer.from(bytes).toString("hex");

const realNow = Date.now.bind(Date);

export function smallNetwork(name = "preview") {
  let state = ledger.LedgerState.blank(name), ahead = 0;
  const landed = [], refused = [], firsts = new Map();
  const time = () => realNow() + ahead;

  return {
    time, landed, refused,
    advance: (milliseconds) => { ahead += milliseconds; },
    /** What the indexer says when a page asks it about a contract. */
    answer(address) {
      const contract = state.index(address);
      return { data: { block: { timestamp: time(), ledgerParameters: toHex(state.parameters.serialize()) }, contract: contract && { state: toHex(contract.serialize()) }, contractAction: { deploy: { state: firsts.get(address) } } } };
    },
    submit: (hex) => land(ledger.Transaction.deserialize("signature", "proof", "pre-binding", Buffer.from(hex, "hex")).bind()),
    /** Takes a transaction without its proofs, for tests of everything else. */
    submitUnproven: (transaction) => land(transaction.eraseProofs(), false),
  };

  function land(transaction, proven = true) {
    const now = new Date(time()), seconds = BigInt(Math.floor(now / 1000));
    const strictness = Object.assign(new ledger.WellFormedStrictness(), { enforceBalancing: false, verifyContractProofs: proven, verifyNativeProofs: proven, verifySignatures: proven });
    const context = new ledger.TransactionContext(state, { secondsSinceEpoch: seconds, secondsSinceEpochErr: 30, parentBlockHash: "00".repeat(32), lastBlockTime: seconds - 6n });
    // The public network turns away a small transaction when what it checks before the fee could take over 15 ms. The fee itself takes 2.65 ms.
    for (const { actions } of transaction.intents?.values() ?? []) for (const { guaranteedTranscript } of actions) if (guaranteedTranscript && transaction.cost(state.parameters).computeTime > 12_350_000_000n) throw new Error("This takes too long to check.");
    const [next, result] = state.apply(transaction.wellFormed(state, strictness, now), context);
    if (result.type !== "success") { refused.push(String(result.error)); throw new Error("The network turned it down."); }
    state = next.postBlockUpdate(now);
    for (const { actions } of transaction.intents?.values() ?? []) for (const { address, initialState } of actions) if (initialState) firsts.set(address, toHex(initialState.serialize()));
    landed.push(transaction);
  }
}

/** The same network, if all its contracts had held everything that is in them from the start, without anybody asking their rules. */
export const rigged = (network) => ({ ...network, answer(address) {
  const { data } = network.answer(address);
  return { data: { ...data, contractAction: { deploy: data.contract } } };
} });
