// Reads the ballot's public record from the Preview test network's indexer.
import { ContractState } from "@midnight-ntwrk/compact-runtime";
import { ledger } from "../managed/veil-vote-cardano/contract/index.js";

export const INDEXERS = {
  preview: "https://indexer.preview.midnight.network/api/v4/graphql",
  undeployed: "http://127.0.0.1:8088/api/v4/graphql",
};
export const fromHex = (hex) => Uint8Array.from(hex.match(/../g) ?? [], (pair) => Number.parseInt(pair, 16));

/** The contract as it is on chain now, with what a new transaction needs to know about the latest block. */
export async function readContract(network, address, fetch = globalThis.fetch) {
  const ask = async () => {
    const response = await fetch(INDEXERS[network], {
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

export const readLedger = async (address, ...rest) => (await readContract("preview", address, ...rest)).ledger;

/** Waits until the chain shows what a sent transaction should have changed. */
export async function waitFor(network, address, happened, { seconds = 180 } = {}) {
  for (const until = Date.now() + seconds * 1000; Date.now() < until;) {
    try { const now = await readContract(network, address); if (happened(now.ledger)) return now.ledger; } catch { /* Not there yet. */ }
    await new Promise((resolve) => setTimeout(resolve, 3000));
  }
  throw new Error("The network hasn’t shown your vote yet. Look again in a few minutes before you vote another time.");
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
