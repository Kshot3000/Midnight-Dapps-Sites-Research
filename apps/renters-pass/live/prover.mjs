// Makes the proofs in a thread of their own, with the same code the page uses,
// so the wallet's connections stay alive meanwhile.
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { Worker, isMainThread, parentPort } from "node:worker_threads";

const file = (name) => readFile(new URL(`../public/keys/${name}`, import.meta.url)).then((bytes) => new Uint8Array(bytes));
export const keys = {
  async lookupKey(circuit) {
    const [proverKey, verifierKey, ir] = await Promise.all([file(`${circuit}.prover`), file(`${circuit}.verifier`), file(`${circuit}.bzkir`)]);
    return { proverKey, verifierKey, ir };
  },
  getParams: (k) => file(`params-${k}`),
};

export function openProver() {
  const worker = new Worker(fileURLToPath(import.meta.url));
  worker.unref();
  const waiting = new Map();
  let jobs = 0;
  worker.on("message", ({ id, value, error }) => { const job = waiting.get(id); waiting.delete(id); if (error) job.reject(new Error(error)); else job.resolve(value); });
  const ask = (job) => (...input) => new Promise((resolve, reject) => { waiting.set(++jobs, { resolve, reject }); worker.postMessage({ id: jobs, job, input }); });
  return { lookupKey: keys.lookupKey, check: ask("check"), prove: ask("prove") };
}

if (!isMainThread) {
  const { check, prove } = await import("@midnightntwrk/zkir-v3");
  const work = { check: (input) => check(input, keys), prove: (input, _circuit, binding) => prove(input, keys, binding) };
  parentPort.on("message", async ({ id, job, input }) => {
    try { parentPort.postMessage({ id, value: await work[job](...input) }); } catch (error) { parentPort.postMessage({ id, error: String(error?.message ?? error) }); }
  });
}
