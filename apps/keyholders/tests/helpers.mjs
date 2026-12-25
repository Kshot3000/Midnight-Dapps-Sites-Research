import { readFile, readdir } from "node:fs/promises";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { readBuild } from "../../upgrade-check/src/build.mjs";
import { readContract } from "../src/contract.mjs";
import { createKey } from "../src/keys.mjs";
import { PracticeChain } from "../src/practice.mjs";

export const fixtures = fileURLToPath(new URL("../../upgrade-check/fixtures/midnight-js/", import.meta.url));
export const OLD = "toolchain-0.31.1";
export const NEW = "toolchain-0.38.0-rc.1";

export async function keysOf(name, circuits = ["increment1", "increment2", "reset"]) {
  return Object.fromEntries(await Promise.all(circuits.map(async (circuit) => [circuit, new Uint8Array(await readFile(join(fixtures, name, "keys", `${circuit}.verifier`)))])));
}

export async function build(name) {
  const root = join(fixtures, name);
  const entries = (await readdir(root, { recursive: true, withFileTypes: true })).filter((entry) => entry.isFile());
  return readBuild(entries.map((entry) => {
    const path = join(entry.parentPath, entry.name);
    return { path: `build/${relative(root, path)}`, bytes: async () => new Uint8Array(await readFile(path)) };
  }));
}

/** A contract on the in-memory ledger, with its holders' keys. */
export async function setup({ holders = 3, threshold = 2, circuits, network } = {}) {
  const people = Array.from({ length: holders }, createKey);
  const chain = await PracticeChain.create({ keys: await keysOf(OLD, circuits), committee: people.map(({ publicKey }) => publicKey), threshold, network });
  return { chain, people, contract: () => readContract(chain.state()) };
}
