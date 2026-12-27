// Decodes the contract state an indexer returns, using Midnight's own
// on-chain runtime. The runtime is passed in because browsers and Node load
// its WebAssembly differently.
import { keyTag, sha256 } from "./build.mjs";

export class ChainError extends Error {}

export const INDEXERS = {
  preview: "https://indexer.preview.midnight.network/api/v4/graphql",
};

const QUERY = `query CONTRACT_STATE($address: HexEncoded!) {
  block { height protocolVersion }
  contract(address: $address) { state }
}`;

export function parseHex(text, what = "Contract state") {
  const hex = text.trim().replace(/^0x/i, "").replace(/\s+/g, "");
  if (!hex || hex.length % 2 || /[^0-9a-f]/i.test(hex)) throw new ChainError(`${what} must be hexadecimal.`);
  return Uint8Array.from(hex.match(/../g), (pair) => Number.parseInt(pair, 16));
}

export async function decodeState(runtime, bytes) {
  let state;
  try {
    state = runtime.ContractState.deserialize(bytes);
  } catch (cause) {
    const tag = String.fromCharCode(...bytes.subarray(0, 48)).match(/^midnight:([a-z-]+)\[(v\d+)\]:/);
    if (tag?.[1] === "contract-state") {
      throw new ChainError(`This contract state is in format ${tag[2]}, which this version cannot read. It reads the ledger 9 format, v8.`, { cause });
    }
    throw new ChainError("This is not a Midnight contract state.", { cause });
  }
  const operations = {};
  for (const id of state.operations()) {
    const name = typeof id === "string" ? id : new TextDecoder().decode(id);
    // The runtime's types say a key is always there. A blank slot has none.
    const key = state.operation(id)?.verifierKey;
    operations[name] = key ? { keyHash: await sha256(key), keyTag: keyTag(key) } : { keyHash: null, keyTag: null };
  }
  const { committee, threshold, counter } = state.maintenanceAuthority;
  return {
    operations,
    authority: {
      committee: committee.map(({ tag, value }) => ({ tag, value })),
      threshold,
      counter: Number(counter),
    },
  };
}

export function cleanAddress(address) {
  const clean = address.trim().replace(/^0x/i, "").toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(clean)) throw new ChainError("A contract address is 64 hexadecimal characters.");
  return clean;
}

export async function fetchState({ url, address, headers = {}, fetch = globalThis.fetch }) {
  const clean = cleanAddress(address);
  let endpoint;
  try { endpoint = new URL(url); } catch { throw new ChainError("The indexer address is not a valid URL."); }
  if (endpoint.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(endpoint.hostname)) {
    throw new ChainError("Use an https indexer address.");
  }
  let response;
  try {
    response = await fetch(endpoint.href, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify({ query: QUERY, variables: { address: clean } }),
      signal: AbortSignal.timeout(20_000),
    });
  } catch (cause) {
    throw new ChainError(`Could not reach ${endpoint.host}. Check the connection, or paste the contract state instead.`, { cause });
  }
  if (!response.ok) throw new ChainError(`${endpoint.host} answered with HTTP ${response.status}.`);
  let answer;
  try { answer = await response.json(); } catch (cause) { throw new ChainError(`${endpoint.host} did not answer with JSON.`, { cause }); }
  if (answer.errors?.length) throw new ChainError(`${endpoint.host} refused the lookup: ${String(answer.errors[0].message).slice(0, 200)}`);
  const state = answer.data?.contract?.state;
  if (!state) throw new ChainError("No contract with that address on this network.");
  return { bytes: parseHex(state), height: answer.data.block?.height ?? null };
}
