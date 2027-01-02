// Reads the ballot's public record from the Preview test network's indexer.
import { ContractState } from "@midnight-ntwrk/compact-runtime";
import { ledger } from "../managed/veil-vote-cardano/contract/index.js";

export const INDEXERS = {
  preview: "https://indexer.preview.midnight.network/api/v4/graphql",
  undeployed: "http://127.0.0.1:8088/api/v4/graphql",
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
export async function readContract(network, address, { fetch = globalThis.fetch, parse = ledger } = {}) {
  const data = await ask(network, "query ($address: HexEncoded!) { block { timestamp ledgerParameters } contract(address: $address) { state } }", address, fetch);
  if (!data.contract?.state) throw new Error("The test network has no contract at this address.");
  const bytes = fromHex(data.contract.state), state = ContractState.deserialize(bytes);
  return { bytes, state, block: data.block, ledger: parse(state.data) };
}

/** The contract as somebody put it on the network, before anyone used it. */
export async function readFirst(network, address, { fetch = globalThis.fetch, parse = ledger } = {}) {
  const { contractAction: last } = await ask(network, "query ($address: HexEncoded!) { contractAction(address: $address) { ... on ContractDeploy { state } ... on ContractCall { deploy { state } } } }", address, fetch);
  const bytes = fromHex(last?.deploy?.state ?? last?.state ?? "");
  if (!bytes.length) throw new Error("The test network doesn’t say how this contract started. Try again in a minute.");
  return { bytes, ledger: parse(ContractState.deserialize(bytes).data) };
}

export const readLedger = async (address, fetch) => (await readContract("preview", address, { fetch })).ledger;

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
