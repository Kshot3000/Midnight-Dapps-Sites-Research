// Reads the contract's public record from the Preview test network's indexer.
import { ContractState } from "@midnight-ntwrk/compact-runtime";
import { ledger } from "../managed/renters-pass/contract/index.js";

export const INDEXERS = {
  preview: "https://indexer.preview.midnight.network/api/v4/graphql",
  undeployed: "http://127.0.0.1:8088/api/v4/graphql",
};
export const fromHex = (hex) => Uint8Array.from(hex.match(/../g) ?? [], (pair) => Number.parseInt(pair, 16));

async function ask(network, query, variables) {
  const once = async () => {
    const response = await fetch(INDEXERS[network], {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ query, variables }),
      signal: AbortSignal.timeout(20_000),
    });
    const { data, errors } = await response.json();
    if (!data) throw new Error(errors?.[0]?.message ?? "No data.");
    return data;
  };
  // The public indexer leaves a question unanswered now and then, so ask twice.
  return once().catch(once).catch((cause) => { throw new Error("The test network can’t be reached right now. Check your connection and try again in a minute.", { cause }); });
}

/** The contract as it is on chain now. */
export async function readContract(network, address) {
  const { block, contract } = await ask(network, "query ($address: HexEncoded!) { block { timestamp ledgerParameters } contract(address: $address) { state } }", { address });
  if (!contract?.state) throw new Error("The test network has no contract at this address.");
  const bytes = fromHex(contract.state);
  const state = ContractState.deserialize(bytes);
  return { bytes, state, block, ledger: ledger(state.data) };
}

/** The transaction that last touched the contract. */
export const lastTransaction = async (network, address) =>
  (await ask(network, "query ($address: HexEncoded!) { contractAction(address: $address) { transaction { hash } } }", { address })).contractAction?.transaction.hash;

/** Waits until the chain shows what a sent transaction should have changed. */
export async function waitFor(network, address, happened, { seconds = 180 } = {}) {
  for (const until = Date.now() + seconds * 1000; Date.now() < until;) {
    try { const now = await readContract(network, address); if (happened(now.ledger)) return now.ledger; } catch { /* Not there yet. */ }
    await new Promise((resolve) => setTimeout(resolve, 3000));
  }
  throw new Error("The network hasn't confirmed it yet. Check your wallet, then try again in a minute.");
}
