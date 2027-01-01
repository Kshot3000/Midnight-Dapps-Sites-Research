// Makes proofs in this browser, off the page's own thread. The keys are public
// files. The secrets come in from the page and go nowhere else.
import * as contracts from "@midnightntwrk/zkir-v3";

// Midnight's own circuits for shielded coins, midnight/zswap/spend and
// midnight/zswap/output, are still written for the prover before this one.
const isCoin = (location) => location.startsWith("midnight/zswap/");
const proverFor = (location) => isCoin(location) ? import("@midnightntwrk/zkir-v2") : contracts;

let base;
const files = new Map();
const file = (name) => {
  if (!files.has(name)) files.set(name, (async () => {
    const response = await fetch(new URL(name, base));
    if (!response.ok) throw new Error("A key file could not be loaded.");
    const body = name.endsWith(".packed") ? new Response(response.body.pipeThrough(new DecompressionStream("gzip"))) : response;
    return new Uint8Array(await body.arrayBuffer());
  })().catch((error) => { files.delete(name); throw error; }));
  return files.get(name);
};
const keys = {
  async lookupKey(location) {
    const circuit = location.replace("midnight/zswap/", "coin-");
    const [proverKey, verifierKey, ir] = await Promise.all([file(`${circuit}.prover.packed`), file(`${circuit}.verifier`), file(`${circuit}.bzkir`)]);
    return { proverKey, verifierKey, ir };
  },
  getParams: (k) => file(`params-${k}`),
};
const jobs = {
  lookupKey: keys.lookupKey,
  verifierKey: (circuit) => file(`${circuit}.verifier`),
  check: async (input, location) => (await proverFor(location)).check(input, keys),
  prove: async (input, location, binding) => (await proverFor(location)).prove(input, keys, binding),
};

addEventListener("message", async ({ data: { id, job, input, from } }) => {
  base = from;
  try { postMessage({ id, value: await jobs[job](...input) }); } catch (error) { postMessage({ id, error: String(error?.message ?? error) }); }
});
postMessage({ ready: true });
