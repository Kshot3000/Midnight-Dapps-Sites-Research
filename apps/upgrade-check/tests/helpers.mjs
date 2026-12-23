import { readFile, readdir } from "node:fs/promises";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import * as runtime from "@midnightntwrk/onchain-runtime-v4";
import { readBuild } from "../src/build.mjs";
import { decodeState } from "../src/chain.mjs";

export { runtime };
export const fixtures = fileURLToPath(new URL("../fixtures/", import.meta.url));
export const OLD = "midnight-js/toolchain-0.31.1";
export const NEW = "midnight-js/toolchain-0.38.0-rc.1";

export async function files(name) {
  const root = join(fixtures, name);
  const entries = await readdir(root, { recursive: true, withFileTypes: true });
  return entries.filter((entry) => entry.isFile()).map((entry) => {
    const path = join(entry.parentPath, entry.name);
    return { path: `build/${relative(root, path)}`, bytes: async () => new Uint8Array(await readFile(path)) };
  });
}
export const build = async (name) => readBuild(await files(name));

export const committeeKey = () => runtime.signatureVerifyingKey(runtime.sampleSigningKey());

/** A serialized contract state holding the given circuits' real keys. */
export async function stateBytes({ keys = {}, committee = [committeeKey()], threshold = 1, counter = 0n } = {}) {
  const state = new runtime.ContractState();
  for (const [name, path] of Object.entries(keys)) {
    const operation = new runtime.ContractOperation();
    if (path) operation.verifierKey = new Uint8Array(await readFile(join(fixtures, path)));
    state.setOperation(name, operation);
  }
  state.maintenanceAuthority = new runtime.ContractMaintenanceAuthority(committee, threshold, counter);
  return state.serialize();
}
export const keysOf = (name) => Object.fromEntries(["increment1", "increment2", "reset"].map((circuit) => [circuit, `${name}/keys/${circuit}.verifier`]));
export const chain = async (options) => decodeState(runtime, await stateBytes(options));
