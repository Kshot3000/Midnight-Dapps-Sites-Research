// Reads the contract's public state from the Preview testnet's indexer.
import { ContractState } from "@midnight-ntwrk/compact-runtime";
import { ledger } from "../managed/underpaid/contract/index.js";
import { fromHex } from "./hex.mjs";

export const INDEXER = "https://indexer.preview.midnight.network/api/v4/graphql";

/** The contract as it is on chain now, with what a new transaction needs to know about the latest block. */
export async function readChain(address, fetch = globalThis.fetch) {
  const ask = async () => {
    const response = await fetch(INDEXER, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ query: "query ($address: HexEncoded!) { block { timestamp ledgerParameters } contract(address: $address) { state } }", variables: { address } }),
      signal: AbortSignal.timeout(20_000),
    });
    const { data, errors } = await response.json();
    if (!data) throw new Error(errors?.[0]?.message ?? "No data.");
    return data;
  };
  // The public indexer leaves a question unanswered now and then, so ask twice.
  const data = await ask().catch(ask).catch((cause) => { throw new Error("The test network isn’t answering. Try again in a minute.", { cause }); });
  if (!data.contract?.state) throw new Error("The test network has no contract at this address.");
  const bytes = fromHex(data.contract.state), state = ContractState.deserialize(bytes);
  return { bytes, state, block: data.block, ledger: ledger(state.data) };
}

export const readContract = async (address, fetch) => (await readChain(address, fetch)).ledger;
