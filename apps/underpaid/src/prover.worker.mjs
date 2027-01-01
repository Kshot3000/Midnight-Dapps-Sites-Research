// Makes proofs in this browser, off the page's own thread. The secrets come in
// from the page and go nowhere else.
import { check, prove } from "@midnightntwrk/zkir-v3";

const files = new Map();
/** Midnight's public proving parameters, 2^k rows. */
const getParams = (from) => (k) => {
  if (!files.has(k)) files.set(k, (async () => {
    const response = await fetch(new URL(`params-${k}`, from));
    if (!response.ok) throw new Error("The proving parameters could not be loaded.");
    return new Uint8Array(await response.arrayBuffer());
  })().catch((error) => { files.delete(k); throw error; }));
  return files.get(k);
};
const jobs = { check, prove: (input, keys, binding) => prove(input, keys, binding) };

addEventListener("message", async ({ data: { id, job, input, material, binding, from } }) => {
  const keys = { lookupKey: async () => material, getParams: getParams(from) };
  try { postMessage({ id, value: await jobs[job](input, keys, binding) }); } catch (error) { postMessage({ id, error: String(error?.message ?? error) }); }
});
postMessage({ ready: true });
