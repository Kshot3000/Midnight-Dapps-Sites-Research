// Reads a contract's public state, and the coins it holds, from the Preview test
// network's indexer.
import { ContractState } from "@midnight-ntwrk/compact-runtime";
import { ledger } from "../managed/funded-auction/contract/index.js";

export const INDEXERS = {
  preview: "https://indexer.preview.midnight.network/api/v4/graphql",
};
export const fromHex = (hex) => Uint8Array.from(hex.match(/../g) ?? [], (pair) => Number.parseInt(pair, 16));

async function ask(network, query, address, fetch) {
  const once = async () => {
    const response = await fetch(INDEXERS[network], {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ query, variables: { address } }),
      signal: AbortSignal.timeout(20_000),
    });
    const { data, errors } = await response.json();
    if (!data) throw new Error(errors?.[0]?.message ?? "No data.");
    return data;
  };
  // The public indexer leaves a question unanswered now and then, so ask twice.
  return once().catch(once).catch((cause) => { throw new Error("The test network isn’t answering. Try again in a minute.", { cause }); });
}

/** The contract as it is on chain now, with what a new transaction needs to know about the latest block. */
export async function readContract(network, address, fetch = globalThis.fetch) {
  const data = await ask(network, "query ($address: HexEncoded!) { block { timestamp ledgerParameters contractZswapState(address: $address) } contract(address: $address) { state } }", address, fetch);
  if (!data.contract?.state) throw new Error("The test network has no contract at this address.");
  const bytes = fromHex(data.contract.state), state = ContractState.deserialize(bytes);
  // The ledger is only there for an auction. The test dollars keep nothing.
  return { bytes, state, block: data.block, get ledger() { return ledger(state.data); } };
}

/** The contract as somebody put it on the network, before anyone used it. */
export async function readFirst(network, address, fetch = globalThis.fetch) {
  const { contractAction: last } = await ask(network, "query ($address: HexEncoded!) { contractAction(address: $address) { ... on ContractDeploy { state } ... on ContractCall { deploy { state } } } }", address, fetch);
  const bytes = fromHex(last?.deploy?.state ?? last?.state ?? "");
  if (!bytes.length) throw new Error("The test network doesn’t say how this contract started. Try again in a minute.");
  return { bytes, ledger: ledger(ContractState.deserialize(bytes).data) };
}

/** Waits until the chain shows what a sent transaction should have changed. */
export async function waitFor(network, address, happened, { seconds = 180 } = {}) {
  for (const until = Date.now() + seconds * 1000; Date.now() < until;) {
    try { const now = await readContract(network, address); if (happened(now.ledger)) return now.ledger; } catch { /* Not there yet. */ }
    await new Promise((resolve) => setTimeout(resolve, 3000));
  }
  throw new Error("The network hasn’t shown this yet. Look again in a few minutes before you send it another time.");
}
