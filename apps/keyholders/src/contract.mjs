// What a contract on chain looks like to its keyholders: its circuits, who
// controls it, and how many changes there have been.
import { ContractOperation, ContractState } from "@midnightntwrk/ledger-v9";
import { KeyholdersError, sha256, toHex } from "./hex.mjs";

// The ledger files each verifier key under a slot named after its format.
const SLOTS = { "verifier-key[v6]": "v3", "verifier-key[v7]": "v4" };

/** The slot a serialized verifier key belongs in, or null if this ledger has none for it. */
export function keySlot(bytes) {
  const head = String.fromCharCode(...bytes.subarray(0, 40));
  return SLOTS[head.match(/^midnight:([a-z-]+\[v\d+\]):/)?.[1]] ?? null;
}

/** True when a circuit holds more than the one key the ledger lets us read. */
function holdsMore(operation) {
  const bare = new ContractOperation();
  bare.verifierKey = operation.verifierKey;
  return toHex(bare.serialize()) !== toHex(operation.serialize());
}

export async function readContract(bytes) {
  let state;
  try {
    state = ContractState.deserialize(bytes);
  } catch (cause) {
    throw new KeyholdersError("This is not a ledger 9 contract state, so Keyholders cannot read it.", { cause });
  }
  const circuits = {};
  for (const id of state.operations()) {
    const name = typeof id === "string" ? id : new TextDecoder().decode(id);
    const operation = state.operation(id);
    const key = operation?.verifierKey;
    circuits[name] = key
      ? { slot: keySlot(key), hash: await sha256(key), more: holdsMore(operation) }
      : { slot: null, hash: null, more: false };
  }
  const { committee, threshold, counter } = state.maintenanceAuthority;
  return { circuits, committee: committee.map(({ tag, value }) => ({ tag, value })), threshold, counter: Number(counter) };
}
