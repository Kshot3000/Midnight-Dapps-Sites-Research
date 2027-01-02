// Reads the contract's public state from the Preview test network's indexer.
import { ContractState } from "@midnight-ntwrk/compact-runtime";
import { ledger } from "../managed/signed-nobody/contract/index.js";
import { readLedger } from "./contract.mjs";

export const INDEXER = "https://indexer.preview.midnight.network/api/v4/graphql";

export async function readContract(address, fetch = globalThis.fetch) {
  const ask = async () => {
    const response = await fetch(INDEXER, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ query: "query ($address: HexEncoded!) { contract(address: $address) { state } }", variables: { address } }),
      signal: AbortSignal.timeout(20_000),
    });
    const { data, errors } = await response.json();
    if (!data) throw new Error(errors?.[0]?.message ?? "No data.");
    return data;
  };
  // The public indexer leaves a question unanswered now and then, so ask twice.
  const data = await ask().catch(ask).catch((cause) => { throw new Error("The test network isn’t answering. Try again in a minute.", { cause }); });
  const state = data.contract?.state;
  if (!state) throw new Error("The test network has no contract at this address.");
  return readLedger(ledger(ContractState.deserialize(Uint8Array.from(state.match(/../g), (pair) => Number.parseInt(pair, 16))).data));
}
