// Runs the page's own proving worker in Node.
import { readFile } from "node:fs/promises";
import { parentPort, Worker } from "node:worker_threads";

if (parentPort) {
  globalThis.addEventListener = (_, hear) => parentPort.on("message", (data) => hear({ data }));
  globalThis.postMessage = (message) => parentPort.postMessage(message);
  globalThis.fetch = async (url) => { try { return new Response(await readFile(url)); } catch { return new Response(null, { status: 404 }); } };
  await import("../src/prover.worker.mjs");
}

/** The same shape as a browser's Worker. */
export function nodeWorker() {
  const worker = new Worker(new URL(import.meta.url));
  return {
    addEventListener: (kind, hear) => worker.on(kind, (data) => hear({ data })),
    postMessage: (message) => worker.postMessage(message),
    terminate: () => worker.terminate(),
  };
}
