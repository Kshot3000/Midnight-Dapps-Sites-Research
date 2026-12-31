// Reads the contract's public state from the Preview test network's indexer.
import { ContractState } from "@midnight-ntwrk/compact-runtime";
import { ledger } from "../managed/signed-nobody/contract/index.js";
import { readLedger } from "./contract.mjs";

export const INDEXER = "https://indexer.preview.midnight.network/api/v4/graphql";

export async function readContract(address, fetch = globalThis.fetch) {
  const response = await fetch(INDEXER, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ query: "query ($address: HexEncoded!) { contract(address: $address) { state } }", variables: { address } }),
    signal: AbortSignal.timeout(20_000),
  });
  const state = (await response.json()).data?.contract?.state;
  if (!state) throw new Error("The test network has no contract at this address.");
  return readLedger(ledger(ContractState.deserialize(Uint8Array.from(state.match(/../g), (pair) => Number.parseInt(pair, 16))).data));
}
