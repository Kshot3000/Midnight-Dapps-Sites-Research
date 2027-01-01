// Reads the ballot's public record from the Preview test network's indexer.
import { ContractState } from "@midnight-ntwrk/compact-runtime";
import { ledger } from "../managed/veil-vote-cardano/contract/index.js";

export const INDEXER = "https://indexer.preview.midnight.network/api/v4/graphql";

export async function readLedger(address, fetch = globalThis.fetch) {
  const response = await fetch(INDEXER, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ query: "query ($address: HexEncoded!) { contract(address: $address) { state } }", variables: { address } }),
    signal: AbortSignal.timeout(20_000),
  });
  const hex = (await response.json()).data?.contract?.state;
  if (!hex) throw new Error("The test network has no contract at this address.");
  return ledger(ContractState.deserialize(Uint8Array.from(hex.match(/../g), (pair) => Number.parseInt(pair, 16))).data);
}

export async function readBallot(...args) {
  const state = await readLedger(...args);
  return {
    question: state.question,
    root: String(state.snapshotRoot),
    voters: Number(state.signedIn.size()),
    ada: [...state.signedIn].reduce((sum, [, ada]) => sum + ada, 0n),
    ballots: Number(state.ballots.size()),
    result: state.result.is_some ? state.result.value : undefined,
  };
}
